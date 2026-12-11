import * as THREE from 'three';
import type {
  CharacterPieceDef,
  PieceColor,
  PieceSymbol,
} from '../../shared/chess-types';
import type {ThemePalette} from './chess-textures';

export interface PieceMaterialSet {
  whiteBase: THREE.MeshPhysicalMaterial;
  whiteTrim: THREE.MeshStandardMaterial;
  blackBase: THREE.MeshPhysicalMaterial;
  blackTrim: THREE.MeshStandardMaterial;
  steelBlade: THREE.MeshStandardMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
  pool: Map<string, THREE.MeshStandardMaterial>;
  badgeTextures: Map<string, THREE.CanvasTexture>;
}

export interface LivingPieceRig {
  id: string;
  type: PieceSymbol;
  color: PieceColor;
  square: string;
  character: CharacterPieceDef;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  crownGroup: THREE.Group;
  leftWing: THREE.Group | null;
  rightWing: THREE.Group | null;
  capeGroup: THREE.Group | null;
  auraGroup: THREE.Group | null;
  idlePhase: number;
  baseFacingY: number;
  isAlive: boolean;
  isAnimating: boolean;
}

const ROLE_GLYPH: Record<PieceSymbol, string> = {
  k: '♔',
  q: '♕',
  r: '♖',
  b: '♗',
  n: '♘',
  p: '♙',
};

function createRoleBadgeTexture(
  role: PieceSymbol,
  color: PieceColor,
): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 42, 0, Math.PI * 2);
  ctx.fillStyle = color === 'w' ? '#f5efe4' : '#18151e';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = color === 'w' ? '#d9a441' : '#d65143';
  ctx.stroke();

  ctx.fillStyle = color === 'w' ? '#1c1917' : '#f8fafc';
  ctx.font = 'bold 50px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ROLE_GLYPH[role], size / 2, size / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getPooledMat(
  mats: PieceMaterialSet,
  hex: string,
  roughness: number,
  metalness: number,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  const cleanHex = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toLowerCase() : '#d6cfc2';
  const key = `${cleanHex}_${roughness}_${metalness}_${emissiveIntensity}`;
  const cached = mats.pool.get(key);
  if (cached) return cached;

  const mat = new THREE.MeshStandardMaterial({
    color: cleanHex,
    roughness,
    metalness,
    emissive: emissiveIntensity > 0 ? cleanHex : '#000000',
    emissiveIntensity,
  });
  mats.pool.set(key, mat);
  return mat;
}

function getRoleBadgeMat(
  mats: PieceMaterialSet,
  role: PieceSymbol,
  color: PieceColor,
): THREE.MeshBasicMaterial {
  const key = `badge_${role}_${color}`;
  let tex = mats.badgeTextures.get(key);
  if (!tex) {
    tex = createRoleBadgeTexture(role, color);
    mats.badgeTextures.set(key, tex);
  }
  return new THREE.MeshBasicMaterial({map: tex, transparent: true});
}

export function createPieceMaterials(
  palette: ThemePalette,
  contactShadowTex: THREE.CanvasTexture,
): PieceMaterialSet {
  const whiteBase = new THREE.MeshPhysicalMaterial({
    color: 0xf4eee2,
    roughness: 0.25,
    metalness: 0.08,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
  });

  const whiteTrim = new THREE.MeshStandardMaterial({
    color: palette.whiteAccentHex,
    roughness: 0.22,
    metalness: 0.88,
  });

  const blackBase = new THREE.MeshPhysicalMaterial({
    color: 0x17151c,
    roughness: 0.3,
    metalness: 0.22,
    clearcoat: 0.5,
    clearcoatRoughness: 0.24,
  });

  const blackTrim = new THREE.MeshStandardMaterial({
    color: palette.blackAccentHex,
    roughness: 0.24,
    metalness: 0.86,
  });

  const steelBlade = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.94,
  });

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });

  return {
    whiteBase,
    whiteTrim,
    blackBase,
    blackTrim,
    steelBlade,
    contactShadowMat,
    pool: new Map(),
    badgeTextures: new Map(),
  };
}

export function updatePieceMaterialsPalette(
  mats: PieceMaterialSet,
  palette: ThemePalette,
) {
  mats.whiteTrim.color.setHex(palette.whiteAccentHex);
  mats.blackTrim.color.setHex(palette.blackAccentHex);
}

interface SharedGeos {
  plinth: THREE.LatheGeometry;
  baseRing: THREE.TorusGeometry;
  teamRing: THREE.TorusGeometry;
  shadowPlane: THREE.PlaneGeometry;
  badgeCircle: THREE.CircleGeometry;
  pauldron: THREE.SphereGeometry;
  blade: THREE.ExtrudeGeometry;
  roundShield: THREE.CylinderGeometry;
  wingGeo: THREE.ExtrudeGeometry;
  robeGeo: THREE.LatheGeometry;
  gownGeo: THREE.LatheGeometry;
  capCone: THREE.ConeGeometry;
}

let cachedGeos: SharedGeos | null = null;

function getSharedGeos(): SharedGeos {
  if (cachedGeos) return cachedGeos;

  const plinthPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.38, 0),
    new THREE.Vector2(0.39, 0.045),
    new THREE.Vector2(0.34, 0.085),
    new THREE.Vector2(0.29, 0.13),
    new THREE.Vector2(0.25, 0.15),
    new THREE.Vector2(0, 0.15),
  ];
  const plinth = new THREE.LatheGeometry(plinthPts, 24);

  const baseRing = new THREE.TorusGeometry(0.33, 0.024, 10, 28);
  baseRing.rotateX(Math.PI / 2);

  const teamRing = new THREE.TorusGeometry(0.375, 0.014, 8, 28);
  teamRing.rotateX(Math.PI / 2);

  const shadowPlane = new THREE.PlaneGeometry(0.88, 0.88);
  shadowPlane.rotateX(-Math.PI / 2);

  const badgeCircle = new THREE.CircleGeometry(0.085, 16);

  const pauldron = new THREE.SphereGeometry(
    0.088,
    12,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.65,
  );

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0);
  bladeShape.lineTo(0.03, 0.06);
  bladeShape.lineTo(0.02, 0.4);
  bladeShape.lineTo(0, 0.52);
  bladeShape.lineTo(-0.02, 0.4);
  bladeShape.lineTo(-0.03, 0.06);
  bladeShape.closePath();
  const blade = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  blade.center();

  const roundShield = new THREE.CylinderGeometry(0.165, 0.165, 0.03, 20);
  roundShield.rotateX(Math.PI / 2);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(0.18, 0.24);
  wingShape.lineTo(0.46, 0.34);
  wingShape.lineTo(0.36, 0.14);
  wingShape.lineTo(0.4, 0.0);
  wingShape.lineTo(0.24, -0.06);
  wingShape.lineTo(0.04, -0.14);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 1,
  });

  const robePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.22, 0),
    new THREE.Vector2(0.18, 0.2),
    new THREE.Vector2(0.145, 0.42),
    new THREE.Vector2(0.17, 0.5),
    new THREE.Vector2(0.09, 0.56),
    new THREE.Vector2(0, 0.56),
  ];
  const robeGeo = new THREE.LatheGeometry(robePts, 18);

  const gownPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.27, 0),
    new THREE.Vector2(0.23, 0.16),
    new THREE.Vector2(0.15, 0.36),
    new THREE.Vector2(0.105, 0.48),
    new THREE.Vector2(0.145, 0.58),
    new THREE.Vector2(0.08, 0.64),
    new THREE.Vector2(0, 0.64),
  ];
  const gownGeo = new THREE.LatheGeometry(gownPts, 20);

  const capCone = new THREE.ConeGeometry(0.125, 0.24, 12);

  cachedGeos = {
    plinth,
    baseRing,
    teamRing,
    shadowPlane,
    badgeCircle,
    pauldron,
    blade,
    roundShield,
    wingGeo,
    robeGeo,
    gownGeo,
    capCone,
  };
  return cachedGeos;
}

function enableShadows(group: THREE.Object3D) {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function attachHeadgear(
  def: CharacterPieceDef,
  crownGroup: THREE.Group,
  primaryMat: THREE.MeshStandardMaterial,
  secondaryMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  glowMat: THREE.MeshStandardMaterial,
  mats: PieceMaterialSet,
  headRadius: number,
  geos: SharedGeos,
) {
  const topY = headRadius * 0.82;
  switch (def.headgear) {
    case 'crown': {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(headRadius * 0.85, 0.018, 8, 18),
        accentMat,
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = topY;
      crownGroup.add(band);
      for (let i = 0; i < 5; i++) {
        const ang = (i * Math.PI * 2) / 5;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.11, 5), accentMat);
        spire.position.set(
          Math.cos(ang) * headRadius * 0.82,
          topY + 0.06,
          Math.sin(ang) * headRadius * 0.82,
        );
        crownGroup.add(spire);
      }
      break;
    }
    case 'tiara': {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(headRadius * 0.9, 0.015, 8, 16, Math.PI),
        accentMat,
      );
      arc.position.set(0, headRadius * 0.45, headRadius * 0.32);
      arc.rotation.x = -0.35;
      crownGroup.add(arc);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), glowMat);
      gem.position.set(0, headRadius * 0.92, headRadius * 0.65);
      crownGroup.add(gem);
      break;
    }
    case 'horns': {
      [-1, 1].forEach((side) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.22, 7), accentMat);
        horn.position.set(side * headRadius * 0.78, topY + 0.06, 0.02);
        horn.rotation.z = -side * 0.58;
        horn.rotation.x = 0.22;
        crownGroup.add(horn);
      });
      break;
    }
    case 'helmet_crest': {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(headRadius * 1.07, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        primaryMat,
      );
      crownGroup.add(dome);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.12, headRadius * 1.85), accentMat);
      crest.position.set(0, topY + 0.05, -0.01);
      crownGroup.add(crest);
      break;
    }
    case 'iron_mask': {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 1.08, 16, 14), primaryMat);
      const faceplate = new THREE.Mesh(
        new THREE.BoxGeometry(headRadius * 1.22, headRadius * 1.38, headRadius * 0.42),
        secondaryMat,
      );
      faceplate.position.set(0, -0.005, headRadius * 0.78);
      crownGroup.add(shell, faceplate);
      break;
    }
    case 'cowl_ears': {
      const cowl = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 1.08, 14, 12), primaryMat);
      crownGroup.add(cowl);
      [-1, 1].forEach((side) => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.15, 5), primaryMat);
        ear.position.set(side * headRadius * 0.65, topY + 0.08, 0.01);
        ear.rotation.z = -side * 0.12;
        crownGroup.add(ear);
      });
      break;
    }
    case 'wizard_hat': {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(headRadius * 1.8, headRadius * 1.85, 0.025, 18), primaryMat);
      brim.position.y = topY;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(headRadius * 1.08, 0.34, 14), primaryMat);
      cone.position.set(0, topY + 0.17, -0.03);
      cone.rotation.x = -0.18;
      const band = new THREE.Mesh(new THREE.TorusGeometry(headRadius * 1.0, 0.018, 6, 16), accentMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = topY + 0.02;
      crownGroup.add(brim, cone, band);
      break;
    }
    case 'hood': {
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(headRadius * 1.24, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.72),
        primaryMat,
      );
      hood.position.set(0, 0.01, -0.02);
      hood.rotation.x = -0.25;
      crownGroup.add(hood);
      break;
    }
    case 'white_cap':
    case 'red_cap': {
      const capMat = getPooledMat(
        mats,
        def.headgear === 'red_cap' ? '#dc2626' : '#f8fafc',
        0.55,
        0.04,
      );
      const cap = new THREE.Mesh(geos.capCone, capMat);
      cap.scale.setScalar(headRadius / 0.115);
      cap.position.set(0, topY + 0.07, -0.02);
      cap.rotation.x = 0.42;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.42, 10, 10), capMat);
      bulb.position.set(0, topY + 0.16, 0.06);
      crownGroup.add(cap, bulb);
      break;
    }
    case 'aviator_goggles': {
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(headRadius * 1.06, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        getPooledMat(mats, '#78350f', 0.6, 0.1),
      );
      crownGroup.add(helmet);
      const rimMat = getPooledMat(mats, '#cbd5e1', 0.25, 0.85);
      const lensMat = getPooledMat(mats, '#38bdf8', 0.12, 0.2, 0.4);
      [-1, 1].forEach((side) => {
        const gog = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 12), rimMat);
        gog.rotation.x = Math.PI / 2;
        gog.position.set(side * headRadius * 0.44, headRadius * 0.48, headRadius * 0.88);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.034, 12), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.copy(gog.position);
        crownGroup.add(gog, lens);
      });
      break;
    }
    case 'dark_visor': {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 1.12, 16, 12), primaryMat);
      const flare = new THREE.Mesh(
        new THREE.CylinderGeometry(headRadius * 0.95, headRadius * 1.38, headRadius * 0.95, 14),
        primaryMat,
      );
      flare.position.set(0, -headRadius * 0.25, -0.02);
      const maskVisor = new THREE.Mesh(
        new THREE.BoxGeometry(headRadius * 1.3, 0.04, 0.06),
        getPooledMat(mats, '#09090b', 0.1, 0.9),
      );
      maskVisor.position.set(0, 0.02, headRadius * 1.0);
      crownGroup.add(dome, flare, maskVisor);
      break;
    }
    case 'dragon_crest': {
      for (let i = 0; i < 3; i++) {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.18 - i * 0.03, 5), accentMat);
        fin.position.set(0, topY + 0.04 - i * 0.03, 0.02 - i * 0.08);
        fin.rotation.x = -0.65;
        crownGroup.add(fin);
      }
      break;
    }
    case 'spiky_hair': {
      const hairMat =
        def.id.includes('coringa') || def.id.includes('joker')
          ? getPooledMat(mats, '#16a34a', 0.6, 0.05)
          : def.id.includes('merida')
            ? getPooledMat(mats, '#ea580c', 0.6, 0.05)
            : def.id.includes('hank')
              ? getPooledMat(mats, '#eab308', 0.6, 0.05)
              : getPooledMat(mats, '#18181b', 0.68, 0.04);
      for (let i = 0; i < 5; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 5), hairMat);
        const angle = ((i - 2) / 2) * 0.7;
        spike.position.set(Math.sin(angle) * headRadius * 0.65, topY + 0.03, Math.cos(angle) * 0.02);
        spike.rotation.z = -angle * 0.85;
        crownGroup.add(spike);
      }
      break;
    }
    case 'bow': {
      [-1, 1].forEach((side) => {
        const loop = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 8), accentMat);
        loop.position.set(side * 0.068, topY + 0.04, 0.02);
        loop.rotation.z = side * Math.PI * 0.45;
        crownGroup.add(loop);
      });
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), accentMat);
      knot.position.set(0, topY + 0.04, 0.02);
      crownGroup.add(knot);
      break;
    }
    case 'none':
      break;
  }
}

function attachWeapon(
  def: CharacterPieceDef,
  rightArm: THREE.Group,
  leftArm: THREE.Group,
  primaryMat: THREE.MeshStandardMaterial,
  secondaryMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  glowMat: THREE.MeshStandardMaterial,
  mats: PieceMaterialSet,
  geos: SharedGeos,
) {
  switch (def.weapon) {
    case 'sword': {
      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.026, 0.026), accentMat);
      hilt.position.set(0, 0.02, 0.14);
      const blade = new THREE.Mesh(geos.blade, mats.steelBlade);
      blade.position.set(0, 0.28, 0.19);
      blade.rotation.x = 0.2;
      rightArm.add(hilt, blade);
      break;
    }
    case 'lightsaber': {
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 10), mats.steelBlade);
      hilt.position.set(0, 0.0, 0.14);
      hilt.rotation.x = 0.28;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.62, 10), glowMat);
      beam.position.set(0, 0.36, 0.25);
      beam.rotation.x = 0.28;
      rightArm.add(hilt, beam);
      break;
    }
    case 'hammer': {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 8), accentMat);
      handle.position.set(0, 0.06, 0.15);
      handle.rotation.x = 0.38;
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.13, 0.22),
        def.id.includes('arlequina') ? primaryMat : mats.steelBlade,
      );
      head.position.set(0, 0.28, 0.24);
      head.rotation.x = 0.38;
      rightArm.add(handle, head);
      break;
    }
    case 'shield_throw': {
      const outer = new THREE.Mesh(geos.roundShield, secondaryMat);
      outer.position.set(0.04, -0.02, 0.14);
      outer.rotation.y = -0.35;
      const mid = new THREE.Mesh(geos.roundShield, accentMat);
      mid.scale.set(0.68, 0.68, 1.15);
      mid.position.copy(outer.position);
      mid.rotation.copy(outer.rotation);
      const core = new THREE.Mesh(geos.roundShield, primaryMat);
      core.scale.set(0.36, 0.36, 1.3);
      core.position.copy(outer.position);
      core.rotation.copy(outer.rotation);
      leftArm.add(outer, mid, core);
      break;
    }
    case 'wand': {
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.016, 0.42, 8),
        getPooledMat(mats, '#5c3a21', 0.65, 0.05),
      );
      stick.position.set(0, 0.06, 0.18);
      stick.rotation.x = 0.72;
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), glowMat);
      tip.position.set(0, 0.22, 0.32);
      rightArm.add(stick, tip);
      break;
    }
    case 'staff': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.78, 8), accentMat);
      pole.position.set(0, 0.12, 0.11);
      pole.rotation.x = 0.14;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), glowMat);
      orb.position.set(0, 0.53, 0.17);
      rightArm.add(pole, orb);
      break;
    }
    case 'bow_energy': {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.02, 8, 18, Math.PI),
        accentMat,
      );
      arc.position.set(0.04, 0.04, 0.16);
      arc.rotation.y = Math.PI / 2;
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.46, 6), glowMat);
      string.position.set(0.04, 0.04, 0.14);
      leftArm.add(arc, string);
      break;
    }
    case 'web_gauntlet':
    case 'repulsor': {
      const emitterR = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), glowMat);
      emitterR.position.set(0, -0.06, 0.14);
      const emitterL = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), glowMat);
      emitterL.position.set(0, -0.06, 0.14);
      rightArm.add(emitterR);
      leftArm.add(emitterL);
      break;
    }
    case 'claw_blades': {
      [rightArm, leftArm].forEach((arm) => {
        for (let i = -1; i <= 1; i++) {
          const claw = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.24, 5), glowMat);
          claw.position.set(i * 0.028, -0.08, 0.19);
          claw.rotation.x = Math.PI * 0.44;
          arm.add(claw);
        }
      });
      break;
    }
    case 'trident': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.72, 8), accentMat);
      shaft.position.set(0, 0.1, 0.12);
      shaft.rotation.x = 0.16;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.024, 0.024), accentMat);
      bar.position.set(0, 0.45, 0.18);
      rightArm.add(shaft, bar);
      for (let i = -1; i <= 1; i++) {
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.16, 5), glowMat);
        prong.position.set(i * 0.072, 0.54, 0.195);
        prong.rotation.x = 0.16;
        rightArm.add(prong);
      }
      break;
    }
    case 'plush_bunny': {
      const bunnyMat = getPooledMat(mats, '#38bdf8', 0.78, 0.02);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), bunnyMat);
      body.scale.set(0.88, 1.25, 0.78);
      body.position.set(0, -0.1, 0.16);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bunnyMat);
      head.position.set(0, 0.02, 0.17);
      const earL = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.12, 4, 6), bunnyMat);
      earL.position.set(-0.032, 0.13, 0.16);
      earL.rotation.z = 0.25;
      const earR = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.12, 4, 6), bunnyMat);
      earR.position.set(0.032, 0.13, 0.16);
      earR.rotation.z = -0.25;
      rightArm.add(body, head, earL, earR);
      break;
    }
    case 'fists': {
      const fistR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), primaryMat);
      fistR.position.set(0, -0.1, 0.12);
      const fistL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), primaryMat);
      fistL.position.set(0, -0.1, 0.12);
      rightArm.add(fistR);
      leftArm.add(fistL);
      break;
    }
    case 'scepter': {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 8), accentMat);
      rod.position.set(0, 0.08, 0.15);
      rod.rotation.x = 0.24;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), glowMat);
      star.position.set(0, 0.34, 0.21);
      rightArm.add(rod, star);
      break;
    }
    case 'axe': {
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.62, 8), secondaryMat);
      haft.position.set(0, 0.1, 0.14);
      haft.rotation.x = 0.26;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.18), mats.steelBlade);
      edge.position.set(0, 0.34, 0.22);
      edge.rotation.x = 0.26;
      rightArm.add(haft, edge);
      break;
    }
    case 'lasso': {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.019, 8, 20), glowMat);
      coil.position.set(0, -0.02, 0.16);
      coil.rotation.y = 0.55;
      rightArm.add(coil);
      break;
    }
    case 'gauntlet_gems': {
      const goldMat = getPooledMat(mats, '#f59e0b', 0.2, 0.92);
      const glove = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.21, 0.15), goldMat);
      glove.position.set(0, -0.06, 0.11);
      leftArm.add(glove);
      const gemColors = ['#ef4444', '#3b82f6', '#a855f7', '#22c55e', '#f97316'];
      gemColors.forEach((gc, i) => {
        const gem = new THREE.Mesh(
          new THREE.SphereGeometry(0.022, 6, 6),
          getPooledMat(mats, gc, 0.1, 0.2, 2.0),
        );
        gem.position.set((i - 2) * 0.026, -0.09, 0.19);
        leftArm.add(gem);
      });
      break;
    }
    case 'batarang': {
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.018), accentMat);
      wingL.position.set(-0.06, 0.02, 0.17);
      wingL.rotation.z = 0.38;
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.018), accentMat);
      wingR.position.set(0.06, 0.02, 0.17);
      wingR.rotation.z = -0.38;
      rightArm.add(wingL, wingR);
      break;
    }
    case 'dragon_breath':
    case 'none':
      break;
  }
}

export function buildLivingPiece(
  id: string,
  type: PieceSymbol,
  color: PieceColor,
  square: string,
  character: CharacterPieceDef,
  mats: PieceMaterialSet,
  idlePhase: number,
): LivingPieceRig {
  const geos = getSharedGeos();

  const baseMat = color === 'w' ? mats.whiteBase : mats.blackBase;
  const trimMat = color === 'w' ? mats.whiteTrim : mats.blackTrim;

  const isMetallic =
    character.silhouette === 'armored' || character.headgear === 'iron_mask';
  const primaryMat = getPooledMat(
    mats,
    character.colors.primary,
    isMetallic ? 0.26 : 0.42,
    isMetallic ? 0.68 : 0.12,
  );
  const secondaryMat = getPooledMat(
    mats,
    character.colors.secondary,
    0.38,
    isMetallic ? 0.52 : 0.15,
  );
  const accentMat = getPooledMat(mats, character.colors.accent, 0.28, 0.62);
  const skinMat = getPooledMat(mats, character.colors.skin || '#f3d2c1', 0.56, 0.04);
  const glowMat = getPooledMat(mats, character.colors.glow, 0.18, 0.1, 1.55);

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftArm = new THREE.Group();
  const crownGroup = new THREE.Group();
  let leftWing: THREE.Group | null = null;
  let rightWing: THREE.Group | null = null;
  let capeGroup: THREE.Group | null = null;
  let auraGroup: THREE.Group | null = null;

  // Ground contact shadow
  const shadowMesh = new THREE.Mesh(geos.shadowPlane, mats.contactShadowMat);
  shadowMesh.position.y = 0.008;
  shadowMesh.castShadow = false;
  shadowMesh.receiveShadow = false;
  root.add(shadowMesh);

  // Team-coded pedestal (unmistakable Ivory+Gold for White, Obsidian+Crimson for Black)
  const plinth = new THREE.Mesh(geos.plinth, baseMat);
  root.add(plinth);
  const collarRing = new THREE.Mesh(geos.baseRing, trimMat);
  collarRing.position.y = 0.095;
  root.add(collarRing);
  const lowerTeamRing = new THREE.Mesh(
    geos.teamRing,
    getPooledMat(mats, color === 'w' ? '#fef3c7' : '#ef4444', 0.25, 0.5, 0.55),
  );
  lowerTeamRing.position.y = 0.036;
  root.add(lowerTeamRing);

  // Front & back mini chess role emblem discs so chess piece identity is always clear from either camera side
  const badgeMat = getRoleBadgeMat(mats, type, color);
  const frontBadge = new THREE.Mesh(geos.badgeCircle, badgeMat);
  frontBadge.position.set(0, 0.095, 0.335);
  frontBadge.rotation.x = -0.52;
  const backBadge = new THREE.Mesh(geos.badgeCircle, badgeMat);
  backBadge.position.set(0, 0.095, -0.335);
  backBadge.rotation.y = Math.PI;
  backBadge.rotation.x = -0.52;
  root.add(frontBadge, backBadge);

  const charScale = character.scale ?? 1;
  bodyGroup.scale.setScalar(charScale);
  root.add(bodyGroup);
  bodyGroup.add(headGroup, rightArm, leftArm);
  headGroup.add(crownGroup);

  let headRadius = 0.115;
  let shoulderY = 0.52;
  let shoulderX = 0.19;
  let isDragon = false;

  switch (character.silhouette) {
    case 'titan': {
      headRadius = 0.11;
      shoulderY = 0.6;
      shoulderX = 0.27;
      const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.22, 10), secondaryMat);
      hips.position.y = 0.25;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.29), primaryMat);
      torso.position.y = 0.5;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.06, 0.3), accentMat);
      belt.position.y = 0.35;
      bodyGroup.add(hips, torso, belt);
      headGroup.position.set(0, 0.75, 0.04);
      break;
    }
    case 'winged_dragon': {
      isDragon = true;
      headRadius = 0.105;
      shoulderY = 0.5;
      shoulderX = 0.18;
      const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), primaryMat);
      haunch.scale.set(1.0, 0.9, 1.2);
      haunch.position.set(0, 0.31, -0.02);
      const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.34, 10), secondaryMat);
      belly.position.set(0, 0.44, 0.07);
      belly.rotation.x = 0.26;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.135, 0.32, 10), primaryMat);
      neck.position.set(0, 0.6, 0.09);
      neck.rotation.x = 0.32;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.48, 8), primaryMat);
      tail.position.set(0, 0.24, -0.28);
      tail.rotation.x = -1.18;
      bodyGroup.add(haunch, belly, neck, tail);

      headGroup.position.set(0, 0.77, 0.18);
      const skull = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.18), primaryMat);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.19), primaryMat);
      snout.position.set(0, -0.015, 0.15);
      const jawGlow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.14), glowMat);
      jawGlow.position.set(0, -0.055, 0.15);
      headGroup.add(skull, snout, jawGlow);
      [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), glowMat);
        eye.position.set(side * 0.072, 0.03, 0.07);
        headGroup.add(eye);
      });
      break;
    }
    case 'mage_robed': {
      headRadius = 0.11;
      shoulderY = 0.58;
      shoulderX = 0.19;
      const robe = new THREE.Mesh(geos.robeGeo, primaryMat);
      robe.position.y = 0.14;
      const stole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.25), secondaryMat);
      stole.position.set(0, 0.42, 0.02);
      bodyGroup.add(robe, stole);
      headGroup.position.set(0, 0.77, 0);
      break;
    }
    case 'princess_gown': {
      headRadius = 0.112;
      shoulderY = 0.62;
      shoulderX = 0.17;
      const gown = new THREE.Mesh(geos.gownGeo, primaryMat);
      gown.position.y = 0.14;
      const sash = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.022, 8, 18), secondaryMat);
      sash.rotation.x = Math.PI / 2;
      sash.position.y = 0.54;
      const bodiceGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), accentMat);
      bodiceGem.position.set(0, 0.62, 0.125);
      bodyGroup.add(gown, sash, bodiceGem);
      headGroup.position.set(0, 0.82, 0);
      break;
    }
    case 'small_folk': {
      headRadius = 0.148;
      shoulderY = 0.42;
      shoulderX = 0.16;
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.16, 12), secondaryMat);
      legs.position.y = 0.22;
      const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.145, 0.22, 12), primaryMat);
      tunic.position.y = 0.37;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 6, 14), accentMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.47;
      bodyGroup.add(legs, tunic, collar);
      headGroup.position.set(0, 0.6, 0);
      break;
    }
    case 'hound_ace': {
      isDragon = true;
      headRadius = 0.132;
      shoulderY = 0.42;
      shoulderX = 0.15;
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.2, 8, 12), primaryMat);
      body.position.y = 0.35;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 16), accentMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.48;
      bodyGroup.add(body, collar);

      headGroup.position.set(0, 0.61, 0.03);
      const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), skinMat);
      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), skinMat);
      muzzle.scale.set(0.92, 0.78, 1.38);
      muzzle.position.set(0, -0.02, 0.13);
      const nose = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 8),
        getPooledMat(mats, '#111827', 0.2, 0.1),
      );
      nose.position.set(0, 0.0, 0.255);
      headGroup.add(cranium, muzzle, nose);
      [-1, 1].forEach((side) => {
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.11, 4, 8), secondaryMat);
        ear.position.set(side * 0.135, -0.02, -0.02);
        ear.rotation.z = side * 0.22;
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(0.018, 8, 8),
          getPooledMat(mats, '#111827', 0.1, 0.1),
        );
        eye.position.set(side * 0.055, 0.04, 0.11);
        headGroup.add(ear, eye);
      });
      break;
    }
    case 'brawler': {
      headRadius = 0.14;
      shoulderY = 0.47;
      shoulderX = 0.17;
      const dress = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.195, 0.38, 14), primaryMat);
      dress.position.y = 0.34;
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.02, 6, 16), secondaryMat);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = 0.36;
      bodyGroup.add(dress, stripe);
      headGroup.position.set(0, 0.65, 0);
      break;
    }
    case 'speedster': {
      headRadius = 0.112;
      shoulderY = 0.54;
      shoulderX = 0.175;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.14, 0.24, 12), secondaryMat);
      lower.position.y = 0.27;
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.105, 0.26, 12), primaryMat);
      upper.position.set(0, 0.49, 0.02);
      upper.rotation.x = 0.14;
      const bolt = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), glowMat);
      bolt.position.set(0, 0.51, 0.16);
      bodyGroup.add(lower, upper, bolt);
      headGroup.position.set(0, 0.71, 0.04);
      break;
    }
    case 'saber_duelist': {
      headRadius = 0.112;
      shoulderY = 0.58;
      shoulderX = 0.19;
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.21, 0.32, 12), primaryMat);
      skirt.position.y = 0.3;
      const tunic = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.19), primaryMat);
      tunic.position.y = 0.55;
      const obi = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.065, 0.21), secondaryMat);
      obi.position.y = 0.43;
      const chestCtrl = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.03), accentMat);
      chestCtrl.position.set(0, 0.56, 0.105);
      bodyGroup.add(skirt, tunic, obi, chestCtrl);
      headGroup.position.set(0, 0.78, 0);
      break;
    }
    case 'caped':
    case 'armored':
    default: {
      headRadius = 0.114;
      shoulderY = 0.57;
      shoulderX = 0.2;
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.165, 0.26, 12), secondaryMat);
      legs.position.y = 0.27;
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.125, 0.3, 12), primaryMat);
      torso.position.y = 0.52;
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.022, 6, 16), accentMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.39;
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 0), glowMat);
      crest.scale.set(1.1, 1.0, 0.45);
      crest.position.set(0, 0.55, 0.16);
      bodyGroup.add(legs, torso, belt, crest);
      headGroup.position.set(0, 0.77, 0);
      break;
    }
  }

  // Standard humanoid head + luminous/expressive eyes
  if (!isDragon) {
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 16, 14), skinMat);
    headGroup.add(headMesh);

    const hasGlowingEyes =
      character.headgear === 'iron_mask' ||
      character.headgear === 'cowl_ears' ||
      character.silhouette === 'armored' ||
      character.silhouette === 'titan';
    const eyeMat = hasGlowingEyes
      ? glowMat
      : getPooledMat(mats, '#18181b', 0.12, 0.1);
    const eyeRadius = character.silhouette === 'small_folk' || character.silhouette === 'brawler' ? 0.02 : 0.018;
    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius, 8, 8), eyeMat);
      eye.position.set(side * headRadius * 0.36, headRadius * 0.12, headRadius * 0.92);
      headGroup.add(eye);
    });
  }

  attachHeadgear(
    character,
    crownGroup,
    primaryMat,
    secondaryMat,
    accentMat,
    glowMat,
    mats,
    headRadius,
    geos,
  );

  // Arms
  rightArm.position.set(-shoulderX, shoulderY, 0.02);
  leftArm.position.set(shoulderX, shoulderY, 0.02);
  const armGeo = new THREE.CapsuleGeometry(
    character.silhouette === 'titan' ? 0.068 : 0.044,
    character.silhouette === 'small_folk' ? 0.1 : 0.15,
    4,
    8,
  );
  const rLimb = new THREE.Mesh(armGeo, primaryMat);
  rLimb.position.y = -0.06;
  const lLimb = new THREE.Mesh(armGeo, primaryMat);
  lLimb.position.y = -0.06;
  rightArm.add(rLimb);
  leftArm.add(lLimb);

  attachWeapon(
    character,
    rightArm,
    leftArm,
    primaryMat,
    secondaryMat,
    accentMat,
    glowMat,
    mats,
    geos,
  );

  // Accessories
  const needsWings =
    character.accessory === 'wings' || character.silhouette === 'winged_dragon';
  if (needsWings) {
    const wingMat =
      character.silhouette === 'winged_dragon' ? secondaryMat : primaryMat;
    leftWing = new THREE.Group();
    leftWing.position.set(0.11, shoulderY, -0.1);
    const lwMesh = new THREE.Mesh(geos.wingGeo, wingMat);
    lwMesh.rotation.y = -0.35;
    leftWing.add(lwMesh);

    rightWing = new THREE.Group();
    rightWing.position.set(-0.11, shoulderY, -0.1);
    const rwMesh = new THREE.Mesh(geos.wingGeo, wingMat);
    rwMesh.scale.x = -1;
    rwMesh.rotation.y = 0.35;
    rightWing.add(rwMesh);

    bodyGroup.add(leftWing, rightWing);
  }

  if (character.accessory === 'cape') {
    capeGroup = new THREE.Group();
    capeGroup.position.set(0, shoulderY + 0.05, -0.12);
    const capeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.44, 0.025),
      secondaryMat,
    );
    capeMesh.position.set(0, -0.22, -0.04);
    capeMesh.rotation.x = 0.24;
    capeGroup.add(capeMesh);
    bodyGroup.add(capeGroup);
  } else if (character.accessory === 'scarf') {
    const neckWrap = new THREE.Mesh(
      new THREE.TorusGeometry(headRadius * 0.9, 0.028, 6, 16),
      accentMat,
    );
    neckWrap.rotation.x = Math.PI / 2;
    neckWrap.position.set(0, shoulderY + 0.07, 0);
    capeGroup = new THREE.Group();
    capeGroup.position.set(0, shoulderY + 0.05, -0.11);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.28, 0.022), accentMat);
    tail.position.set(0.03, -0.1, -0.08);
    tail.rotation.x = 0.65;
    capeGroup.add(tail);
    bodyGroup.add(neckWrap, capeGroup);
  } else if (character.accessory === 'shoulder_pads') {
    const rp = new THREE.Mesh(geos.pauldron, accentMat);
    rp.scale.setScalar(1.25);
    const lp = new THREE.Mesh(geos.pauldron, accentMat);
    lp.scale.setScalar(1.25);
    rightArm.add(rp);
    leftArm.add(lp);
  } else if (character.accessory === 'back_shield') {
    const bs = new THREE.Mesh(geos.roundShield, accentMat);
    bs.position.set(0, shoulderY - 0.04, -0.17);
    bodyGroup.add(bs);
  } else if (character.accessory === 'aura_ring') {
    auraGroup = new THREE.Group();
    auraGroup.position.set(0, shoulderY + 0.06, -0.13);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 8, 28), glowMat);
    auraGroup.add(ring);
    bodyGroup.add(auraGroup);
  } else if (character.accessory === 'tail' && !isDragon) {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.36, 7), primaryMat);
    tail.position.set(0, 0.24, -0.22);
    tail.rotation.x = -1.1;
    bodyGroup.add(tail);
  } else if (character.accessory === 'jetpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.1), secondaryMat);
    pack.position.set(0, shoulderY - 0.04, -0.16);
    bodyGroup.add(pack);
    [-0.065, 0.065].forEach((tx) => {
      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.1, 8), glowMat);
      nozzle.rotation.x = Math.PI;
      nozzle.position.set(tx, shoulderY - 0.19, -0.16);
      bodyGroup.add(nozzle);
    });
  }

  enableShadows(root);

  const baseFacingY = color === 'w' ? Math.PI : 0;
  root.rotation.y = baseFacingY;

  return {
    id,
    type,
    color,
    square,
    character,
    root,
    bodyGroup,
    headGroup,
    rightArm,
    leftArm,
    crownGroup,
    leftWing,
    rightWing,
    capeGroup,
    auraGroup,
    idlePhase,
    baseFacingY,
    isAlive: true,
    isAnimating: false,
  };
}
