import {Injectable, signal} from '@angular/core';
import type {
  ClientWsMessage,
  PieceColor,
  PieceSymbol,
  RoomSnapshot,
  ServerWsMessage,
  TeamLoadout,
} from '../../shared/chess-types';

type TransportMode = 'none' | 'ws' | 'sse';

@Injectable({providedIn: 'root'})
export class MultiplayerClient {
  readonly connected = signal(false);
  readonly transport = signal<TransportMode>('none');
  readonly room = signal<RoomSnapshot | null>(null);
  readonly assignedColor = signal<PieceColor | 'spectator' | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);
  readonly matchmakingWaiting = signal(false);

  private ws: WebSocket | null = null;
  private eventSource: EventSource | null = null;
  private playerId = '';
  private currentRoomCode: string | null = null;

  onRoomState: ((msg: Extract<ServerWsMessage, {type: 'room:state'}>) => void) | null =
    null;

  getPlayerId(): string {
    if (this.playerId) return this.playerId;
    if (typeof window !== 'undefined') {
      const existing = window.sessionStorage.getItem('aethelgard_pid');
      if (existing) {
        this.playerId = existing;
        return existing;
      }
      const generated = `p_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
      window.sessionStorage.setItem('aethelgard_pid', generated);
      this.playerId = generated;
      return generated;
    }
    return 'ssr_temp';
  }

  private async connectWebSocket(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return true;

    return new Promise((resolve) => {
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${proto}//${window.location.host}/api/ws`;
        const socket = new WebSocket(url);
        let settled = false;

        const timer = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            socket.close();
            resolve(false);
          }
        }, 1200);

        socket.onopen = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.ws = socket;
          this.transport.set('ws');
          this.connected.set(true);
          resolve(true);
        };

        socket.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as ServerWsMessage;
            this.handleServerMessage(msg);
          } catch {
            // ignore malformed
          }
        };

        socket.onerror = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(false);
          }
        };

        socket.onclose = () => {
          if (this.ws === socket) {
            this.ws = null;
            this.connected.set(false);
          }
        };
      } catch {
        resolve(false);
      }
    });
  }

  private openSseStream(code: string) {
    if (typeof window === 'undefined') return;
    this.closeSseStream();
    const pid = encodeURIComponent(this.getPlayerId());
    const url = `/api/rooms/${encodeURIComponent(code)}/stream?playerId=${pid}`;
    const es = new EventSource(url);
    this.eventSource = es;
    this.transport.set('sse');

    es.onopen = () => {
      this.connected.set(true);
    };

    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as ServerWsMessage;
        this.handleServerMessage(msg);
      } catch {
        // ignore
      }
    };

    es.onerror = () => {
      this.connected.set(false);
    };
  }

  private closeSseStream() {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  private handleServerMessage(msg: ServerWsMessage) {
    this.loading.set(false);
    if (msg.type === 'room:error') {
      this.error.set(msg.message);
      return;
    }
    this.error.set(null);

    if (msg.type === 'matchmake:waiting') {
      this.currentRoomCode = msg.code;
      this.room.set(msg.room);
      this.assignedColor.set(msg.assignedColor);
      this.matchmakingWaiting.set(true);
      this.onRoomState?.({
        type: 'room:state',
        room: msg.room,
        assignedColor: msg.assignedColor,
        event: 'created',
      });
      return;
    }

    if (msg.type === 'room:state') {
      this.currentRoomCode = msg.room.code;
      this.room.set(msg.room);
      this.assignedColor.set(msg.assignedColor);
      if (msg.room.status !== 'waiting') {
        this.matchmakingWaiting.set(false);
      }
      this.onRoomState?.(msg);
    }
  }

  private sendWs(msg: ClientWsMessage): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  async createRoom(
    playerName: string,
    preferredColor: PieceColor | 'random' = 'random',
    loadout?: TeamLoadout,
  ) {
    this.error.set(null);
    this.loading.set(true);
    this.matchmakingWaiting.set(false);
    const playerId = this.getPlayerId();

    const wsOk = await this.connectWebSocket();
    if (
      wsOk &&
      this.sendWs({type: 'room:create', playerId, playerName, preferredColor, loadout})
    ) {
      return;
    }

    try {
      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({playerId, playerName, preferredColor, loadout}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao criar sala.');
      this.openSseStream(data.room.code);
      this.handleServerMessage({
        type: 'room:state',
        room: data.room,
        assignedColor: data.assignedColor,
        event: 'created',
      });
    } catch (err) {
      this.loading.set(false);
      this.error.set(err instanceof Error ? err.message : 'Erro de conexão.');
    }
  }

  async quickMatch(playerName: string, loadout?: TeamLoadout) {
    this.error.set(null);
    this.loading.set(true);
    this.matchmakingWaiting.set(true);
    const playerId = this.getPlayerId();

    const wsOk = await this.connectWebSocket();
    if (wsOk && this.sendWs({type: 'room:matchmake', playerId, playerName, loadout})) {
      return;
    }

    try {
      const res = await fetch('/api/rooms/matchmake', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({playerId, playerName, loadout}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao buscar partida.');
      this.openSseStream(data.room.code);
      this.handleServerMessage({
        type: 'room:state',
        room: data.room,
        assignedColor: data.assignedColor,
        event: data.matched ? 'joined' : 'created',
      });
      this.matchmakingWaiting.set(!data.matched);
    } catch (err) {
      this.loading.set(false);
      this.matchmakingWaiting.set(false);
      this.error.set(err instanceof Error ? err.message : 'Erro de conexão.');
    }
  }

  async joinRoom(code: string, playerName: string, loadout?: TeamLoadout) {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      this.error.set('Informe o código da sala.');
      return;
    }
    this.error.set(null);
    this.loading.set(true);
    this.matchmakingWaiting.set(false);
    const playerId = this.getPlayerId();

    const wsOk = await this.connectWebSocket();
    if (
      wsOk &&
      this.sendWs({type: 'room:join', code: cleanCode, playerId, playerName, loadout})
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(cleanCode)}/join`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({playerId, playerName, loadout}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sala não encontrada.');
      this.openSseStream(data.room.code);
      this.handleServerMessage({
        type: 'room:state',
        room: data.room,
        assignedColor: data.assignedColor,
        event: 'joined',
      });
    } catch (err) {
      this.loading.set(false);
      this.error.set(err instanceof Error ? err.message : 'Erro ao entrar na sala.');
    }
  }

  async sendLoadout(loadout: TeamLoadout) {
    const code = this.currentRoomCode;
    if (!code) return;
    const playerId = this.getPlayerId();
    if (this.sendWs({type: 'room:set_loadout', code, playerId, loadout})) {
      return;
    }
    try {
      await fetch(`/api/rooms/${encodeURIComponent(code)}/loadout`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({playerId, loadout}),
      });
    } catch {
      // Non-fatal sync miss
    }
  }

  async sendMove(from: string, to: string, promotion?: PieceSymbol) {
    const code = this.currentRoomCode;
    if (!code) return;
    const playerId = this.getPlayerId();

    if (this.sendWs({type: 'room:move', code, playerId, from, to, promotion})) {
      return;
    }

    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/move`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({playerId, from, to, promotion}),
      });
      const data = await res.json();
      if (!res.ok) {
        this.error.set(data.error || 'Lance inválido.');
      }
    } catch {
      this.error.set('Falha ao enviar lance ao servidor.');
    }
  }

  async resign() {
    const code = this.currentRoomCode;
    if (!code) return;
    const playerId = this.getPlayerId();
    if (this.sendWs({type: 'room:resign', code, playerId})) return;
    await fetch(`/api/rooms/${encodeURIComponent(code)}/resign`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({playerId}),
    });
  }

  async offerDraw() {
    const code = this.currentRoomCode;
    if (!code) return;
    const playerId = this.getPlayerId();
    if (this.sendWs({type: 'room:draw_offer', code, playerId})) return;
    await fetch(`/api/rooms/${encodeURIComponent(code)}/draw-offer`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({playerId}),
    });
  }

  async respondDraw(accept: boolean) {
    const code = this.currentRoomCode;
    if (!code) return;
    const playerId = this.getPlayerId();
    if (this.sendWs({type: 'room:draw_respond', code, playerId, accept})) return;
    await fetch(`/api/rooms/${encodeURIComponent(code)}/draw-respond`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({playerId, accept}),
    });
  }

  async voteRematch() {
    const code = this.currentRoomCode;
    if (!code) return;
    const playerId = this.getPlayerId();
    if (this.sendWs({type: 'room:rematch', code, playerId})) return;
    await fetch(`/api/rooms/${encodeURIComponent(code)}/rematch`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({playerId}),
    });
  }

  leaveRoom() {
    const code = this.currentRoomCode;
    if (code) {
      this.sendWs({type: 'room:leave', code, playerId: this.getPlayerId()});
    }
    this.closeSseStream();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected.set(false);
    this.transport.set('none');
    this.currentRoomCode = null;
    this.room.set(null);
    this.assignedColor.set(null);
    this.matchmakingWaiting.set(false);
    this.error.set(null);
  }
}
