import type {CharacterPalette, FactionAlignment} from '../../chess-types';
import {BaseFactionSet} from '../base-faction';
import {DC_HEROES_PIECES} from './pieces';

export class DcHeroesFaction extends BaseFactionSet {
  readonly id = 'dc_heroes';
  readonly name = 'DC — Heróis';
  readonly universe = 'DC';
  readonly alignment: FactionAlignment = 'herois';
  readonly description =
    'A Liga em combate com visão de calor, batarangs, construtos e supervelocidade.';
  readonly badgeColor = '#1d4ed8';
  readonly accentColor = '#38bdf8';

  protected override readonly defaultPalette: Partial<CharacterPalette> = {
    skin: '#f3d2c1',
  };

  readonly roster = DC_HEROES_PIECES;
}
