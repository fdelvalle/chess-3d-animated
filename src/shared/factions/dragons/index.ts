import type {FactionAlignment} from '../../chess-types';
import {BaseFactionSet, type FactionPieceDefaults} from '../base-faction';
import {DRAGONS_PIECES} from './pieces';

export class DragonsFaction extends BaseFactionSet {
  readonly id = 'dragons';
  readonly name = 'Reino dos Dragões';
  readonly universe = 'Dragões';
  readonly alignment: FactionAlignment = 'fantasia';
  readonly description =
    'Feras aladas ancestrais com sopro flamejante, gelo cristalino e voo majestoso.';
  readonly badgeColor = '#9a3412';
  readonly accentColor = '#fb923c';

  protected override readonly defaultPiece: FactionPieceDefaults = {
    silhouette: 'winged_dragon',
    weapon: 'dragon_breath',
    accessory: 'wings',
    attackStyle: 'dragon_fire',
  };

  readonly roster = DRAGONS_PIECES;
}
