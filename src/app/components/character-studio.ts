import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {
  AccessoryStyle,
  AttackStyle,
  CharacterPieceDef,
  FactionAlignment,
  FactionDefinition,
  HeadgearStyle,
  MoveStyle,
  PieceColor,
  PieceSymbol,
  SilhouetteStyle,
  WeaponStyle,
} from '../../shared/chess-types';
import {
  ACCESSORY_OPTIONS,
  ALIGNMENT_LABELS,
  ATTACK_STYLE_LABELS,
  BUILTIN_FACTIONS,
  FEATURED_MATCHUPS,
  HEADGEAR_OPTIONS,
  MOVE_STYLE_LABELS,
  PIECE_ROLES,
  SILHOUETTE_OPTIONS,
  WEAPON_OPTIONS,
} from '../../shared/factions';
import {ThemeRegistry} from '../services/theme-registry';

type StudioTab = 'themes' | 'mix' | 'creator';

const ROLES: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p'];

function clonePiecesRecord(
  src: Record<PieceSymbol, CharacterPieceDef>,
): Record<PieceSymbol, CharacterPieceDef> {
  return {
    k: {...src.k, colors: {...src.k.colors}},
    q: {...src.q, colors: {...src.q.colors}},
    r: {...src.r, colors: {...src.r.colors}},
    b: {...src.b, colors: {...src.b.colors}},
    n: {...src.n, colors: {...src.n.colors}},
    p: {...src.p, colors: {...src.p.colors}},
  };
}

@Component({
  selector: 'app-character-studio',
  imports: [MatIconModule, ReactiveFormsModule],
  templateUrl: './character-studio.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CharacterStudio {
  readonly registry = inject(ThemeRegistry);

  // If online player is actively locked to a side, only allow editing that side
  readonly lockedSide = input<PieceColor | null>(null);
  readonly closed = output<void>();
  readonly loadoutChanged = output<PieceColor | 'both'>();

  readonly activeTab = signal<StudioTab>('themes');
  readonly editingSide = signal<PieceColor>('w');
  readonly alignmentFilter = signal<FactionAlignment | 'todos'>('todos');

  // Mix-and-match state
  readonly selectedSlot = signal<PieceSymbol>('k');
  readonly poolFactionFilter = signal<string>('all');
  readonly searchControl = new FormControl('', {nonNullable: true});
  readonly searchQuery = signal('');

  // Creator state
  readonly editingCustomId = signal<string | null>(null);
  readonly creatorRole = signal<PieceSymbol>('k');
  readonly creatorSavedNotice = signal<string | null>(null);
  readonly draftPieces = signal<Record<PieceSymbol, CharacterPieceDef>>(
    clonePiecesRecord(BUILTIN_FACTIONS[0]!.pieces),
  );

  readonly themeMetaForm = new FormGroup({
    name: new FormControl('Meu Novo Universo', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(36)],
    }),
    universe: new FormControl('Personalizado', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(28)],
    }),
    alignment: new FormControl<FactionAlignment>('custom', {nonNullable: true}),
    description: new FormControl(
      'Equipe exclusiva criada na oficina de personagens.',
      {nonNullable: true, validators: [Validators.maxLength(120)]},
    ),
    badgeColor: new FormControl('#b45309', {nonNullable: true}),
    accentColor: new FormControl('#fbbf24', {nonNullable: true}),
    cloneFromId: new FormControl(BUILTIN_FACTIONS[0]!.id, {nonNullable: true}),
  });

  readonly pieceEditForm = new FormGroup({
    name: new FormControl('', {nonNullable: true, validators: [Validators.maxLength(28)]}),
    title: new FormControl('', {nonNullable: true, validators: [Validators.maxLength(28)]}),
    attackName: new FormControl('', {nonNullable: true, validators: [Validators.maxLength(32)]}),
    silhouette: new FormControl<SilhouetteStyle>('armored', {nonNullable: true}),
    headgear: new FormControl<HeadgearStyle>('none', {nonNullable: true}),
    weapon: new FormControl<WeaponStyle>('sword', {nonNullable: true}),
    accessory: new FormControl<AccessoryStyle>('none', {nonNullable: true}),
    moveStyle: new FormControl<MoveStyle>('march', {nonNullable: true}),
    attackStyle: new FormControl<AttackStyle>('slash_combo', {nonNullable: true}),
    primary: new FormControl('#b91c1c', {nonNullable: true}),
    secondary: new FormControl('#eab308', {nonNullable: true}),
    accent: new FormControl('#facc15', {nonNullable: true}),
    glow: new FormControl('#38bdf8', {nonNullable: true}),
    skin: new FormControl('#f3d2c1', {nonNullable: true}),
    scale: new FormControl(1, {nonNullable: true}),
  });

  // Template constants
  readonly roles = PIECE_ROLES;
  readonly featuredMatchups = FEATURED_MATCHUPS;
  readonly alignmentKeys: (FactionAlignment | 'todos')[] = [
    'todos',
    'herois',
    'viloes',
    'fantasia',
    'scifi',
    'animacao',
    'realeza',
    'custom',
  ];
  readonly alignmentLabels = ALIGNMENT_LABELS;
  readonly silhouetteOptions = SILHOUETTE_OPTIONS;
  readonly headgearOptions = HEADGEAR_OPTIONS;
  readonly weaponOptions = WEAPON_OPTIONS;
  readonly accessoryOptions = ACCESSORY_OPTIONS;
  readonly moveStyleKeys: MoveStyle[] = [
    'march',
    'fly',
    'leap',
    'teleport',
    'dash',
    'swing',
    'hover_glide',
    'hop',
  ];
  readonly moveStyleLabels = MOVE_STYLE_LABELS;
  readonly attackStyleKeys: AttackStyle[] = [
    'energy_beam',
    'dragon_fire',
    'lightsaber_duel',
    'meteor_slam',
    'projectile_volley',
    'slash_combo',
    'arcane_nova',
    'sonic_whirl',
  ];
  readonly attackStyleLabels = ATTACK_STYLE_LABELS;

  readonly currentLoadout = computed(() =>
    this.editingSide() === 'w'
      ? this.registry.whiteLoadout()
      : this.registry.blackLoadout(),
  );

  readonly activeSlotPiece = computed(
    () => this.currentLoadout().pieces[this.selectedSlot()],
  );

  readonly filteredFactions = computed(() => {
    const filter = this.alignmentFilter();
    const list = this.registry.allFactions();
    if (filter === 'todos') return list;
    if (filter === 'custom') return list.filter((f) => f.isCustom);
    return list.filter((f) => f.alignment === filter);
  });

  readonly filteredCharacters = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const fac = this.poolFactionFilter();
    return this.registry.allCharacters().filter((c) => {
      if (fac !== 'all' && c.factionId !== fac) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.factionName.toLowerCase().includes(q) ||
        c.attackName.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q)
      );
    });
  });

  constructor() {
    effect(() => {
      const locked = this.lockedSide();
      if (locked) {
        this.editingSide.set(locked);
      }
    });

    this.searchControl.valueChanges.subscribe((val) => {
      this.searchQuery.set(val);
    });

    this.loadRoleIntoPieceForm('k');

    this.pieceEditForm.valueChanges.subscribe(() => {
      this.commitPieceFormToDraft();
    });
  }

  setSide(side: PieceColor) {
    if (this.lockedSide() && this.lockedSide() !== side) return;
    this.editingSide.set(side);
  }

  selectFactionForCurrentSide(factionId: string) {
    const side = this.editingSide();
    this.registry.applyFaction(side, factionId);
    this.loadoutChanged.emit(side);
  }

  applyMatchup(whiteId: string, blackId: string) {
    if (this.lockedSide()) {
      const side = this.lockedSide()!;
      this.registry.applyFaction(side, side === 'w' ? whiteId : blackId);
      this.loadoutChanged.emit(side);
      return;
    }
    this.registry.applyMatchup(whiteId, blackId);
    this.loadoutChanged.emit('both');
  }

  draftCharacterIntoSlot(character: CharacterPieceDef) {
    const side = this.editingSide();
    this.registry.assignCharacterToSlot(side, this.selectedSlot(), character);
    this.loadoutChanged.emit(side);
  }

  onSlotMoveStyleChange(event: Event) {
    const value = (event.target as HTMLSelectElement).value as MoveStyle;
    const side = this.editingSide();
    this.registry.updateSlotStyles(side, this.selectedSlot(), {moveStyle: value});
    this.loadoutChanged.emit(side);
  }

  onSlotAttackStyleChange(event: Event) {
    const value = (event.target as HTMLSelectElement).value as AttackStyle;
    const side = this.editingSide();
    this.registry.updateSlotStyles(side, this.selectedSlot(), {attackStyle: value});
    this.loadoutChanged.emit(side);
  }

  onPoolFactionChange(event: Event) {
    this.poolFactionFilter.set((event.target as HTMLSelectElement).value);
  }

  // --- Creator Actions ---

  startNewTheme() {
    this.editingCustomId.set(null);
    this.creatorSavedNotice.set(null);
    this.themeMetaForm.patchValue({
      name: 'Novo Tema',
      universe: 'Personalizado',
      alignment: 'custom',
      description: 'Equipe criada sob medida com movimentos e golpes próprios.',
      badgeColor: '#0f766e',
      accentColor: '#fbbf24',
      cloneFromId: BUILTIN_FACTIONS[0]!.id,
    });
    this.draftPieces.set(clonePiecesRecord(BUILTIN_FACTIONS[0]!.pieces));
    this.creatorRole.set('k');
    this.loadRoleIntoPieceForm('k');
    this.activeTab.set('creator');
  }

  editCustomTheme(faction: FactionDefinition, event: Event) {
    event.stopPropagation();
    this.editingCustomId.set(faction.id);
    this.creatorSavedNotice.set(null);
    this.themeMetaForm.patchValue({
      name: faction.name,
      universe: faction.universe,
      alignment: faction.alignment,
      description: faction.description,
      badgeColor: faction.badgeColor,
      accentColor: faction.accentColor,
      cloneFromId: faction.id,
    });
    this.draftPieces.set(clonePiecesRecord(faction.pieces));
    this.creatorRole.set('k');
    this.loadRoleIntoPieceForm('k');
    this.activeTab.set('creator');
  }

  removeCustomTheme(factionId: string, event: Event) {
    event.stopPropagation();
    this.registry.deleteCustomFaction(factionId);
  }

  cloneBaseFactionIntoCreator() {
    const baseId = this.themeMetaForm.controls.cloneFromId.value;
    const found = this.registry.allFactions().find((f) => f.id === baseId);
    if (!found) return;
    this.draftPieces.set(clonePiecesRecord(found.pieces));
    this.themeMetaForm.patchValue({
      badgeColor: found.badgeColor,
      accentColor: found.accentColor,
    });
    this.loadRoleIntoPieceForm(this.creatorRole());
  }

  selectCreatorRole(role: PieceSymbol) {
    this.commitPieceFormToDraft();
    this.creatorRole.set(role);
    this.loadRoleIntoPieceForm(role);
  }

  private loadRoleIntoPieceForm(role: PieceSymbol) {
    const p = this.draftPieces()[role];
    this.pieceEditForm.patchValue(
      {
        name: p.name,
        title: p.title,
        attackName: p.attackName,
        silhouette: p.silhouette,
        headgear: p.headgear,
        weapon: p.weapon,
        accessory: p.accessory,
        moveStyle: p.moveStyle,
        attackStyle: p.attackStyle,
        primary: p.colors.primary,
        secondary: p.colors.secondary,
        accent: p.colors.accent,
        glow: p.colors.glow,
        skin: p.colors.skin,
        scale: p.scale ?? 1,
      },
      {emitEvent: false},
    );
  }

  private commitPieceFormToDraft() {
    const role = this.creatorRole();
    const v = this.pieceEditForm.getRawValue();
    const metaName = this.themeMetaForm.controls.name.value.trim() || 'Tema Personalizado';
    this.draftPieces.update((record) => ({
      ...record,
      [role]: {
        ...record[role],
        name: v.name.trim() || `Peça ${role.toUpperCase()}`,
        title: v.title.trim() || 'Guerreiro',
        attackName: v.attackName.trim() || 'Golpe Especial',
        factionName: metaName,
        defaultRole: role,
        silhouette: v.silhouette,
        headgear: v.headgear,
        weapon: v.weapon,
        accessory: v.accessory,
        moveStyle: v.moveStyle,
        attackStyle: v.attackStyle,
        scale: Number(v.scale) || 1,
        colors: {
          primary: v.primary,
          secondary: v.secondary,
          accent: v.accent,
          glow: v.glow,
          skin: v.skin,
        },
      },
    }));
  }

  saveTheme(andEquip: boolean) {
    this.commitPieceFormToDraft();
    const meta = this.themeMetaForm.getRawValue();
    const name = meta.name.trim() || 'Tema Personalizado';
    const id = this.editingCustomId() ?? `custom_${Date.now().toString(36)}`;
    const pieces = clonePiecesRecord(this.draftPieces());

    for (const r of ROLES) {
      pieces[r].id = `${id}_${r}`;
      pieces[r].factionId = id;
      pieces[r].factionName = name;
    }

    const faction: FactionDefinition = {
      id,
      name,
      universe: meta.universe.trim() || 'Personalizado',
      alignment: meta.alignment,
      description: meta.description.trim() || 'Tema personalizado.',
      badgeColor: meta.badgeColor,
      accentColor: meta.accentColor,
      isCustom: true,
      pieces,
    };

    this.registry.saveCustomFaction(faction);
    this.editingCustomId.set(id);

    if (andEquip) {
      const side = this.editingSide();
      this.registry.applyFaction(side, id);
      this.loadoutChanged.emit(side);
      this.creatorSavedNotice.set(
        `Tema "${name}" salvo e equipado nas ${side === 'w' ? 'Brancas' : 'Pretas'}.`,
      );
    } else {
      this.creatorSavedNotice.set(`Tema "${name}" salvo em Meus Temas.`);
    }
  }

  roleLabel(sym: PieceSymbol): string {
    return PIECE_ROLES.find((r) => r.symbol === sym)?.label ?? sym;
  }

  close() {
    this.closed.emit();
  }
}
