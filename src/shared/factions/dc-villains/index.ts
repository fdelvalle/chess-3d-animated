import type {FactionAlignment} from '../../chess-types';
import {BaseFactionSet} from '../base-faction';
import {DC_VILLAINS_PIECES} from './pieces';

export class DcVillainsFaction extends BaseFactionSet {
  readonly id = 'dc_villains';
  readonly name = 'DC — Vilões';
  readonly universe = 'DC';
  readonly alignment: FactionAlignment = 'viloes';
  readonly description =
    'Raios ômega, marretadas imprevisíveis, força bruta e armaduras de kryptonita.';
  readonly badgeColor = '#065f46';
  readonly accentColor = '#a855f7';

  readonly roster = DC_VILLAINS_PIECES;
}
