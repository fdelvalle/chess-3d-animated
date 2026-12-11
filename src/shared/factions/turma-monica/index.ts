import type {CharacterPalette, FactionAlignment} from '../../chess-types';
import {BaseFactionSet, type FactionPieceDefaults} from '../base-faction';
import {TURMA_MONICA_PIECES} from './pieces';

export class TurmaMonicaFaction extends BaseFactionSet {
  readonly id = 'turma_monica';
  readonly name = 'Turma da Mônica';
  readonly universe = 'Bairro do Limoeiro';
  readonly alignment: FactionAlignment = 'animacao';
  readonly description =
    'Coelhadas supersônicas, planos infalíveis e aventuras do Bairro do Limoeiro.';
  readonly badgeColor = '#dc2626';
  readonly accentColor = '#38bdf8';

  protected override readonly defaultPalette: Partial<CharacterPalette> = {
    skin: '#f5cfa9',
  };

  protected override readonly defaultPiece: FactionPieceDefaults = {
    silhouette: 'small_folk',
    accessory: 'none',
  };

  readonly roster = TURMA_MONICA_PIECES;
}
