import * as THREE from 'three';

export interface StudioTextures {
  aluminumMap: THREE.CanvasTexture;
  aluminumRoughnessMap: THREE.CanvasTexture;
  aluminumBumpMap: THREE.CanvasTexture;
  deskmatMap: THREE.CanvasTexture;
  deskmatRoughnessMap: THREE.CanvasTexture;
  deskWoodMap: THREE.CanvasTexture;
  deskWoodRoughnessMap: THREE.CanvasTexture;
  oledMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  mouseLogoMap: THREE.CanvasTexture;
  knurlBumpMap: THREE.CanvasTexture;
  braidBumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createStudioTextures(maxAnisotropy: number, accentHex: string): StudioTextures {
  // 1. Series-5000 Brushed Gunmetal Anodized Aluminum (Tastiera top plate)
  const aluCanvas = document.createElement('canvas');
  aluCanvas.width = 512;
  aluCanvas.height = 512;
  const aluCtx = aluCanvas.getContext('2d')!;
  const aluGrad = aluCtx.createLinearGradient(0, 0, 512, 512);
  aluGrad.addColorStop(0, '#3a3e48');
  aluGrad.addColorStop(0.5, '#2b2e37');
  aluGrad.addColorStop(1, '#363a44');
  aluCtx.fillStyle = aluGrad;
  aluCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const streak = (Math.sin(y * 0.42) + Math.sin(y * 1.19 + 1.3)) * 5.2;
    const fine = (((y * 97 + 13) % 19) - 9) * 0.75;
    const delta = streak + fine;
    const r = Math.min(255, Math.max(0, Math.round(50 + delta)));
    const g = Math.min(255, Math.max(0, Math.round(53 + delta)));
    const b = Math.min(255, Math.max(0, Math.round(62 + delta)));
    aluCtx.fillStyle = `rgb(${r},${g},${b})`;
    aluCtx.fillRect(0, y, 512, 1);
  }
  const aluminumMap = configureTexture(new THREE.CanvasTexture(aluCanvas), true, maxAnisotropy, 1, 1);

  const aluRoughCanvas = document.createElement('canvas');
  aluRoughCanvas.width = 256;
  aluRoughCanvas.height = 256;
  const arCtx = aluRoughCanvas.getContext('2d')!;
  arCtx.fillStyle = '#707070';
  arCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 92 + Math.round(Math.sin(y * 0.85) * 18 + (((y * 37) % 15) - 7));
    arCtx.fillStyle = `rgb(${v},${v},${v})`;
    arCtx.fillRect(0, y, 256, 1);
  }
  const aluminumRoughnessMap = configureTexture(
    new THREE.CanvasTexture(aluRoughCanvas),
    false,
    maxAnisotropy,
    1,
    1
  );

  const aluBumpCanvas = document.createElement('canvas');
  aluBumpCanvas.width = 256;
  aluBumpCanvas.height = 256;
  const abCtx = aluBumpCanvas.getContext('2d')!;
  for (let y = 0; y < 256; y++) {
    const v = 128 + Math.round(Math.sin(y * 1.15) * 28 + (((y * 53) % 19) - 9));
    abCtx.fillStyle = `rgb(${v},${v},${v})`;
    abCtx.fillRect(0, y, 256, 1);
  }
  const aluminumBumpMap = configureTexture(
    new THREE.CanvasTexture(aluBumpCanvas),
    false,
    maxAnisotropy,
    1,
    1
  );

  // 2. Clean Matte Esports Micro-Weave Desk Mat (Zeus v1 branding)
  const matCanvas = document.createElement('canvas');
  matCanvas.width = 1024;
  matCanvas.height = 512;
  const matCtx = matCanvas.getContext('2d')!;
  const matBase = matCtx.createRadialGradient(540, 250, 30, 512, 256, 620);
  matBase.addColorStop(0, '#181520');
  matBase.addColorStop(0.55, '#110f17');
  matBase.addColorStop(1, '#0b0a0f');
  matCtx.fillStyle = matBase;
  matCtx.fillRect(0, 0, 1024, 512);

  // Fine cloth micro-weave grain
  matCtx.fillStyle = 'rgba(255,255,255,0.015)';
  for (let y = 0; y < 512; y += 4) {
    for (let x = (y % 8 === 0 ? 0 : 2); x < 1024; x += 6) {
      matCtx.fillRect(x, y, 2, 1);
    }
  }

  // Subtle architectural precision grid
  matCtx.strokeStyle = 'rgba(255,255,255,0.025)';
  matCtx.lineWidth = 1;
  for (let x = 64; x < 1024; x += 64) {
    matCtx.beginPath();
    matCtx.moveTo(x, 24);
    matCtx.lineTo(x, 488);
    matCtx.stroke();
  }
  for (let y = 64; y < 512; y += 64) {
    matCtx.beginPath();
    matCtx.moveTo(24, y);
    matCtx.lineTo(1000, y);
    matCtx.stroke();
  }

  // Minimalist mouse aiming calibration reticle
  const cx = 800;
  const cy = 268;
  matCtx.strokeStyle = 'rgba(255,255,255,0.05)';
  matCtx.lineWidth = 1.2;
  for (const r of [64, 108]) {
    matCtx.beginPath();
    matCtx.arc(cx, cy, r, 0, Math.PI * 2);
    matCtx.stroke();
  }

  // Clean stitched perimeter seam
  matCtx.strokeStyle = 'rgba(255,255,255,0.09)';
  matCtx.lineWidth = 2;
  matCtx.strokeRect(14, 14, 996, 484);
  matCtx.setLineDash([6, 5]);
  matCtx.strokeStyle = 'rgba(168,85,247,0.34)';
  matCtx.lineWidth = 1.4;
  matCtx.strokeRect(20, 20, 984, 472);
  matCtx.setLineDash([]);

  // Minimal etched Zeus v1 wordmark
  matCtx.font = '700 15px "JetBrains Mono", monospace';
  matCtx.fillStyle = 'rgba(245,243,255,0.42)';
  matCtx.fillText('ZEUS v1', 46, 462);
  matCtx.fillStyle = 'rgba(192,132,252,0.5)';
  matCtx.fillText('·  ZERO DELAY PRO MAT', 124, 462);

  const deskmatMap = configureTexture(
    new THREE.CanvasTexture(matCanvas),
    true,
    maxAnisotropy,
    1,
    1,
    true
  );

  const matRoughCanvas = document.createElement('canvas');
  matRoughCanvas.width = 256;
  matRoughCanvas.height = 256;
  const matRCtx = matRoughCanvas.getContext('2d')!;
  matRCtx.fillStyle = '#cfcfcf';
  matRCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const n = ((x * 7 + y * 13) % 22) - 11;
      const v = 206 + n;
      matRCtx.fillStyle = `rgb(${v},${v},${v})`;
      matRCtx.fillRect(x, y, 2, 2);
    }
  }
  const deskmatRoughnessMap = configureTexture(
    new THREE.CanvasTexture(matRoughCanvas),
    false,
    maxAnisotropy,
    5,
    3
  );

  // 3. Dark Matte Slate Desk Surface underneath the mat
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 512;
  woodCanvas.height = 512;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#121216';
  wCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const grain = Math.sin(y * 0.08) * 3.0 + Math.sin(y * 0.31) * 1.4;
    const v = Math.round(20 + grain);
    wCtx.fillStyle = `rgb(${v},${v},${v + 3})`;
    wCtx.fillRect(0, y, 512, 1);
  }
  const deskWoodMap = configureTexture(
    new THREE.CanvasTexture(woodCanvas),
    true,
    maxAnisotropy,
    2,
    2
  );

  const woodRoughCanvas = document.createElement('canvas');
  woodRoughCanvas.width = 256;
  woodRoughCanvas.height = 256;
  const wrCtx = woodRoughCanvas.getContext('2d')!;
  for (let y = 0; y < 256; y++) {
    const v = 132 + Math.round(Math.sin(y * 0.14) * 14);
    wrCtx.fillStyle = `rgb(${v},${v},${v})`;
    wrCtx.fillRect(0, y, 256, 1);
  }
  const deskWoodRoughnessMap = configureTexture(
    new THREE.CanvasTexture(woodRoughCanvas),
    false,
    maxAnisotropy,
    2,
    2
  );

  // 4. Authentic SteelSeries Tastiera Monochrome OLED Smart Display
  const oledCanvas = document.createElement('canvas');
  oledCanvas.width = 512;
  oledCanvas.height = 176;
  const oCtx = oledCanvas.getContext('2d')!;
  oCtx.fillStyle = '#030406';
  oCtx.fillRect(0, 0, 512, 176);

  // Thin crisp frame line
  oCtx.strokeStyle = 'rgba(255,255,255,0.22)';
  oCtx.lineWidth = 3;
  oCtx.strokeRect(5, 5, 502, 166);

  // Top telemetry bar
  oCtx.fillStyle = '#FFFFFF';
  oCtx.font = '700 21px "JetBrains Mono", monospace';
  oCtx.fillText('OMNIPOINT 3.0', 22, 36);
  oCtx.fillStyle = accentHex;
  oCtx.textAlign = 'right';
  oCtx.fillText('RT 0.1', 490, 36);
  oCtx.textAlign = 'left';

  // Divider line
  oCtx.fillStyle = 'rgba(255,255,255,0.28)';
  oCtx.fillRect(20, 48, 472, 2);

  // Hero actuation readout
  oCtx.fillStyle = '#FFFFFF';
  oCtx.font = '800 58px "JetBrains Mono", monospace';
  oCtx.fillText('0.1', 22, 118);
  oCtx.font = '600 26px "JetBrains Mono", monospace';
  oCtx.fillStyle = '#d4d4d8';
  oCtx.fillText('mm ACT', 142, 116);

  // Mini SteelSeries-style graphic bars on right
  for (let i = 0; i < 6; i++) {
    const bh = 16 + i * 9;
    oCtx.fillStyle = i < 5 ? '#FFFFFF' : accentHex;
    oCtx.fillRect(360 + i * 22, 122 - bh, 14, bh);
  }

  // Bottom bar
  oCtx.fillStyle = 'rgba(255,255,255,0.16)';
  oCtx.fillRect(22, 140, 468, 10);
  oCtx.fillStyle = '#FFFFFF';
  oCtx.fillRect(22, 140, 92, 10);

  const oledMap = configureTexture(
    new THREE.CanvasTexture(oledCanvas),
    true,
    maxAnisotropy,
    1,
    1,
    true
  );

  // 5. Soft Ground Contact Shadow Plane
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256;
  shCanvas.height = 256;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(128, 128, 12, 128, 128, 126);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.88)');
  shGrad.addColorStop(0.5, 'rgba(0,0,0,0.48)');
  shGrad.addColorStop(0.82, 'rgba(0,0,0,0.12)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(shCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  // 6. Clean Minimal Mouse Palm Emblem (subtle satin silver S2 mark)
  const mCanvas = document.createElement('canvas');
  mCanvas.width = 256;
  mCanvas.height = 256;
  const mCtx = mCanvas.getContext('2d')!;
  mCtx.clearRect(0, 0, 256, 256);
  mCtx.strokeStyle = 'rgba(228,228,231,0.58)';
  mCtx.lineWidth = 4;
  mCtx.beginPath();
  mCtx.arc(128, 128, 56, 0, Math.PI * 2);
  mCtx.stroke();
  mCtx.fillStyle = 'rgba(244,244,245,0.82)';
  mCtx.font = '800 54px "Plus Jakarta Sans", sans-serif';
  mCtx.textAlign = 'center';
  mCtx.textBaseline = 'middle';
  mCtx.fillText('S2', 128, 130);
  const mouseLogoMap = new THREE.CanvasTexture(mCanvas);
  mouseLogoMap.colorSpace = THREE.SRGBColorSpace;
  mouseLogoMap.anisotropy = Math.min(8, maxAnisotropy);
  mouseLogoMap.needsUpdate = true;

  // 7. Knurled Metal Roller / Notched Wheel Bump Map
  const kCanvas = document.createElement('canvas');
  kCanvas.width = 128;
  kCanvas.height = 128;
  const kCtx = kCanvas.getContext('2d')!;
  kCtx.fillStyle = '#5a5a5a';
  kCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    kCtx.fillStyle = '#e5e5e5';
    kCtx.fillRect(x, 0, 4, 128);
    kCtx.fillStyle = '#242424';
    kCtx.fillRect(x + 4, 0, 4, 128);
  }
  const knurlBumpMap = configureTexture(
    new THREE.CanvasTexture(kCanvas),
    false,
    maxAnisotropy,
    3,
    1
  );

  // 8. Matte Braided Paracord Cable Bump Map
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 128;
  bCanvas.height = 128;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, 128, 128);
  bCtx.strokeStyle = '#cfcfcf';
  bCtx.lineWidth = 4;
  for (let i = -128; i < 256; i += 16) {
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + 128, 128);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(i + 128, 0);
    bCtx.lineTo(i, 128);
    bCtx.stroke();
  }
  const braidBumpMap = configureTexture(
    new THREE.CanvasTexture(bCanvas),
    false,
    maxAnisotropy,
    14,
    2
  );

  return {
    aluminumMap,
    aluminumRoughnessMap,
    aluminumBumpMap,
    deskmatMap,
    deskmatRoughnessMap,
    deskWoodMap,
    deskWoodRoughnessMap,
    oledMap,
    contactShadowMap,
    mouseLogoMap,
    knurlBumpMap,
    braidBumpMap,
    dispose: () => {
      aluminumMap.dispose();
      aluminumRoughnessMap.dispose();
      aluminumBumpMap.dispose();
      deskmatMap.dispose();
      deskmatRoughnessMap.dispose();
      deskWoodMap.dispose();
      deskWoodRoughnessMap.dispose();
      oledMap.dispose();
      contactShadowMap.dispose();
      mouseLogoMap.dispose();
      knurlBumpMap.dispose();
      braidBumpMap.dispose();
    },
  };
}

/**
 * Clean double-shot PBT sculpted keycap top texture.
 * Realistic matte charcoal cap with crisp top-left / centered shine-through legend.
 */
export function createKeyLegendTexture(
  label: string,
  accentHex: string,
  isHighlighted: boolean,
  maxAnisotropy: number,
  aspectRatio = 1
): THREE.CanvasTexture {
  const safeRatio = Math.max(0.75, Math.min(7.0, aspectRatio));
  const c = document.createElement('canvas');
  c.height = 128;
  c.width = Math.round(128 * safeRatio);
  const ctx = c.getContext('2d')!;

  // Matte double-shot PBT keycap concave top dish
  const dish = ctx.createRadialGradient(
    c.width / 2,
    c.height / 2,
    6,
    c.width / 2,
    c.height / 2,
    Math.max(c.width, c.height) * 0.68
  );
  if (isHighlighted) {
    dish.addColorStop(0, '#2a2436');
    dish.addColorStop(1, '#18151f');
  } else {
    dish.addColorStop(0, '#202127');
    dish.addColorStop(1, '#15161b');
  }
  ctx.fillStyle = dish;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle chamfer edge highlight (no loud neon boxes on standard caps)
  ctx.strokeStyle = isHighlighted ? accentHex : 'rgba(255,255,255,0.08)';
  ctx.lineWidth = isHighlighted ? 4 : 2;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);

  if (label) {
    const fontSize =
      safeRatio >= 4.0
        ? 30
        : label.length >= 4
          ? 24
          : label.length === 3
            ? 30
            : label.length === 2
              ? 36
              : 46;
    ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isHighlighted ? '#FFFFFF' : '#E5E7EB';
    ctx.shadowColor = isHighlighted ? accentHex : 'rgba(255,255,255,0.22)';
    ctx.shadowBlur = isHighlighted ? 10 : 3;
    ctx.fillText(label, c.width / 2, c.height / 2 + 1);
    ctx.shadowBlur = 0;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}
