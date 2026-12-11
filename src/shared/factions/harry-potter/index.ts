import type {CharacterPalette, FactionAlignment} from '../../chess-types';
import {BaseFactionSet, type FactionPieceDefaults} from '../base-faction';
import {HARRY_POTTER_PIECES} from './pieces';

export class HarryPotterFaction extends BaseFactionSet {
  readonly id = 'harry_potter';
  readonly name = 'Harry Potter';
  readonly universe = 'Mundo Bruxo';
  readonly alignment: FactionAlignment = 'fantasia';
  readonly description =
    'Bruxos e duelos de varinhas com aparatação, voo de vassoura e feitiços arcanos.';
  readonly badgeColor = '#7f1d1d';
  readonly accentColor = '#fbbf24';

  protected override readonly defaultPalette: Partial<CharacterPalette> = {
    skin: '#f3d2c1',
  };

  protected override readonly defaultPiece: FactionPieceDefaults = {
    silhouette: 'mage_robed',
    weapon: 'wand',
  };

  readonly roster = HARRY_POTTER_PIECES;
}
