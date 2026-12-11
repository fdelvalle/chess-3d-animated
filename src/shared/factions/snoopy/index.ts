import type {CharacterPalette, FactionAlignment} from '../../chess-types';
import {BaseFactionSet, type FactionPieceDefaults} from '../base-faction';
import {SNOOPY_PIECES} from './pieces';

export class SnoopyFaction extends BaseFactionSet {
  readonly id = 'snoopy';
  readonly name = 'Snoopy & Turma';
  readonly universe = 'Peanuts';
  readonly alignment: FactionAlignment = 'animacao';
  readonly description =
    'Voos rasantes do Ás da Aviação, cachecóis ao vento e diversão clássica.';
  readonly badgeColor = '#ca8a04';
  readonly accentColor = '#f8fafc';

  protected override readonly defaultPalette: Partial<CharacterPalette> = {
    secondary: '#1c1917',
    skin: '#f5d2b5',
  };

  protected override readonly defaultPiece: FactionPieceDefaults = {
    weapon: 'fists',
  };

  readonly roster = SNOOPY_PIECES;
}
