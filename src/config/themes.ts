export type ThemeId = 'ice' | 'gold' | 'aurora' | 'sakura' | 'custom';
export type BeaconShape = 'star' | 'heart' | 'snow' | 'text';

export interface TreeTheme {
  id: ThemeId;
  name: string;
  swatch: string;
  backgroundHex: number;
  skyCenterCss: string;
  skyEdgeCss: string;
  backdropCss: string;
  leafColors: number[];
  ornamentColors: number[];
  trunkColor: number;
  coreLightColor: number;
  snowColor: number;
  beaconColors: number[];
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
}

export interface CustomPaletteInput {
  leafHex: string;
  ornamentHex: string;
  coreHex: string;
  beaconHex: string;
  skyHex: string;
  haze: number; // 0.5 .. 1.6
}

export const DEFAULT_CUSTOM_PALETTE: CustomPaletteInput = {
  leafHex: '#7bc6ff',
  ornamentHex: '#ff4b81',
  coreHex: '#38bdf8',
  beaconHex: '#ffe7a3',
  skyHex: '#050c16',
  haze: 1.0
};

function parseHexColor(hex: string, fallback: number): number {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return Number.parseInt(clean, 16);
}

function shiftHexColor(hexNum: number, hShift: number, lShift: number): number {
  const r = ((hexNum >> 16) & 0xff) / 255;
  const g = ((hexNum >> 8) & 0xff) / 255;
  const b = (hexNum & 0xff) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }

  h = (h + hShift + 1) % 1;
  l = Math.max(0.08, Math.min(0.92, l + lShift));

  const hue2rgb = (p: number, q: number, t: number) => {
    let nt = t;
    if (nt < 0) nt += 1;
    if (nt > 1) nt -= 1;
    if (nt < 1 / 6) return p + (q - p) * 6 * nt;
    if (nt < 1 / 2) return q;
    if (nt < 2 / 3) return p + (q - p) * (2 / 3 - nt) * 6;
    return p;
  };

  let nr: number;
  let ng: number;
  let nb: number;
  if (s === 0) {
    nr = ng = nb = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    nr = hue2rgb(p, q, h + 1 / 3);
    ng = hue2rgb(p, q, h);
    nb = hue2rgb(p, q, h - 1 / 3);
  }

  return (
    (Math.round(nr * 255) << 16) |
    (Math.round(ng * 255) << 8) |
    Math.round(nb * 255)
  );
}

function numToHex(num: number): string {
  return `#${(num & 0xffffff).toString(16).padStart(6, '0')}`;
}

export function themeToCustomPalette(theme: TreeTheme): CustomPaletteInput {
  return {
    leafHex: numToHex(theme.leafColors[0] ?? 0x7bc6ff),
    ornamentHex: numToHex(theme.ornamentColors[0] ?? 0xff4b81),
    coreHex: numToHex(theme.coreLightColor ?? theme.trunkColor),
    beaconHex: numToHex(theme.beaconColors[1] ?? theme.beaconColors[0] ?? 0xffe7a3),
    skyHex: numToHex(theme.backgroundHex),
    haze: 1.0
  };
}

function mixHexTowardWhite(hexNum: number, amount: number): number {
  const r = (hexNum >> 16) & 0xff;
  const g = (hexNum >> 8) & 0xff;
  const b = hexNum & 0xff;
  const nr = Math.round(r + (255 - r) * amount);
  const ng = Math.round(g + (255 - g) * amount);
  const nb = Math.round(b + (255 - b) * amount);
  return (nr << 16) | (ng << 8) | nb;
}

export function buildCustomTheme(input: CustomPaletteInput): TreeTheme {
  const leaf = parseHexColor(input.leafHex, 0x7bc6ff);
  const orn = parseHexColor(input.ornamentHex, 0xff4b81);
  const core = parseHexColor(input.coreHex, 0x38bdf8);
  const beacon = parseHexColor(input.beaconHex, 0xffe7a3);
  const sky = parseHexColor(input.skyHex, 0x0a1930);
  const centerGlow = `#${shiftHexColor(sky, 0, 0.14).toString(16).padStart(6, '0')}`;
  const edgeDark = `#${shiftHexColor(sky, 0, -0.04).toString(16).padStart(6, '0')}`;
  const haze = Math.max(0.5, Math.min(1.6, input.haze));

  return {
    id: 'custom',
    name: '自选配色',
    swatch: input.coreHex,
    backgroundHex: sky,
    skyCenterCss: centerGlow,
    skyEdgeCss: edgeDark,
    backdropCss: `radial-gradient(circle at 50% 42%, ${centerGlow} 0%, ${edgeDark} 72%)`,
    leafColors: [
      leaf,
      shiftHexColor(leaf, -0.04, -0.08),
      shiftHexColor(leaf, 0.03, 0.08),
      shiftHexColor(leaf, 0.0, 0.14)
    ],
    ornamentColors: [
      orn,
      shiftHexColor(orn, 0.16, 0.04),
      shiftHexColor(orn, -0.18, 0.06),
      beacon
    ],
    trunkColor: core,
    coreLightColor: core,
    // Keep snow crisp ivory/silver tinted softly from the beacon, never saturated leaf green
    snowColor: mixHexTowardWhite(beacon, 0.72),
    beaconColors: [
      shiftHexColor(beacon, 0, 0.12),
      beacon,
      shiftHexColor(beacon, -0.02, -0.08)
    ],
    bloomStrength: 0.56 * haze,
    bloomRadius: 0.58,
    bloomThreshold: Math.max(0.22, 0.38 - (haze - 1) * 0.12)
  };
}

export const TREE_THEMES: Record<Exclude<ThemeId, 'custom'>, TreeTheme> = {
  ice: {
    id: 'ice',
    name: '冰蓝星夜',
    swatch: '#38bdf8',
    backgroundHex: 0x071224,
    skyCenterCss: '#14315c',
    skyEdgeCss: '#040a14',
    backdropCss: 'radial-gradient(circle at 50% 42%, #14315c 0%, #040a14 72%)',
    leafColors: [0x7bc6ff, 0x5aa6ff, 0x8fd1ff, 0xc7e8ff],
    ornamentColors: [0xff4b81, 0xffc857, 0x4deeea, 0xffffa1, 0xc792ea, 0xff9a00],
    trunkColor: 0x7ba6c8,
    coreLightColor: 0x38bdf8,
    snowColor: 0xcfe2f5,
    beaconColors: [0xfff7d1, 0xffe7a3, 0xffcf6f],
    bloomStrength: 0.54,
    bloomRadius: 0.56,
    bloomThreshold: 0.38
  },
  gold: {
    id: 'gold',
    name: '暖金圣诞',
    swatch: '#fbbf24',
    backgroundHex: 0x0a0703,
    skyCenterCss: '#181108',
    skyEdgeCss: '#040302',
    backdropCss: 'radial-gradient(circle at 50% 42%, #181108 0%, #040302 72%)',
    leafColors: [0x34d399, 0x10b981, 0x6ee7b7, 0xfde68a],
    ornamentColors: [0xf43f5e, 0xfbbf24, 0xffffff, 0xfb923c, 0xfde047],
    trunkColor: 0xd97706,
    coreLightColor: 0xfbbf24,
    snowColor: 0xfef3c7,
    beaconColors: [0xfffbeb, 0xfde68a, 0xf59e0b],
    bloomStrength: 0.58,
    bloomRadius: 0.58,
    bloomThreshold: 0.36
  },
  aurora: {
    id: 'aurora',
    name: '极光星云',
    swatch: '#e879f9',
    backgroundHex: 0x0e0821,
    skyCenterCss: '#291654',
    skyEdgeCss: '#060410',
    backdropCss: 'radial-gradient(circle at 50% 42%, #291654 0%, #060410 72%)',
    leafColors: [0xa78bfa, 0x38bdf8, 0xf0abfc, 0x5eead4],
    ornamentColors: [0x2dd4bf, 0xf472b6, 0xfde047, 0x818cf8, 0xffffff],
    trunkColor: 0x7c3aed,
    coreLightColor: 0xe879f9,
    snowColor: 0xe0e7ff,
    beaconColors: [0xfaf5ff, 0xe9d5ff, 0x67e8f9],
    bloomStrength: 0.56,
    bloomRadius: 0.58,
    bloomThreshold: 0.36
  },
  sakura: {
    id: 'sakura',
    name: '樱粉星愿',
    swatch: '#fda4af',
    backgroundHex: 0x180913,
    skyCenterCss: '#421832',
    skyEdgeCss: '#0b0509',
    backdropCss: 'radial-gradient(circle at 50% 42%, #421832 0%, #0b0509 72%)',
    leafColors: [0xfda4af, 0xf472b6, 0xffe4e6, 0xfbcfe8],
    ornamentColors: [0xfef08a, 0xffffff, 0xfb7185, 0xf0abfc, 0xfde68a],
    trunkColor: 0xbe185d,
    coreLightColor: 0xf472b6,
    snowColor: 0xfff1f2,
    beaconColors: [0xfff1f2, 0xfef08a, 0xf9a8d4],
    bloomStrength: 0.54,
    bloomRadius: 0.56,
    bloomThreshold: 0.38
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
