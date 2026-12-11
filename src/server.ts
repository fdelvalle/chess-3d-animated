import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import {Chess} from 'chess.js';
import express, {type Request, type Response} from 'express';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {WebSocketServer, WebSocket} from 'ws';
import type {
  ClientWsMessage,
  GameEndReason,
  MoveRecord,
  PieceColor,
  PieceSymbol,
  PlayerSlot,
  RoomSnapshot,
  RoomStatus,
  ServerWsMessage,
  TeamLoadout,
} from './shared/chess-types';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.use(express.json());
const angularApp = new AngularNodeAppEngine();

interface ClientSink {
  playerId: string;
  send: (msg: ServerWsMessage) => void;
  close?: () => void;
}

interface ServerRoom {
  code: string;
  chess: Chess;
  status: RoomStatus;
  winner: PieceColor | 'draw' | null;
  endReason: GameEndReason;
  moveHistory: MoveRecord[];
  white: PlayerSlot | null;
  black: PlayerSlot | null;
  whiteLoadout: TeamLoadout | null;
  blackLoadout: TeamLoadout | null;
  drawOfferedBy: PieceColor | null;
  rematchVotes: {w: boolean; b: boolean};
  isQuickMatch: boolean;
  clients: Set<ClientSink>;
  updatedAt: number;
}

const VALID_ROLES: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p'];

function sanitizeLoadout(raw: unknown): TeamLoadout | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<TeamLoadout>;
  if (typeof candidate.label !== 'string' || !candidate.pieces || typeof candidate.pieces !== 'object') {
    return null;
  }
  const cleanPieces = {} as TeamLoadout['pieces'];
  for (const r of VALID_ROLES) {
    const p = candidate.pieces[r];
    if (!p || typeof p !== 'object' || typeof p.name !== 'string' || !p.colors) {
      return null;
    }
    const hex = (v: unknown, fb: string) =>
      typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fb;
    cleanPieces[r] = {
      id: String(p.id ?? r).slice(0, 60),
      name: p.name.trim().slice(0, 32) || r.toUpperCase(),
      title: String(p.title ?? '').trim().slice(0, 32),
      factionId: String(p.factionId ?? 'custom').slice(0, 48),
      factionName: String(p.factionName ?? 'Personalizado').trim().slice(0, 36),
      defaultRole: r,
      silhouette: p.silhouette ?? 'armored',
      headgear: p.headgear ?? 'none',
      weapon: p.weapon ?? 'sword',
      accessory: p.accessory ?? 'none',
      moveStyle: p.moveStyle ?? 'march',
      attackStyle: p.attackStyle ?? 'slash_combo',
      attackName: String(p.attackName ?? 'Ataque Especial').trim().slice(0, 36),
      scale: Math.max(0.7, Math.min(1.25, Number(p.scale) || 1)),
      colors: {
        primary: hex(p.colors.primary, '#94a3b8'),
        secondary: hex(p.colors.secondary, '#334155'),
        accent: hex(p.colors.accent, '#fbbf24'),
        glow: hex(p.colors.glow, '#38bdf8'),
        skin: hex(p.colors.skin, '#f3d2c1'),
      },
    };
  }
  return {
    label: candidate.label.trim().slice(0, 40) || 'Equipe',
    factionId: String(candidate.factionId ?? 'mixed').slice(0, 48),
    pieces: cleanPieces,
  };
}

const rooms = new Map<string, ServerRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function findKingSquare(chess: Chess, color: PieceColor): string | null {
  const board = chess.board();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r]?.[c];
      if (cell && cell.type === 'k' && cell.color === color) {
        return `${files[c]}${8 - r}`;
      }
    }
  }
  return null;
}

function getAssignedColor(
  room: ServerRoom,
  playerId: string,
): PieceColor | 'spectator' | null {
  if (room.white?.id === playerId) return 'w';
  if (room.black?.id === playerId) return 'b';
  return 'spectator';
}

function toSnapshot(room: ServerRoom): RoomSnapshot {
  const turn = room.chess.turn() as PieceColor;
  const inCheck = room.chess.inCheck();
  return {
    code: room.code,
    fen: room.chess.fen(),
    turn,
    status: room.status,
    winner: room.winner,
    endReason: room.endReason,
    lastMove:
      room.moveHistory.length > 0
        ? room.moveHistory[room.moveHistory.length - 1]!
        : null,
    moveHistory: room.moveHistory,
    white: room.white ? {...room.white} : null,
    black: room.black ? {...room.black} : null,
    whiteLoadout: room.whiteLoadout,
    blackLoadout: room.blackLoadout,
    drawOfferedBy: room.drawOfferedBy,
    rematchVotes: {...room.rematchVotes},
    inCheck,
    checkSquare: inCheck ? findKingSquare(room.chess, turn) : null,
  };
}

function broadcastRoom(
  room: ServerRoom,
  event: 'created' | 'joined' | 'moved' | 'ended' | 'rematch' | 'sync' | 'loadout',
) {
  room.updatedAt = Date.now();
  const snapshot = toSnapshot(room);
  for (const client of room.clients) {
    client.send({
      type: 'room:state',
      room: snapshot,
      assignedColor: getAssignedColor(room, client.playerId),
      event,
    });
  }
}

function createRoomInstance(
  playerId: string,
  playerName: string,
  preferredColor: PieceColor | 'random' = 'random',
  isQuickMatch = false,
  loadout?: unknown,
): {room: ServerRoom; assignedColor: PieceColor} {
  const code = generateRoomCode();
  const assignWhite =
    preferredColor === 'w' ||
    (preferredColor === 'random' && Math.random() >= 0.5);

  const slot: PlayerSlot = {
    id: playerId,
    name: playerName.trim().slice(0, 24) || 'Jogador 1',
    connected: true,
  };
  const cleanLoadout = sanitizeLoadout(loadout);

  const room: ServerRoom = {
    code,
    chess: new Chess(),
    status: 'waiting',
    winner: null,
    endReason: null,
    moveHistory: [],
    white: assignWhite ? slot : null,
    black: assignWhite ? null : slot,
    whiteLoadout: assignWhite ? cleanLoadout : null,
    blackLoadout: assignWhite ? null : cleanLoadout,
    drawOfferedBy: null,
    rematchVotes: {w: false, b: false},
    isQuickMatch,
    clients: new Set(),
    updatedAt: Date.now(),
  };

  rooms.set(code, room);
  return {room, assignedColor: assignWhite ? 'w' : 'b'};
}

function joinRoomInstance(
  code: string,
  playerId: string,
  playerName: string,
  loadout?: unknown,
): {room: ServerRoom; assignedColor: PieceColor | 'spectator'} | {error: string} {
  const normalized = code.trim().toUpperCase();
  const room = rooms.get(normalized);
  if (!room) {
    return {error: 'Sala não encontrada. Verifique o código informado.'};
  }

  const cleanName = playerName.trim().slice(0, 24) || 'Desafiante';
  const cleanLoadout = sanitizeLoadout(loadout);

  if (room.white?.id === playerId) {
    room.white.connected = true;
    if (cleanName) room.white.name = cleanName;
    if (cleanLoadout) room.whiteLoadout = cleanLoadout;
    return {room, assignedColor: 'w'};
  }
  if (room.black?.id === playerId) {
    room.black.connected = true;
    if (cleanName) room.black.name = cleanName;
    if (cleanLoadout) room.blackLoadout = cleanLoadout;
    return {room, assignedColor: 'b'};
  }

  if (!room.white) {
    room.white = {id: playerId, name: cleanName, connected: true};
    if (cleanLoadout) room.whiteLoadout = cleanLoadout;
    if (room.black && room.status === 'waiting') {
      room.status = 'playing';
    }
    return {room, assignedColor: 'w'};
  }

  if (!room.black) {
    room.black = {id: playerId, name: cleanName, connected: true};
    if (cleanLoadout) room.blackLoadout = cleanLoadout;
    if (room.white && room.status === 'waiting') {
      room.status = 'playing';
    }
    return {room, assignedColor: 'b'};
  }

  return {room, assignedColor: 'spectator'};
}

function findOrCreateQuickMatch(
  playerId: string,
  playerName: string,
  loadout?: unknown,
): {room: ServerRoom; assignedColor: PieceColor; matched: boolean} {
  for (const room of rooms.values()) {
    if (
      room.isQuickMatch &&
      room.status === 'waiting' &&
      room.white?.id !== playerId &&
      room.black?.id !== playerId &&
      (!room.white || !room.black)
    ) {
      const joined = joinRoomInstance(room.code, playerId, playerName, loadout);
      if ('room' in joined && joined.assignedColor !== 'spectator') {
        return {
          room: joined.room,
          assignedColor: joined.assignedColor,
          matched: true,
        };
      }
    }
  }

  const created = createRoomInstance(playerId, playerName, 'random', true, loadout);
  return {room: created.room, assignedColor: created.assignedColor, matched: false};
}

function handleSetLoadout(
  code: string,
  playerId: string,
  loadout: unknown,
): ServerRoom | {error: string} {
  const room = rooms.get(code.trim().toUpperCase());
  if (!room) return {error: 'Sala não encontrada.'};
  const color = getAssignedColor(room, playerId);
  if (color !== 'w' && color !== 'b') {
    return {error: 'Apenas jogadores da partida podem alterar peças.'};
  }
  const clean = sanitizeLoadout(loadout);
  if (!clean) return {error: 'Configuração de equipe inválida.'};
  if (color === 'w') room.whiteLoadout = clean;
  else room.blackLoadout = clean;
  broadcastRoom(room, 'loadout');
  return room;
}

function applyRoomMove(
  code: string,
  playerId: string,
  from: string,
  to: string,
  promotion?: PieceSymbol,
): {room: ServerRoom; move: MoveRecord} | {error: string} {
  const room = rooms.get(code.trim().toUpperCase());
  if (!room) return {error: 'Sala não encontrada.'};
  if (room.status !== 'playing') {
    return {error: 'A partida não está ativa.'};
  }

  const playerColor = getAssignedColor(room, playerId);
  if (playerColor !== 'w' && playerColor !== 'b') {
    return {error: 'Apenas jogadores da partida podem mover peças.'};
  }

  const turn = room.chess.turn() as PieceColor;
  if (turn !== playerColor) {
    return {error: 'Aguarde o lance do seu oponente.'};
  }

  try {
    const result = room.chess.move({
      from,
      to,
      promotion: promotion ?? 'q',
    });

    const record: MoveRecord = {
      moveNumber: Math.ceil(room.chess.moveNumber()),
      from: result.from,
      to: result.to,
      san: result.san,
      piece: result.piece as PieceSymbol,
      color: result.color as PieceColor,
      captured: result.captured as PieceSymbol | undefined,
      promotion: result.promotion as PieceSymbol | undefined,
      flags: result.flags,
      fenAfter: room.chess.fen(),
    };

    room.moveHistory.push(record);
    room.drawOfferedBy = null;

    if (room.chess.isCheckmate()) {
      room.status = 'finished';
      room.winner = result.color as PieceColor;
      room.endReason = 'checkmate';
    } else if (room.chess.isStalemate()) {
      room.status = 'finished';
      room.winner = 'draw';
      room.endReason = 'stalemate';
    } else if (room.chess.isThreefoldRepetition()) {
      room.status = 'finished';
      room.winner = 'draw';
      room.endReason = 'threefold';
    } else if (room.chess.isInsufficientMaterial()) {
      room.status = 'finished';
      room.winner = 'draw';
      room.endReason = 'insufficient';
    } else if (room.chess.isDraw()) {
      room.status = 'finished';
      room.winner = 'draw';
      room.endReason = 'fifty_moves';
    }

    broadcastRoom(room, room.status === 'finished' ? 'ended' : 'moved');
    return {room, move: record};
  } catch {
    return {error: 'Lance inválido segundo as regras do xadrez.'};
  }
}

function handleResign(code: string, playerId: string): ServerRoom | {error: string} {
  const room = rooms.get(code.trim().toUpperCase());
  if (!room) return {error: 'Sala não encontrada.'};
  if (room.status !== 'playing') return {error: 'Partida já finalizada.'};

  const color = getAssignedColor(room, playerId);
  if (color !== 'w' && color !== 'b') {
    return {error: 'Jogador não pertence à partida.'};
  }

  room.status = 'finished';
  room.winner = color === 'w' ? 'b' : 'w';
  room.endReason = 'resign';
  room.drawOfferedBy = null;
  broadcastRoom(room, 'ended');
  return room;
}

function handleDrawOffer(code: string, playerId: string): ServerRoom | {error: string} {
  const room = rooms.get(code.trim().toUpperCase());
  if (!room) return {error: 'Sala não encontrada.'};
  if (room.status !== 'playing') return {error: 'Partida não está em andamento.'};

  const color = getAssignedColor(room, playerId);
  if (color !== 'w' && color !== 'b') {
    return {error: 'Jogador não pertence à partida.'};
  }

  room.drawOfferedBy = color;
  broadcastRoom(room, 'sync');
  return room;
}

function handleDrawRespond(
  code: string,
  playerId: string,
  accept: boolean,
): ServerRoom | {error: string} {
  const room = rooms.get(code.trim().toUpperCase());
  if (!room) return {error: 'Sala não encontrada.'};
  if (!room.drawOfferedBy) return {error: 'Nenhuma proposta de empate pendente.'};

  const color = getAssignedColor(room, playerId);
  if (color !== 'w' && color !== 'b') {
    return {error: 'Jogador não pertence à partida.'};
  }
  if (color === room.drawOfferedBy) {
    return {error: 'Aguardando resposta do oponente.'};
  }

  room.drawOfferedBy = null;
  if (accept) {
    room.status = 'finished';
    room.winner = 'draw';
    room.endReason = 'agreement';
    broadcastRoom(room, 'ended');
  } else {
    broadcastRoom(room, 'sync');
  }
  return room;
}

function handleRematch(code: string, playerId: string): ServerRoom | {error: string} {
  const room = rooms.get(code.trim().toUpperCase());
  if (!room) return {error: 'Sala não encontrada.'};

  const color = getAssignedColor(room, playerId);
  if (color !== 'w' && color !== 'b') {
    return {error: 'Jogador não pertence à partida.'};
  }

  room.rematchVotes[color] = true;

  if (room.rematchVotes.w && room.rematchVotes.b) {
    // Swap sides & custom loadouts for fair rematch
    const prevWhite = room.white;
    const prevWhiteLoadout = room.whiteLoadout;
    room.white = room.black;
    room.black = prevWhite;
    room.whiteLoadout = room.blackLoadout;
    room.blackLoadout = prevWhiteLoadout;
    room.chess = new Chess();
    room.status = 'playing';
    room.winner = null;
    room.endReason = null;
    room.moveHistory = [];
    room.drawOfferedBy = null;
    room.rematchVotes = {w: false, b: false};
    broadcastRoom(room, 'rematch');
  } else {
    broadcastRoom(room, 'sync');
  }
  return room;
}

// Cleanup inactive rooms older than 2 hours
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    if (room.updatedAt < cutoff && room.clients.size === 0) {
      rooms.delete(code);
    }
  }
}, 5 * 60 * 1000);

// --- REST + SSE Endpoints (always works in both dev SSR & production) ---

app.post('/api/rooms/create', (req: Request, res: Response) => {
  const {playerId, playerName, preferredColor, loadout} = req.body ?? {};
  if (!playerId) {
    res.status(400).json({error: 'playerId obrigatório'});
    return;
  }
  const {room, assignedColor} = createRoomInstance(
    String(playerId),
    String(playerName ?? 'Jogador 1'),
    preferredColor ?? 'random',
    false,
    loadout,
  );
  res.json({room: toSnapshot(room), assignedColor});
});

app.post('/api/rooms/matchmake', (req: Request, res: Response) => {
  const {playerId, playerName, loadout} = req.body ?? {};
  if (!playerId) {
    res.status(400).json({error: 'playerId obrigatório'});
    return;
  }
  const result = findOrCreateQuickMatch(
    String(playerId),
    String(playerName ?? 'Jogador'),
    loadout,
  );
  if (result.matched) {
    broadcastRoom(result.room, 'joined');
  }
  res.json({
    room: toSnapshot(result.room),
    assignedColor: result.assignedColor,
    matched: result.matched,
  });
});

app.post('/api/rooms/:code/join', (req: Request, res: Response) => {
  const {playerId, playerName, loadout} = req.body ?? {};
  const code = String(req.params['code'] ?? '');
  if (!playerId) {
    res.status(400).json({error: 'playerId obrigatório'});
    return;
  }
  const result = joinRoomInstance(
    code,
    String(playerId),
    String(playerName ?? 'Desafiante'),
    loadout,
  );
  if ('error' in result) {
    res.status(404).json({error: result.error});
    return;
  }
  broadcastRoom(result.room, 'joined');
  res.json({
    room: toSnapshot(result.room),
    assignedColor: result.assignedColor,
  });
});

app.post('/api/rooms/:code/loadout', (req: Request, res: Response) => {
  const code = String(req.params['code'] ?? '');
  const {playerId, loadout} = req.body ?? {};
  const result = handleSetLoadout(code, String(playerId ?? ''), loadout);
  if ('error' in result) {
    res.status(400).json({error: result.error});
    return;
  }
  res.json({room: toSnapshot(result)});
});

app.get('/api/rooms/:code/stream', (req: Request, res: Response) => {
  const code = String(req.params['code'] ?? '').trim().toUpperCase();
  const playerId = String(req.query['playerId'] ?? '');
  const room = rooms.get(code);
  if (!room) {
    res.status(404).json({error: 'Sala não encontrada.'});
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sink: ClientSink = {
    playerId,
    send: (msg: ServerWsMessage) => {
      res.write(`data: ${JSON.stringify(msg)}\n\n`);
    },
    close: () => {
      res.end();
    },
  };

  room.clients.add(sink);
  if (room.white?.id === playerId) room.white.connected = true;
  if (room.black?.id === playerId) room.black.connected = true;

  sink.send({
    type: 'room:state',
    room: toSnapshot(room),
    assignedColor: getAssignedColor(room, playerId),
    event: 'sync',
  });

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    room.clients.delete(sink);
    if (room.white?.id === playerId) {
      room.white.connected = false;
      broadcastRoom(room, 'sync');
    } else if (room.black?.id === playerId) {
      room.black.connected = false;
      broadcastRoom(room, 'sync');
    }
  });
});

app.post('/api/rooms/:code/move', (req: Request, res: Response) => {
  const code = String(req.params['code'] ?? '');
  const {playerId, from, to, promotion} = req.body ?? {};
  const result = applyRoomMove(
    code,
    String(playerId ?? ''),
    String(from ?? ''),
    String(to ?? ''),
    promotion,
  );
  if ('error' in result) {
    res.status(400).json({error: result.error});
    return;
  }
  res.json({room: toSnapshot(result.room), move: result.move});
});

app.post('/api/rooms/:code/resign', (req: Request, res: Response) => {
  const code = String(req.params['code'] ?? '');
  const {playerId} = req.body ?? {};
  const result = handleResign(code, String(playerId ?? ''));
  if ('error' in result) {
    res.status(400).json({error: result.error});
    return;
  }
  res.json({room: toSnapshot(result)});
});

app.post('/api/rooms/:code/draw-offer', (req: Request, res: Response) => {
  const code = String(req.params['code'] ?? '');
  const {playerId} = req.body ?? {};
  const result = handleDrawOffer(code, String(playerId ?? ''));
  if ('error' in result) {
    res.status(400).json({error: result.error});
    return;
  }
  res.json({room: toSnapshot(result)});
});

app.post('/api/rooms/:code/draw-respond', (req: Request, res: Response) => {
  const code = String(req.params['code'] ?? '');
  const {playerId, accept} = req.body ?? {};
  const result = handleDrawRespond(code, String(playerId ?? ''), Boolean(accept));
  if ('error' in result) {
    res.status(400).json({error: result.error});
    return;
  }
  res.json({room: toSnapshot(result)});
});

app.post('/api/rooms/:code/rematch', (req: Request, res: Response) => {
  const code = String(req.params['code'] ?? '');
  const {playerId} = req.body ?? {};
  const result = handleRematch(code, String(playerId ?? ''));
  if ('error' in result) {
    res.status(400).json({error: result.error});
    return;
  }
  res.json({room: toSnapshot(result)});
});

// --- Native WebSocket Server (/api/ws) ---
const wss = new WebSocketServer({noServer: true});

wss.on('connection', (ws: WebSocket) => {
  let boundRoom: ServerRoom | null = null;
  let boundSink: ClientSink | null = null;

  const sendToSocket = (msg: ServerWsMessage) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  };

  const detachSink = () => {
    if (boundRoom && boundSink) {
      boundRoom.clients.delete(boundSink);
      const pid = boundSink.playerId;
      if (boundRoom.white?.id === pid) {
        boundRoom.white.connected = false;
        broadcastRoom(boundRoom, 'sync');
      } else if (boundRoom.black?.id === pid) {
        boundRoom.black.connected = false;
        broadcastRoom(boundRoom, 'sync');
      }
    }
    boundRoom = null;
    boundSink = null;
  };

  const attachSink = (room: ServerRoom, playerId: string) => {
    if (boundRoom && boundRoom.code !== room.code) {
      detachSink();
    }
    if (!boundSink || boundSink.playerId !== playerId) {
      if (boundRoom && boundSink) {
        boundRoom.clients.delete(boundSink);
      }
      boundSink = {
        playerId,
        send: sendToSocket,
        close: () => ws.close(),
      };
    }
    boundRoom = room;
    room.clients.add(boundSink);
  };

  ws.on('message', (raw) => {
    let msg: ClientWsMessage;
    try {
      msg = JSON.parse(raw.toString()) as ClientWsMessage;
    } catch {
      sendToSocket({type: 'room:error', message: 'Mensagem inválida.'});
      return;
    }

    switch (msg.type) {
      case 'room:create': {
        const {room, assignedColor} = createRoomInstance(
          msg.playerId,
          msg.playerName,
          msg.preferredColor ?? 'random',
          false,
          msg.loadout,
        );
        attachSink(room, msg.playerId);
        sendToSocket({
          type: 'room:state',
          room: toSnapshot(room),
          assignedColor,
          event: 'created',
        });
        break;
      }
      case 'room:matchmake': {
        const result = findOrCreateQuickMatch(
          msg.playerId,
          msg.playerName,
          msg.loadout,
        );
        attachSink(result.room, msg.playerId);
        if (result.matched) {
          broadcastRoom(result.room, 'joined');
        } else {
          sendToSocket({
            type: 'matchmake:waiting',
            code: result.room.code,
            room: toSnapshot(result.room),
            assignedColor: result.assignedColor,
          });
        }
        break;
      }
      case 'room:join': {
        const result = joinRoomInstance(
          msg.code,
          msg.playerId,
          msg.playerName,
          msg.loadout,
        );
        if ('error' in result) {
          sendToSocket({type: 'room:error', message: result.error});
          return;
        }
        attachSink(result.room, msg.playerId);
        broadcastRoom(result.room, 'joined');
        break;
      }
      case 'room:set_loadout': {
        const result = handleSetLoadout(msg.code, msg.playerId, msg.loadout);
        if ('error' in result) {
          sendToSocket({type: 'room:error', message: result.error});
        }
        break;
      }
      case 'room:move': {
        const result = applyRoomMove(
          msg.code,
          msg.playerId,
          msg.from,
          msg.to,
          msg.promotion,
        );
        if ('error' in result) {
          sendToSocket({type: 'room:error', message: result.error});
        }
        break;
      }
      case 'room:resign': {
        const result = handleResign(msg.code, msg.playerId);
        if ('error' in result) {
          sendToSocket({type: 'room:error', message: result.error});
        }
        break;
      }
      case 'room:draw_offer': {
        const result = handleDrawOffer(msg.code, msg.playerId);
        if ('error' in result) {
          sendToSocket({type: 'room:error', message: result.error});
        }
        break;
      }
      case 'room:draw_respond': {
        const result = handleDrawRespond(msg.code, msg.playerId, msg.accept);
        if ('error' in result) {
          sendToSocket({type: 'room:error', message: result.error});
        }
        break;
      }
      case 'room:rematch': {
        const result = handleRematch(msg.code, msg.playerId);
        if ('error' in result) {
          sendToSocket({type: 'room:error', message: result.error});
        }
        break;
      }
      case 'room:leave': {
        detachSink();
        break;
      }
    }
  });

  ws.on('close', () => {
    detachSink();
  });
});

// Handle upgrade if Express receives it
app.use('/api/ws', (req, res, next) => {
  if (req.headers.upgrade?.toLowerCase() === 'websocket') {
    wss.handleUpgrade(req, req.socket, Buffer.alloc(0), (ws) => {
      wss.emit('connection', ws, req);
    });
    return;
  }
  next();
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  const server = createServer(app);
  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(
      request.url ?? '/',
      `http://${request.headers.host ?? 'localhost'}`,
    ).pathname;
    if (pathname === '/api/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });
  server.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
