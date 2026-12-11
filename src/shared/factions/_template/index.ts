import type {CharacterPalette, FactionAlignment} from '../../chess-types';
import {BaseFactionSet, type FactionPieceDefaults} from '../base-faction';
import {TEMPLATE_PIECES} from './pieces';

/**
 * Modelo pronto para duplicar.
 * Copie esta pasta (`_template`) com o nome do seu novo universo,
 * renomeie a classe e registre a instância em `src/shared/factions/index.ts`.
 */
export class TemplateFaction extends BaseFactionSet {
  readonly id = 'meu_novo_tema';
  readonly name = 'Meu Novo Tema';
  readonly universe = 'Meu Universo';
  readonly alignment: FactionAlignment = 'fantasia';
  readonly description = 'Descrição curta exibida no seletor de personagens.';
  readonly badgeColor = '#1d4ed8';
  readonly accentColor = '#facc15';

  // Cores padrão herdadas por todas as peças que não informarem sua própria cor.
  protected override readonly defaultPalette: Partial<CharacterPalette> = {
    primary: '#334155',
    secondary: '#e2e8f0',
    accent: '#facc15',
    glow: '#38bdf8',
    skin: '#f3d2c1',
  };

  // Estilo padrão opcional herdado por todas as peças da facção.
  protected override readonly defaultPiece: FactionPieceDefaults = {};

  readonly roster = TEMPLATE_PIECES;
}
