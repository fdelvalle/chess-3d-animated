import type {FactionAlignment} from '../../chess-types';
import {BaseFactionSet, type FactionPieceDefaults} from '../base-faction';
import {DISNEY_PRINCESSES_PIECES} from './pieces';

export class DisneyPrincessesFaction extends BaseFactionSet {
  readonly id = 'disney_princesses';
  readonly name = 'Princesas Disney';
  readonly universe = 'Contos Reais';
  readonly alignment: FactionAlignment = 'realeza';
  readonly description =
    'Magia glacial, arco destemido, espadas nobres e encantamentos luminosos.';
  readonly badgeColor = '#db2777';
  readonly accentColor = '#7dd3fc';

  protected override readonly defaultPiece: FactionPieceDefaults = {
    silhouette: 'princess_gown',
    headgear: 'tiara',
    moveStyle: 'hover_glide',
  };

  readonly roster = DISNEY_PRINCESSES_PIECES;
}
