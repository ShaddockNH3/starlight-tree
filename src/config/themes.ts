export type ThemeId = 'ice' | 'gold' | 'aurora' | 'sakura';
export type BeaconShape = 'star' | 'heart' | 'snow' | 'text';

export interface TreeTheme {
  id: ThemeId;
  name: string;
  swatch: string;
  backgroundHex: number;
  backdropCss: string;
  leafColors: number[];
  ornamentColors: number[];
  trunkColor: number;
  snowColor: number;
  beaconColors: number[];
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
}

export const TREE_THEMES: Record<ThemeId, TreeTheme> = {
  ice: {
    id: 'ice',
    name: '冰蓝星夜',
    swatch: '#38bdf8',
    backgroundHex: 0x050c16,
    backdropCss: 'radial-gradient(circle at 50% 42%, #0c1f3d 0%, #050c16 72%)',
    leafColors: [0x7bc6ff, 0x5aa6ff, 0x8fd1ff, 0xc7e8ff],
    ornamentColors: [0xff4b81, 0xffc857, 0x4deeea, 0xffffa1, 0xc792ea, 0xff9a00],
    trunkColor: 0x7ba6c8,
    snowColor: 0xcfe2f5,
    beaconColors: [0xfff7d1, 0xffe7a3, 0xffcf6f],
    bloomStrength: 0.38,
    bloomRadius: 0.36,
    bloomThreshold: 0.56
  },
  gold: {
    id: 'gold',
    name: '暖金圣诞',
    swatch: '#fbbf24',
    backgroundHex: 0x090704,
    backdropCss: 'radial-gradient(circle at 50% 42%, #241a0b 0%, #090704 72%)',
    leafColors: [0x34d399, 0x10b981, 0x6ee7b7, 0xfde68a],
    ornamentColors: [0xf43f5e, 0xfbbf24, 0xffffff, 0xfb923c, 0xfde047],
    trunkColor: 0xa16207,
    snowColor: 0xfef3c7,
    beaconColors: [0xfffbeb, 0xfde68a, 0xf59e0b],
    bloomStrength: 0.4,
    bloomRadius: 0.38,
    bloomThreshold: 0.54
  },
  aurora: {
    id: 'aurora',
    name: '极光星云',
    swatch: '#e879f9',
    backgroundHex: 0x070512,
    backdropCss: 'radial-gradient(circle at 50% 42%, #1d113a 0%, #070512 72%)',
    leafColors: [0xa78bfa, 0x38bdf8, 0xf0abfc, 0x5eead4],
    ornamentColors: [0x2dd4bf, 0xf472b6, 0xfde047, 0x818cf8, 0xffffff],
    trunkColor: 0x7c3aed,
    snowColor: 0xe0e7ff,
    beaconColors: [0xfaf5ff, 0xe9d5ff, 0x67e8f9],
    bloomStrength: 0.42,
    bloomRadius: 0.38,
    bloomThreshold: 0.54
  },
  sakura: {
    id: 'sakura',
    name: '樱粉星愿',
    swatch: '#fda4af',
    backgroundHex: 0x0d060b,
    backdropCss: 'radial-gradient(circle at 50% 42%, #2c1222 0%, #0d060b 72%)',
    leafColors: [0xfda4af, 0xf472b6, 0xffe4e6, 0xfbcfe8],
    ornamentColors: [0xfef08a, 0xffffff, 0xfb7185, 0xf0abfc, 0xfde68a],
    trunkColor: 0xbe185d,
    snowColor: 0xfff1f2,
    beaconColors: [0xfff1f2, 0xfef08a, 0xf9a8d4],
    bloomStrength: 0.4,
    bloomRadius: 0.36,
    bloomThreshold: 0.55
  }
};

export const SCENE_CONFIG = {
  camera: {
    fov: 40,
    near: 0.1,
    far: 80,
    targetY: 3.1,
    desktopPos: { x: 0, y: 4.1, z: 11.8 }
  },
  tree: {
    canopyCount: 8500,
    trunkCount: 850,
    groundSnowCount: 3600,
    ambientSnowCount: 1200,
    beaconCount: 1500,
    ornamentCount: 36,
    yMin: 0.7,
    yMax: 5.3,
    baseRadius: 2.25,
    topRadius: 0.22,
    radialNoise: 0.18,
    ornamentRatio: 0.16,
    beaconRadius: 0.82,
    beaconOffsetY: 0.72
  },
  gesture: {
    zoomMin: 0.65,
    zoomMax: 1.45,
    zoomStartRatio: 0.35,
    zoomSpanRatio: 0.65,
    explodeStartRatio: 0.98,
    explodeSpanRatio: 0.28,
    panRangeX: 1.4,
    panRangeY: 0.75
  }
} as const;
