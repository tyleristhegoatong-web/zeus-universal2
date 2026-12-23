import * as THREE from 'three';
import type { StudioTextures } from './textures';

export interface MouseButtonsState {
  left: boolean;
  middle: boolean;
  right: boolean;
  back: boolean;
  forward: boolean;
}

export interface Mouse3DAssembly {
  group: THREE.Group;
  update: (
    dt: number,
    buttons: MouseButtonsState,
    vector: { x: number; y: number },
    glowHex: string,
    glowIntensity01: number
  ) => boolean;
  dispose: () => void;
}

const _glowColor = new THREE.Color();

/**
 * Mouse / Superlight 2 symmetrical ultra-light silhouette math.
 * z in [-1.32 (front nose), +1.32 (rear tail)].
 * Returns half-width using a rounded superellipse envelope (wide rounded nose & butt, gentle waist pinch).
 */
function halfWidthAt(z: number): number {
  const s = Math.max(-1, Math.min(1, z / 1.32)); // -1 = nose tip, +1 = tail end
  // Rounded superellipse gives authentic broad rounded ends instead of pinched cones
  const env = Math.pow(Math.max(0.0001, 1 - Math.pow(Math.abs(s), 2.85)), 0.42);
  // Subtle symmetrical hourglass grip waist around s = -0.08
  const waist = 1 - 0.085 * Math.exp(-Math.pow((s + 0.06) / 0.34, 2));
  // Gentle rear palm fullness around s = +0.42
  const rearFlare = 1 + 0.08 * Math.exp(-Math.pow((s - 0.42) / 0.38, 2));
  return Math.max(0.015, 0.675 * env * waist * rearFlare);
}

/** Centerline height profile (y above Y=0 desk mat) for an authentic Superlight 2 hump. */
function spineHeightAt(z: number): number {
  const s = Math.max(-1, Math.min(1, z / 1.32)); // -1 = nose, +1 = tail
  // Broad rounded front slope & rear tail curve
  const base = Math.pow(Math.max(0.0001, 1 - Math.pow(Math.abs(s), 2.6)), 0.46);
  // Peak hump slightly behind center (~40mm equivalent), low nose drop for primary clicks
  const humpBias = 0.88 + 0.24 * Math.exp(-Math.pow((s - 0.14) / 0.46, 2));
  const noseLow = 1 - 0.26 * Math.exp(-Math.pow((s + 0.86) / 0.36, 2));
  return 0.058 + 0.745 * base * humpBias * noseLow;
}

/**
 * Exact surface height at (u, z) where u in [-1, 1] is normalized half-width coordinate.
 * Includes subtle ergonomic comfort finger grooves along front primary button zones.
 */
function shellYAt(u: number, z: number, includeGroove = true): number {
  const absU = Math.min(1, Math.abs(u));
  const dome = spineHeightAt(z);
  const sideDrop = Math.pow(Math.max(0, 1 - Math.pow(absU, 2.35)), 0.45);
  let y = 0.058 + (dome - 0.058) * sideDrop;

  // Gentle ergonomic finger grooves on LMB / RMB click zones
  if (includeGroove && z < -0.22 && z > -1.22) {
    const zWeight = Math.sin(((z + 1.22) / 1.0) * Math.PI);
    const groove = Math.exp(-Math.pow((absU - 0.5) / 0.28, 2));
    y -= 0.024 * zWeight * groove;
  }
  return Math.max(0.052, y);
}

/** Builds a smooth watertight parametric lofted main shell for the Mouse body. */
function buildSculptedBodyGeometry(): THREE.BufferGeometry {
  const zSegs = 48;
  const uSegs = 36;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Upper shell surface
  for (let iz = 0; iz <= zSegs; iz++) {
    const vz = iz / zSegs;
    const z = -1.32 + vz * 2.64;
    const hw = halfWidthAt(z);

    // Slight step-down inside the front click tray (z < -0.24) so separate LMB/RMB paddles sit flush
    // above a dark recessed inner seam with zero Z-fighting!
    const inClickZone = z < -0.24 ? Math.min(1, (-0.24 - z) / 0.06) : 0;

    for (let iu = 0; iu <= uSegs; iu++) {
      const vu = iu / uSegs;
      const u = -1 + vu * 2;
      const x = u * hw;
      let y = shellYAt(u, z, false);

      // Recess the top deck beneath separate LMB / RMB triggers & scroll-wheel well
      if (inClickZone > 0 && Math.abs(u) < 0.94) {
        y -= 0.052 * inClickZone;
      }
      positions.push(x, y, z);
      uvs.push(vu, vz);
    }
  }

  const rowStride = uSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iz * rowStride + iu;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Watertight lower skirt walls tucked slightly inward down to baseplate at Y = 0.018
  const baseRingStart = positions.length / 3;
  const addSkirtPoint = (x: number, yTop: number, z: number, uCoord: number) => {
    positions.push(x, yTop, z);
    uvs.push(uCoord, 0.1);
    positions.push(x * 0.9, 0.018, z * 0.965);
    uvs.push(uCoord, 0.0);
  };

  for (let iz = 0; iz <= zSegs; iz++) {
    const vz = iz / zSegs;
    const z = -1.32 + vz * 2.64;
    const hw = halfWidthAt(z);
    addSkirtPoint(-hw, shellYAt(-1, z, false), z, vz);
  }
  for (let iz = zSegs; iz >= 0; iz--) {
    const vz = iz / zSegs;
    const z = -1.32 + vz * 2.64;
    const hw = halfWidthAt(z);
    addSkirtPoint(hw, shellYAt(1, z, false), z, vz);
  }

  for (let i = 0; i < zSegs; i++) {
    const t0 = baseRingStart + i * 2;
    const b0 = t0 + 1;
    const t1 = baseRingStart + (i + 1) * 2;
    const b1 = t1 + 1;
    indices.push(t0, b0, t1);
    indices.push(b0, b1, t1);
  }
  const rightStart = baseRingStart + (zSegs + 1) * 2;
  for (let i = 0; i < zSegs; i++) {
    const t0 = rightStart + i * 2;
    const b0 = t0 + 1;
    const t1 = rightStart + (i + 1) * 2;
    const b1 = t1 + 1;
    indices.push(t0, b0, t1);
    indices.push(b0, b1, t1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an authentic conforming LMB or RMB primary trigger shell that matches
 * the exact contour of the sculpted mouse body, with a crisp center gap and scroll slot.
 */
function buildConformingButtonGeometry(side: -1 | 1): THREE.BufferGeometry {
  const zMin = -1.3;
  const zMax = -0.245;
  const zSegs = 22;
  const xSegs = 12;
  const thickness = 0.044;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const innerEdgeAt = (z: number): number => {
    // Smooth rounded scroll wheel cutout opening between z = -0.98 and z = -0.36
    const center = -0.67;
    const halfLen = 0.32;
    const d = Math.abs(z - center) / halfLen;
    if (d < 1.0) {
      const slot = Math.pow(Math.max(0, 1 - Math.pow(d, 4)), 0.5);
      return 0.022 + 0.118 * slot;
    }
    return 0.022;
  };

  // Top face grid
  for (let iz = 0; iz <= zSegs; iz++) {
    const vz = iz / zSegs;
    const z = zMin + vz * (zMax - zMin);
    const hw = halfWidthAt(z);
    const xInMag = Math.min(hw - 0.04, innerEdgeAt(z));
    const xOutMag = Math.max(xInMag + 0.04, hw * 0.965);

    for (let ix = 0; ix <= xSegs; ix++) {
      const vx = ix / xSegs;
      const xMag = xInMag + vx * (xOutMag - xInMag);
      const x = side * xMag;
      const u = Math.max(-0.98, Math.min(0.98, x / Math.max(0.05, hw)));
      const y = shellYAt(u, z, true);
      positions.push(x, y, z);
      uvs.push(vx, vz);
    }
  }

  const stride = xSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (side === -1) {
        indices.push(a, b, c);
        indices.push(b, d, c);
      } else {
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }
  }

  // Side lip drop around perimeter so the button has real molded plastic thickness
  const topVertCount = positions.length / 3;
  const edgePts: Array<[number, number, number]> = [];
  for (let iz = 0; iz <= zSegs; iz++) {
    const idx = iz * stride;
    edgePts.push([positions[idx * 3], positions[idx * 3 + 1], positions[idx * 3 + 2]]);
  }
  for (let ix = 1; ix <= xSegs; ix++) {
    const idx = zSegs * stride + ix;
    edgePts.push([positions[idx * 3], positions[idx * 3 + 1], positions[idx * 3 + 2]]);
  }
  for (let iz = zSegs - 1; iz >= 0; iz--) {
    const idx = iz * stride + xSegs;
    edgePts.push([positions[idx * 3], positions[idx * 3 + 1], positions[idx * 3 + 2]]);
  }
  for (let ix = xSegs - 1; ix >= 0; ix--) {
    const idx = ix;
    edgePts.push([positions[idx * 3], positions[idx * 3 + 1], positions[idx * 3 + 2]]);
  }

  for (let i = 0; i < edgePts.length; i++) {
    const [ex, ey, ez] = edgePts[i];
    positions.push(ex, ey, ez);
    uvs.push(i / edgePts.length, 1);
    positions.push(ex, Math.max(0.05, ey - thickness), ez);
    uvs.push(i / edgePts.length, 0);
  }

  for (let i = 0; i < edgePts.length - 1; i++) {
    const t0 = topVertCount + i * 2;
    const b0 = t0 + 1;
    const t1 = topVertCount + (i + 1) * 2;
    const b1 = t1 + 1;
    if (side === -1) {
      indices.push(t0, t1, b0);
      indices.push(b0, t1, b1);
    } else {
      indices.push(t0, b0, t1);
      indices.push(b0, b1, t1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildMouse3D(textures: StudioTextures, initialGlowHex: string): Mouse3DAssembly {
  const group = new THREE.Group();
  group.name = 'Superstrike2Mouse';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // 1. Subtle Telemetry Ring on desk mat
  const ringGeo = new THREE.RingGeometry(1.3, 1.335, 72);
  ringGeo.rotateX(-Math.PI / 2);
  geometries.push(ringGeo);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(initialGlowHex),
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  materials.push(ringMat);
  const vectorRing = new THREE.Mesh(ringGeo, ringMat);
  vectorRing.position.set(0, 0.006, 0);
  group.add(vectorRing);

  // Soft grounded contact shadow beneath mouse
  const shadowGeo = new THREE.PlaneGeometry(2.1, 3.35);
  shadowGeo.rotateX(-Math.PI / 2);
  geometries.push(shadowGeo);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  materials.push(shadowMat);
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.004, 0.04);
  group.add(contactShadow);

  // Movable mouse body assembly
  const mouseBody = new THREE.Group();
  group.add(mouseBody);

  // 2. Materials — Authentic Mouse matte satin graphite coating
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x24272f,
    roughness: 0.42,
    metalness: 0.14,
    clearcoat: 0.18,
    clearcoatRoughness: 0.36,
    side: THREE.DoubleSide,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0f1014,
    roughness: 0.78,
    metalness: 0.1,
  });
  const skateMat = new THREE.MeshStandardMaterial({
    color: 0xf4f4f6,
    roughness: 0.22,
    metalness: 0.04,
  });
  const lmbMat = new THREE.MeshPhysicalMaterial({
    color: 0x282b34,
    roughness: 0.38,
    metalness: 0.14,
    clearcoat: 0.2,
    clearcoatRoughness: 0.34,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0,
    side: THREE.DoubleSide,
  });
  const rmbMat = lmbMat.clone();
  const sideBtn1Mat = new THREE.MeshStandardMaterial({
    color: 0x16181e,
    roughness: 0.32,
    metalness: 0.35,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0,
  });
  const sideBtn2Mat = sideBtn1Mat.clone();
  const wheelTireMat = new THREE.MeshStandardMaterial({
    color: 0x14151a,
    roughness: 0.85,
    metalness: 0.05,
    bumpMap: textures.knurlBumpMap,
    bumpScale: 0.025,
  });
  const wheelRimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.24,
    metalness: 0.88,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialGlowHex),
    emissive: new THREE.Color(initialGlowHex),
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.1,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x050507,
    roughness: 0.9,
    metalness: 0.05,
  });

  materials.push(
    shellMat,
    baseMat,
    skateMat,
    lmbMat,
    rmbMat,
    sideBtn1Mat,
    sideBtn2Mat,
    wheelTireMat,
    wheelRimMat,
    ledMat,
    seamMat
  );

  // 3. Sculpted Parametric Body Shell
  const bodyGeo = buildSculptedBodyGeometry();
  geometries.push(bodyGeo);
  const bodyMesh = new THREE.Mesh(bodyGeo, shellMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  mouseBody.add(bodyMesh);

  // 4. Flat Recessed Bottom Plate + Authentic Virgin PTFE Skates flush at Y = 0
  const bottomShape = new THREE.Shape();
  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    const z = -1.24 + t * 2.48;
    const x = halfWidthAt(z) * 0.86;
    if (i === 0) bottomShape.moveTo(x, z);
    else bottomShape.lineTo(x, z);
  }
  for (let i = 36; i >= 0; i--) {
    const t = i / 36;
    const z = -1.24 + t * 2.48;
    const x = -halfWidthAt(z) * 0.86;
    bottomShape.lineTo(x, z);
  }
  bottomShape.closePath();
  const baseGeo = new THREE.ExtrudeGeometry(bottomShape, { depth: 0.036, bevelEnabled: false });
  baseGeo.rotateX(Math.PI / 2);
  geometries.push(baseGeo);
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = 0.044;
  mouseBody.add(baseMesh);

  // PTFE Skates (front crescent + rear horseshoe) tucked strictly inside footprint flush at Y = 0
  const frontSkateGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.012, 24, 1, false, 0, Math.PI);
  frontSkateGeo.rotateY(Math.PI / 2);
  frontSkateGeo.scale(0.95, 1, 0.42);
  geometries.push(frontSkateGeo);
  const frontSkate = new THREE.Mesh(frontSkateGeo, skateMat);
  frontSkate.position.set(0, 0.006, -0.78);
  mouseBody.add(frontSkate);

  const rearSkateGeo = new THREE.TorusGeometry(0.28, 0.065, 8, 24, Math.PI);
  rearSkateGeo.rotateX(Math.PI / 2);
  rearSkateGeo.scale(0.92, 0.14, 0.56);
  geometries.push(rearSkateGeo);
  const rearSkate = new THREE.Mesh(rearSkateGeo, skateMat);
  rearSkate.position.set(0, 0.006, 0.68);
  mouseBody.add(rearSkate);

  // 5. Recessed Dark Scroll-Wheel Housing Well (tucked cleanly beneath deck) + Realistic Notched Wheel
  const wellGeo = new THREE.BoxGeometry(0.21, 0.08, 0.5);
  geometries.push(wellGeo);
  const wellMesh = new THREE.Mesh(wellGeo, seamMat);
  wellMesh.position.set(0, 0.31, -0.665);
  mouseBody.add(wellMesh);

  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(0, 0.505, -0.665);
  mouseBody.add(wheelPivot);

  const tireGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.115, 28);
  tireGeo.rotateZ(Math.PI / 2);
  geometries.push(tireGeo);
  const tireMesh = new THREE.Mesh(tireGeo, wheelTireMat);
  tireMesh.castShadow = true;
  wheelPivot.add(tireMesh);

  const rimGeo = new THREE.CylinderGeometry(0.112, 0.112, 0.126, 28);
  rimGeo.rotateZ(Math.PI / 2);
  geometries.push(rimGeo);
  const rimMesh = new THREE.Mesh(rimGeo, wheelRimMat);
  wheelPivot.add(rimMesh);

  // 6. Conforming Primary Trigger Shells (hinged at rear seam z = -0.245)
  const lmbGeo = buildConformingButtonGeometry(-1);
  lmbGeo.translate(0, -0.5, 0.245);
  geometries.push(lmbGeo);
  const lmbPivot = new THREE.Group();
  lmbPivot.position.set(0, 0.5, -0.245);
  const lmbMesh = new THREE.Mesh(lmbGeo, lmbMat);
  lmbMesh.castShadow = true;
  lmbMesh.receiveShadow = true;
  lmbPivot.add(lmbMesh);
  mouseBody.add(lmbPivot);

  const rmbGeo = buildConformingButtonGeometry(1);
  rmbGeo.translate(0, -0.5, 0.245);
  geometries.push(rmbGeo);
  const rmbPivot = new THREE.Group();
  rmbPivot.position.set(0, 0.5, -0.245);
  const rmbMesh = new THREE.Mesh(rmbGeo, rmbMat);
  rmbMesh.castShadow = true;
  rmbMesh.receiveShadow = true;
  rmbPivot.add(rmbMesh);
  mouseBody.add(rmbPivot);

  // 7. Recessed Sculpted Thumb Side Buttons hugging left ergonomic waist
  const sideBtnGeo = new THREE.CapsuleGeometry(0.052, 0.28, 6, 12);
  sideBtnGeo.rotateX(Math.PI / 2);
  sideBtnGeo.scale(0.55, 0.85, 1);
  geometries.push(sideBtnGeo);

  const sideForwardZ = -0.34;
  const sideForwardX = -halfWidthAt(sideForwardZ) * 0.965;
  const sideForward = new THREE.Mesh(sideBtnGeo, sideBtn1Mat);
  sideForward.position.set(sideForwardX, 0.37, sideForwardZ);
  sideForward.rotation.y = 0.08;
  mouseBody.add(sideForward);

  const sideBackZ = 0.14;
  const sideBackX = -halfWidthAt(sideBackZ) * 0.975;
  const sideBack = new THREE.Mesh(sideBtnGeo, sideBtn2Mat);
  sideBack.position.set(sideBackX, 0.385, sideBackZ);
  sideBack.rotation.y = -0.04;
  mouseBody.add(sideBack);

  // 8. Front Recessed USB-C Charging Port & Micro Status LED Slit
  const usbPortGeo = new THREE.BoxGeometry(0.18, 0.055, 0.04);
  geometries.push(usbPortGeo);
  const usbPort = new THREE.Mesh(usbPortGeo, seamMat);
  usbPort.position.set(0, 0.11, -1.295);
  mouseBody.add(usbPort);

  const ledDotGeo = new THREE.BoxGeometry(0.14, 0.018, 0.02);
  geometries.push(ledDotGeo);
  const ledDot = new THREE.Mesh(ledDotGeo, ledMat);
  ledDot.position.set(0, 0.36, -0.325);
  mouseBody.add(ledDot);

  // 9. Minimal Satin Silver Palm Mark ("S2")
  const logoGeo = new THREE.PlaneGeometry(0.46, 0.46);
  logoGeo.rotateX(-Math.PI / 2);
  geometries.push(logoGeo);
  const logoMat = new THREE.MeshStandardMaterial({
    map: textures.mouseLogoMap,
    transparent: true,
    opacity: 0.9,
    roughness: 0.3,
    metalness: 0.3,
    depthWrite: false,
  });
  materials.push(logoMat);
  const logoMesh = new THREE.Mesh(logoGeo, logoMat);
  logoMesh.position.set(0, spineHeightAt(0.56) + 0.012, 0.56);
  logoMesh.rotation.x = 0.34;
  mouseBody.add(logoMesh);

  // 10. Sleek Angled Wedge 4K/8K Wireless Receiver Dongle (authentic esports puck)
  const dongleGroup = new THREE.Group();
  dongleGroup.position.set(-0.22, 0, -2.18);
  group.add(dongleGroup);

  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(-0.34, 0);
  wedgeShape.lineTo(0.34, 0);
  wedgeShape.lineTo(0.28, 0.32);
  wedgeShape.lineTo(-0.28, 0.32);
  wedgeShape.closePath();

  const dongleGeo = new THREE.ExtrudeGeometry(wedgeShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  dongleGeo.center();
  geometries.push(dongleGeo);
  const dongleMesh = new THREE.Mesh(dongleGeo, baseMat);
  dongleMesh.position.set(0, 0.165, 0);
  dongleMesh.rotation.x = -0.18;
  dongleMesh.castShadow = true;
  dongleGroup.add(dongleMesh);

  // Brushed metallic front bevel trim on dongle
  const dongleLedGeo = new THREE.BoxGeometry(0.22, 0.018, 0.015);
  geometries.push(dongleLedGeo);
  const dongleLed = new THREE.Mesh(dongleLedGeo, ledMat);
  dongleLed.position.set(0, 0.25, 0.225);
  dongleGroup.add(dongleLed);

  // Braided low-drag cable running smoothly forward from dongle
  const dCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.06, -0.22),
    new THREE.Vector3(0.06, 0.03, -0.58),
    new THREE.Vector3(-0.08, 0.03, -1.02),
    new THREE.Vector3(-0.18, 0.03, -1.45),
  ]);
  const dCableGeo = new THREE.TubeGeometry(dCurve, 20, 0.024, 10, false);
  geometries.push(dCableGeo);
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x1e2026,
    roughness: 0.86,
    metalness: 0.05,
    bumpMap: textures.braidBumpMap,
    bumpScale: 0.016,
  });
  materials.push(cableMat);
  const dCableMesh = new THREE.Mesh(dCableGeo, cableMat);
  dongleGroup.add(dCableMesh);

  let curLmb = 0;
  let curRmb = 0;
  let curMid = 0;
  let curFwd = 0;
  let curBack = 0;
  let curX = 0;
  let curZ = 0;

  return {
    group,
    update: (dt, buttons, vector, glowHex, glowIntensity01) => {
      _glowColor.set(glowHex);
      ringMat.color.copy(_glowColor);
      ringMat.opacity = 0.14 + glowIntensity01 * 0.28;
      ledMat.color.copy(_glowColor);
      ledMat.emissive.copy(_glowColor);
      ledMat.emissiveIntensity = 0.6 + glowIntensity01 * 1.4;

      const lerpF = 1 - Math.exp(-26 * dt);
      const tL = buttons.left ? 1 : 0;
      const tR = buttons.right ? 1 : 0;
      const tM = buttons.middle ? 1 : 0;
      const tF = buttons.forward ? 1 : 0;
      const tB = buttons.back ? 1 : 0;

      curLmb += (tL - curLmb) * lerpF;
      curRmb += (tR - curRmb) * lerpF;
      curMid += (tM - curMid) * lerpF;
      curFwd += (tF - curFwd) * lerpF;
      curBack += (tB - curBack) * lerpF;

      const targetX = Math.max(-0.62, Math.min(0.62, vector.x * 0.56));
      const targetZ = Math.max(-0.62, Math.min(0.62, vector.y * 0.56));
      curX += (targetX - curX) * (1 - Math.exp(-16 * dt));
      curZ += (targetZ - curZ) * (1 - Math.exp(-16 * dt));

      mouseBody.position.set(curX, 0, curZ);
      contactShadow.position.set(curX, 0.004, curZ + 0.04);

      // Realistic downward hinge click on LMB/RMB triggers
      lmbPivot.rotation.x = curLmb * 0.042;
      rmbPivot.rotation.x = curRmb * 0.042;
      lmbMat.emissive.copy(_glowColor);
      lmbMat.emissiveIntensity = curLmb * 0.65;
      rmbMat.emissive.copy(_glowColor);
      rmbMat.emissiveIntensity = curRmb * 0.65;

      wheelPivot.position.y = 0.505 - curMid * 0.022;
      sideForward.position.x = sideForwardX + curFwd * 0.024;
      sideBack.position.x = sideBackX + curBack * 0.024;
      sideBtn1Mat.emissive.copy(_glowColor);
      sideBtn1Mat.emissiveIntensity = curFwd * 1.1;
      sideBtn2Mat.emissive.copy(_glowColor);
      sideBtn2Mat.emissiveIntensity = curBack * 1.1;

      const moving =
        Math.abs(tL - curLmb) > 0.004 ||
        Math.abs(tR - curRmb) > 0.004 ||
        Math.abs(tM - curMid) > 0.004 ||
        Math.abs(tF - curFwd) > 0.004 ||
        Math.abs(tB - curBack) > 0.004 ||
        Math.abs(targetX - curX) > 0.004 ||
        Math.abs(targetZ - curZ) > 0.004;

      return moving;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
