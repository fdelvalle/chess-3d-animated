import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {
  ArenaTheme,
  CameraPreset,
  CharacterPieceDef,
  MoveRecord,
  PieceColor,
  PieceSymbol,
  TeamLoadout,
  WeaponStyle,
} from '../../shared/chess-types';
import {
  getDefaultBlackLoadout,
  getDefaultWhiteLoadout,
} from '../../shared/factions';
import {ChessAudioSfx} from './audio-sfx';
import {
  ARENA_THEMES,
  createContactShadowTexture,
  createMarbleTexture,
  createRuneRingTexture,
  createSoftGlowTexture,
} from './chess-textures';
import {
  buildLivingPiece,
  createPieceMaterials,
  type LivingPieceRig,
  type PieceMaterialSet,
  updatePieceMaterialsPalette,
} from './piece-factory';
import {ChessVfxSystem, type ProjectileKind} from './vfx-system';

export interface SquareHighlightState {
  selectedSquare: string | null;
  legalTargets: Set<string>;
  captureTargets: Set<string>;
  lastMoveFrom: string | null;
  lastMoveTo: string | null;
  checkSquare: string | null;
}

interface TileData {
  square: string;
  col: number;
  row: number;
  isLight: boolean;
  mesh: THREE.Mesh;
  baseY: number;
  offsetY: number;
  velY: number;
  overlayMesh: THREE.Mesh;
  overlayMat: THREE.MeshBasicMaterial;
}

interface ActiveMoveAnimation {
  attacker: LivingPieceRig;
  defender: LivingPieceRig | null;
  rookPartner?: {
    rig: LivingPieceRig;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
  };
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  clashPos: THREE.Vector3;
  elapsed: number;
  duration: number;
  isCapture: boolean;
  launchTriggered: boolean;
  clashTriggered: boolean;
  secondHitTriggered: boolean;
  shatterTriggered: boolean;
  teleportBlinked: boolean;
  trailTimer: number;
  move: MoveRecord;
  onComplete: () => void;
}

interface DyingPieceAnim {
  rig: LivingPieceRig;
  elapsed: number;
  duration: number;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();

function hexStrToNumber(hex: string, fallback = 0xf59e0b): number {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return Number.isFinite(n) ? n : fallback;
}

function weaponToProjectile(weapon: WeaponStyle): ProjectileKind {
  switch (weapon) {
    case 'plush_bunny':
      return 'bunny';
    case 'shield_throw':
      return 'disc';
    case 'bow_energy':
      return 'bolt';
    case 'batarang':
      return 'crescent';
    default:
      return 'orb';
  }
}

function squareToColRow(square: string): {col: number; row: number} {
  const col = FILES.indexOf(square[0] ?? 'a');
  const rank = Number(square[1] ?? '1');
  const row = 8 - rank;
  return {col, row};
}

function squareToWorldPos(square: string, out = new THREE.Vector3()): THREE.Vector3 {
  const {col, row} = squareToColRow(square);
  return out.set(col - 3.5, 0, row - 3.5);
}

function shortestAngleLerp(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export class ChessArena3D {
  private readonly container: HTMLElement;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly clock = new THREE.Clock();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private readonly pieceMats: PieceMaterialSet;
  private readonly vfx: ChessVfxSystem;
  readonly audio = new ChessAudioSfx();

  private whiteLoadout: TeamLoadout = getDefaultWhiteLoadout();
  private blackLoadout: TeamLoadout = getDefaultBlackLoadout();

  private readonly tiles: TileData[] = [];
  private readonly hitBoxes: THREE.Mesh[] = [];
  private readonly piecesBySquare = new Map<string, LivingPieceRig>();
  private readonly dyingPieces: DyingPieceAnim[] = [];

  private lightTileMat!: THREE.MeshStandardMaterial;
  private darkTileMat!: THREE.MeshStandardMaterial;
  private frameMat!: THREE.MeshStandardMaterial;
  private trimMat!: THREE.MeshStandardMaterial;
  private lightTileTex!: THREE.CanvasTexture;
  private darkTileTex!: THREE.CanvasTexture;
  private runeTex: THREE.CanvasTexture;
  private glowTex: THREE.CanvasTexture;
  private contactShadowTex: THREE.CanvasTexture;

  private checkBeaconMesh: THREE.Mesh;
  private checkBeaconMat: THREE.MeshBasicMaterial;
  private brazierLights: THREE.PointLight[] = [];
  private ambientMotes!: THREE.Points;
  private ambientMotesGeo!: THREE.BufferGeometry;
  private ambientMotesMat!: THREE.PointsMaterial;

  private activeAnim: ActiveMoveAnimation | null = null;
  private animQueue: (() => void)[] = [];
  private highlightState: SquareHighlightState = {
    selectedSquare: null,
    legalTargets: new Set(),
    captureTargets: new Set(),
    lastMoveFrom: null,
    lastMoveTo: null,
    checkSquare: null,
  };

  private battleCameraEnabled = true;
  private cameraTransitionActive = false;
  private desiredCamPos = new THREE.Vector3(0, 7.6, 8.8);
  private desiredCamLook = new THREE.Vector3(0, 0.25, 0);
  private savedCamPos = new THREE.Vector3(0, 7.6, 8.8);
  private savedCamLook = new THREE.Vector3(0, 0.25, 0);
  private inBattleCam = false;
  private shakeIntensity = 0;

  private hoveredSquare: string | null = null;
  private lastHoverRaycast = 0;
  private pointerDownPos = {x: 0, y: 0};
  private frameId = 0;
  private disposed = false;
  private pieceIdCounter = 0;
  private currentTheme: ArenaTheme = 'obsidian_gold';

  onSquareClick: ((square: string) => void) | null = null;
  onWebglContextLost: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.container = container;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.appendChild(this.renderer.domElement);

    const palette = ARENA_THEMES[this.currentTheme];

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(palette.backgroundHex);
    this.scene.fog = new THREE.FogExp2(palette.fogHex, 0.036);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    this.camera.position.copy(this.desiredCamPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.desiredCamLook);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 4.6;
    this.controls.maxDistance = 17.5;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.enablePan = false;
    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
      this.inBattleCam = false;
    });

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.runeTex = createRuneRingTexture('#f59e0b');
    this.glowTex = createSoftGlowTexture();
    this.contactShadowTex = createContactShadowTexture();

    this.pieceMats = createPieceMaterials(palette, this.contactShadowTex);
    this.vfx = new ChessVfxSystem(this.scene, this.glowTex);

    this.checkBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.checkBeaconMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.46, 1.5, 24, 1, true),
      this.checkBeaconMat,
    );
    this.checkBeaconMesh.visible = false;
    this.scene.add(this.checkBeaconMesh);

    this.setupLighting();
    this.buildDynamicBoard(palette);
    this.buildAmbientMotes();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private getCharacterFor(color: PieceColor, type: PieceSymbol): CharacterPieceDef {
    return color === 'w' ? this.whiteLoadout.pieces[type] : this.blackLoadout.pieces[type];
  }

  setTeamLoadouts(
    white: TeamLoadout,
    black: TeamLoadout,
    boardGrid: ({type: PieceSymbol; color: PieceColor} | null)[][],
  ) {
    this.whiteLoadout = white;
    this.blackLoadout = black;
    this.syncBoardFromFen(boardGrid);
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0xaec6ea, 0x2b211a, 0.86);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4df, 2.25);
    keyLight.position.set(6.5, 11.5, 6.2);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    const d = 6.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88b0ff, 1.0);
    rimLight.position.set(-7, 6.5, -8);
    this.scene.add(rimLight);
  }

  private buildDynamicBoard(palette: typeof ARENA_THEMES.obsidian_gold) {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.lightTileTex = createMarbleTexture(
      palette.lightTileHex,
      palette.lightTileVeinHex,
      maxAniso,
      1,
    );
    this.darkTileTex = createMarbleTexture(
      palette.darkTileHex,
      palette.darkTileVeinHex,
      maxAniso,
      7,
    );

    this.lightTileMat = new THREE.MeshStandardMaterial({
      map: this.lightTileTex,
      roughness: 0.34,
      metalness: 0.08,
    });
    this.darkTileMat = new THREE.MeshStandardMaterial({
      map: this.darkTileTex,
      roughness: 0.42,
      metalness: 0.14,
    });
    this.frameMat = new THREE.MeshStandardMaterial({
      color: palette.frameHex,
      roughness: 0.55,
      metalness: 0.3,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: palette.trimHex,
      roughness: 0.25,
      metalness: 0.88,
    });

    const outerFrame = new THREE.Mesh(
      new THREE.BoxGeometry(8.9, 0.42, 8.9),
      this.frameMat,
    );
    outerFrame.position.y = -0.26;
    outerFrame.receiveShadow = true;
    this.scene.add(outerFrame);

    const goldRim = new THREE.Mesh(
      new THREE.BoxGeometry(8.46, 0.06, 8.46),
      this.trimMat,
    );
    goldRim.position.y = -0.04;
    goldRim.receiveShadow = true;
    this.scene.add(goldRim);

    const lowerStep = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.3, 9.6),
      this.frameMat,
    );
    lowerStep.position.y = -0.62;
    lowerStep.receiveShadow = true;
    this.scene.add(lowerStep);

    const brazierGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.48, 8);
    const brazierBowlGeo = new THREE.SphereGeometry(0.14, 12, 8);
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff8c2b,
      emissive: 0xff5a1f,
      emissiveIntensity: 2.4,
      roughness: 0.3,
    });
    const corners: [number, number][] = [
      [-4.45, -4.45],
      [4.45, -4.45],
      [-4.45, 4.45],
      [4.45, 4.45],
    ];
    for (const [cx, cz] of corners) {
      const pillar = new THREE.Mesh(brazierGeo, this.trimMat);
      pillar.position.set(cx, 0.12, cz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);

      const flameCore = new THREE.Mesh(brazierBowlGeo, emberMat);
      flameCore.position.set(cx, 0.4, cz);
      this.scene.add(flameCore);

      const bLight = new THREE.PointLight(0xff7d2b, 1.4, 5.5, 2);
      bLight.position.set(cx, 0.65, cz);
      this.scene.add(bLight);
      this.brazierLights.push(bLight);
    }

    const tileGeo = new THREE.BoxGeometry(0.95, 0.16, 0.95);
    const overlayGeo = new THREE.PlaneGeometry(0.88, 0.88);
    overlayGeo.rotateX(-Math.PI / 2);
    const hitGeo = new THREE.BoxGeometry(1, 0.25, 1);
    const hitMat = new THREE.MeshBasicMaterial({visible: false});

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const square = `${FILES[col]}${8 - row}`;
        const isLight = (row + col) % 2 === 0;
        const x = col - 3.5;
        const z = row - 3.5;
        const baseY = -0.08;

        const mesh = new THREE.Mesh(
          tileGeo,
          isLight ? this.lightTileMat : this.darkTileMat,
        );
        mesh.position.set(x, baseY, z);
        mesh.receiveShadow = true;
        this.scene.add(mesh);

        const overlayMat = new THREE.MeshBasicMaterial({
          map: this.runeTex,
          color: 0xf59e0b,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        const overlayMesh = new THREE.Mesh(overlayGeo, overlayMat);
        overlayMesh.position.set(x, 0.012, z);
        overlayMesh.visible = false;
        this.scene.add(overlayMesh);

        const hit = new THREE.Mesh(hitGeo, hitMat);
        hit.position.set(x, 0.06, z);
        hit.userData['square'] = square;
        hit.layers.set(1);
        this.scene.add(hit);
        this.hitBoxes.push(hit);

        this.tiles.push({
          square,
          col,
          row,
          isLight,
          mesh,
          baseY,
          offsetY: 0,
          velY: 0,
          overlayMesh,
          overlayMat,
        });
      }
    }

    this.raycaster.layers.set(1);
  }

  private buildAmbientMotes() {
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = 0.2 + Math.random() * 4.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    this.ambientMotesGeo = new THREE.BufferGeometry();
    this.ambientMotesGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3),
    );
    this.ambientMotesMat = new THREE.PointsMaterial({
      size: 0.09,
      color: 0xf5c469,
      map: this.glowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ambientMotes = new THREE.Points(
      this.ambientMotesGeo,
      this.ambientMotesMat,
    );
    this.scene.add(this.ambientMotes);
  }

  setTheme(theme: ArenaTheme) {
    this.currentTheme = theme;
    const palette = ARENA_THEMES[theme];
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.scene.background = new THREE.Color(palette.backgroundHex);
    this.scene.fog = new THREE.FogExp2(palette.fogHex, 0.036);

    const newLightTex = createMarbleTexture(
      palette.lightTileHex,
      palette.lightTileVeinHex,
      maxAniso,
      1,
    );
    const newDarkTex = createMarbleTexture(
      palette.darkTileHex,
      palette.darkTileVeinHex,
      maxAniso,
      7,
    );

    this.lightTileTex.dispose();
    this.darkTileTex.dispose();
    this.lightTileTex = newLightTex;
    this.darkTileTex = newDarkTex;

    this.lightTileMat.map = newLightTex;
    this.lightTileMat.needsUpdate = true;
    this.darkTileMat.map = newDarkTex;
    this.darkTileMat.needsUpdate = true;
    this.frameMat.color.setHex(palette.frameHex);
    this.trimMat.color.setHex(palette.trimHex);

    updatePieceMaterialsPalette(this.pieceMats, palette);
  }

  setBattleCameraEnabled(enabled: boolean) {
    this.battleCameraEnabled = enabled;
  }

  setCameraPreset(preset: CameraPreset) {
    this.inBattleCam = false;
    switch (preset) {
      case 'default':
        this.desiredCamPos.set(0, 7.6, 8.8);
        this.desiredCamLook.set(0, 0.25, 0);
        break;
      case 'white':
        this.desiredCamPos.set(0, 6.8, 8.9);
        this.desiredCamLook.set(0, 0.2, 0);
        break;
      case 'black':
        this.desiredCamPos.set(0, 6.8, -8.9);
        this.desiredCamLook.set(0, 0.2, 0);
        break;
      case 'top':
        this.desiredCamPos.set(0, 12.2, 1.4);
        this.desiredCamLook.set(0, 0, 0);
        break;
      case 'cinematic':
        this.desiredCamPos.set(6.8, 5.2, 7.2);
        this.desiredCamLook.set(0, 0.35, 0);
        break;
    }
    this.savedCamPos.copy(this.desiredCamPos);
    this.savedCamLook.copy(this.desiredCamLook);
    this.cameraTransitionActive = true;
  }

  syncBoardFromFen(
    boardGrid: ({type: PieceSymbol; color: PieceColor} | null)[][],
  ) {
    this.animQueue = [];
    this.activeAnim = null;

    for (const rig of this.piecesBySquare.values()) {
      this.scene.remove(rig.root);
    }
    this.piecesBySquare.clear();

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = boardGrid[r]?.[c];
        if (!cell) continue;
        const square = `${FILES[c]}${8 - r}`;
        const charDef = this.getCharacterFor(cell.color, cell.type);
        const rig = buildLivingPiece(
          `piece_${++this.pieceIdCounter}`,
          cell.type,
          cell.color,
          square,
          charDef,
          this.pieceMats,
          Math.random() * Math.PI * 2,
        );
        squareToWorldPos(square, rig.root.position);
        this.scene.add(rig.root);
        this.piecesBySquare.set(square, rig);
      }
    }
  }

  updateHighlights(state: SquareHighlightState) {
    this.highlightState = state;
    for (const tile of this.tiles) {
      const sq = tile.square;
      let visible = false;
      let color = 0xf59e0b;
      let opacity = 0;

      if (sq === state.selectedSquare) {
        visible = true;
        color = 0xfbbf24;
        opacity = 0.92;
      } else if (state.captureTargets.has(sq)) {
        visible = true;
        color = 0xef4444;
        opacity = 0.9;
      } else if (state.legalTargets.has(sq)) {
        visible = true;
        color = 0x38bdf8;
        opacity = 0.7;
      } else if (sq === state.lastMoveFrom || sq === state.lastMoveTo) {
        visible = true;
        color = 0xd97706;
        opacity = 0.36;
      } else if (sq === this.hoveredSquare) {
        visible = true;
        color = 0xfef3c7;
        opacity = 0.28;
      }

      tile.overlayMesh.visible = visible;
      tile.overlayMat.color.setHex(color);
      tile.overlayMat.opacity = opacity;
    }

    if (state.checkSquare) {
      const pos = squareToWorldPos(state.checkSquare, _vec3A);
      this.checkBeaconMesh.position.set(pos.x, 0.78, pos.z);
      this.checkBeaconMesh.visible = true;
    } else {
      this.checkBeaconMesh.visible = false;
    }
  }

  animateMove(
    move: MoveRecord,
    boardAfter: ({type: PieceSymbol; color: PieceColor} | null)[][],
    onFinished?: () => void,
  ) {
    const runMove = () => {
      const attacker = this.piecesBySquare.get(move.from);
      if (!attacker) {
        this.syncBoardFromFen(boardAfter);
        onFinished?.();
        return;
      }

      let captureSquare = move.to;
      if (move.flags.includes('e')) {
        const file = move.to[0]!;
        const rank =
          move.color === 'w' ? Number(move.to[1]) - 1 : Number(move.to[1]) + 1;
        captureSquare = `${file}${rank}`;
      }

      const defender = this.piecesBySquare.get(captureSquare) ?? null;
      const isCapture = Boolean(move.captured && defender);

      this.piecesBySquare.delete(move.from);
      if (defender) {
        this.piecesBySquare.delete(captureSquare);
      }

      let rookPartner: ActiveMoveAnimation['rookPartner'];
      if (move.flags.includes('k') || move.flags.includes('q')) {
        const rank = move.color === 'w' ? '1' : '8';
        const isKingside = move.flags.includes('k');
        const rookFrom = `${isKingside ? 'h' : 'a'}${rank}`;
        const rookTo = `${isKingside ? 'f' : 'd'}${rank}`;
        const rookRig = this.piecesBySquare.get(rookFrom);
        if (rookRig) {
          this.piecesBySquare.delete(rookFrom);
          rookRig.square = rookTo;
          rookRig.isAnimating = true;
          this.piecesBySquare.set(rookTo, rookRig);
          rookPartner = {
            rig: rookRig,
            startPos: squareToWorldPos(rookFrom, new THREE.Vector3()),
            endPos: squareToWorldPos(rookTo, new THREE.Vector3()),
          };
        }
      }

      attacker.square = move.to;
      attacker.isAnimating = true;
      this.piecesBySquare.set(move.to, attacker);

      const startPos = squareToWorldPos(move.from, new THREE.Vector3());
      const endPos = squareToWorldPos(move.to, new THREE.Vector3());

      const dir = endPos.clone().sub(startPos);
      const dist = dir.length() || 1;
      dir.divideScalar(dist);

      // Ranged styles stop slightly further back to show beams/projectiles/dragon fire clearly
      const atkStyle = attacker.character.attackStyle;
      const isRanged =
        atkStyle === 'energy_beam' ||
        atkStyle === 'projectile_volley' ||
        atkStyle === 'dragon_fire' ||
        atkStyle === 'arcane_nova';
      const standOff = isRanged ? Math.min(dist * 0.65, 1.35) : 0.62;
      const clashPos = endPos.clone().sub(dir.multiplyScalar(standOff));

      const moveStyle = attacker.character.moveStyle;
      this.audio.playMoveStyle(moveStyle);

      if (moveStyle === 'swing') {
        const skyAnchor = startPos.clone().lerp(endPos, 0.5).setY(5.6);
        const glowHex = hexStrToNumber(attacker.character.colors.glow, 0xe0f2fe);
        this.vfx.emitBeam(
          startPos.clone().setY(0.65),
          skyAnchor,
          glowHex,
          0.42,
          0.42,
        );
      }

      if (isCapture && this.battleCameraEnabled && !this.inBattleCam) {
        this.savedCamPos.copy(this.camera.position);
        this.savedCamLook.copy(this.controls.target);
        const mid = clashPos.clone().lerp(endPos, 0.55);
        const offset = this.camera.position
          .clone()
          .sub(this.controls.target)
          .normalize()
          .multiplyScalar(6.2);
        offset.y = Math.max(3.4, offset.y * 0.74);
        this.desiredCamLook.set(mid.x, 0.45, mid.z);
        this.desiredCamPos.copy(this.desiredCamLook).add(offset);
        this.cameraTransitionActive = true;
        this.inBattleCam = true;
      }

      this.activeAnim = {
        attacker,
        defender,
        rookPartner,
        startPos,
        endPos,
        clashPos,
        elapsed: 0,
        duration: isCapture ? 1.38 : moveStyle === 'dash' ? 0.36 : 0.52,
        isCapture,
        launchTriggered: false,
        clashTriggered: false,
        secondHitTriggered: false,
        shatterTriggered: false,
        teleportBlinked: false,
        trailTimer: 0,
        move,
        onComplete: () => {
          attacker.isAnimating = false;
          attacker.root.scale.setScalar(1);
          if (rookPartner) rookPartner.rig.isAnimating = false;

          if (move.promotion) {
            this.scene.remove(attacker.root);
            const charDef = this.getCharacterFor(move.color, move.promotion);
            const promoted = buildLivingPiece(
              `piece_${++this.pieceIdCounter}`,
              move.promotion,
              move.color,
              move.to,
              charDef,
              this.pieceMats,
              attacker.idlePhase,
            );
            promoted.root.position.copy(endPos);
            this.scene.add(promoted.root);
            this.piecesBySquare.set(move.to, promoted);
            const glowCol = hexStrToNumber(charDef.colors.glow);
            this.vfx.emitShockwave(endPos, glowCol, 2.5, 0.52);
            this.vfx.emitBurst(
              endPos.clone().setY(0.55),
              40,
              glowCol,
              3.6,
              3.0,
              0.85,
            );
          }

          if (this.inBattleCam) {
            this.desiredCamPos.copy(this.savedCamPos);
            this.desiredCamLook.copy(this.savedCamLook);
            this.cameraTransitionActive = true;
            this.inBattleCam = false;
          }

          onFinished?.();
        },
      };
    };

    if (this.activeAnim) {
      this.animQueue.push(runMove);
    } else {
      runMove();
    }
  }

  triggerTilePulse(worldX: number, worldZ: number, strength = 0.08) {
    for (const tile of this.tiles) {
      const dx = tile.col - 3.5 - worldX;
      const dz = tile.row - 3.5 - worldZ;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 2.4) {
        const falloff = 1 - dist / 2.4;
        tile.velY -= strength * falloff * 18;
      }
    }
  }

  triggerGameEndCelebration(winner: PieceColor | 'draw') {
    const colorHex =
      winner === 'w'
        ? hexStrToNumber(this.whiteLoadout.pieces.k.colors.glow, 0xffd275)
        : winner === 'b'
          ? hexStrToNumber(this.blackLoadout.pieces.k.colors.glow, 0xff5a47)
          : 0xfbbf24;

    this.vfx.emitBurst(new THREE.Vector3(0, 0.85, 0), 120, colorHex, 5.4, 3.2, 1.4);
    this.vfx.emitShockwave(new THREE.Vector3(0, 0.05, 0), colorHex, 7.6, 0.92);
  }

  private applyLocomotion(
    rig: LivingPieceRig,
    from: THREE.Vector3,
    to: THREE.Vector3,
    p: number,
    anim: ActiveMoveAnimation,
    dt: number,
    glowHex: number,
  ) {
    const style = rig.character.moveStyle;
    const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;

    if (rig.leftWing && rig.rightWing) {
      const flap = Math.sin(anim.elapsed * 18) * 0.58;
      rig.leftWing.rotation.y = flap;
      rig.rightWing.rotation.y = -flap;
    }
    if (rig.capeGroup) {
      rig.capeGroup.rotation.x = 0.55 + Math.sin(anim.elapsed * 14) * 0.14;
    }

    switch (style) {
      case 'fly': {
        rig.root.position.lerpVectors(from, to, ease);
        rig.root.position.y = Math.sin(p * Math.PI) * 1.15;
        rig.bodyGroup.rotation.x = Math.sin(p * Math.PI) * 0.42;
        if (anim.trailTimer > 0.04) {
          anim.trailTimer = 0;
          _vec3A.copy(rig.root.position).add(new THREE.Vector3(0, 0.25, 0));
          this.vfx.emitBurst(_vec3A, 4, glowHex, 1.1, 0.2, 0.35);
        }
        break;
      }
      case 'leap': {
        rig.root.position.lerpVectors(from, to, ease);
        rig.root.position.y = Math.sin(p * Math.PI) * 1.65;
        rig.bodyGroup.rotation.x = Math.cos(p * Math.PI) * -0.32;
        rig.rightArm.rotation.x = -Math.sin(p * Math.PI) * 0.9;
        rig.leftArm.rotation.x = -Math.sin(p * Math.PI) * 0.9;
        break;
      }
      case 'teleport': {
        if (p < 0.46) {
          const shrink = Math.max(0.02, 1 - p / 0.46);
          rig.root.position.copy(from);
          rig.root.scale.set(shrink, 1 + (1 - shrink) * 0.6, shrink);
          rig.root.rotation.y += dt * 16;
        } else {
          if (!anim.teleportBlinked) {
            anim.teleportBlinked = true;
            this.vfx.emitBurst(from.clone().setY(0.48), 26, glowHex, 2.8, 1.0, 0.48);
            this.vfx.emitShockwave(from, glowHex, 1.6, 0.32);
            this.vfx.emitBurst(to.clone().setY(0.48), 26, glowHex, 2.8, 1.0, 0.48);
            this.vfx.emitShockwave(to, glowHex, 1.8, 0.36);
          }
          const grow = Math.min(1, (p - 0.46) / 0.54);
          rig.root.position.copy(to);
          rig.root.scale.set(grow, 1 + (1 - grow) * 0.5, grow);
        }
        break;
      }
      case 'dash': {
        const dashEase = 1 - Math.pow(1 - p, 4);
        rig.root.position.lerpVectors(from, to, dashEase);
        rig.root.position.y = Math.sin(p * Math.PI) * 0.12;
        rig.bodyGroup.rotation.x = Math.sin(p * Math.PI) * 0.52;
        if (anim.trailTimer > 0.025) {
          anim.trailTimer = 0;
          _vec3A.copy(rig.root.position).setY(0.45);
          this.vfx.emitBurst(_vec3A, 6, glowHex, 1.8, 0.5, 0.28);
        }
        break;
      }
      case 'swing': {
        rig.root.position.lerpVectors(from, to, ease);
        rig.root.position.y = Math.sin(p * Math.PI) * 1.85;
        rig.bodyGroup.rotation.x = Math.sin(p * Math.PI) * 0.55;
        rig.rightArm.rotation.x = -2.3;
        break;
      }
      case 'hover_glide': {
        rig.root.position.lerpVectors(from, to, ease);
        rig.root.position.y = Math.sin(p * Math.PI) * 0.52;
        if (rig.auraGroup) rig.auraGroup.rotation.z += dt * 9;
        if (anim.trailTimer > 0.055) {
          anim.trailTimer = 0;
          _vec3A.copy(rig.root.position).setY(0.18);
          this.vfx.emitBurst(_vec3A, 3, glowHex, 0.9, -0.4, 0.42);
        }
        break;
      }
      case 'hop': {
        rig.root.position.lerpVectors(from, to, p);
        rig.root.position.y = Math.abs(Math.sin(p * Math.PI * 3)) * 0.52;
        rig.bodyGroup.rotation.z = Math.sin(p * Math.PI * 6) * 0.14;
        break;
      }
      case 'march':
      default: {
        rig.root.position.lerpVectors(from, to, ease);
        rig.bodyGroup.position.y = Math.abs(Math.sin(p * Math.PI * 4)) * 0.12;
        rig.rightArm.rotation.x = Math.sin(p * Math.PI * 4) * 0.42;
        rig.leftArm.rotation.x = -Math.sin(p * Math.PI * 4) * 0.36;
        break;
      }
    }
  }

  private shatterDefender(anim: ActiveMoveAnimation) {
    if (!anim.defender || anim.shatterTriggered) return;
    anim.shatterTriggered = true;
    const defColor = hexStrToNumber(anim.defender.character.colors.primary, 0x94a3b8);
    const defGlow = hexStrToNumber(anim.defender.character.colors.glow, 0xfbbf24);
    _vec3C.set(anim.endPos.x, 0.48, anim.endPos.z);
    this.vfx.emitBurst(_vec3C, 54, defColor, 3.8, 7.2, 0.92);
    this.vfx.emitBurst(_vec3C, 22, defGlow, 4.2, 4.6, 0.65);
    this.dyingPieces.push({rig: anim.defender, elapsed: 0, duration: 0.34});
  }

  private stepActiveAnimation(anim: ActiveMoveAnimation, dt: number) {
    anim.elapsed += dt;
    anim.trailTimer += dt;
    const t = Math.min(1, anim.elapsed / anim.duration);
    const {attacker, defender} = anim;
    const char = attacker.character;
    const glowHex = hexStrToNumber(char.colors.glow, 0xfbbf24);
    const primaryHex = hexStrToNumber(char.colors.primary, 0x38bdf8);
    const accentHex = hexStrToNumber(char.colors.accent, 0xf8fafc);

    const dx = anim.endPos.x - anim.startPos.x;
    const dz = anim.endPos.z - anim.startPos.z;
    const moveYaw = Math.atan2(dx, dz);

    if (!anim.isCapture) {
      attacker.root.rotation.y = shortestAngleLerp(
        attacker.root.rotation.y,
        moveYaw,
        0.24,
      );
      this.applyLocomotion(attacker, anim.startPos, anim.endPos, t, anim, dt, glowHex);

      if (t > 0.92 && !anim.clashTriggered && char.moveStyle === 'leap') {
        anim.clashTriggered = true;
        this.triggerTilePulse(anim.endPos.x, anim.endPos.z, 0.12);
        this.vfx.emitShockwave(anim.endPos, glowHex, 1.8, 0.38);
      }

      if (anim.rookPartner) {
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        anim.rookPartner.rig.root.position.lerpVectors(
          anim.rookPartner.startPos,
          anim.rookPartner.endPos,
          ease,
        );
      }

      if (t >= 1) {
        this.resetRigPose(attacker, anim.endPos);
        this.activeAnim = null;
        anim.onComplete();
      }
      return;
    }

    // --- CAPTURE BATTLE CHOREOGRAPHY ---
    const atkStyle = char.attackStyle;

    if (t < 0.36) {
      // Phase 1: Signature approach to engagement range
      const p = t / 0.36;
      attacker.root.rotation.y = shortestAngleLerp(
        attacker.root.rotation.y,
        moveYaw,
        0.32,
      );
      this.applyLocomotion(attacker, anim.startPos, anim.clashPos, p, anim, dt, glowHex);

      if (defender) {
        const defYaw = Math.atan2(-dx, -dz);
        defender.root.rotation.y = shortestAngleLerp(
          defender.root.rotation.y,
          defYaw,
          0.32,
        );
        defender.leftArm.rotation.x = -p * 0.78;
        defender.bodyGroup.rotation.x = -p * 0.14;
      }
    } else if (t < 0.74) {
      // Phase 2: Signature Character Attack!
      const p = (t - 0.36) / 0.38;
      attacker.root.scale.setScalar(1);
      _vec3B.set(anim.endPos.x, 0.56, anim.endPos.z);

      if (attacker.leftWing && attacker.rightWing) {
        const flap = Math.sin(p * Math.PI * 5) * 0.75;
        attacker.leftWing.rotation.y = flap;
        attacker.rightWing.rotation.y = -flap;
      }

      switch (atkStyle) {
        case 'energy_beam': {
          attacker.root.rotation.y = moveYaw;
          attacker.root.position.y = Math.sin(p * Math.PI) * 0.25;
          attacker.rightArm.rotation.x = -1.42;
          attacker.leftArm.rotation.x = -1.1;
          if (p >= 0.28 && !anim.clashTriggered) {
            anim.clashTriggered = true;
            this.audio.playAttackStyle(atkStyle);
            const origin = attacker.root.position.clone().setY(0.72);
            this.vfx.emitBeam(origin, _vec3B, glowHex, 0.42, 1.75);
            this.vfx.emitBeam(origin, _vec3B, 0xffffff, 0.28, 0.72);
            this.vfx.triggerFlash(_vec3B, glowHex, 12);
            this.vfx.emitBurst(_vec3B, 46, glowHex, 4.4, 5.2, 0.75);
            this.vfx.emitShockwave(anim.endPos, glowHex, 3.2, 0.48);
            this.triggerTilePulse(anim.endPos.x, anim.endPos.z, 0.14);
            this.shakeIntensity = 0.12;
            this.shatterDefender(anim);
          }
          break;
        }
        case 'dragon_fire': {
          attacker.root.rotation.y = moveYaw;
          attacker.root.position.y = Math.sin(p * Math.PI) * 0.75;
          attacker.headGroup.rotation.x = -0.25 + Math.sin(p * Math.PI) * 0.45;
          if (p >= 0.18 && p <= 0.78) {
            const mouth = attacker.root.position.clone().setY(0.84 + attacker.root.position.y * 0.3);
            this.vfx.emitDirectedStream(mouth, _vec3B, 7, glowHex, 5.2, 0.85);
            this.vfx.emitDirectedStream(mouth, _vec3B, 3, 0xffedd5, 4.4, 0.55);
          }
          if (p >= 0.22 && !anim.launchTriggered) {
            anim.launchTriggered = true;
            this.audio.playAttackStyle(atkStyle);
          }
          if (p >= 0.52 && !anim.clashTriggered) {
            anim.clashTriggered = true;
            this.vfx.triggerFlash(_vec3B, glowHex, 13);
            this.vfx.emitShockwave(anim.endPos, glowHex, 3.9, 0.55);
            this.triggerTilePulse(anim.endPos.x, anim.endPos.z, 0.16);
            this.shakeIntensity = 0.15;
            this.shatterDefender(anim);
          }
          break;
        }
        case 'lightsaber_duel': {
          attacker.root.rotation.y = moveYaw + p * Math.PI * 2;
          attacker.rightArm.rotation.x = -1.2 + Math.sin(p * Math.PI * 3) * 1.4;
          attacker.rightArm.rotation.z = -0.42;
          if (p >= 0.22 && !anim.launchTriggered) {
            anim.launchTriggered = true;
            this.audio.playAttackStyle(atkStyle);
            this.vfx.emitSlashArc(_vec3B, moveYaw, glowHex, 0.55, 0.3);
            this.vfx.emitBurst(_vec3B, 22, 0xffffff, 3.8, 5.5, 0.4);
          }
          if (p >= 0.52 && !anim.clashTriggered) {
            anim.clashTriggered = true;
            this.vfx.emitSlashArc(_vec3B, moveYaw + 1.1, glowHex, -0.55, 0.32);
            this.vfx.triggerFlash(_vec3B, glowHex, 12);
            this.vfx.emitShockwave(anim.endPos, glowHex, 3.1, 0.45);
            this.triggerTilePulse(anim.endPos.x, anim.endPos.z, 0.14);
            this.shakeIntensity = 0.13;
            this.shatterDefender(anim);
          }
          break;
        }
        case 'meteor_slam': {
          attacker.root.position.lerpVectors(anim.clashPos, anim.endPos, Math.min(1, p * 1.35));
          attacker.root.position.y = Math.sin(Math.min(1, p * 1.65) * Math.PI) * 2.05;
          attacker.rightArm.rotation.x = p < 0.55 ? -2.3 : 1.1;
          attacker.leftArm.rotation.x = p < 0.55 ? -2.3 : 1.1;
          if (p >= 0.56 && !anim.clashTriggered) {
            anim.clashTriggered = true;
            this.audio.playAttackStyle(atkStyle);
            this.vfx.triggerFlash(_vec3B, glowHex, 14);
            this.vfx.emitBurst(_vec3B, 68, glowHex, 5.2, 7.6, 0.85);
            this.vfx.emitShockwave(anim.endPos, glowHex, 4.8, 0.62);
            this.vfx.emitShockwave(anim.endPos, 0xffffff, 2.8, 0.4);
            this.triggerTilePulse(anim.endPos.x, anim.endPos.z, 0.24);
            this.shakeIntensity = 0.22;
            this.shatterDefender(anim);
          }
          break;
        }
        case 'projectile_volley': {
          attacker.root.rotation.y = moveYaw;
          attacker.rightArm.rotation.x = -1.5 + p * 2.6;
          if (p >= 0.18 && !anim.launchTriggered) {
            anim.launchTriggered = true;
            const origin = attacker.root.position.clone().setY(0.68);
            const pKind = weaponToProjectile(char.weapon);
            const projColor = pKind === 'bunny' ? 0x38bdf8 : primaryHex;
            this.vfx.emitProjectile(origin, _vec3B, projColor, accentHex, pKind, 0.24, 0.45);
          }
          if (p >= 0.58 && !anim.clashTriggered) {
            anim.clashTriggered = true;
            this.audio.playAttackStyle(atkStyle);
            this.vfx.triggerFlash(_vec3B, glowHex, 11);
            this.vfx.emitBurst(_vec3B, 48, glowHex, 4.3, 5.8, 0.72);
            this.vfx.emitShockwave(anim.endPos, glowHex, 3.2, 0.46);
            this.triggerTilePulse(anim.endPos.x, anim.endPos.z, 0.14);
            this.shakeIntensity = 0.12;
            this.shatterDefender(anim);
          }
          break;
        }
        case 'arcane_nova': {
          attacker.root.rotation.y = moveYaw;
          attacker.root.position.y = Math.sin(p * Math.PI) * 0.68;
          attacker.rightArm.rotation.x = -2.2;
          attacker.leftArm.rotation.x = -2.2;
          if (p >= 0.34 && !anim.clashTriggered) {
            anim.clashTriggered = true;
            this.audio.playAttackStyle(atkStyle);
            this.vfx.emitSkyPillar(anim.endPos, glowHex, 0.56);
            this.vfx.triggerFlash(_vec3B, glowHex, 15);
            this.vfx.emitBurst(_vec3B, 64, glowHex, 4.8, 3.8, 0.9);
            this.vfx.emitShockwave(anim.endPos, glowHex, 4.4, 0.6);
            this.vfx.emitShockwave(anim.endPos, 0xffffff, 2.5, 0.36);
            this.triggerTilePulse(anim.endPos.x, anim.endPos.z, 0.19);
            this.shakeIntensity = 0.18;
            this.shatterDefender(anim);
          }
          break;
        }
        case 'sonic_whirl': {
          attacker.root.position.lerpVectors(anim.clashPos, anim.endPos, Math.min(1, p * 1.2));
          attacker.root.rotation.y = moveYaw + p * Math.PI * 4;
          attacker.rightArm.rotation.z = -1.25;
          attacker.leftArm.rotation.z = 1.25;
          if (p >= 0.25 && !anim.secondHitTriggered) {
            anim.secondHitTriggered = true;
            this.vfx.emitShockwave(attacker.root.position, accentHex, 2.2, 0.34);
          }
          if (p >= 0.5 && !anim.clashTriggered) {
            anim.clashTriggered = true;
            this.audio.playAttackStyle(atkStyle);
            this.vfx.triggerFlash(_vec3B, glowHex, 11);
            this.vfx.emitBurst(_vec3B, 50, glowHex, 4.6, 4.2, 0.76);
            this.vfx.emitShockwave(anim.endPos, glowHex, 3.7, 0.5);
            this.triggerTilePulse(anim.endPos.x, anim.endPos.z, 0.15);
            this.shakeIntensity = 0.12;
            this.shatterDefender(anim);
          }
          break;
        }
        case 'slash_combo':
        default: {
          attacker.root.rotation.y = moveYaw + Math.sin(p * Math.PI * 2) * 0.9;
          attacker.rightArm.rotation.x = -1.3 + p * 2.5;
          attacker.bodyGroup.rotation.x = p * 0.28;
          if (p >= 0.25 && !anim.secondHitTriggered) {
            anim.secondHitTriggered = true;
            this.vfx.emitSlashArc(_vec3B, moveYaw - 0.5, glowHex, 0.4, 0.26);
          }
          if (p >= 0.48 && !anim.clashTriggered) {
            anim.clashTriggered = true;
            this.audio.playAttackStyle(atkStyle);
            this.vfx.emitSlashArc(_vec3B, moveYaw + 0.5, 0xffffff, -0.4, 0.28);
            this.vfx.triggerFlash(_vec3B, glowHex, 11);
            this.vfx.emitBurst(_vec3B, 46, glowHex, 4.2, 6.0, 0.72);
            this.vfx.emitShockwave(anim.endPos, glowHex, 3.0, 0.46);
            this.triggerTilePulse(anim.endPos.x, anim.endPos.z, 0.13);
            this.shakeIntensity = 0.11;
            this.shatterDefender(anim);
          }
          break;
        }
      }
    } else {
      // Phase 3: Victor glides/steps onto captured tile & settles into idle poise
      const p = (t - 0.74) / 0.26;
      const ease = 1 - Math.pow(1 - p, 2);
      attacker.root.position.lerp(anim.endPos, ease);
      attacker.root.position.y = THREE.MathUtils.lerp(attacker.root.position.y, 0, ease);
      attacker.bodyGroup.rotation.set(
        THREE.MathUtils.lerp(attacker.bodyGroup.rotation.x, 0, ease),
        0,
        THREE.MathUtils.lerp(attacker.bodyGroup.rotation.z, 0, ease),
      );
      attacker.headGroup.rotation.x = THREE.MathUtils.lerp(attacker.headGroup.rotation.x, 0, ease);
      attacker.rightArm.rotation.set(
        THREE.MathUtils.lerp(attacker.rightArm.rotation.x, 0, ease),
        0,
        THREE.MathUtils.lerp(attacker.rightArm.rotation.z, 0, ease),
      );
      attacker.leftArm.rotation.set(
        THREE.MathUtils.lerp(attacker.leftArm.rotation.x, 0, ease),
        0,
        THREE.MathUtils.lerp(attacker.leftArm.rotation.z, 0, ease),
      );
    }

    if (t >= 1) {
      this.shatterDefender(anim);
      this.resetRigPose(attacker, anim.endPos);
      this.activeAnim = null;
      anim.onComplete();
    }
  }

  private resetRigPose(rig: LivingPieceRig, pos: THREE.Vector3) {
    rig.root.position.copy(pos);
    rig.root.position.y = 0;
    rig.root.scale.setScalar(1);
    rig.bodyGroup.position.y = 0;
    rig.bodyGroup.rotation.set(0, 0, 0);
    rig.headGroup.rotation.set(0, 0, 0);
    rig.rightArm.rotation.set(0, 0, 0);
    rig.leftArm.rotation.set(0, 0, 0);
    if (rig.capeGroup) rig.capeGroup.rotation.x = 0;
  }

  private bindEvents() {
    const canvas = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownPos = {x: e.clientX, y: e.clientY};
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - this.lastHoverRaycast < 45) return;
      this.lastHoverRaycast = now;

      const rect = canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitBoxes, false);
      const sq = hits.length > 0 ? String(hits[0]!.object.userData['square']) : null;
      if (sq !== this.hoveredSquare) {
        this.hoveredSquare = sq;
        canvas.style.cursor = sq ? 'pointer' : 'grab';
        this.updateHighlights(this.highlightState);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return;

      const rect = canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitBoxes, false);
      if (hits.length > 0) {
        const sq = String(hits[0]!.object.userData['square']);
        this.onSquareClick?.(sq);
      }
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(this.container.clientWidth, 320);
      const h = Math.max(this.container.clientHeight, 240);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.onWebglContextLost?.();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('webglcontextlost', onContextLost);
    window.addEventListener('resize', onResize);

    this.cleanupListeners = () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('resize', onResize);
    };
  }

  private cleanupListeners: (() => void) | null = null;

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      this.updateScene(dt, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateScene(dt: number, elapsed: number) {
    for (const rig of this.piecesBySquare.values()) {
      if (rig.isAnimating) continue;
      const t = elapsed * 2.2 + rig.idlePhase;
      const isSelected = rig.square === this.highlightState.selectedSquare;
      const hovers =
        rig.character.moveStyle === 'hover_glide' ||
        rig.character.silhouette === 'winged_dragon';

      rig.bodyGroup.position.y =
        Math.sin(t) * (hovers ? 0.036 : 0.018) + (isSelected ? 0.14 : hovers ? 0.04 : 0);
      rig.bodyGroup.rotation.x = Math.sin(t * 0.7) * 0.025;
      rig.headGroup.rotation.y = Math.sin(t * 0.48) * 0.09;
      rig.rightArm.rotation.x = Math.sin(t * 0.9) * 0.06;
      rig.leftArm.rotation.x = -Math.sin(t * 0.9) * 0.05;

      if (rig.leftWing && rig.rightWing) {
        const wingBeat = Math.sin(t * 2.0) * 0.24;
        rig.leftWing.rotation.y = wingBeat;
        rig.rightWing.rotation.y = -wingBeat;
      }
      if (rig.capeGroup) {
        rig.capeGroup.rotation.x = Math.sin(t * 1.4) * 0.08;
      }
      if (rig.auraGroup) {
        rig.auraGroup.rotation.z += dt * 1.4;
      }

      rig.root.rotation.y = shortestAngleLerp(
        rig.root.rotation.y,
        rig.baseFacingY,
        1 - Math.exp(-8 * dt),
      );
      rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, 0, 12, dt);
    }

    if (this.activeAnim) {
      this.stepActiveAnimation(this.activeAnim, dt);
    } else if (this.animQueue.length > 0) {
      const next = this.animQueue.shift()!;
      next();
    }

    for (let i = this.dyingPieces.length - 1; i >= 0; i--) {
      const d = this.dyingPieces[i]!;
      d.elapsed += dt;
      const p = Math.min(1, d.elapsed / d.duration);
      d.rig.bodyGroup.rotation.x = -p * 1.15;
      d.rig.root.scale.setScalar(Math.max(0.01, 1 - p));
      d.rig.root.position.y = -p * 0.16;
      if (p >= 1) {
        this.scene.remove(d.rig.root);
        this.dyingPieces.splice(i, 1);
      }
    }

    for (const tile of this.tiles) {
      const force = -160 * tile.offsetY - 14 * tile.velY;
      tile.velY += force * dt;
      tile.offsetY += tile.velY * dt;
      tile.mesh.position.y = tile.baseY + tile.offsetY;
    }

    for (let i = 0; i < this.brazierLights.length; i++) {
      const bl = this.brazierLights[i]!;
      bl.intensity = 1.35 + Math.sin(elapsed * 9.5 + i * 2.1) * 0.28;
    }
    this.ambientMotes.rotation.y = elapsed * 0.035;

    if (this.checkBeaconMesh.visible) {
      this.checkBeaconMat.opacity = 0.28 + Math.sin(elapsed * 7) * 0.18;
    }

    this.vfx.update(dt);

    if (this.cameraTransitionActive) {
      const k = 1 - Math.exp(-4.8 * dt);
      this.camera.position.lerp(this.desiredCamPos, k);
      this.controls.target.lerp(this.desiredCamLook, k);

      if (
        this.camera.position.distanceToSquared(this.desiredCamPos) < 0.002 &&
        this.controls.target.distanceToSquared(this.desiredCamLook) < 0.002
      ) {
        this.cameraTransitionActive = false;
      }
    }

    if (this.shakeIntensity > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
    }

    this.controls.update();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners?.();
    this.audio.dispose();
    this.vfx.dispose();
    this.controls.dispose();
    this.lightTileTex.dispose();
    this.darkTileTex.dispose();
    this.runeTex.dispose();
    this.glowTex.dispose();
    this.contactShadowTex.dispose();
    this.ambientMotesGeo.dispose();
    this.ambientMotesMat.dispose();
    for (const m of this.pieceMats.pool.values()) m.dispose();
    for (const t of this.pieceMats.badgeTextures.values()) t.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
