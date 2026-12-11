import * as THREE from 'three';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface Shockwave {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  age: number;
  duration: number;
  maxScale: number;
}

interface EnergyBeam {
  mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  age: number;
  duration: number;
  baseRadius: number;
}

interface SlashArc {
  mesh: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  age: number;
  duration: number;
}

export type ProjectileKind = 'orb' | 'disc' | 'bolt' | 'bunny' | 'crescent';

interface Projectile {
  group: THREE.Group;
  materials: THREE.Material[];
  from: THREE.Vector3;
  to: THREE.Vector3;
  arcHeight: number;
  age: number;
  duration: number;
  spinSpeed: number;
}

const MAX_PARTICLES = 780;
const _upVec = new THREE.Vector3(0, 1, 0);
const _tmpDir = new THREE.Vector3();
const _tmpCol = new THREE.Color();

export class ChessVfxSystem {
  private readonly scene: THREE.Scene;
  private readonly particles: Particle[] = [];
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly points: THREE.Points;
  private readonly pointsGeo: THREE.BufferGeometry;
  private readonly pointsMat: THREE.PointsMaterial;

  private readonly shockwaves: Shockwave[] = [];
  private readonly beams: EnergyBeam[] = [];
  private readonly slashArcs: SlashArc[] = [];
  private readonly projectiles: Projectile[] = [];

  private readonly ringGeo = new THREE.RingGeometry(0.18, 0.29, 32);
  private readonly beamGeo = new THREE.CylinderGeometry(0.04, 0.08, 1, 12, 1, true);
  private readonly slashGeo = new THREE.TorusGeometry(0.55, 0.045, 8, 24, Math.PI * 1.15);
  private readonly orbGeo = new THREE.OctahedronGeometry(0.11, 1);
  private readonly discGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.04, 18);
  private readonly boltGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8);

  readonly flashLight: THREE.PointLight;
  private flashIntensity = 0;

  constructor(scene: THREE.Scene, glowTex: THREE.CanvasTexture) {
    this.scene = scene;
    this.ringGeo.rotateX(-Math.PI / 2);
    this.boltGeo.rotateX(Math.PI / 2);

    const positions = new Float32Array(MAX_PARTICLES * 3);
    const colors = new Float32Array(MAX_PARTICLES * 3);
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.colAttr = new THREE.BufferAttribute(colors, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);

    this.pointsGeo = new THREE.BufferGeometry();
    this.pointsGeo.setAttribute('position', this.posAttr);
    this.pointsGeo.setAttribute('color', this.colAttr);

    this.pointsMat = new THREE.PointsMaterial({
      size: 0.25,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.pointsGeo, this.pointsMat);
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    this.flashLight = new THREE.PointLight(0xffb347, 0, 8.5, 2);
    this.flashLight.position.set(0, 1.5, 0);
    this.scene.add(this.flashLight);
  }

  emitBurst(
    origin: THREE.Vector3,
    count: number,
    colorHex: number,
    speed = 3.2,
    gravity = 5.5,
    maxLife = 0.75,
  ) {
    _tmpCol.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.78;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.particles.push({
        x: origin.x + (Math.random() - 0.5) * 0.16,
        y: origin.y + Math.random() * 0.18,
        z: origin.z + (Math.random() - 0.5) * 0.16,
        vx: Math.sin(phi) * Math.cos(theta) * spd,
        vy: Math.cos(phi) * spd + 1.05,
        vz: Math.sin(phi) * Math.sin(theta) * spd,
        r: _tmpCol.r,
        g: _tmpCol.g,
        b: _tmpCol.b,
        life: 0,
        maxLife: maxLife * (0.7 + Math.random() * 0.5),
        gravity,
      });
    }
  }

  emitDirectedStream(
    origin: THREE.Vector3,
    target: THREE.Vector3,
    count: number,
    colorHex: number,
    speed = 4.6,
    spread = 0.9,
  ) {
    _tmpCol.setHex(colorHex);
    _tmpDir.copy(target).sub(origin).normalize();
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const spd = speed * (0.65 + Math.random() * 0.55);
      this.particles.push({
        x: origin.x + (Math.random() - 0.5) * 0.12,
        y: origin.y + (Math.random() - 0.5) * 0.12,
        z: origin.z + (Math.random() - 0.5) * 0.12,
        vx: _tmpDir.x * spd + (Math.random() - 0.5) * spread,
        vy: _tmpDir.y * spd + (Math.random() - 0.35) * spread * 0.7,
        vz: _tmpDir.z * spd + (Math.random() - 0.5) * spread,
        r: _tmpCol.r,
        g: _tmpCol.g,
        b: _tmpCol.b,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.25,
        gravity: -0.6,
      });
    }
  }

  emitShockwave(origin: THREE.Vector3, colorHex: number, maxScale = 3.8, duration = 0.55) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(origin.x, 0.04, origin.z);
    mesh.scale.setScalar(0.35);
    this.scene.add(mesh);
    this.shockwaves.push({mesh, age: 0, duration, maxScale});
  }

  emitBeam(
    from: THREE.Vector3,
    to: THREE.Vector3,
    colorHex: number,
    duration = 0.34,
    radius = 1.15,
  ) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.beamGeo, mat);
    const dist = Math.max(0.05, from.distanceTo(to));
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.scale.set(radius, dist, radius);

    _tmpDir.copy(to).sub(from).normalize();
    mesh.quaternion.setFromUnitVectors(_upVec, _tmpDir);

    this.scene.add(mesh);
    this.beams.push({mesh, age: 0, duration, baseRadius: radius});
  }

  emitSkyPillar(target: THREE.Vector3, colorHex: number, duration = 0.52) {
    const top = new THREE.Vector3(target.x, 7.2, target.z);
    const bottom = new THREE.Vector3(target.x, 0.02, target.z);
    this.emitBeam(top, bottom, colorHex, duration, 3.6);
    this.emitBeam(top, bottom, 0xffffff, duration * 0.72, 1.4);
  }

  emitSlashArc(
    center: THREE.Vector3,
    yaw: number,
    colorHex: number,
    tilt = 0.45,
    duration = 0.28,
  ) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.position.copy(center);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw;
    mesh.rotation.x = Math.PI / 2 + tilt;
    this.scene.add(mesh);
    this.slashArcs.push({mesh, age: 0, duration});
  }

  emitProjectile(
    from: THREE.Vector3,
    to: THREE.Vector3,
    colorHex: number,
    accentHex: number,
    kind: ProjectileKind,
    duration = 0.34,
    arcHeight = 0.42,
  ) {
    const group = new THREE.Group();
    const materials: THREE.Material[] = [];

    const mainMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.4,
    });
    const accMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.5,
      roughness: 0.25,
      metalness: 0.5,
    });
    materials.push(mainMat, accMat);

    if (kind === 'disc') {
      group.add(new THREE.Mesh(this.discGeo, mainMat));
      const inner = new THREE.Mesh(this.discGeo, accMat);
      inner.scale.set(0.62, 1.15, 0.62);
      group.add(inner);
    } else if (kind === 'bunny') {
      const body = new THREE.Mesh(this.orbGeo, mainMat);
      body.scale.set(0.9, 1.25, 0.75);
      const earL = new THREE.Mesh(this.orbGeo, mainMat);
      earL.scale.set(0.35, 1.35, 0.3);
      earL.position.set(-0.06, 0.19, 0);
      earL.rotation.z = 0.22;
      const earR = new THREE.Mesh(this.orbGeo, mainMat);
      earR.scale.set(0.35, 1.35, 0.3);
      earR.position.set(0.06, 0.19, 0);
      earR.rotation.z = -0.22;
      group.add(body, earL, earR);
    } else if (kind === 'bolt') {
      group.add(new THREE.Mesh(this.boltGeo, mainMat));
      group.lookAt(to);
    } else if (kind === 'crescent') {
      const wingL = new THREE.Mesh(this.boltGeo, mainMat);
      wingL.scale.set(1.4, 0.45, 0.55);
      wingL.position.set(-0.08, 0, 0);
      wingL.rotation.y = 0.45;
      const wingR = new THREE.Mesh(this.boltGeo, mainMat);
      wingR.scale.set(1.4, 0.45, 0.55);
      wingR.position.set(0.08, 0, 0);
      wingR.rotation.y = -0.45;
      group.add(wingL, wingR);
    } else {
      group.add(new THREE.Mesh(this.orbGeo, mainMat));
    }

    group.position.copy(from);
    this.scene.add(group);
    this.projectiles.push({
      group,
      materials,
      from: from.clone(),
      to: to.clone(),
      arcHeight,
      age: 0,
      duration,
      spinSpeed: kind === 'bolt' ? 0 : 18,
    });
  }

  triggerFlash(origin: THREE.Vector3, colorHex: number, intensity = 9.5) {
    this.flashLight.position.set(origin.x, origin.y + 0.5, origin.z);
    this.flashLight.color.setHex(colorHex);
    this.flashIntensity = intensity;
    this.flashLight.intensity = intensity;
  }

  update(dt: number) {
    // 1. Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.03) {
        p.y = 0.03;
        p.vy = Math.abs(p.vy) * 0.35;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
    }

    const posArr = this.posAttr.array as Float32Array;
    const colArr = this.colAttr.array as Float32Array;
    const activeCount = this.particles.length;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (i < activeCount) {
        const p = this.particles[i]!;
        const fade = Math.max(0, 1 - p.life / p.maxLife);
        posArr[i * 3] = p.x;
        posArr[i * 3 + 1] = p.y;
        posArr[i * 3 + 2] = p.z;
        colArr[i * 3] = p.r * fade;
        colArr[i * 3 + 1] = p.g * fade;
        colArr[i * 3 + 2] = p.b * fade;
      } else {
        posArr[i * 3] = 0;
        posArr[i * 3 + 1] = -999;
        posArr[i * 3 + 2] = 0;
        colArr[i * 3] = 0;
        colArr[i * 3 + 1] = 0;
        colArr[i * 3 + 2] = 0;
      }
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;

    // 2. Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i]!;
      sw.age += dt;
      const t = sw.age / sw.duration;
      if (t >= 1) {
        this.scene.remove(sw.mesh);
        sw.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      sw.mesh.scale.setScalar(0.35 + ease * sw.maxScale);
      sw.mesh.material.opacity = (1 - t) * 0.88;
    }

    // 3. Beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]!;
      b.age += dt;
      const t = b.age / b.duration;
      if (t >= 1) {
        this.scene.remove(b.mesh);
        b.mesh.material.dispose();
        this.beams.splice(i, 1);
        continue;
      }
      const pulse = 1 - t;
      b.mesh.scale.x = pulse * b.baseRadius;
      b.mesh.scale.z = pulse * b.baseRadius;
      b.mesh.material.opacity = pulse;
    }

    // 4. Slash arcs
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      const s = this.slashArcs[i]!;
      s.age += dt;
      const t = s.age / s.duration;
      if (t >= 1) {
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.slashArcs.splice(i, 1);
        continue;
      }
      s.mesh.rotation.z += dt * 11;
      s.mesh.scale.setScalar(0.85 + t * 0.7);
      s.mesh.material.opacity = (1 - t) * 0.95;
    }

    // 5. Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i]!;
      pr.age += dt;
      const t = pr.age / pr.duration;
      if (t >= 1) {
        this.scene.remove(pr.group);
        for (const m of pr.materials) m.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }
      pr.group.position.lerpVectors(pr.from, pr.to, t);
      pr.group.position.y += Math.sin(t * Math.PI) * pr.arcHeight;
      if (pr.spinSpeed > 0) {
        pr.group.rotation.y += dt * pr.spinSpeed;
        pr.group.rotation.x += dt * pr.spinSpeed * 0.5;
      }
    }

    // 6. Flash light
    if (this.flashIntensity > 0.01) {
      this.flashIntensity = THREE.MathUtils.damp(this.flashIntensity, 0, 12, dt);
      this.flashLight.intensity = this.flashIntensity;
    } else {
      this.flashLight.intensity = 0;
    }
  }

  dispose() {
    this.pointsGeo.dispose();
    this.pointsMat.dispose();
    this.ringGeo.dispose();
    this.beamGeo.dispose();
    this.slashGeo.dispose();
    this.orbGeo.dispose();
    this.discGeo.dispose();
    this.boltGeo.dispose();
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      sw.mesh.material.dispose();
    }
    for (const b of this.beams) {
      this.scene.remove(b.mesh);
      b.mesh.material.dispose();
    }
    for (const s of this.slashArcs) {
      this.scene.remove(s.mesh);
      s.mesh.material.dispose();
    }
    for (const pr of this.projectiles) {
      this.scene.remove(pr.group);
      for (const m of pr.materials) m.dispose();
    }
    this.scene.remove(this.points);
    this.scene.remove(this.flashLight);
  }
}
