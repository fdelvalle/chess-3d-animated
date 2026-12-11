import type {FactionAlignment} from '../../chess-types';
import {BaseFactionSet} from '../base-faction';
import {MARVEL_VILLAINS_PIECES} from './pieces';

export class MarvelVillainsFaction extends BaseFactionSet {
  readonly id = 'marvel_villains';
  readonly name = 'Marvel — Vilões';
  readonly universe = 'Marvel';
  readonly alignment: FactionAlignment = 'viloes';
  readonly description =
    'Titãs cósmicos, simbiontes, ilusões asgardianas e sentinelas de plasma.';
  readonly badgeColor = '#581c87';
  readonly accentColor = '#c084fc';

  readonly roster = MARVEL_VILLAINS_PIECES;
}
