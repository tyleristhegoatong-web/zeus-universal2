import * as THREE from 'three';
import { createKeyLegendTexture, type StudioTextures } from './textures';

export interface KeyCapNode {
  code: string;
  mesh: THREE.Mesh;
  topMaterial: THREE.MeshStandardMaterial;
  restY: number;
  currentPress: number;
  isAccentKey: boolean;
}

export interface Keyboard3DAssembly {
  group: THREE.Group;
  keys: Map<string, KeyCapNode>;
  glowBarMaterial: THREE.MeshStandardMaterial;
  oledMaterial: THREE.MeshStandardMaterial;
  rollerMesh: THREE.Mesh;
  setGlowColor: (hex: string, intensity01: number) => void;
  update: (
    dt: number,
    pressedKeys: Set<string>,
    recentKeys: Set<string>,
    glowHex: string,
    glowIntensity01: number
  ) => boolean;
  dispose: () => void;
}

interface KeySpec {
  code: string;
  label: string;
  w: number;
  gap?: number;
}

const U = 0.42; // 1u pitch in studio units
const KEY_GAP = 0.044;
const KEY_D = 0.36;
const WASD_SET = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyF', 'KeyE']);

// True TKL 87-key Gen 3 main + nav cluster coordinates (top-right OLED replaces PRT/SCR/PAUSE)
const ROWS: Array<{ zOffset: number; height: number; tiltX: number; keys: KeySpec[] }> = [
  {
    zOffset: -1.32,
    height: 0.225,
    tiltX: 0.08,
    keys: [
      { code: 'Escape', label: 'ESC', w: 1 },
      { code: '_g1', label: '', w: 0.72, gap: 1 },
      { code: 'F1', label: 'F1', w: 1 },
      { code: 'F2', label: 'F2', w: 1 },
      { code: 'F3', label: 'F3', w: 1 },
      { code: 'F4', label: 'F4', w: 1 },
      { code: '_g2', label: '', w: 0.42, gap: 1 },
      { code: 'F5', label: 'F5', w: 1 },
      { code: 'F6', label: 'F6', w: 1 },
      { code: 'F7', label: 'F7', w: 1 },
      { code: 'F8', label: 'F8', w: 1 },
      { code: '_g3', label: '', w: 0.42, gap: 1 },
      { code: 'F9', label: 'F9', w: 1 },
      { code: 'F10', label: 'F10', w: 1 },
      { code: 'F11', label: 'F11', w: 1 },
      { code: 'F12', label: 'F12', w: 1 },
    ],
  },
  {
    zOffset: -0.78,
    height: 0.205,
    tiltX: 0.045,
    keys: [
      { code: 'Backquote', label: '`', w: 1 },
      { code: 'Digit1', label: '1', w: 1 },
      { code: 'Digit2', label: '2', w: 1 },
      { code: 'Digit3', label: '3', w: 1 },
      { code: 'Digit4', label: '4', w: 1 },
      { code: 'Digit5', label: '5', w: 1 },
      { code: 'Digit6', label: '6', w: 1 },
      { code: 'Digit7', label: '7', w: 1 },
      { code: 'Digit8', label: '8', w: 1 },
      { code: 'Digit9', label: '9', w: 1 },
      { code: 'Digit0', label: '0', w: 1 },
      { code: 'Minus', label: '-', w: 1 },
      { code: 'Equal', label: '=', w: 1 },
      { code: 'Backspace', label: 'BKSP', w: 2 },
      { code: '_gn1', label: '', w: 0.45, gap: 1 },
      { code: 'Insert', label: 'INS', w: 1 },
      { code: 'Home', label: 'HM', w: 1 },
      { code: 'PageUp', label: 'PU', w: 1 },
    ],
  },
  {
    zOffset: -0.34,
    height: 0.19,
    tiltX: 0.015,
    keys: [
      { code: 'Tab', label: 'TAB', w: 1.5 },
      { code: 'KeyQ', label: 'Q', w: 1 },
      { code: 'KeyW', label: 'W', w: 1 },
      { code: 'KeyE', label: 'E', w: 1 },
      { code: 'KeyR', label: 'R', w: 1 },
      { code: 'KeyT', label: 'T', w: 1 },
      { code: 'KeyY', label: 'Y', w: 1 },
      { code: 'KeyU', label: 'U', w: 1 },
      { code: 'KeyI', label: 'I', w: 1 },
      { code: 'KeyO', label: 'O', w: 1 },
      { code: 'KeyP', label: 'P', w: 1 },
      { code: 'BracketLeft', label: '[', w: 1 },
      { code: 'BracketRight', label: ']', w: 1 },
      { code: 'Backslash', label: '\\', w: 1.5 },
      { code: '_gn2', label: '', w: 0.45, gap: 1 },
      { code: 'Delete', label: 'DEL', w: 1 },
      { code: 'End', label: 'END', w: 1 },
      { code: 'PageDown', label: 'PD', w: 1 },
    ],
  },
  {
    zOffset: 0.1,
    height: 0.18,
    tiltX: 0.0,
    keys: [
      { code: 'CapsLock', label: 'CAPS', w: 1.75 },
      { code: 'KeyA', label: 'A', w: 1 },
      { code: 'KeyS', label: 'S', w: 1 },
      { code: 'KeyD', label: 'D', w: 1 },
      { code: 'KeyF', label: 'F', w: 1 },
      { code: 'KeyG', label: 'G', w: 1 },
      { code: 'KeyH', label: 'H', w: 1 },
      { code: 'KeyJ', label: 'J', w: 1 },
      { code: 'KeyK', label: 'K', w: 1 },
      { code: 'KeyL', label: 'L', w: 1 },
      { code: 'Semicolon', label: ';', w: 1 },
      { code: 'Quote', label: "'", w: 1 },
      { code: 'Enter', label: 'ENTER', w: 2.25 },
    ],
  },
  {
    zOffset: 0.54,
    height: 0.188,
    tiltX: -0.025,
    keys: [
      { code: 'ShiftLeft', label: 'SHIFT', w: 2.25 },
      { code: 'KeyZ', label: 'Z', w: 1 },
      { code: 'KeyX', label: 'X', w: 1 },
      { code: 'KeyC', label: 'C', w: 1 },
      { code: 'KeyV', label: 'V', w: 1 },
      { code: 'KeyB', label: 'B', w: 1 },
      { code: 'KeyN', label: 'N', w: 1 },
      { code: 'KeyM', label: 'M', w: 1 },
      { code: 'Comma', label: ',', w: 1 },
      { code: 'Period', label: '.', w: 1 },
      { code: 'Slash', label: '/', w: 1 },
      { code: 'ShiftRight', label: 'SHIFT', w: 2.75 },
      { code: '_ga1', label: '', w: 1.45, gap: 1 },
      { code: 'ArrowUp', label: '↑', w: 1 },
    ],
  },
  {
    zOffset: 0.98,
    height: 0.195,
    tiltX: -0.04,
    keys: [
      { code: 'ControlLeft', label: 'CTRL', w: 1.25 },
      { code: 'MetaLeft', label: 'WIN', w: 1.25 },
      { code: 'AltLeft', label: 'ALT', w: 1.25 },
      { code: 'Space', label: 'APEX PRO', w: 6.25 },
      { code: 'AltRight', label: 'ALT', w: 1.25 },
      { code: 'Fn', label: 'FN', w: 1.25 },
      { code: 'ContextMenu', label: 'MENU', w: 1.25 },
      { code: 'ControlRight', label: 'CTRL', w: 1.25 },
      { code: '_ga2', label: '', w: 0.45, gap: 1 },
      { code: 'ArrowLeft', label: '←', w: 1 },
      { code: 'ArrowDown', label: '↓', w: 1 },
      { code: 'ArrowRight', label: '→', w: 1 },
    ],
  },
];

/** Tapered sculpted Cherry-style PBT keycap geometry (narrower crown than skirt). */
function createSculptedKeycapGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0) {
      pos.setX(i, pos.getX(i) * 0.84);
      pos.setZ(i, pos.getZ(i) * 0.83);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

const _tmpGlow = new THREE.Color();
const _pressedEmissive = new THREE.Color();

export function buildKeyboard3D(
  textures: StudioTextures,
  initialGlowHex: string,
  maxAnisotropy: number
): Keyboard3DAssembly {
  const group = new THREE.Group();
  group.name = 'ApexProTklGen3';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const keyTextures: THREE.CanvasTexture[] = [];
  const keys = new Map<string, KeyCapNode>();

  const plateW = 8.18;
  const plateD = 3.12;
  const caseOffsetX = 0.0;

  // 1. Soft Ground Contact Shadow Plane flush at Y = 0.004
  const shadowGeo = new THREE.PlaneGeometry(plateW + 1.5, plateD + 1.45);
  shadowGeo.rotateX(-Math.PI / 2);
  geometries.push(shadowGeo);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  materials.push(shadowMat);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.set(caseOffsetX, 0.004, 0.02);
  group.add(shadow);

  // 2. Angled Chassis Group (6.5° authentic Apex Pro TKL esports tilt)
  const deckGroup = new THREE.Group();
  deckGroup.position.set(caseOffsetX, 0.25, 0);
  deckGroup.rotation.x = 0.112; // ~6.4° typing slope
  group.add(deckGroup);

  // Matte black anodized lower polymer wedge body
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x16171c,
    roughness: 0.56,
    metalness: 0.25,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xd7dbe3,
    map: textures.aluminumMap,
    roughnessMap: textures.aluminumRoughnessMap,
    bumpMap: textures.aluminumBumpMap,
    bumpScale: 0.008,
    roughness: 0.34,
    metalness: 0.86,
  });
  const switchHousingMat = new THREE.MeshStandardMaterial({
    color: 0x262932,
    roughness: 0.55,
    metalness: 0.18,
  });
  const glowBarMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialGlowHex),
    emissive: new THREE.Color(initialGlowHex),
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.1,
  });
  const pbtSideMat = new THREE.MeshStandardMaterial({
    color: 0x1a1b20,
    roughness: 0.58,
    metalness: 0.06,
  });
  const metalRollerMat = new THREE.MeshStandardMaterial({
    color: 0x454954,
    roughness: 0.26,
    metalness: 0.9,
    bumpMap: textures.knurlBumpMap,
    bumpScale: 0.032,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x1b1c21,
    roughness: 0.88,
    metalness: 0.04,
    bumpMap: textures.braidBumpMap,
    bumpScale: 0.015,
  });
  const usbMetalMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.25,
    metalness: 0.9,
  });
  materials.push(
    chassisMat,
    plateMat,
    switchHousingMat,
    glowBarMaterial,
    pbtSideMat,
    metalRollerMat,
    cableMat,
    usbMetalMat
  );

  // Lower chassis wedge sitting beneath top plate
  const chassisGeo = new THREE.BoxGeometry(plateW - 0.08, 0.32, plateD - 0.06);
  geometries.push(chassisGeo);
  const chassisMesh = new THREE.Mesh(chassisGeo, chassisMat);
  chassisMesh.position.set(0, -0.17, 0);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  deckGroup.add(chassisMesh);

  // Magnetic wrist-rest attachment chamfer lip on front face
  const frontLipGeo = new THREE.BoxGeometry(plateW - 0.08, 0.065, 0.09);
  geometries.push(frontLipGeo);
  const frontLip = new THREE.Mesh(frontLipGeo, chassisMat);
  frontLip.position.set(0, -0.24, plateD / 2 + 0.01);
  deckGroup.add(frontLip);

  // Signature Series-5000 Brushed Aluminum Exposed Top Plate
  const plateGeo = new THREE.BoxGeometry(plateW, 0.062, plateD);
  geometries.push(plateGeo);
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.set(0, 0.02, 0);
  plateMesh.castShadow = true;
  plateMesh.receiveShadow = true;
  deckGroup.add(plateMesh);

  // Thin crisp front/side RGB accent bevel line (much cleaner than a giant glowing sheet!)
  const trimFrontGeo = new THREE.BoxGeometry(plateW - 0.4, 0.018, 0.02);
  geometries.push(trimFrontGeo);
  const trimFront = new THREE.Mesh(trimFrontGeo, glowBarMaterial);
  trimFront.position.set(0, -0.02, plateD / 2 - 0.018);
  deckGroup.add(trimFront);

  // Rubber anti-slip feet flush on desk mat
  const footGeo = new THREE.BoxGeometry(0.68, 0.08, 0.24);
  geometries.push(footGeo);
  for (const fx of [-3.4, 3.4]) {
    const fRear = new THREE.Mesh(footGeo, chassisMat);
    fRear.position.set(fx, 0.36, -1.26);
    fRear.rotation.x = 0.06;
    group.add(fRear);

    const fFront = new THREE.Mesh(footGeo, chassisMat);
    fFront.position.set(fx, 0.04, 1.24);
    group.add(fFront);
  }

  // 3. Exposed Floating OmniPoint 3.0 Switches + Sculpted PBT Double-Shot Keycaps
  const switchGeo = new THREE.BoxGeometry(0.24, 0.115, 0.24);
  const ledStripGeo = new THREE.BoxGeometry(0.18, 0.02, 0.055);
  geometries.push(switchGeo, ledStripGeo);

  const rowStartX = -3.86;
  const totalSwitches = 84;
  const switchInstanced = new THREE.InstancedMesh(switchGeo, switchHousingMat, totalSwitches);
  const ledInstanced = new THREE.InstancedMesh(ledStripGeo, glowBarMaterial, totalSwitches);
  const _dummy = new THREE.Object3D();
  let sIdx = 0;

  for (const row of ROWS) {
    let cursorX = rowStartX;
    for (const k of row.keys) {
      const kw = k.w * U;
      if (k.gap) {
        cursorX += kw;
        continue;
      }

      const cx = cursorX + kw / 2;
      const keyW = Math.max(0.28, kw - KEY_GAP);
      const isAccent = WASD_SET.has(k.code);

      // Expose smoked OmniPoint 3.0 switch housing + subtle per-key LED bar underneath floating cap
      if (sIdx < totalSwitches) {
        _dummy.position.set(cx, 0.095, row.zOffset);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        switchInstanced.setMatrixAt(sIdx, _dummy.matrix);

        _dummy.position.set(cx, 0.135, row.zOffset - 0.09);
        _dummy.updateMatrix();
        ledInstanced.setMatrixAt(sIdx, _dummy.matrix);
        sIdx += 1;
      }

      const capGeo = createSculptedKeycapGeometry(keyW, row.height, KEY_D);
      geometries.push(capGeo);

      const legendTex = createKeyLegendTexture(
        k.label,
        initialGlowHex,
        isAccent,
        maxAnisotropy,
        keyW / KEY_D
      );
      keyTextures.push(legendTex);

      const topMat = new THREE.MeshStandardMaterial({
        map: legendTex,
        emissiveMap: legendTex,
        emissive: new THREE.Color(isAccent ? initialGlowHex : '#d4d4d8'),
        emissiveIntensity: isAccent ? 0.58 : 0.24,
        roughness: 0.44,
        metalness: 0.05,
      });
      materials.push(topMat);

      const capMats = [pbtSideMat, pbtSideMat, topMat, pbtSideMat, pbtSideMat, pbtSideMat];
      const capMesh = new THREE.Mesh(capGeo, capMats);
      const restY = 0.135 + row.height / 2;
      capMesh.position.set(cx, restY, row.zOffset);
      capMesh.rotation.x = row.tiltX;
      capMesh.castShadow = true;
      capMesh.receiveShadow = true;
      deckGroup.add(capMesh);

      keys.set(k.code, {
        code: k.code,
        mesh: capMesh,
        topMaterial: topMat,
        restY,
        currentPress: 0,
        isAccentKey: isAccent,
      });

      cursorX += kw;
    }
  }

  switchInstanced.count = sIdx;
  ledInstanced.count = sIdx;
  switchInstanced.instanceMatrix.needsUpdate = true;
  ledInstanced.instanceMatrix.needsUpdate = true;
  deckGroup.add(switchInstanced);
  deckGroup.add(ledInstanced);

  // 4. Authentic Tastiera Top-Right OLED Smart Display + Knurled Volume Roller + Media Pill
  const oledCluster = new THREE.Group();
  oledCluster.position.set(3.26, 0.06, -1.32);
  deckGroup.add(oledCluster);

  // Dark anodized bezel frame
  const bezelGeo = new THREE.BoxGeometry(1.18, 0.17, 0.42);
  geometries.push(bezelGeo);
  const bezelMesh = new THREE.Mesh(bezelGeo, chassisMat);
  bezelMesh.position.set(-0.18, 0.075, 0);
  bezelMesh.castShadow = true;
  oledCluster.add(bezelMesh);

  // Recessed OLED glass screen face angled gently upward/forward
  const oledGeo = new THREE.PlaneGeometry(0.98, 0.32);
  geometries.push(oledGeo);
  const oledMaterial = new THREE.MeshStandardMaterial({
    map: textures.oledMap,
    emissiveMap: textures.oledMap,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.92,
    roughness: 0.12,
    metalness: 0.25,
  });
  materials.push(oledMaterial);
  const oledScreen = new THREE.Mesh(oledGeo, oledMaterial);
  oledScreen.position.set(-0.18, 0.162, 0.01);
  oledScreen.rotation.x = -Math.PI / 2 + 0.18;
  oledCluster.add(oledScreen);

  // Knurled metallic volume roller drum (signature SteelSeries layout right next to OLED)
  const rollerWellGeo = new THREE.BoxGeometry(0.2, 0.15, 0.42);
  geometries.push(rollerWellGeo);
  const rollerWell = new THREE.Mesh(rollerWellGeo, chassisMat);
  rollerWell.position.set(0.55, 0.07, 0);
  oledCluster.add(rollerWell);

  const rollerGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.29, 24);
  rollerGeo.rotateX(Math.PI / 2);
  geometries.push(rollerGeo);
  const rollerMesh = new THREE.Mesh(rollerGeo, metalRollerMat);
  rollerMesh.position.set(0.55, 0.155, 0);
  rollerMesh.castShadow = true;
  oledCluster.add(rollerMesh);

  // Tactile pill media button tucked cleanly inside top-right bezel above PageUp
  const pillGeo = new THREE.CapsuleGeometry(0.032, 0.11, 4, 10);
  pillGeo.rotateZ(Math.PI / 2);
  geometries.push(pillGeo);
  const pillBtn = new THREE.Mesh(pillGeo, switchHousingMat);
  pillBtn.position.set(0.55, 0.11, 0.27);
  oledCluster.add(pillBtn);

  // 5. Rear-Left Recessed Detachable USB-C Plug + Clean Matte Braided Cable
  const usbHousingGeo = new THREE.BoxGeometry(0.32, 0.13, 0.32);
  geometries.push(usbHousingGeo);
  const usbHousing = new THREE.Mesh(usbHousingGeo, chassisMat);
  usbHousing.position.set(-2.9, -0.02, -plateD / 2 - 0.12);
  deckGroup.add(usbHousing);

  const usbCollarGeo = new THREE.CylinderGeometry(0.048, 0.058, 0.16, 16);
  usbCollarGeo.rotateX(Math.PI / 2);
  geometries.push(usbCollarGeo);
  const usbCollar = new THREE.Mesh(usbCollarGeo, usbMetalMat);
  usbCollar.position.set(-2.9, -0.02, -plateD / 2 - 0.31);
  deckGroup.add(usbCollar);

  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.9, 0.38, -plateD / 2 - 0.32),
    new THREE.Vector3(-2.9, 0.14, -plateD / 2 - 0.72),
    new THREE.Vector3(-2.85, 0.035, -plateD / 2 - 1.25),
    new THREE.Vector3(-2.4, 0.035, -plateD / 2 - 2.0),
    new THREE.Vector3(-1.35, 0.035, -plateD / 2 - 2.35),
  ]);
  const cableGeo = new THREE.TubeGeometry(cableCurve, 32, 0.042, 12, false);
  geometries.push(cableGeo);
  const cableMesh = new THREE.Mesh(cableGeo, cableMat);
  cableMesh.castShadow = true;
  group.add(cableMesh);

  let currentGlowHex = initialGlowHex;
  let currentGlow01 = 0.7;

  const setGlowColor = (hex: string, intensity01: number) => {
    currentGlowHex = hex;
    currentGlow01 = intensity01;
    _tmpGlow.set(hex);
    glowBarMaterial.color.copy(_tmpGlow);
    glowBarMaterial.emissive.copy(_tmpGlow);
    glowBarMaterial.emissiveIntensity = 0.3 + intensity01 * 1.15;
  };

  setGlowColor(initialGlowHex, 0.7);

  return {
    group,
    keys,
    glowBarMaterial,
    oledMaterial,
    rollerMesh,
    setGlowColor,
    update: (dt, pressedKeys, recentKeys, glowHex, glowIntensity01) => {
      if (glowHex !== currentGlowHex || Math.abs(glowIntensity01 - currentGlow01) > 0.005) {
        setGlowColor(glowHex, glowIntensity01);
      }

      _tmpGlow.set(glowHex);
      let anyMoving = false;
      const lerpF = 1 - Math.exp(-32 * dt);

      keys.forEach((node) => {
        const isDown = pressedKeys.has(node.code);
        const isRecent = recentKeys.has(node.code);
        const targetPress = isDown ? 1 : 0;

        if (Math.abs(targetPress - node.currentPress) > 0.004) {
          node.currentPress += (targetPress - node.currentPress) * lerpF;
          anyMoving = true;
        } else {
          node.currentPress = targetPress;
        }

        node.mesh.position.y = node.restY - node.currentPress * 0.072;

        if (isDown) {
          node.topMaterial.emissive.copy(_tmpGlow);
          node.topMaterial.emissiveIntensity = 1.4;
        } else if (isRecent) {
          _pressedEmissive.copy(_tmpGlow).lerp(new THREE.Color('#ffffff'), 0.25);
          node.topMaterial.emissive.copy(_pressedEmissive);
          node.topMaterial.emissiveIntensity = 0.75 * glowIntensity01 + 0.25;
        } else if (node.isAccentKey) {
          node.topMaterial.emissive.copy(_tmpGlow);
          node.topMaterial.emissiveIntensity = 0.28 + glowIntensity01 * 0.55;
        } else {
          node.topMaterial.emissive.set('#e5e7eb');
          node.topMaterial.emissiveIntensity = 0.14 + glowIntensity01 * 0.2;
        }
      });

      return anyMoving;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      keyTextures.forEach((t) => t.dispose());
    },
  };
}
