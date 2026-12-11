import type {
  AccessoryStyle,
  AttackStyle,
  CharacterPalette,
  CharacterPieceDef,
  FactionAlignment,
  FactionDefinition,
  HeadgearStyle,
  MoveStyle,
  PieceSymbol,
  SilhouetteStyle,
  TeamLoadout,
  WeaponStyle,
} from '../chess-types';

/**
 * Parâmetros configuráveis de uma peça de personagem.
 * Qualquer propriedade opcional é herdada automaticamente:
 * 1) da peça específica
 * 2) dos padrões comuns da facção (defaultPiece / defaultPalette)
 * 3) dos padrões base da função no xadrez (ROLE_DEFAULT_PIECES)
 */
export interface CharacterPieceConfig {
  id?: string;
  name: string;
  title: string;
  attackName: string;
  silhouette?: SilhouetteStyle;
  headgear?: HeadgearStyle;
  weapon?: WeaponStyle;
  accessory?: AccessoryStyle;
  moveStyle?: MoveStyle;
  attackStyle?: AttackStyle;
  scale?: number;
  colors?: Partial<CharacterPalette>;
}

/**
 * Padrões compartilhados que uma facção pode definir para todas as suas peças.
 */
export type FactionPieceDefaults = Omit<CharacterPieceConfig, 'id' | 'name' | 'title' | 'attackName'>;

/**
 * Mapeamento legível das 6 funções oficiais do xadrez para cada pasta de tema.
 */
export interface FactionRosterConfig {
  king: CharacterPieceConfig | BaseCharacterPiece;
  queen: CharacterPieceConfig | BaseCharacterPiece;
  rook: CharacterPieceConfig | BaseCharacterPiece;
  bishop: CharacterPieceConfig | BaseCharacterPiece;
  knight: CharacterPieceConfig | BaseCharacterPiece;
  pawn: CharacterPieceConfig | BaseCharacterPiece;
}

export interface PieceResolutionContext {
  factionId: string;
  factionName: string;
  role: PieceSymbol;
  factionDefaults?: FactionPieceDefaults;
  factionPalette?: Partial<CharacterPalette>;
}

export const DEFAULT_CHARACTER_PALETTE: Readonly<CharacterPalette> = {
  primary: '#57534e',
  secondary: '#d4a446',
  accent: '#e7e5e4',
  glow: '#fbbf24',
  skin: '#f3d2c1',
};

/**
 * Comportamento e proporções base herdados por cada função do xadrez
 * caso o tema ou a peça não especifiquem um valor próprio.
 */
export const ROLE_DEFAULT_PIECES: Readonly<
  Record<
    PieceSymbol,
    {
      silhouette: SilhouetteStyle;
      headgear: HeadgearStyle;
      weapon: WeaponStyle;
      accessory: AccessoryStyle;
      moveStyle: MoveStyle;
      attackStyle: AttackStyle;
      scale: number;
    }
  >
> = {
  k: {
    silhouette: 'caped',
    headgear: 'crown',
    weapon: 'sword',
    accessory: 'cape',
    moveStyle: 'march',
    attackStyle: 'slash_combo',
    scale: 1.06,
  },
  q: {
    silhouette: 'caped',
    headgear: 'tiara',
    weapon: 'scepter',
    accessory: 'cape',
    moveStyle: 'hover_glide',
    attackStyle: 'arcane_nova',
    scale: 1.04,
  },
  r: {
    silhouette: 'titan',
    headgear: 'helmet_crest',
    weapon: 'hammer',
    accessory: 'shoulder_pads',
    moveStyle: 'leap',
    attackStyle: 'meteor_slam',
    scale: 1.12,
  },
  b: {
    silhouette: 'mage_robed',
    headgear: 'hood',
    weapon: 'staff',
    accessory: 'cape',
    moveStyle: 'teleport',
    attackStyle: 'energy_beam',
    scale: 1.0,
  },
  n: {
    silhouette: 'speedster',
    headgear: 'none',
    weapon: 'claw_blades',
    accessory: 'none',
    moveStyle: 'dash',
    attackStyle: 'projectile_volley',
    scale: 0.97,
  },
  p: {
    silhouette: 'armored',
    headgear: 'helmet_crest',
    weapon: 'shield_throw',
    accessory: 'none',
    moveStyle: 'march',
    attackStyle: 'slash_combo',
    scale: 0.94,
  },
};

const ROSTER_SLOT_MAP: readonly {key: keyof FactionRosterConfig; role: PieceSymbol}[] = [
  {key: 'king', role: 'k'},
  {key: 'queen', role: 'q'},
  {key: 'rook', role: 'r'},
  {key: 'bishop', role: 'b'},
  {key: 'knight', role: 'n'},
  {key: 'pawn', role: 'p'},
];

/**
 * Classe base para representar uma peça de personagem com herança de defaults.
 * Pode ser estendida para criar arquétipos próprios dentro de um tema.
 */
export class BaseCharacterPiece {
  constructor(protected readonly config: CharacterPieceConfig) {}

  toDefinition(context: PieceResolutionContext): CharacterPieceDef {
    const roleDefaults = ROLE_DEFAULT_PIECES[context.role];
    const factionDefaults = context.factionDefaults ?? {};

    const colors: CharacterPalette = {
      ...DEFAULT_CHARACTER_PALETTE,
      ...context.factionPalette,
      ...factionDefaults.colors,
      ...this.config.colors,
    };

    return {
      id: this.config.id ?? `${context.factionId}_${context.role}`,
      name: this.config.name,
      title: this.config.title,
      factionId: context.factionId,
      factionName: context.factionName,
      defaultRole: context.role,
      silhouette: this.config.silhouette ?? factionDefaults.silhouette ?? roleDefaults.silhouette,
      headgear: this.config.headgear ?? factionDefaults.headgear ?? roleDefaults.headgear,
      weapon: this.config.weapon ?? factionDefaults.weapon ?? roleDefaults.weapon,
      accessory: this.config.accessory ?? factionDefaults.accessory ?? roleDefaults.accessory,
      colors,
      moveStyle: this.config.moveStyle ?? factionDefaults.moveStyle ?? roleDefaults.moveStyle,
      attackStyle: this.config.attackStyle ?? factionDefaults.attackStyle ?? roleDefaults.attackStyle,
      attackName: this.config.attackName,
      scale: this.config.scale ?? factionDefaults.scale ?? roleDefaults.scale,
    };
  }
}

/**
 * Classe abstrata base para todos os conjuntos (temas/facções) de peças.
 * Para criar um novo tema, copie a pasta `_template`, estenda esta classe
 * e registre a instância em `src/shared/factions/index.ts`.
 */
export abstract class BaseFactionSet {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly universe: string;
  abstract readonly alignment: FactionAlignment;
  abstract readonly description: string;
  abstract readonly badgeColor: string;
  abstract readonly accentColor: string;
  abstract readonly roster: FactionRosterConfig;

  /** Paleta base herdada por todas as peças do conjunto. */
  protected readonly defaultPalette: Partial<CharacterPalette> = {};

  /** Atributos visuais/animações padrão herdados pelas peças que não os sobrescreverem. */
  protected readonly defaultPiece: FactionPieceDefaults = {};

  protected resolvePiece(
    role: PieceSymbol,
    entry: CharacterPieceConfig | BaseCharacterPiece,
  ): CharacterPieceDef {
    const piece = entry instanceof BaseCharacterPiece ? entry : new BaseCharacterPiece(entry);
    return piece.toDefinition({
      factionId: this.id,
      factionName: this.name,
      role,
      factionDefaults: this.defaultPiece,
      factionPalette: this.defaultPalette,
    });
  }

  toDefinition(): FactionDefinition {
    const pieces = {} as Record<PieceSymbol, CharacterPieceDef>;
    for (const slot of ROSTER_SLOT_MAP) {
      pieces[slot.role] = this.resolvePiece(slot.role, this.roster[slot.key]);
    }

    return {
      id: this.id,
      name: this.name,
      universe: this.universe,
      alignment: this.alignment,
      description: this.description,
      badgeColor: this.badgeColor,
      accentColor: this.accentColor,
      pieces,
    };
  }

  toLoadout(): TeamLoadout {
    return factionToLoadout(this.toDefinition());
  }
}

export function factionToLoadout(faction: FactionDefinition): TeamLoadout {
  return {
    label: faction.name,
    factionId: faction.id,
    pieces: {
      k: {...faction.pieces.k, colors: {...faction.pieces.k.colors}},
      q: {...faction.pieces.q, colors: {...faction.pieces.q.colors}},
      r: {...faction.pieces.r, colors: {...faction.pieces.r.colors}},
      b: {...faction.pieces.b, colors: {...faction.pieces.b.colors}},
      n: {...faction.pieces.n, colors: {...faction.pieces.n.colors}},
      p: {...faction.pieces.p, colors: {...faction.pieces.p.colors}},
    },
  };
}
