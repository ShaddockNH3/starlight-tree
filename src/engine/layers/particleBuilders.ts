import * as THREE from 'three';
import { SCENE_CONFIG, type BeaconShape, type TreeTheme } from '../../config/themes';
import { sampleShapeMask } from '../samplers/maskSampler';
import { createParticleMaterial } from '../shaders/particleShader';

export interface ParticleLayer {
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  material: THREE.ShaderMaterial;
  recolor: (theme: TreeTheme) => void;
  dispose: () => void;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function createGeometryWithAttributes(
  positions: Float32Array,
  colors: Float32Array,
  dirs: Float32Array,
  strengths: Float32Array,
  phases: Float32Array,
  sizes: Float32Array
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
  geom.setAttribute('aStrength', new THREE.BufferAttribute(strengths, 1));
  geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geom;
}

export function createCanopyLayer(
  theme: TreeTheme,
  pixelRatio: number,
  densityScale = 1
): ParticleLayer {
  const cfg = SCENE_CONFIG.tree;
  const n = Math.max(2000, Math.round(cfg.canopyCount * densityScale));

  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const dir = new Float32Array(n * 3);
  const strength = new Float32Array(n);
  const phase = new Float32Array(n);
  const sizes = new Float32Array(n);
  const isOrnamentFlag = new Uint8Array(n);
  const tmpDir = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  for (let i = 0; i < n; i++) {
    // Power > 1 shifts density downward toward the wider base of the cone
    const t = Math.pow(Math.random(), 1.32);
    const y = cfg.yMin + (cfg.yMax - cfg.yMin) * t;
    const rBase = THREE.MathUtils.lerp(cfg.baseRadius, cfg.topRadius, t);
    const noise = (Math.random() * 2 - 1) * cfg.radialNoise * rBase;
    const radius = Math.max(0.04, rBase + noise);
    const angle = Math.random() * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const i3 = i * 3;
    pos[i3] = x;
    pos[i3 + 1] = y;
    pos[i3 + 2] = z;

    tmpDir.set(x, y - 1.1, z).normalize();
    dir[i3] = tmpDir.x;
    dir[i3 + 1] = tmpDir.y;
    dir[i3 + 2] = tmpDir.z;

    strength[i] = 1.0 + Math.random() * 1.5;
    phase[i] = Math.random() * Math.PI * 2;

    const isOrn = Math.random() < cfg.ornamentRatio;
    isOrnamentFlag[i] = isOrn ? 1 : 0;
    sizes[i] = isOrn ? 1.1 + Math.random() * 0.5 : 0.75 + Math.random() * 0.55;

    const hex = isOrn ? pickRandom(theme.ornamentColors) : pickRandom(theme.leafColors);
    tmpColor.setHex(hex);
    col[i3] = tmpColor.r;
    col[i3 + 1] = tmpColor.g;
    col[i3 + 2] = tmpColor.b;
  }

  const geom = createGeometryWithAttributes(pos, col, dir, strength, phase, sizes);
  const mat = createParticleMaterial({
    baseSize: 3.55,
    floatAmp: 0.085,
    floatSpeed: 1.4,
    driftScale: 1.0,
    swirl: 1.0,
    pixelRatio
  });
  const points = new THREE.Points(geom, mat);
  points.renderOrder = 3;

  return {
    points,
    material: mat,
    recolor(nextTheme: TreeTheme) {
      const attr = geom.getAttribute('color') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < n; i++) {
        const hex = isOrnamentFlag[i]
          ? pickRandom(nextTheme.ornamentColors)
          : pickRandom(nextTheme.leafColors);
        tmpColor.setHex(hex);
        const i3 = i * 3;
        arr[i3] = tmpColor.r;
        arr[i3 + 1] = tmpColor.g;
        arr[i3 + 2] = tmpColor.b;
      }
      attr.needsUpdate = true;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    }
  };
}

export function createTrunkLayer(theme: TreeTheme, pixelRatio: number): ParticleLayer {
  const n = SCENE_CONFIG.tree.trunkCount;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const dir = new Float32Array(n * 3);
  const strength = new Float32Array(n);
  const phase = new Float32Array(n);
  const sizes = new Float32Array(n);
  const hueOffset = new Float32Array(n);
  const lightOffset = new Float32Array(n);
  const tmpDir = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  for (let i = 0; i < n; i++) {
    const t = Math.random();
    const y = 0.05 + 1.35 * t;
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.24 * (1 - 0.35 * t) * (0.78 + 0.42 * Math.random());
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const i3 = i * 3;
    pos[i3] = x;
    pos[i3 + 1] = y;
    pos[i3 + 2] = z;

    tmpDir.set(x * 0.35, 1.0, z * 0.35).normalize();
    dir[i3] = tmpDir.x;
    dir[i3 + 1] = tmpDir.y;
    dir[i3 + 2] = tmpDir.z;

    strength[i] = 0.5 + Math.random() * 0.6;
    phase[i] = Math.random() * Math.PI * 2;
    sizes[i] = 0.8 + Math.random() * 0.45;
    hueOffset[i] = (Math.random() - 0.5) * 0.03;
    lightOffset[i] = (Math.random() - 0.5) * 0.08;

    tmpColor.setHex(theme.trunkColor).offsetHSL(hueOffset[i], 0, lightOffset[i]);
    col[i3] = tmpColor.r;
    col[i3 + 1] = tmpColor.g;
    col[i3 + 2] = tmpColor.b;
  }

  const geom = createGeometryWithAttributes(pos, col, dir, strength, phase, sizes);
  const mat = createParticleMaterial({
    baseSize: 2.95,
    floatAmp: 0.035,
    floatSpeed: 1.8,
    driftScale: 0.7,
    swirl: 0.5,
    pixelRatio
  });
  const points = new THREE.Points(geom, mat);
  points.renderOrder = 2;

  return {
    points,
    material: mat,
    recolor(nextTheme: TreeTheme) {
      const attr = geom.getAttribute('color') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < n; i++) {
        tmpColor.setHex(nextTheme.trunkColor).offsetHSL(hueOffset[i], 0, lightOffset[i]);
        const i3 = i * 3;
        arr[i3] = tmpColor.r;
        arr[i3 + 1] = tmpColor.g;
        arr[i3 + 2] = tmpColor.b;
      }
      attr.needsUpdate = true;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    }
  };
}

export function createGroundSnowLayer(
  theme: TreeTheme,
  pixelRatio: number,
  densityScale = 1
): ParticleLayer {
  const n = Math.max(1200, Math.round(SCENE_CONFIG.tree.groundSnowCount * densityScale));
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const dir = new Float32Array(n * 3);
  const strength = new Float32Array(n);
  const phase = new Float32Array(n);
  const sizes = new Float32Array(n);
  const lightOffset = new Float32Array(n);
  const tmpDir = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  for (let i = 0; i < n; i++) {
    const radius = THREE.MathUtils.lerp(1.5, 3.85, Math.pow(Math.random(), 0.9));
    const angle = Math.random() * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = 0.06 + (Math.random() - 0.5) * 0.08;

    const i3 = i * 3;
    pos[i3] = x;
    pos[i3 + 1] = y;
    pos[i3 + 2] = z;

    tmpDir.set(x, 0.12, z).normalize();
    dir[i3] = tmpDir.x;
    dir[i3 + 1] = tmpDir.y;
    dir[i3 + 2] = tmpDir.z;

    strength[i] = 0.4 + Math.random() * 0.65;
    phase[i] = Math.random() * Math.PI * 2;
    sizes[i] = 0.65 + Math.random() * 0.65;
    lightOffset[i] = (Math.random() - 0.5) * 0.08;

    tmpColor.setHex(theme.snowColor).offsetHSL(0, 0, lightOffset[i]);
    col[i3] = tmpColor.r;
    col[i3 + 1] = tmpColor.g;
    col[i3 + 2] = tmpColor.b;
  }

  const geom = createGeometryWithAttributes(pos, col, dir, strength, phase, sizes);
  const mat = createParticleMaterial({
    baseSize: 2.75,
    floatAmp: 0.055,
    floatSpeed: 1.25,
    driftScale: 0.75,
    swirl: 0.6,
    opacity: 0.84,
    pixelRatio
  });
  const points = new THREE.Points(geom, mat);
  points.renderOrder = 2;

  return {
    points,
    material: mat,
    recolor(nextTheme: TreeTheme) {
      const attr = geom.getAttribute('color') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < n; i++) {
        tmpColor.setHex(nextTheme.snowColor).offsetHSL(0, 0, lightOffset[i]);
        const i3 = i * 3;
        arr[i3] = tmpColor.r;
        arr[i3 + 1] = tmpColor.g;
        arr[i3 + 2] = tmpColor.b;
      }
      attr.needsUpdate = true;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    }
  };
}

export function createAmbientSnowLayer(
  theme: TreeTheme,
  pixelRatio: number,
  densityScale = 1
): ParticleLayer {
  const n = Math.max(400, Math.round(SCENE_CONFIG.tree.ambientSnowCount * densityScale));
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const dir = new Float32Array(n * 3);
  const strength = new Float32Array(n);
  const phase = new Float32Array(n);
  const sizes = new Float32Array(n);
  const tmpDir = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  for (let i = 0; i < n; i++) {
    const r = 3.2 + Math.random() * 6.5;
    const theta = Math.random() * Math.PI * 2;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r - 1.5;
    const y = Math.random() * 8.2;

    const i3 = i * 3;
    pos[i3] = x;
    pos[i3 + 1] = y;
    pos[i3 + 2] = z;

    tmpDir.set(x, 0.3, z).normalize();
    dir[i3] = tmpDir.x;
    dir[i3 + 1] = tmpDir.y;
    dir[i3 + 2] = tmpDir.z;

    strength[i] = 0.5 + Math.random() * 0.9;
    phase[i] = Math.random() * Math.PI * 2;
    sizes[i] = 0.55 + Math.random() * 0.85;

    tmpColor.setHex(theme.snowColor);
    col[i3] = tmpColor.r;
    col[i3 + 1] = tmpColor.g;
    col[i3 + 2] = tmpColor.b;
  }

  const geom = createGeometryWithAttributes(pos, col, dir, strength, phase, sizes);
  const mat = createParticleMaterial({
    baseSize: 2.8,
    floatAmp: 0.24,
    floatSpeed: 0.65,
    driftScale: 1.2,
    swirl: 0.9,
    opacity: 0.55,
    pixelRatio
  });
  const points = new THREE.Points(geom, mat);
  points.renderOrder = 1;

  return {
    points,
    material: mat,
    recolor(nextTheme: TreeTheme) {
      const attr = geom.getAttribute('color') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      tmpColor.setHex(nextTheme.snowColor);
      for (let i = 0; i < n; i++) {
        const i3 = i * 3;
        arr[i3] = tmpColor.r;
        arr[i3 + 1] = tmpColor.g;
        arr[i3 + 2] = tmpColor.b;
      }
      attr.needsUpdate = true;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    }
  };
}

export function createBeaconLayer(
  shape: BeaconShape,
  theme: TreeTheme,
  pixelRatio: number,
  customText = '2026',
  densityScale = 1
): ParticleLayer {
  const cfg = SCENE_CONFIG.tree;
  const isText = shape === 'text';
  const baseCount = isText ? 3400 : cfg.beaconCount;
  const n = Math.max(900, Math.round(baseCount * densityScale));
  const sampled = sampleShapeMask(shape, n, customText);

  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const dir = new Float32Array(n * 3);
  const strength = new Float32Array(n);
  const phase = new Float32Array(n);
  const sizes = new Float32Array(n);
  const tmpDir = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  const scaleX = isText ? cfg.beaconRadius * 2.05 : cfg.beaconRadius;
  const scaleY = isText ? cfg.beaconRadius * 0.6 : cfg.beaconRadius;

  for (let i = 0; i < n; i++) {
    const p = sampled[i];
    // Centered at (0, 0, 0) in local beaconGroup space for accurate billboard lookAt & scale pivot
    const x = p.x * scaleX;
    const y = p.y * scaleY;
    const z = isText ? (Math.random() - 0.5) * 0.02 : (Math.random() - 0.5) * 0.08;

    const i3 = i * 3;
    pos[i3] = x;
    pos[i3 + 1] = y;
    pos[i3 + 2] = z;

    tmpDir.set(x, y, z * 0.4).normalize();
    dir[i3] = tmpDir.x;
    dir[i3 + 1] = tmpDir.y;
    dir[i3 + 2] = tmpDir.z;

    strength[i] = 0.3 + Math.random() * 0.55;
    phase[i] = Math.random() * Math.PI * 2;
    sizes[i] = isText
      ? p.mist
        ? 1.55 + Math.random() * 1.15
        : 0.74 + Math.random() * 0.32
      : 0.8 + Math.random() * 0.55;

    tmpColor.setHex(pickRandom(theme.beaconColors));
    col[i3] = tmpColor.r;
    col[i3 + 1] = tmpColor.g;
    col[i3 + 2] = tmpColor.b;
  }

  const geom = createGeometryWithAttributes(pos, col, dir, strength, phase, sizes);
  const mat = createParticleMaterial({
    baseSize: isText ? 2.15 : 2.85,
    floatAmp: isText ? 0.013 : 0.028,
    floatSpeed: 2.1,
    driftScale: 0.5,
    swirl: isText ? 0.16 : 0.25,
    opacity: isText ? 0.86 : 1.0,
    pixelRatio
  });
  const points = new THREE.Points(geom, mat);
  points.renderOrder = 5;

  return {
    points,
    material: mat,
    recolor(nextTheme: TreeTheme) {
      const attr = geom.getAttribute('color') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < n; i++) {
        tmpColor.setHex(pickRandom(nextTheme.beaconColors));
        const i3 = i * 3;
        arr[i3] = tmpColor.r;
        arr[i3 + 1] = tmpColor.g;
        arr[i3 + 2] = tmpColor.b;
      }
      attr.needsUpdate = true;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    }
  };
}
