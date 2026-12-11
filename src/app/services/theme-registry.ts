import {computed, Injectable, signal} from '@angular/core';
import type {
  AttackStyle,
  CharacterPieceDef,
  FactionDefinition,
  MoveStyle,
  PieceColor,
  PieceSymbol,
  TeamLoadout,
} from '../../shared/chess-types';
import {
  BUILTIN_FACTIONS,
  factionToLoadout,
  getDefaultBlackLoadout,
  getDefaultWhiteLoadout,
} from '../../shared/factions';

const CUSTOM_THEMES_KEY = 'aethelgard_custom_themes_v1';
const WHITE_LOADOUT_KEY = 'aethelgard_white_loadout_v1';
const BLACK_LOADOUT_KEY = 'aethelgard_black_loadout_v1';

const ROLES: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p'];

function isValidLoadout(value: unknown): value is TeamLoadout {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<TeamLoadout>;
  if (typeof v.label !== 'string' || !v.pieces || typeof v.pieces !== 'object') {
    return false;
  }
  return ROLES.every((r) => {
    const p = v.pieces?.[r];
    return Boolean(p && typeof p.name === 'string' && p.colors && typeof p.colors.primary === 'string');
  });
}

function isValidFaction(value: unknown): value is FactionDefinition {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<FactionDefinition>;
  if (typeof v.id !== 'string' || typeof v.name !== 'string' || !v.pieces) {
    return false;
  }
  return ROLES.every((r) => Boolean(v.pieces?.[r]?.name && v.pieces?.[r]?.colors?.primary));
}

function clonePiece(p: CharacterPieceDef): CharacterPieceDef {
  return {...p, colors: {...p.colors}};
}

function cloneLoadout(l: TeamLoadout): TeamLoadout {
  return {
    label: l.label,
    factionId: l.factionId,
    pieces: {
      k: clonePiece(l.pieces.k),
      q: clonePiece(l.pieces.q),
      r: clonePiece(l.pieces.r),
      b: clonePiece(l.pieces.b),
      n: clonePiece(l.pieces.n),
      p: clonePiece(l.pieces.p),
    },
  };
}

@Injectable({providedIn: 'root'})
export class ThemeRegistry {
  readonly customFactions = signal<FactionDefinition[]>([]);
  readonly whiteLoadout = signal<TeamLoadout>(getDefaultWhiteLoadout());
  readonly blackLoadout = signal<TeamLoadout>(getDefaultBlackLoadout());

  readonly allFactions = computed<FactionDefinition[]>(() => [
    ...BUILTIN_FACTIONS,
    ...this.customFactions(),
  ]);

  readonly allCharacters = computed<CharacterPieceDef[]>(() => {
    const result: CharacterPieceDef[] = [];
    for (const faction of this.allFactions()) {
      for (const role of ROLES) {
        result.push(faction.pieces[role]);
      }
    }
    return result;
  });

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage() {
    if (typeof window === 'undefined') return;
    try {
      const rawCustom = window.localStorage.getItem(CUSTOM_THEMES_KEY);
      if (rawCustom) {
        const parsed = JSON.parse(rawCustom) as unknown;
        if (Array.isArray(parsed)) {
          this.customFactions.set(
            parsed.filter(isValidFaction).map((f) => ({...f, isCustom: true})),
          );
        }
      }
      const rawW = window.localStorage.getItem(WHITE_LOADOUT_KEY);
      if (rawW) {
        const parsed = JSON.parse(rawW) as unknown;
        if (isValidLoadout(parsed)) this.whiteLoadout.set(parsed);
      }
      const rawB = window.localStorage.getItem(BLACK_LOADOUT_KEY);
      if (rawB) {
        const parsed = JSON.parse(rawB) as unknown;
        if (isValidLoadout(parsed)) this.blackLoadout.set(parsed);
      }
    } catch {
      // Ignore malformed storage entries and keep defaults
    }
  }

  private persistLoadouts() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(WHITE_LOADOUT_KEY, JSON.stringify(this.whiteLoadout()));
      window.localStorage.setItem(BLACK_LOADOUT_KEY, JSON.stringify(this.blackLoadout()));
    } catch {
      // Storage quota full or unavailable
    }
  }

  private persistCustomFactions() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        CUSTOM_THEMES_KEY,
        JSON.stringify(this.customFactions()),
      );
    } catch {
      // Storage quota full or unavailable
    }
  }

  getLoadout(side: PieceColor): TeamLoadout {
    return cloneLoadout(side === 'w' ? this.whiteLoadout() : this.blackLoadout());
  }

  applyFaction(side: PieceColor, factionId: string): TeamLoadout | null {
    const found = this.allFactions().find((f) => f.id === factionId);
    if (!found) return null;
    const loadout = factionToLoadout(found);
    if (side === 'w') {
      this.whiteLoadout.set(loadout);
    } else {
      this.blackLoadout.set(loadout);
    }
    this.persistLoadouts();
    return cloneLoadout(loadout);
  }

  applyMatchup(whiteFactionId: string, blackFactionId: string) {
    this.applyFaction('w', whiteFactionId);
    this.applyFaction('b', blackFactionId);
  }

  assignCharacterToSlot(
    side: PieceColor,
    role: PieceSymbol,
    character: CharacterPieceDef,
  ): TeamLoadout {
    const current = this.getLoadout(side);
    current.pieces[role] = clonePiece(character);

    const uniqueFactions = new Set(ROLES.map((r) => current.pieces[r].factionId));
    if (uniqueFactions.size === 1) {
      const fid = current.pieces.k.factionId;
      current.factionId = fid;
      current.label = current.pieces.k.factionName;
    } else {
      current.factionId = 'mixed';
      current.label = 'Elenco Misto';
    }

    if (side === 'w') {
      this.whiteLoadout.set(current);
    } else {
      this.blackLoadout.set(current);
    }
    this.persistLoadouts();
    return cloneLoadout(current);
  }

  updateSlotStyles(
    side: PieceColor,
    role: PieceSymbol,
    patch: {moveStyle?: MoveStyle; attackStyle?: AttackStyle; attackName?: string},
  ): TeamLoadout {
    const current = this.getLoadout(side);
    const piece = clonePiece(current.pieces[role]);
    if (patch.moveStyle) piece.moveStyle = patch.moveStyle;
    if (patch.attackStyle) piece.attackStyle = patch.attackStyle;
    if (patch.attackName !== undefined) piece.attackName = patch.attackName;
    current.pieces[role] = piece;
    if (side === 'w') {
      this.whiteLoadout.set(current);
    } else {
      this.blackLoadout.set(current);
    }
    this.persistLoadouts();
    return cloneLoadout(current);
  }

  saveCustomFaction(faction: FactionDefinition) {
    const clean: FactionDefinition = {
      ...faction,
      isCustom: true,
      pieces: {
        k: clonePiece(faction.pieces.k),
        q: clonePiece(faction.pieces.q),
        r: clonePiece(faction.pieces.r),
        b: clonePiece(faction.pieces.b),
        n: clonePiece(faction.pieces.n),
        p: clonePiece(faction.pieces.p),
      },
    };
    this.customFactions.update((list) => {
      const idx = list.findIndex((f) => f.id === clean.id);
      if (idx >= 0) {
        const next = [...list];
        next[idx] = clean;
        return next;
      }
      return [...list, clean];
    });
    this.persistCustomFactions();
  }

  deleteCustomFaction(factionId: string) {
    this.customFactions.update((list) => list.filter((f) => f.id !== factionId));
    this.persistCustomFactions();
  }
}
