export type PieceColor = 'w' | 'b';
export type PieceSymbol = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type GameMode = 'ai' | 'local' | 'online';
export type AiDifficulty = 'iniciante' | 'tatico' | 'mestre';
export type ArenaTheme = 'obsidian_gold' | 'imperial_marble' | 'volcanic_bronze';
export type CameraPreset = 'default' | 'white' | 'black' | 'top' | 'cinematic';

export type FactionAlignment =
  | 'herois'
  | 'viloes'
  | 'fantasia'
  | 'animacao'
  | 'scifi'
  | 'realeza'
  | 'custom';

export type SilhouetteStyle =
  | 'armored'
  | 'caped'
  | 'titan'
  | 'winged_dragon'
  | 'mage_robed'
  | 'speedster'
  | 'saber_duelist'
  | 'princess_gown'
  | 'small_folk'
  | 'hound_ace'
  | 'brawler';

export type HeadgearStyle =
  | 'none'
  | 'crown'
  | 'tiara'
  | 'horns'
  | 'helmet_crest'
  | 'iron_mask'
  | 'cowl_ears'
  | 'wizard_hat'
  | 'hood'
  | 'white_cap'
  | 'red_cap'
  | 'aviator_goggles'
  | 'dark_visor'
  | 'dragon_crest'
  | 'spiky_hair'
  | 'bow';

export type WeaponStyle =
  | 'none'
  | 'sword'
  | 'lightsaber'
  | 'hammer'
  | 'shield_throw'
  | 'wand'
  | 'staff'
  | 'bow_energy'
  | 'web_gauntlet'
  | 'claw_blades'
  | 'trident'
  | 'dragon_breath'
  | 'plush_bunny'
  | 'fists'
  | 'scepter'
  | 'axe'
  | 'lasso'
  | 'repulsor'
  | 'gauntlet_gems'
  | 'batarang';

export type AccessoryStyle =
  | 'none'
  | 'cape'
  | 'wings'
  | 'scarf'
  | 'shoulder_pads'
  | 'back_shield'
  | 'aura_ring'
  | 'tail'
  | 'jetpack';

export type MoveStyle =
  | 'march'
  | 'fly'
  | 'leap'
  | 'teleport'
  | 'dash'
  | 'swing'
  | 'hover_glide'
  | 'hop';

export type AttackStyle =
  | 'energy_beam'
  | 'dragon_fire'
  | 'lightsaber_duel'
  | 'meteor_slam'
  | 'projectile_volley'
  | 'slash_combo'
  | 'arcane_nova'
  | 'sonic_whirl';

export interface CharacterPalette {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  skin: string;
}

export interface CharacterPieceDef {
  id: string;
  name: string;
  title: string;
  factionId: string;
  factionName: string;
  defaultRole: PieceSymbol;
  silhouette: SilhouetteStyle;
  headgear: HeadgearStyle;
  weapon: WeaponStyle;
  accessory: AccessoryStyle;
  colors: CharacterPalette;
  moveStyle: MoveStyle;
  attackStyle: AttackStyle;
  attackName: string;
  scale?: number;
}

export interface FactionDefinition {
  id: string;
  name: string;
  universe: string;
  alignment: FactionAlignment;
  description: string;
  badgeColor: string;
  accentColor: string;
  isCustom?: boolean;
  pieces: Record<PieceSymbol, CharacterPieceDef>;
}

export interface TeamLoadout {
  label: string;
  factionId: string | 'mixed';
  pieces: Record<PieceSymbol, CharacterPieceDef>;
}

export interface MoveRecord {
  moveNumber: number;
  from: string;
  to: string;
  san: string;
  piece: PieceSymbol;
  color: PieceColor;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  flags: string;
  fenAfter: string;
}

export interface PlayerSlot {
  id: string;
  name: string;
  connected: boolean;
}

export type RoomStatus = 'waiting' | 'playing' | 'finished';
export type GameEndReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold'
  | 'insufficient'
  | 'fifty_moves'
  | 'resign'
  | 'agreement'
  | null;

export interface RoomSnapshot {
  code: string;
  fen: string;
  turn: PieceColor;
  status: RoomStatus;
  winner: PieceColor | 'draw' | null;
  endReason: GameEndReason;
  lastMove: MoveRecord | null;
  moveHistory: MoveRecord[];
  white: PlayerSlot | null;
  black: PlayerSlot | null;
  whiteLoadout: TeamLoadout | null;
  blackLoadout: TeamLoadout | null;
  drawOfferedBy: PieceColor | null;
  rematchVotes: {w: boolean; b: boolean};
  inCheck: boolean;
  checkSquare: string | null;
}

export type ClientWsMessage =
  | {
      type: 'room:create';
      playerId: string;
      playerName: string;
      preferredColor?: PieceColor | 'random';
      loadout?: TeamLoadout;
    }
  | {
      type: 'room:join';
      code: string;
      playerId: string;
      playerName: string;
      loadout?: TeamLoadout;
    }
  | {
      type: 'room:matchmake';
      playerId: string;
      playerName: string;
      loadout?: TeamLoadout;
    }
  | {
      type: 'room:set_loadout';
      code: string;
      playerId: string;
      loadout: TeamLoadout;
    }
  | {
      type: 'room:move';
      code: string;
      playerId: string;
      from: string;
      to: string;
      promotion?: PieceSymbol;
    }
  | {
      type: 'room:resign';
      code: string;
      playerId: string;
    }
  | {
      type: 'room:draw_offer';
      code: string;
      playerId: string;
    }
  | {
      type: 'room:draw_respond';
      code: string;
      playerId: string;
      accept: boolean;
    }
  | {
      type: 'room:rematch';
      code: string;
      playerId: string;
    }
  | {
      type: 'room:leave';
      code: string;
      playerId: string;
    };

export type ServerWsMessage =
  | {
      type: 'room:state';
      room: RoomSnapshot;
      assignedColor: PieceColor | 'spectator' | null;
      event?: 'created' | 'joined' | 'moved' | 'ended' | 'rematch' | 'sync' | 'loadout';
    }
  | {
      type: 'room:error';
      message: string;
    }
  | {
      type: 'matchmake:waiting';
      code: string;
      room: RoomSnapshot;
      assignedColor: PieceColor;
    };
