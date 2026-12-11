import type {CharacterPalette, FactionAlignment} from '../../chess-types';
import {BaseFactionSet} from '../base-faction';
import {CLASSIC_AETHELGARD_PIECES} from './pieces';

export class ClassicAethelgardFaction extends BaseFactionSet {
  readonly id = 'classic_aethelgard';
  readonly name = 'Guardiões Clássicos';
  readonly universe = 'Aethelgard';
  readonly alignment: FactionAlignment = 'fantasia';
  readonly description =
    'O conjunto real original de xadrez vivo com aço forjado, runas e armaduras.';
  readonly badgeColor = '#57534e';
  readonly accentColor = '#d4a446';

  protected override readonly defaultPalette: Partial<CharacterPalette> = {
    secondary: '#d4a446',
    skin: '#a8a29e',
  };

  readonly roster = CLASSIC_AETHELGARD_PIECES;
}
