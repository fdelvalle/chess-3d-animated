import type {FactionAlignment} from '../../chess-types';
import {BaseFactionSet, type FactionPieceDefaults} from '../base-faction';
import {STAR_WARS_PIECES} from './pieces';

export class StarWarsFaction extends BaseFactionSet {
  readonly id = 'star_wars';
  readonly name = 'Star Wars';
  readonly universe = 'Star Wars';
  readonly alignment: FactionAlignment = 'scifi';
  readonly description =
    'Duelistas da Força com sabres luminosos, saltos acrobáticos e rajadas blaster.';
  readonly badgeColor = '#18181b';
  readonly accentColor = '#ef4444';

  protected override readonly defaultPiece: FactionPieceDefaults = {
    silhouette: 'saber_duelist',
    weapon: 'lightsaber',
    accessory: 'cape',
    attackStyle: 'lightsaber_duel',
  };

  readonly roster = STAR_WARS_PIECES;
}
