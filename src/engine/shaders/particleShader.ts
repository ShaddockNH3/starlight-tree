import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 aDir;
  attribute float aStrength;
  attribute float aPhase;
  attribute float aSize;

  uniform float uTime;
  uniform float uExplode;
  uniform float uAudio;
  uniform float uPixelRatio;
  uniform float uBaseSize;
  uniform float uFloatAmp;
  uniform float uFloatSpeed;
  uniform float uDriftScale;
  uniform float uSwirl;

  varying vec3 vColor;

  void main() {
    vColor = color;

    float phase = aPhase;
    float t = uTime * uFloatSpeed + phase;
    vec3 floatOffset = vec3(
      sin(t) * uFloatAmp,
      cos(t * 0.85) * uFloatAmp,
      sin(t * 0.7 + 1.3) * uFloatAmp * 0.6
    );

    float explodeDist = aStrength * (uExplode + uAudio * 0.18) * uDriftScale;
    vec3 displaced = position + aDir * explodeDist + floatOffset;

    // Gentle tangential swirl during burst or music pulse
    float angle = (uExplode * 0.65 + uAudio * 0.25) * uSwirl * (0.4 + 0.6 * sin(phase));
    float s = sin(angle);
    float c = cos(angle);
    displaced.xz = mat2(c, -s, s, c) * displaced.xz;

    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = clamp(11.0 / max(2.2, -mvPosition.z), 0.45, 2.2);
    float pulse = 1.0 + uAudio * 0.28 + uExplode * 0.12;
    gl_PointSize = min(22.0 * uPixelRatio, uBaseSize * aSize * uPixelRatio * depthScale * pulse);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  uniform float uGlowBoost;
  varying vec3 vColor;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Balanced luminous core + soft mist halo (avoids blowing out brightness)
    float mist = smoothstep(0.5, 0.0, d);
    float halo = exp(-d * d * 12.5);
    float core = smoothstep(0.2, 0.0, d);
    float alpha = (mist * 0.14 + halo * 0.28 + core * 0.20) * uOpacity * uGlowBoost;
    vec3 finalColor = vColor * (0.76 + core * 0.42);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export interface ParticleMaterialOptions {
  baseSize: number;
  floatAmp: number;
  floatSpeed: number;
  driftScale?: number;
  swirl?: number;
  opacity?: number;
  glowBoost?: number;
  pixelRatio: number;
}

export function createParticleMaterial(opts: ParticleMaterialOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uExplode: { value: 0 },
      uAudio: { value: 0 },
      uPixelRatio: { value: opts.pixelRatio },
      uBaseSize: { value: opts.baseSize },
      uFloatAmp: { value: opts.floatAmp },
      uFloatSpeed: { value: opts.floatSpeed },
      uDriftScale: { value: opts.driftScale ?? 1.0 },
      uSwirl: { value: opts.swirl ?? 1.0 },
      uOpacity: { value: opts.opacity ?? 1.0 },
      uGlowBoost: { value: opts.glowBoost ?? 1.0 }
    }
  });
}
