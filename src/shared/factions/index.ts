import type {FactionDefinition, TeamLoadout} from '../chess-types';
import {type BaseFactionSet, factionToLoadout} from './base-faction';
import {ClassicAethelgardFaction} from './classic-aethelgard';
import {DcHeroesFaction} from './dc-heroes';
import {DcVillainsFaction} from './dc-villains';
import {DisneyPrincessesFaction} from './disney-princesses';
import {DragonsFaction} from './dragons';
import {DungeonsDragonsFaction} from './dungeons-dragons';
import {HarryPotterFaction} from './harry-potter';
import {MarvelHeroesFaction} from './marvel-heroes';
import {MarvelVillainsFaction} from './marvel-villains';
import {SmurfsFaction} from './smurfs';
import {SnoopyFaction} from './snoopy';
import {StarWarsFaction} from './star-wars';
import {TurmaMonicaFaction} from './turma-monica';

export {
  BaseCharacterPiece,
  BaseFactionSet,
  DEFAULT_CHARACTER_PALETTE,
  ROLE_DEFAULT_PIECES,
  factionToLoadout,
  type CharacterPieceConfig,
  type FactionPieceDefaults,
  type FactionRosterConfig,
  type PieceResolutionContext,
} from './base-faction';

export {
  ACCESSORY_OPTIONS,
  ALIGNMENT_LABELS,
  ATTACK_STYLE_LABELS,
  FEATURED_MATCHUPS,
  HEADGEAR_OPTIONS,
  MOVE_STYLE_LABELS,
  PIECE_ROLES,
  SILHOUETTE_OPTIONS,
  WEAPON_OPTIONS,
} from './faction-options';

/**
 * Registro central de conjuntos de peças integrados.
 * Para ativar um novo tema copiado de `./_template`, basta importar
 * a classe acima e adicioná-la nesta lista.
 */
export const FACTION_SETS: readonly BaseFactionSet[] = [
  new MarvelHeroesFaction(),
  new MarvelVillainsFaction(),
  new DcHeroesFaction(),
  new DcVillainsFaction(),
  new StarWarsFaction(),
  new HarryPotterFaction(),
  new DragonsFaction(),
  new DungeonsDragonsFaction(),
  new TurmaMonicaFaction(),
  new SmurfsFaction(),
  new SnoopyFaction(),
  new DisneyPrincessesFaction(),
  new ClassicAethelgardFaction(),
];

export const BUILTIN_FACTIONS: FactionDefinition[] = FACTION_SETS.map((set) => set.toDefinition());

export function getDefaultWhiteLoadout(): TeamLoadout {
  return factionToLoadout(BUILTIN_FACTIONS[0]!); // Marvel — Heróis
}

export function getDefaultBlackLoadout(): TeamLoadout {
  return factionToLoadout(BUILTIN_FACTIONS[1]!); // Marvel — Vilões
}
