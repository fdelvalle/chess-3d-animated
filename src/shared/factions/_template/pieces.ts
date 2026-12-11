import type {FactionRosterConfig} from '../base-faction';

/**
 * Defina apenas o que muda em relação aos padrões da classe em `./index.ts`
 * e aos padrões de cada função em `../base-faction.ts` (ROLE_DEFAULT_PIECES).
 */
export const TEMPLATE_PIECES: FactionRosterConfig = {
  king: {
    name: 'Líder do Tema',
    title: 'Rei',
    silhouette: 'caped',
    headgear: 'crown',
    weapon: 'sword',
    accessory: 'cape',
    moveStyle: 'march',
    attackStyle: 'slash_combo',
    attackName: 'Golpe Supremo',
    scale: 1.06,
    colors: {primary: '#1d4ed8', secondary: '#facc15', glow: '#38bdf8'},
  },
  queen: {
    name: 'Campeã do Tema',
    title: 'Dama',
    attackName: 'Explosão Astral',
    colors: {primary: '#7e22ce', glow: '#c084fc'},
  },
  rook: {
    name: 'Guardião Pesado',
    title: 'Torre',
    attackName: 'Impacto Sísmico',
    colors: {primary: '#334155', glow: '#f97316'},
  },
  bishop: {
    name: 'Estrategista',
    title: 'Bispo',
    attackName: 'Feixe Arcano',
    colors: {primary: '#0f766e', glow: '#2dd4bf'},
  },
  knight: {
    name: 'Batedor Veloz',
    title: 'Cavalo',
    attackName: 'Disparo Preciso',
    colors: {primary: '#b91c1c', glow: '#f87171'},
  },
  pawn: {
    name: 'Sentinela',
    title: 'Peão',
    attackName: 'Avanço Tático',
  },
};
