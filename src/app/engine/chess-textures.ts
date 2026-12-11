import * as THREE from 'three';
import type {ArenaTheme} from '../../shared/chess-types';

export interface ThemePalette {
  backgroundHex: number;
  fogHex: number;
  lightTileHex: number;
  lightTileVeinHex: string;
  darkTileHex: number;
  darkTileVeinHex: string;
  frameHex: number;
  trimHex: number;
  whitePrimaryHex: number;
  whiteAccentHex: number;
  whiteGlowHex: number;
  blackPrimaryHex: number;
  blackAccentHex: number;
  blackGlowHex: number;
}

export const ARENA_THEMES: Record<ArenaTheme, ThemePalette> = {
  obsidian_gold: {
    backgroundHex: 0x0b0a0d,
    fogHex: 0x0b0a0d,
    lightTileHex: 0xd8d0c3,
    lightTileVeinHex: '#b4a895',
    darkTileHex: 0x1b1921,
    darkTileVeinHex: '#2f2a3a',
    frameHex: 0x121016,
    trimHex: 0xd4a446,
    whitePrimaryHex: 0xebe3d5,
    whiteAccentHex: 0xdba94a,
    whiteGlowHex: 0xffd275,
    blackPrimaryHex: 0x222029,
    blackAccentHex: 0xb93838,
    blackGlowHex: 0xff5a47,
  },
  imperial_marble: {
    backgroundHex: 0x0e131b,
    fogHex: 0x0e131b,
    lightTileHex: 0xe7ecee,
    lightTileVeinHex: '#bcc7cf',
    darkTileHex: 0x213042,
    darkTileVeinHex: '#354b66',
    frameHex: 0x141d28,
    trimHex: 0xc9b06b,
    whitePrimaryHex: 0xf2f4f7,
    whiteAccentHex: 0x5ca4d6,
    whiteGlowHex: 0x7dd3fc,
    blackPrimaryHex: 0x1e2530,
    blackAccentHex: 0xd49a42,
    blackGlowHex: 0xfbbf24,
  },
  volcanic_bronze: {
    backgroundHex: 0x120b09,
    fogHex: 0x120b09,
    lightTileHex: 0xc9b49c,
    lightTileVeinHex: '#967c62',
    darkTileHex: 0x261816,
    darkTileVeinHex: '#4a261f',
    frameHex: 0x1a100e,
    trimHex: 0xc77438,
    whitePrimaryHex: 0xe6d7c3,
    whiteAccentHex: 0xe08e45,
    whiteGlowHex: 0xffa857,
    blackPrimaryHex: 0x1c1414,
    blackAccentHex: 0xc43b2b,
    blackGlowHex: 0xff5138,
  },
};

export function createMarbleTexture(
  baseColorHex: number,
  veinColor: string,
  maxAnisotropy: number,
  seedOffset = 0,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base = new THREE.Color(baseColorHex);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic stone noise
  for (let i = 0; i < 480; i++) {
    const x = ((Math.sin(i * 12.9898 + seedOffset) * 43758.5453) % 1 + 1) % 1;
    const y = ((Math.sin(i * 78.233 + seedOffset) * 23421.631) % 1 + 1) % 1;
    const r = 4 + (i % 14);
    ctx.fillStyle = veinColor;
    ctx.globalAlpha = 0.035;
    ctx.beginPath();
    ctx.arc(x * size, y * size, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Diagonal marble veins
  ctx.strokeStyle = veinColor;
  for (let v = 0; v < 7; v++) {
    ctx.globalAlpha = 0.14 + (v % 3) * 0.06;
    ctx.lineWidth = 1 + (v % 2) * 0.8;
    ctx.beginPath();
    let x = ((v * 43 + seedOffset * 17) % size);
    let y = 0;
    ctx.moveTo(x, y);
    for (let step = 1; step <= 10; step++) {
      y = (step / 10) * size;
      x += Math.sin(step * 1.3 + v + seedOffset) * 18;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Subtle carved bevel edge inset
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createRuneRingTexture(colorHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = colorHex;
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 10;

  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.82, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.arc(c, c, c * 0.68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 8 directional ticks
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(ang) * c * 0.68, c + Math.sin(ang) * c * 0.68);
    ctx.lineTo(c + Math.cos(ang) * c * 0.9, c + Math.sin(ang) * c * 0.9);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    6,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
