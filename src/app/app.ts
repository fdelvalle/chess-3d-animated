import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {Chess, type Move} from 'chess.js';
import type {
  AiDifficulty,
  ArenaTheme,
  CameraPreset,
  GameEndReason,
  GameMode,
  MoveRecord,
  PieceColor,
  PieceSymbol,
  RoomSnapshot,
  TeamLoadout,
} from '../shared/chess-types';
import {MOVE_STYLE_LABELS} from '../shared/factions';
import {CharacterStudio} from './components/character-studio';
import type {ChessArena3D} from './engine/chess-arena';
import {chooseAiMove} from './services/chess-ai';
import {MultiplayerClient} from './services/multiplayer-client';
import {ThemeRegistry} from './services/theme-registry';

const PIECE_NAMES_PT: Record<PieceSymbol, string> = {
  p: 'Peão',
  n: 'Cavalo',
  b: 'Bispo',
  r: 'Torre',
  q: 'Dama',
  k: 'Rei',
};

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

@Component({
  selector: 'app-root',
  imports: [MatIconModule, ReactiveFormsModule, CharacterStudio],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onWindowKeydown($event)',
  },
})
export class App implements OnDestroy {
  readonly mp = inject(MultiplayerClient);
  readonly registry = inject(ThemeRegistry);
  private readonly viewportRef = viewChild<ElementRef<HTMLElement>>('arenaViewport');

  private arena: ChessArena3D | null = null;
  private chess = new Chess();
  private aiTimer: number | null = null;
  private lastAnimatedMoveKey = '';
  private lastLoadoutSig = '';

  // Core UI & Match Signals
  readonly gameMode = signal<GameMode>('ai');
  readonly aiDifficulty = signal<AiDifficulty>('tatico');
  readonly arenaTheme = signal<ArenaTheme>('obsidian_gold');
  readonly cameraPreset = signal<CameraPreset>('default');
  readonly battleCamera = signal(true);
  readonly muted = signal(false);
  readonly dockCollapsed = signal(false);
  readonly showHistory = signal(false);
  readonly showLobby = signal(false);
  readonly showStudio = signal(false);
  readonly webglFailed = signal(false);
  readonly isAnimating = signal(false);
  readonly aiThinking = signal(false);
  readonly copiedInvite = signal(false);

  // Chess state signals
  readonly turn = signal<PieceColor>('w');
  readonly inCheck = signal(false);
  readonly checkSquare = signal<string | null>(null);
  readonly selectedSquare = signal<string | null>(null);
  readonly legalTargets = signal<Set<string>>(new Set());
  readonly captureTargets = signal<Set<string>>(new Set());
  readonly moveHistory = signal<MoveRecord[]>([]);
  readonly gameOver = signal<{
    winner: PieceColor | 'draw';
    reason: GameEndReason;
  } | null>(null);
  readonly pendingPromotion = signal<{from: string; to: string} | null>(null);
  readonly combatBanner = signal<string | null>(null);

  // Reactive Form for Multiplayer Lobby
  readonly lobbyForm = new FormGroup({
    playerName: new FormControl('Comandante', {
      nonNullable: true,
      validators: [Validators.maxLength(24)],
    }),
    roomCode: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(8)],
    }),
    preferredColor: new FormControl<PieceColor | 'random'>('random', {
      nonNullable: true,
    }),
  });

  readonly movePairs = computed(() => {
    const list = this.moveHistory();
    const pairs: {num: number; white?: MoveRecord; black?: MoveRecord}[] = [];
    for (let i = 0; i < list.length; i += 2) {
      pairs.push({
        num: Math.floor(i / 2) + 1,
        white: list[i],
        black: list[i + 1],
      });
    }
    return pairs;
  });

  readonly capturedSummary = computed(() => {
    const byWhite: PieceSymbol[] = [];
    const byBlack: PieceSymbol[] = [];
    let whiteScore = 0;
    let blackScore = 0;

    for (const m of this.moveHistory()) {
      if (!m.captured) continue;
      if (m.color === 'w') {
        byWhite.push(m.captured);
        whiteScore += PIECE_VALUES[m.captured];
      } else {
        byBlack.push(m.captured);
        blackScore += PIECE_VALUES[m.captured];
      }
    }

    return {
      byWhite,
      byBlack,
      advantage: whiteScore - blackScore,
    };
  });

  readonly statusText = computed(() => {
    const over = this.gameOver();
    if (over) {
      if (over.winner === 'draw') {
        return 'Partida empatada';
      }
      return over.winner === 'w' ? 'Vitória das Brancas' : 'Vitória das Pretas';
    }

    if (this.gameMode() === 'online') {
      const room = this.mp.room();
      if (!room) return 'Modo Online';
      if (room.status === 'waiting') return `Sala ${room.code} · Aguardando oponente`;
      const myColor = this.mp.assignedColor();
      const myTurn = myColor === room.turn;
      if (myColor === 'spectator') {
        return room.turn === 'w' ? 'Brancas jogam' : 'Pretas jogam';
      }
      return myTurn ? 'Seu turno' : 'Turno do oponente';
    }

    if (this.aiThinking()) return 'IA planejando lance';
    return this.turn() === 'w' ? 'Brancas jogam' : 'Pretas jogam';
  });

  readonly turnNumber = computed(() => Math.floor(this.moveHistory().length / 2) + 1);

  readonly incomingDrawOffer = computed(() => {
    const room = this.mp.room();
    const myColor = this.mp.assignedColor();
    if (
      this.gameMode() !== 'online' ||
      !room ||
      room.status !== 'playing' ||
      !room.drawOfferedBy ||
      (myColor !== 'w' && myColor !== 'b')
    ) {
      return false;
    }
    return room.drawOfferedBy !== myColor;
  });

  readonly inviteUrl = computed(() => {
    const code = this.mp.room()?.code;
    if (!code || typeof window === 'undefined') return '';
    return `${window.location.origin}/?room=${code}`;
  });

  readonly activeWhiteLoadout = computed<TeamLoadout>(() => {
    if (this.gameMode() === 'online') {
      const remote = this.mp.room()?.whiteLoadout;
      if (remote) return remote;
    }
    return this.registry.whiteLoadout();
  });

  readonly activeBlackLoadout = computed<TeamLoadout>(() => {
    if (this.gameMode() === 'online') {
      const remote = this.mp.room()?.blackLoadout;
      if (remote) return remote;
    }
    return this.registry.blackLoadout();
  });

  readonly lockedStudioSide = computed<PieceColor | null>(() => {
    if (this.gameMode() !== 'online') return null;
    const myColor = this.mp.assignedColor();
    return myColor === 'w' || myColor === 'b' ? myColor : null;
  });

  readonly selectedPieceInfo = computed(() => {
    const sq = this.selectedSquare();
    this.moveHistory();
    if (!sq) return null;
    const piece = this.chess.get(sq as never);
    if (!piece) return null;
    const loadout = piece.color === 'w' ? this.activeWhiteLoadout() : this.activeBlackLoadout();
    const character = loadout.pieces[piece.type as PieceSymbol];
    return {
      character,
      roleLabel: PIECE_NAMES_PT[piece.type as PieceSymbol],
      moveLabel: MOVE_STYLE_LABELS[character.moveStyle],
    };
  });

  constructor() {
    this.mp.onRoomState = (msg) => {
      this.handleRemoteRoomState(msg);
    };

    afterNextRender(() => {
      const el = this.viewportRef()?.nativeElement;
      if (!el) return;

      void import('./engine/chess-arena')
        .then(({ChessArena3D}) => {
          this.arena = new ChessArena3D(el);
          this.arena.onSquareClick = (sq) => this.handleSquareClick(sq);
          this.arena.onWebglContextLost = () => this.webglFailed.set(true);
          this.arena.setTheme(this.arenaTheme());
          this.arena.setBattleCameraEnabled(this.battleCamera());
          this.arena.audio.setMuted(this.muted());
          this.applyActiveLoadoutsToArena(true);
          this.pushHighlights();

          const params = new URLSearchParams(window.location.search);
          const invitedRoom = params.get('room');
          if (invitedRoom) {
            this.lobbyForm.patchValue({roomCode: invitedRoom.toUpperCase()});
            this.showLobby.set(true);
          }
        })
        .catch(() => {
          this.webglFailed.set(true);
        });
    });
  }

  onWindowKeydown(event: KeyboardEvent) {
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement
    ) {
      return;
    }
    if (event.key === 'h' || event.key === 'H') {
      this.dockCollapsed.update((v) => !v);
    } else if (event.key === 'Escape') {
      this.clearSelection();
      this.pendingPromotion.set(null);
      this.showStudio.set(false);
    }
  }

  setGameMode(mode: GameMode) {
    if (mode === 'online') {
      this.showLobby.set(true);
      return;
    }
    if (this.gameMode() === 'online') {
      this.mp.leaveRoom();
    }
    this.gameMode.set(mode);
    this.resetLocalGame();
  }

  setDifficulty(diff: AiDifficulty) {
    this.aiDifficulty.set(diff);
  }

  setTheme(theme: ArenaTheme) {
    this.arenaTheme.set(theme);
    this.arena?.setTheme(theme);
  }

  setCameraPreset(preset: CameraPreset) {
    this.cameraPreset.set(preset);
    this.arena?.setCameraPreset(preset);
  }

  toggleBattleCamera() {
    const next = !this.battleCamera();
    this.battleCamera.set(next);
    this.arena?.setBattleCameraEnabled(next);
  }

  toggleMute() {
    const next = !this.muted();
    this.muted.set(next);
    this.arena?.audio.setMuted(next);
  }

  toggleDock() {
    this.dockCollapsed.update((v) => !v);
  }

  toggleHistory() {
    this.showHistory.update((v) => !v);
  }

  openLobby() {
    this.showStudio.set(false);
    this.showLobby.set(true);
  }

  closeLobby() {
    this.showLobby.set(false);
  }

  openStudio() {
    this.showLobby.set(false);
    this.showStudio.set(true);
  }

  closeStudio() {
    this.showStudio.set(false);
  }

  onStudioLoadoutChanged(changedSide: PieceColor | 'both') {
    if (this.gameMode() === 'online') {
      const myColor = this.mp.assignedColor();
      if (
        (myColor === 'w' || myColor === 'b') &&
        (changedSide === 'both' || changedSide === myColor)
      ) {
        const nextLoadout = this.registry.getLoadout(myColor);
        const white = myColor === 'w' ? nextLoadout : this.activeWhiteLoadout();
        const black = myColor === 'b' ? nextLoadout : this.activeBlackLoadout();
        this.pushLoadoutsToArena(white, black, true);
        void this.mp.sendLoadout(nextLoadout);
        return;
      }
    }
    this.applyActiveLoadoutsToArena(true);
  }

  private applyActiveLoadoutsToArena(force = false) {
    this.pushLoadoutsToArena(this.activeWhiteLoadout(), this.activeBlackLoadout(), force);
  }

  private pushLoadoutsToArena(white: TeamLoadout, black: TeamLoadout, force = false) {
    if (!this.arena) return;
    const sig = JSON.stringify([white, black]);
    if (!force && sig === this.lastLoadoutSig) return;
    this.lastLoadoutSig = sig;
    this.arena.setTeamLoadouts(white, black, this.chess.board());
  }

  resetLocalGame() {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    this.aiThinking.set(false);
    this.isAnimating.set(false);
    this.chess = new Chess();
    this.lastAnimatedMoveKey = '';
    this.moveHistory.set([]);
    this.gameOver.set(null);
    this.pendingPromotion.set(null);
    this.combatBanner.set(null);
    this.clearSelection();
    this.syncSignalsFromChess();
    this.applyActiveLoadoutsToArena(true);
    this.pushHighlights();
    this.setCameraPreset('white');
  }

  undoLastMove() {
    if (this.gameMode() === 'online' || this.isAnimating() || this.aiThinking()) {
      return;
    }
    const steps = this.gameMode() === 'ai' && this.moveHistory().length >= 2 ? 2 : 1;
    let undone = false;
    for (let i = 0; i < steps; i++) {
      if (this.chess.undo()) {
        undone = true;
      }
    }
    if (!undone) return;

    this.moveHistory.update((h) => h.slice(0, Math.max(0, h.length - steps)));
    this.gameOver.set(null);
    this.combatBanner.set(null);
    this.clearSelection();
    this.syncSignalsFromChess();
    this.arena?.syncBoardFromFen(this.chess.board());
    this.pushHighlights();
  }

  // --- Multiplayer Actions ---

  async onCreateRoom() {
    const {playerName, preferredColor} = this.lobbyForm.getRawValue();
    const loadout = this.registry.getLoadout(preferredColor === 'b' ? 'b' : 'w');
    this.gameMode.set('online');
    await this.mp.createRoom(playerName || 'Comandante', preferredColor, loadout);
  }

  async onQuickMatch() {
    const {playerName} = this.lobbyForm.getRawValue();
    this.gameMode.set('online');
    await this.mp.quickMatch(playerName || 'Comandante', this.registry.getLoadout('w'));
  }

  async onJoinRoom() {
    const {playerName, roomCode} = this.lobbyForm.getRawValue();
    this.gameMode.set('online');
    await this.mp.joinRoom(roomCode, playerName || 'Desafiante', this.registry.getLoadout('b'));
  }

  copyInviteLink() {
    const url = this.inviteUrl();
    if (!url || typeof navigator === 'undefined') return;
    void navigator.clipboard.writeText(url);
    this.copiedInvite.set(true);
    window.setTimeout(() => this.copiedInvite.set(false), 2000);
  }

  leaveOnlineMatch() {
    this.mp.leaveRoom();
    this.gameMode.set('ai');
    this.resetLocalGame();
  }

  private handleRemoteRoomState(msg: {
    room: RoomSnapshot;
    assignedColor: PieceColor | 'spectator' | null;
    event?: string;
  }) {
    const {room, assignedColor, event} = msg;

    if (room.status === 'playing' && this.showLobby()) {
      this.showLobby.set(false);
    }

    if (
      event === 'created' ||
      event === 'joined' ||
      event === 'rematch' ||
      event === 'sync' ||
      event === 'loadout'
    ) {
      const boardChanged = event === 'rematch' || this.chess.fen() !== room.fen;
      if (boardChanged) {
        this.chess = new Chess(room.fen);
        this.moveHistory.set(room.moveHistory);
        this.clearSelection();
        this.syncSignalsFromChess();
      }
      const white = room.whiteLoadout ?? this.registry.whiteLoadout();
      const black = room.blackLoadout ?? this.registry.blackLoadout();
      const prevSig = this.lastLoadoutSig;
      this.pushLoadoutsToArena(white, black, event === 'rematch' || event === 'loadout');
      if (boardChanged && prevSig === this.lastLoadoutSig) {
        this.arena?.syncBoardFromFen(this.chess.board());
      }
      this.pushHighlights();
      if (event === 'created' || event === 'joined' || event === 'rematch') {
        this.setCameraPreset(assignedColor === 'b' ? 'black' : 'white');
      }
    }

    if (room.lastMove && (event === 'moved' || event === 'ended')) {
      const moveKey = `${room.code}_${room.moveHistory.length}_${room.lastMove.san}`;
      if (moveKey !== this.lastAnimatedMoveKey) {
        this.lastAnimatedMoveKey = moveKey;
        this.chess = new Chess(room.fen);
        this.moveHistory.set(room.moveHistory);
        this.clearSelection();
        this.syncSignalsFromChess();
        this.runMoveVisuals(room.lastMove);
      }
    }

    if (room.status === 'finished' && room.winner) {
      this.gameOver.set({winner: room.winner, reason: room.endReason});
      if (event === 'ended') {
        const myColor = this.mp.assignedColor();
        const isWin = room.winner === myColor;
        this.arena?.audio.playGameEnd(isWin);
        this.arena?.triggerGameEndCelebration(room.winner);
      }
    } else {
      this.gameOver.set(null);
    }
  }

  // --- Board Interaction ---

  private handleSquareClick(square: string) {
    if (this.isAnimating() || this.aiThinking() || this.gameOver()) return;

    if (this.gameMode() === 'online') {
      const room = this.mp.room();
      const myColor = this.mp.assignedColor();
      if (!room || room.status !== 'playing' || myColor !== room.turn) {
        return;
      }
    }

    const currentTurn = this.chess.turn() as PieceColor;
    const selected = this.selectedSquare();

    // Check if clicked square is a legal destination
    if (selected && (this.legalTargets().has(square) || this.captureTargets().has(square))) {
      const movingPiece = this.chess.get(selected as never);
      const targetRank = square[1];
      if (
        movingPiece?.type === 'p' &&
        ((movingPiece.color === 'w' && targetRank === '8') ||
          (movingPiece.color === 'b' && targetRank === '1'))
      ) {
        this.pendingPromotion.set({from: selected, to: square});
        return;
      }
      this.commitMove(selected, square);
      return;
    }

    // Select own piece
    const pieceAtSq = this.chess.get(square as never);
    if (pieceAtSq && pieceAtSq.color === currentTurn) {
      if (selected === square) {
        this.clearSelection();
        this.pushHighlights();
        return;
      }
      this.selectSquare(square);
      return;
    }

    this.clearSelection();
    this.pushHighlights();
  }

  confirmPromotion(piece: PieceSymbol) {
    const pending = this.pendingPromotion();
    if (!pending) return;
    this.pendingPromotion.set(null);
    this.commitMove(pending.from, pending.to, piece);
  }

  cancelPromotion() {
    this.pendingPromotion.set(null);
  }

  private selectSquare(square: string) {
    const moves = this.chess.moves({square: square as never, verbose: true});
    const legal = new Set<string>();
    const captures = new Set<string>();

    for (const m of moves) {
      if (m.captured || m.flags.includes('e')) {
        captures.add(m.to);
      } else {
        legal.add(m.to);
      }
    }

    this.selectedSquare.set(square);
    this.legalTargets.set(legal);
    this.captureTargets.set(captures);
    this.arena?.audio.playSelect();
    this.pushHighlights();
  }

  private clearSelection() {
    this.selectedSquare.set(null);
    this.legalTargets.set(new Set());
    this.captureTargets.set(new Set());
  }

  private commitMove(from: string, to: string, promotion?: PieceSymbol) {
    if (this.gameMode() === 'online') {
      this.clearSelection();
      this.pushHighlights();
      void this.mp.sendMove(from, to, promotion);
      return;
    }

    let result: Move;
    try {
      result = this.chess.move({from, to, promotion: promotion ?? 'q'});
    } catch {
      return;
    }

    const record: MoveRecord = {
      moveNumber: Math.ceil(this.chess.moveNumber()),
      from: result.from,
      to: result.to,
      san: result.san,
      piece: result.piece as PieceSymbol,
      color: result.color as PieceColor,
      captured: result.captured as PieceSymbol | undefined,
      promotion: result.promotion as PieceSymbol | undefined,
      flags: result.flags,
      fenAfter: this.chess.fen(),
    };

    this.moveHistory.update((h) => [...h, record]);
    this.clearSelection();
    this.syncSignalsFromChess();

    this.runMoveVisuals(record, () => {
      this.evaluateLocalGameOver();

      if (!this.gameOver() && this.gameMode() === 'ai' && this.chess.turn() === 'b') {
        this.scheduleAiResponse();
      } else if (!this.gameOver() && this.gameMode() === 'local') {
        this.setCameraPreset(this.chess.turn() === 'w' ? 'white' : 'black');
      }
    });
  }

  private runMoveVisuals(move: MoveRecord, onDone?: () => void) {
    this.isAnimating.set(true);
    if (move.captured) {
      const atkLoadout = move.color === 'w' ? this.activeWhiteLoadout() : this.activeBlackLoadout();
      const defLoadout = move.color === 'w' ? this.activeBlackLoadout() : this.activeWhiteLoadout();
      const atkChar = atkLoadout.pieces[move.piece];
      const defChar = defLoadout.pieces[move.captured];
      this.combatBanner.set(
        `${atkChar.name} usou ${atkChar.attackName} contra ${defChar.name} em ${move.to.toUpperCase()}`,
      );
    } else {
      this.combatBanner.set(null);
    }

    if (this.inCheck()) {
      this.arena?.audio.playCheck();
    }

    this.pushHighlights();

    if (!this.arena) {
      this.isAnimating.set(false);
      onDone?.();
      return;
    }

    this.arena.animateMove(move, this.chess.board(), () => {
      this.isAnimating.set(false);
      this.pushHighlights();
      onDone?.();
    });
  }

  private scheduleAiResponse() {
    this.aiThinking.set(true);
    this.aiTimer = window.setTimeout(() => {
      this.aiTimer = null;
      const aiMove = chooseAiMove(this.chess.fen(), this.aiDifficulty());
      this.aiThinking.set(false);
      if (!aiMove) return;
      this.commitMove(
        aiMove.from,
        aiMove.to,
        (aiMove.promotion as PieceSymbol | undefined) ?? undefined,
      );
    }, 420);
  }

  private evaluateLocalGameOver() {
    if (this.chess.isCheckmate()) {
      const winner: PieceColor = this.chess.turn() === 'w' ? 'b' : 'w';
      this.gameOver.set({winner, reason: 'checkmate'});
      this.arena?.audio.playGameEnd(winner === 'w');
      this.arena?.triggerGameEndCelebration(winner);
    } else if (this.chess.isStalemate()) {
      this.gameOver.set({winner: 'draw', reason: 'stalemate'});
      this.arena?.audio.playGameEnd(false);
    } else if (this.chess.isThreefoldRepetition()) {
      this.gameOver.set({winner: 'draw', reason: 'threefold'});
    } else if (this.chess.isInsufficientMaterial()) {
      this.gameOver.set({winner: 'draw', reason: 'insufficient'});
    } else if (this.chess.isDraw()) {
      this.gameOver.set({winner: 'draw', reason: 'fifty_moves'});
    }
  }

  private syncSignalsFromChess() {
    const t = this.chess.turn() as PieceColor;
    const check = this.chess.inCheck();
    this.turn.set(t);
    this.inCheck.set(check);
    this.checkSquare.set(check ? this.findKingSquare(t) : null);
  }

  private findKingSquare(color: PieceColor): string | null {
    const board = this.chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r]?.[c];
        if (cell && cell.type === 'k' && cell.color === color) {
          return `${FILES[c]}${8 - r}`;
        }
      }
    }
    return null;
  }

  private pushHighlights() {
    if (!this.arena) return;
    const hist = this.moveHistory();
    const last = hist.length > 0 ? hist[hist.length - 1]! : null;
    this.arena.updateHighlights({
      selectedSquare: this.selectedSquare(),
      legalTargets: this.legalTargets(),
      captureTargets: this.captureTargets(),
      lastMoveFrom: last?.from ?? null,
      lastMoveTo: last?.to ?? null,
      checkSquare: this.checkSquare(),
    });
  }

  endReasonLabel(reason: GameEndReason): string {
    switch (reason) {
      case 'checkmate':
        return 'Xeque-mate';
      case 'stalemate':
        return 'Afogamento';
      case 'threefold':
        return 'Repetição tripla';
      case 'insufficient':
        return 'Material insuficiente';
      case 'fifty_moves':
        return 'Regra dos 50 lances';
      case 'resign':
        return 'Desistência';
      case 'agreement':
        return 'Empate acordado';
      default:
        return 'Fim de partida';
    }
  }

  pieceUnicode(type: PieceSymbol, color: PieceColor): string {
    const white: Record<PieceSymbol, string> = {
      k: '♔',
      q: '♕',
      r: '♖',
      b: '♗',
      n: '♘',
      p: '♙',
    };
    const black: Record<PieceSymbol, string> = {
      k: '♚',
      q: '♛',
      r: '♜',
      b: '♝',
      n: '♞',
      p: '♟',
    };
    return color === 'w' ? white[type] : black[type];
  }

  promotionCharacterName(sym: PieceSymbol): string {
    const loadout = this.turn() === 'w' ? this.activeWhiteLoadout() : this.activeBlackLoadout();
    return loadout.pieces[sym].name;
  }

  ngOnDestroy() {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
    }
    this.mp.leaveRoom();
    this.arena?.dispose();
    this.arena = null;
  }
}
