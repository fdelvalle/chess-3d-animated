import type {CharacterPalette, FactionAlignment} from '../../chess-types';
import {BaseFactionSet, type FactionPieceDefaults} from '../base-faction';
import {DUNGEONS_DRAGONS_PIECES} from './pieces';

export class DungeonsDragonsFaction extends BaseFactionSet {
  readonly id = 'dungeons_dragons';
  readonly name = 'Caverna do Dragão';
  readonly universe = 'Caverna do Dragão';
  readonly alignment: FactionAlignment = 'fantasia';
  readonly description =
    'Os heróis do Reino encantado com arco de energia, escudo mágico e o Vingador.';
  readonly badgeColor = '#6d28d9';
  readonly accentColor = '#f59e0b';

  protected override readonly defaultPalette: Partial<CharacterPalette> = {
    skin: '#f3d2c1',
  };

  protected override readonly defaultPiece: FactionPieceDefaults = {
    accessory: 'cape',
  };

  readonly roster = DUNGEONS_DRAGONS_PIECES;
}
