import type {CharacterPalette, FactionAlignment} from '../../chess-types';
import {BaseFactionSet, type FactionPieceDefaults} from '../base-faction';
import {SMURFS_PIECES} from './pieces';

export class SmurfsFaction extends BaseFactionSet {
  readonly id = 'smurfs';
  readonly name = 'Os Smurfs';
  readonly universe = 'Vila dos Smurfs';
  readonly alignment: FactionAlignment = 'animacao';
  readonly description =
    'Pequenos guardiões azuis saltitantes com poções mágicas e gorros icônicos.';
  readonly badgeColor = '#0284c7';
  readonly accentColor = '#f8fafc';

  protected override readonly defaultPalette: Partial<CharacterPalette> = {
    secondary: '#f8fafc',
    skin: '#38bdf8',
  };

  protected override readonly defaultPiece: FactionPieceDefaults = {
    silhouette: 'small_folk',
    headgear: 'white_cap',
    accessory: 'none',
    moveStyle: 'hop',
  };

  readonly roster = SMURFS_PIECES;
}
