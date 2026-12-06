import * as THREE from 'three';
import { SCENE_CONFIG, type TreeTheme } from '../../config/themes';

interface OrnamentSlot {
  base: THREE.Vector3;
  dir: THREE.Vector3;
  strength: number;
  phase: number;
  scale: number;
}

/**
 * Renders all metallic glowing ornaments in a single draw call via InstancedMesh.
 */
export class OrnamentsLayer {
  readonly mesh: THREE.InstancedMesh;
  private readonly geometry: THREE.SphereGeometry;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly slots: OrnamentSlot[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();

  constructor(theme: TreeTheme) {
    const cfg = SCENE_CONFIG.tree;
    const count = cfg.ornamentCount;

    this.geometry = new THREE.SphereGeometry(0.105, 16, 16);
    this.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x1e293b,
      emissiveIntensity: 0.85,
      metalness: 0.45,
      roughness: 0.2
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < count; i++) {
      const t = 0.14 + Math.random() * 0.72;
      const y = cfg.yMin + (cfg.yMax - cfg.yMin) * t;
      const rBase = THREE.MathUtils.lerp(cfg.baseRadius, cfg.topRadius, t);
      const radius = Math.max(0.16, rBase + (Math.random() * 2 - 1) * 0.1);
      const angle = Math.random() * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      const base = new THREE.Vector3(x, y, z);
      const dir = new THREE.Vector3(x, y - 1.0, z).normalize();

      this.slots.push({
        base,
        dir,
        strength: 1.0 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        scale: 0.85 + Math.random() * 0.35
      });

      this.dummy.position.copy(base);
      this.dummy.scale.setScalar(this.slots[i].scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.recolor(theme);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  recolor(theme: TreeTheme): void {
    const colors = theme.ornamentColors;
    for (let i = 0; i < this.slots.length; i++) {
      const hex = colors[Math.floor(Math.random() * colors.length)];
      this.tmpColor.setHex(hex);
      this.mesh.setColorAt(i, this.tmpColor);
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  update(time: number, explode: number, audio: number): void {
    const burst = explode + audio * 0.15;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      const dist = s.strength * burst;
      const wobble = 0.06 * Math.sin(time * 2.0 + s.phase);
      this.dummy.position.set(
        s.base.x + s.dir.x * dist,
        s.base.y + s.dir.y * dist + 0.18 * burst + wobble,
        s.base.z + s.dir.z * dist
      );
      const pulse = s.scale * (1 + audio * 0.22);
      this.dummy.scale.setScalar(pulse);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
