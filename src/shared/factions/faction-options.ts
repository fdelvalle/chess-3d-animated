import type {
  AccessoryStyle,
  AttackStyle,
  FactionAlignment,
  HeadgearStyle,
  MoveStyle,
  PieceSymbol,
  SilhouetteStyle,
  WeaponStyle,
} from '../chess-types';

export const PIECE_ROLES: {symbol: PieceSymbol; label: string; short: string}[] = [
  {symbol: 'k', label: 'Rei', short: 'R'},
  {symbol: 'q', label: 'Dama', short: 'D'},
  {symbol: 'r', label: 'Torre', short: 'T'},
  {symbol: 'b', label: 'Bispo', short: 'B'},
  {symbol: 'n', label: 'Cavalo', short: 'C'},
  {symbol: 'p', label: 'Peão', short: 'P'},
];

export const ALIGNMENT_LABELS: Record<FactionAlignment | 'todos', string> = {
  todos: 'Todos',
  herois: 'Heróis',
  viloes: 'Vilões',
  fantasia: 'Fantasia',
  scifi: 'Sci-Fi',
  animacao: 'Clássicos & HQ',
  realeza: 'Princesas',
  custom: 'Meus Temas',
};

export const SILHOUETTE_OPTIONS: {value: SilhouetteStyle; label: string}[] = [
  {value: 'armored', label: 'Armadura Heroica'},
  {value: 'caped', label: 'Campeão com Capa'},
  {value: 'titan', label: 'Titã Colossal'},
  {value: 'winged_dragon', label: 'Dragão Alado'},
  {value: 'mage_robed', label: 'Mago / Feiticeiro'},
  {value: 'speedster', label: 'Ágil / Velocista'},
  {value: 'saber_duelist', label: 'Duelista Galáctico'},
  {value: 'princess_gown', label: 'Vestido Real'},
  {value: 'small_folk', label: 'Compacto / Cartum'},
  {value: 'hound_ace', label: 'Cãozinho Aventureiro'},
  {value: 'brawler', label: 'Lutador Estilizado'},
];

export const HEADGEAR_OPTIONS: {value: HeadgearStyle; label: string}[] = [
  {value: 'none', label: 'Nenhum'},
  {value: 'crown', label: 'Coroa Real'},
  {value: 'tiara', label: 'Tiara / Diadema'},
  {value: 'horns', label: 'Chifres'},
  {value: 'helmet_crest', label: 'Elmo com Crista'},
  {value: 'iron_mask', label: 'Máscara Blindada'},
  {value: 'cowl_ears', label: 'Capuz com Orelhas'},
  {value: 'wizard_hat', label: 'Chapéu de Mago'},
  {value: 'hood', label: 'Capuz Sombrio'},
  {value: 'white_cap', label: 'Gorro Branco'},
  {value: 'red_cap', label: 'Gorro Vermelho'},
  {value: 'aviator_goggles', label: 'Óculos Aviador'},
  {value: 'dark_visor', label: 'Capacete Imperial'},
  {value: 'dragon_crest', label: 'Crista Dracônica'},
  {value: 'spiky_hair', label: 'Cabelo Espetado'},
  {value: 'bow', label: 'Laço / Fita'},
];

export const WEAPON_OPTIONS: {value: WeaponStyle; label: string}[] = [
  {value: 'sword', label: 'Espada'},
  {value: 'lightsaber', label: 'Sabre de Luz'},
  {value: 'hammer', label: 'Martelo / Marreta'},
  {value: 'shield_throw', label: 'Escudo Redondo'},
  {value: 'wand', label: 'Varinha Mágica'},
  {value: 'staff', label: 'Cajado / Cetro Longo'},
  {value: 'bow_energy', label: 'Arco de Energia'},
  {value: 'web_gauntlet', label: 'Lançador de Teia'},
  {value: 'claw_blades', label: 'Garras / Adagas'},
  {value: 'trident', label: 'Tridente'},
  {value: 'dragon_breath', label: 'Sopro Dracônico'},
  {value: 'plush_bunny', label: 'Coelhinho Azul'},
  {value: 'fists', label: 'Punhos de Impacto'},
  {value: 'scepter', label: 'Cetro Arcano'},
  {value: 'axe', label: 'Machado de Guerra'},
  {value: 'lasso', label: 'Laço Dourado'},
  {value: 'repulsor', label: 'Repulsor / Blaster'},
  {value: 'gauntlet_gems', label: 'Manopla Dourada'},
  {value: 'batarang', label: 'Lâmina Morcego'},
  {value: 'none', label: 'Desarmado'},
];

export const ACCESSORY_OPTIONS: {value: AccessoryStyle; label: string}[] = [
  {value: 'none', label: 'Nenhum'},
  {value: 'cape', label: 'Capa Longa'},
  {value: 'wings', label: 'Asas'},
  {value: 'scarf', label: 'Cachecol / Lenço'},
  {value: 'shoulder_pads', label: 'Ombreiras Pesadas'},
  {value: 'back_shield', label: 'Escudo nas Costas'},
  {value: 'aura_ring', label: 'Anel de Energia'},
  {value: 'tail', label: 'Cauda'},
  {value: 'jetpack', label: 'Propulsores'},
];

export const MOVE_STYLE_LABELS: Record<MoveStyle, string> = {
  march: 'Marcha Heroica',
  fly: 'Voo Propulsado',
  leap: 'Salto Colossal',
  teleport: 'Teleporte Arcano',
  dash: 'Arrancada Veloz',
  swing: 'Balanço Aéreo',
  hover_glide: 'Levitação Real',
  hop: 'Saltos Saltitantes',
};

export const ATTACK_STYLE_LABELS: Record<AttackStyle, string> = {
  energy_beam: 'Feixe de Energia',
  dragon_fire: 'Rajada de Fogo',
  lightsaber_duel: 'Duelo de Sabre',
  meteor_slam: 'Impacto Meteoro',
  projectile_volley: 'Arremesso Preciso',
  slash_combo: 'Combo Cortante',
  arcane_nova: 'Pilar Arcano',
  sonic_whirl: 'Giro Sônico',
};

export const FEATURED_MATCHUPS: {
  id: string;
  label: string;
  whiteId: string;
  blackId: string;
}[] = [
  {id: 'marvel_clash', label: 'Marvel: Heróis vs Vilões', whiteId: 'marvel_heroes', blackId: 'marvel_villains'},
  {id: 'marvel_vs_dc', label: 'Marvel vs DC (Heróis)', whiteId: 'marvel_heroes', blackId: 'dc_heroes'},
  {id: 'dc_clash', label: 'DC: Heróis vs Vilões', whiteId: 'dc_heroes', blackId: 'dc_villains'},
  {id: 'sw_vs_dragons', label: 'Star Wars vs Dragões', whiteId: 'star_wars', blackId: 'dragons'},
  {id: 'hp_vs_dnd', label: 'Harry Potter vs Caverna do Dragão', whiteId: 'harry_potter', blackId: 'dungeons_dragons'},
  {id: 'monica_vs_smurfs', label: 'Turma da Mônica vs Smurfs', whiteId: 'turma_monica', blackId: 'smurfs'},
  {id: 'princess_vs_villains', label: 'Princesas vs Vilões DC', whiteId: 'disney_princesses', blackId: 'dc_villains'},
  {id: 'snoopy_vs_monica', label: 'Snoopy vs Turma da Mônica', whiteId: 'snoopy', blackId: 'turma_monica'},
];
