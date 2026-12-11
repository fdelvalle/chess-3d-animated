import type {CharacterPalette, FactionAlignment} from '../../chess-types';
import {BaseFactionSet} from '../base-faction';
import {MARVEL_HEROES_PIECES} from './pieces';

export class MarvelHeroesFaction extends BaseFactionSet {
  readonly id = 'marvel_heroes';
  readonly name = 'Marvel — Heróis';
  readonly universe = 'Marvel';
  readonly alignment: FactionAlignment = 'herois';
  readonly description =
    'Vingadores com armaduras de voo, teias acrobáticas, raios e força sísmica.';
  readonly badgeColor = '#b91c1c';
  readonly accentColor = '#f59e0b';

  protected override readonly defaultPalette: Partial<CharacterPalette> = {
    skin: '#f3d2c1',
  };

  readonly roster = MARVEL_HEROES_PIECES;
}
