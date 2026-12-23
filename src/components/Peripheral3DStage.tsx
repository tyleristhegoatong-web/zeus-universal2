import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Box, ChevronDown, ChevronUp, Grid2x2, RotateCw } from 'lucide-react';
import { GLOW_THEMES, TklVisualizer } from './TklVisualizer';
import { createStudioTextures } from './three/textures';
import { buildKeyboard3D } from './three/keyboard3d';
import { buildMouse3D, type MouseButtonsState } from './three/mouse3d';

interface Peripheral3DStageProps {
  pressedKeys: Set<string>;
  recentKeys: Set<string>;
  mouseButtons: MouseButtonsState;
  mouseVector: { x: number; y: number };
  glowHex: string;
  glowIntensity: number;
  onGlowHexChange: (hex: string) => void;
  onGlowIntensityChange: (val: number) => void;
}

type CameraPresetId = 'hero' | 'top' | 'keyboard' | 'mouse' | 'side';
type StudioMoodId = 'crimson' | 'aphrodite' | 'winter' | 'obsidian';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { label: 'Hero 3/4', pos: [0.65, 5.25, 9.4], target: [0.42, 0.25, -0.25] },
  top: { label: 'Top View', pos: [0.45, 10.6, 1.05], target: [0.45, 0.12, -0.18] },
  keyboard: { label: 'Apex Pro', pos: [-1.1, 2.85, 4.75], target: [-0.95, 0.36, -0.22] },
  mouse: { label: 'Mouse', pos: [1.9, 2.05, -1.95], target: [4.22, 0.34, 0.05] },
  side: { label: 'Low Angle', pos: [-6.4, 1.85, 4.35], target: [0.4, 0.3, -0.1] },
};

const STUDIO_MOODS: Record<
  StudioMoodId,
  {
    label: string;
    bg: string;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    keyColor: string;
    keyIntensity: number;
    backGlow: string;
    accentHex: string;
  }
> = {
  crimson: {
    label: 'Crimson',
    bg: '#070406',
    hemiSky: '#a8bce0',
    hemiGround: '#320d16',
    hemiIntensity: 0.98,
    keyColor: '#fff1e4',
    keyIntensity: 1.9,
    backGlow: '#e11d48',
    accentHex: '#FF2A4A',
  },
  aphrodite: {
    label: 'Aphrodite',
    bg: '#08040d',
    hemiSky: '#c3b2f0',
    hemiGround: '#240f3a',
    hemiIntensity: 1.05,
    keyColor: '#f5edff',
    keyIntensity: 2.25,
    backGlow: '#ffffff',
    accentHex: '#ffffff',
  },
  winter: {
    label: 'Winter',
    bg: '#04070d',
    hemiSky: '#bae6fd',
    hemiGround: '#0d2238',
    hemiIntensity: 1.12,
    keyColor: '#eef8ff',
    keyIntensity: 2.4,
    backGlow: '#38bdf8',
    accentHex: '#38BDF8',
  },
  obsidian: {
    label: 'Obsidian',
    bg: '#060608',
    hemiSky: '#d4d4d8',
    hemiGround: '#18181b',
    hemiIntensity: 0.92,
    keyColor: '#ffffff',
    keyIntensity: 2.45,
    backGlow: '#e4e4e7',
    accentHex: '#E5E7EB',
  },
};

const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export const Peripheral3DStage: React.FC<Peripheral3DStageProps> = ({
  pressedKeys,
  recentKeys,
  mouseButtons,
  mouseVector,
  glowHex,
  glowIntensity,
  onGlowHexChange,
  onGlowIntensityChange,
}) => {
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [activePreset, setActivePreset] = useState<CameraPresetId>('hero');
  const [studioMood, setStudioMood] = useState<StudioMoodId>('aphrodite');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const liveStateRef = useRef({
    pressedKeys,
    recentKeys,
    mouseButtons,
    mouseVector,
    glowHex,
    glowIntensity,
    autoRotate,
    studioMood,
  });
  const cameraGoalRef = useRef<{
    active: boolean;
    pos: [number, number, number];
    target: [number, number, number];
  }>({ active: false, pos: CAMERA_PRESETS.hero.pos, target: CAMERA_PRESETS.hero.target });
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    liveStateRef.current = {
      pressedKeys,
      recentKeys,
      mouseButtons,
      mouseVector,
      glowHex,
      glowIntensity,
      autoRotate,
      studioMood,
    };
    requestRenderRef.current?.();
  }, [
    pressedKeys,
    recentKeys,
    mouseButtons,
    mouseVector,
    glowHex,
    glowIntensity,
    autoRotate,
    studioMood,
  ]);

  const handleSelectPreset = (id: CameraPresetId) => {
    setActivePreset(id);
    const p = CAMERA_PRESETS[id];
    cameraGoalRef.current = { active: true, pos: p.pos, target: p.target };
    requestRenderRef.current?.();
  };

  const handleSelectMood = (moodId: StudioMoodId) => {
    setStudioMood(moodId);
    onGlowHexChange(STUDIO_MOODS[moodId].accentHex);
  };

  useEffect(() => {
    if (viewMode !== '3d') return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(280, container.clientHeight);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x08040d, 1);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.setAttribute(
      'aria-label',
      'Tastiera e Mouse 3D interactive studio'
    );
    renderer.domElement.setAttribute('data-testid', 'peripheral-3d-canvas');
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(STUDIO_MOODS.aphrodite.bg);
    scene.fog = new THREE.FogExp2(STUDIO_MOODS.aphrodite.bg, 0.008);

    // Mandatory Studio PBR Environment Map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 70);
    camera.position.set(...CAMERA_PRESETS.hero.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.9;
    controls.maxDistance = 15.5;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.65;
    controls.update();

    // Clean neutral 3-point product studio lighting so brushed aluminum & mouse curves read crisply
    const hemiLight = new THREE.HemisphereLight('#d4d8f0', '#18141f', 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff8f0', 2.65);
    keyLight.position.set(5.2, 10.6, 6.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -8.5;
      keyLight.shadow.camera.right = 8.5;
      keyLight.shadow.camera.top = 6.5;
      keyLight.shadow.camera.bottom = -6.5;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#e2e8f0', 1.9);
    rimLight.position.set(-6.0, 4.4, -6.2);
    scene.add(rimLight);

    const fillPoint = new THREE.PointLight('#ffffff', 3.4, 18, 1.65);
    fillPoint.position.set(0.4, 3.1, 0.65);
    scene.add(fillPoint);

    // Crisp cool rim spotlight highlighting Mouse shell contour and scroll rim
    const mouseRim = new THREE.PointLight('#f1f5f9', 4.6, 12, 1.6);
    mouseRim.position.set(5.9, 3.0, -1.6);
    scene.add(mouseRim);

    // Authentic Studio Area Softboxes (skipped on SwiftShader to keep verification crisp & fast)
    let softboxLeft: THREE.RectAreaLight | null = null;
    let softboxRight: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      softboxLeft = new THREE.RectAreaLight('#f3e8ff', 3.4, 7.5, 2.2);
      softboxLeft.position.set(-4.2, 5.2, 2.2);
      softboxLeft.lookAt(-0.8, 0.3, -0.2);
      scene.add(softboxLeft);

      softboxRight = new THREE.RectAreaLight('#dbeafe', 2.9, 5.5, 2.0);
      softboxRight.position.set(5.2, 4.6, 2.0);
      softboxRight.lookAt(3.8, 0.3, -0.1);
      scene.add(softboxRight);
    }

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createStudioTextures(maxAniso, liveStateRef.current.glowHex);

    // Deep matte obsidian desk slab beneath the mat (low glare so peripherals pop)
    const deskSlabGeo = new THREE.BoxGeometry(19.5, 0.38, 11.2);
    const deskSlabMat = new THREE.MeshStandardMaterial({
      color: 0x16151c,
      map: textures.deskWoodMap,
      roughnessMap: textures.deskWoodRoughnessMap,
      roughness: 0.94,
      metalness: 0.04,
    });
    const deskSlab = new THREE.Mesh(deskSlabGeo, deskSlabMat);
    deskSlab.position.set(0.45, -0.26, -0.2);
    deskSlab.receiveShadow = true;
    scene.add(deskSlab);

    // Extended Studio Floor below desk horizon
    const floorGeo = new THREE.PlaneGeometry(70, 70);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x050305,
      roughness: 0.9,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.46;
    floor.receiveShadow = true;
    scene.add(floor);

    // Curved Rear Studio Horizon Backdrop & Ambient Accent LED Bar
    const backdropGeo = new THREE.BoxGeometry(22, 7.5, 0.2);
    const backdropMat = new THREE.MeshStandardMaterial({
      color: 0x0a0609,
      roughness: 0.92,
      metalness: 0.1,
    });
    const backdrop = new THREE.Mesh(backdropGeo, backdropMat);
    backdrop.position.set(0.45, 3.3, -5.85);
    scene.add(backdrop);

    const wallLedGeo = new THREE.BoxGeometry(13.6, 0.09, 0.1);
    const wallLedMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(liveStateRef.current.glowHex),
      emissive: new THREE.Color(liveStateRef.current.glowHex),
      emissiveIntensity: 1.9,
      roughness: 0.2,
      metalness: 0.1,
    });
    const wallLed = new THREE.Mesh(wallLedGeo, wallLedMat);
    wallLed.position.set(0.45, 0.06, -5.65);
    scene.add(wallLed);

    // Micro-Woven Esports Desk Mat resting flush at Y = 0
    const deskmatGeo = new THREE.BoxGeometry(13.8, 0.068, 6.9);
    const deskmatMat = new THREE.MeshStandardMaterial({
      map: textures.deskmatMap,
      roughnessMap: textures.deskmatRoughnessMap,
      roughness: 0.94,
      metalness: 0.02,
    });
    const deskmat = new THREE.Mesh(deskmatGeo, deskmatMat);
    deskmat.position.set(0.45, -0.034, -0.06);
    deskmat.receiveShadow = true;
    scene.add(deskmat);

    // Glowing RGB Fiber-Optic Edge Frame around Desk Mat
    const matEdgeGeo = new THREE.BoxGeometry(13.9, 0.03, 7.0);
    const matEdgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(liveStateRef.current.glowHex),
      emissive: new THREE.Color(liveStateRef.current.glowHex),
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.1,
    });
    const matEdge = new THREE.Mesh(matEdgeGeo, matEdgeMat);
    matEdge.position.set(0.45, -0.056, -0.06);
    scene.add(matEdge);

    // Hero Peripherals
    const keyboard = buildKeyboard3D(textures, liveStateRef.current.glowHex, maxAniso);
    keyboard.group.position.set(-1.18, 0, -0.06);
    scene.add(keyboard.group);

    const mouse = buildMouse3D(textures, liveStateRef.current.glowHex);
    mouse.group.position.set(4.25, 0, 0.05);
    mouse.group.rotation.y = 0.24;
    scene.add(mouse.group);

    // Atmospheric Studio Dust / Winter Micro-Snow Particles
    const snowCount = 96;
    const snowPos = new Float32Array(snowCount * 3);
    const snowSpeeds = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 16;
      snowPos[i * 3 + 1] = 0.22 + Math.random() * 5.6;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 8.2;
      snowSpeeds[i] = 0.14 + Math.random() * 0.22;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xe6f2ff,
      size: 0.058,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    snowPoints.visible = false;
    scene.add(snowPoints);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync?.(sync);
          return;
        }
        polls += 1;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED && polls < 24) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync?.(sync);
          frameId = window.setTimeout(cb, 40);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.08, Math.max(0.008, (now - lastTime) / 1000));
        lastTime = now;

        const st = liveStateRef.current;
        const mood = STUDIO_MOODS[st.studioMood];
        const glow01 = st.glowIntensity / 100;

        // Smooth studio mood atmosphere
        _tmpColor.set(mood.bg);
        scene.background = _tmpColor;
        if (scene.fog instanceof THREE.FogExp2) scene.fog.color.copy(_tmpColor);
        hemiLight.color.set(mood.hemiSky);
        hemiLight.groundColor.set(mood.hemiGround);
        hemiLight.intensity = mood.hemiIntensity;
        keyLight.color.set(mood.keyColor);
        keyLight.intensity = mood.keyIntensity;

        fillPoint.color.set(st.glowHex);
        fillPoint.intensity = 1.1 + glow01 * 2.8;
        rimLight.color.set('#e2e8f0').lerp(_tmpColor.set(st.glowHex), 0.2);
        rimLight.intensity = 1.65 + glow01 * 0.65;

        wallLedMat.color.set(st.glowHex);
        wallLedMat.emissive.set(st.glowHex);
        wallLedMat.emissiveIntensity = 0.45 + glow01 * 0.95;
        matEdgeMat.color.set(st.glowHex);
        matEdgeMat.emissive.set(st.glowHex);
        matEdgeMat.emissiveIntensity = 0.25 + glow01 * 0.6;

        const kbActive = keyboard.update(dt, st.pressedKeys, st.recentKeys, st.glowHex, glow01);
        const msActive = mouse.update(dt, st.mouseButtons, st.mouseVector, st.glowHex, glow01);

        let camMoving = false;
        if (cameraGoalRef.current.active) {
          _camGoalPos.set(...cameraGoalRef.current.pos);
          _camGoalTarget.set(...cameraGoalRef.current.target);
          camera.position.lerp(_camGoalPos, 1 - Math.exp(-8 * dt));
          controls.target.lerp(_camGoalTarget, 1 - Math.exp(-8 * dt));
          if (camera.position.distanceTo(_camGoalPos) < 0.03) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            cameraGoalRef.current.active = false;
          } else {
            camMoving = true;
          }
        }

        const snowActive = !isSoftwareGl && st.studioMood === 'winter';
        snowPoints.visible = snowActive;
        if (snowActive) {
          const posAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < snowCount; i++) {
            let y = posAttr.getY(i) - snowSpeeds[i] * dt;
            if (y < 0.05) y = 5.6;
            posAttr.setY(i, y);
          }
          posAttr.needsUpdate = true;
        }

        controls.autoRotate = !isSoftwareGl && st.autoRotate;
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          const keepGoing =
            renderDirty ||
            kbActive ||
            msActive ||
            camMoving ||
            snowActive ||
            (!isSoftwareGl && st.autoRotate);
          if (!disposed && keepGoing) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;

    const onControlsStart = () => {
      cameraGoalRef.current.active = false;
    };
    const onControlsChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlsStart);
    controls.addEventListener('change', onControlsChange);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      requestRenderRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      keyboard.dispose();
      mouse.dispose();
      textures.dispose();
      deskSlabGeo.dispose();
      deskSlabMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      backdropGeo.dispose();
      backdropMat.dispose();
      wallLedGeo.dispose();
      wallLedMat.dispose();
      deskmatGeo.dispose();
      deskmatMat.dispose();
      matEdgeGeo.dispose();
      matEdgeMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      softboxLeft?.dispose();
      softboxRight?.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [viewMode]);

  if (viewMode === '2d' || webglFailed) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-mono text-[#9e8f93]">
            {webglFailed
              ? 'Modalità 2D attiva (WebGL non disponibile nel browser).'
              : 'Mappa 2D interattiva Tastiera + Mouse'}
          </p>
          {!webglFailed && (
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className="btn-ghost px-3 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Box className="w-3.5 h-3.5 text-[#e5e5e5]" />
              Torna al 3D
            </button>
          )}
        </div>
        <TklVisualizer
          pressedKeys={pressedKeys}
          recentKeys={recentKeys}
          mouseButtons={mouseButtons}
          mouseVector={mouseVector}
          glowHex={glowHex}
          glowIntensity={glowIntensity}
          onGlowHexChange={onGlowHexChange}
          onGlowIntensityChange={onGlowIntensityChange}
        />
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl border border-[#ffffff]/25 bg-[#08040D] overflow-hidden shadow-[0_28px_80px_rgba(88,28,135,0.28)]">
      {/* Isolated WebGL Mount Container */}
      <div
        ref={mountRef}
        className="w-full h-[270px] sm:h-[420px] lg:h-[480px] cursor-grab active:cursor-grabbing"
      />

      {/* Minimal Top-Left Hardware Readout (solid rgba, zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-3.5 left-4 right-36 sm:right-auto flex flex-col">
        <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#e5e5e5] truncate">
          Zeus v1 3D · Drag to rotate
        </span>
        <span className="text-xs font-semibold text-[#ffffff] mt-0.5 truncate">
          Tastiera · Mouse
        </span>
      </div>

      {/* Top-Right Compact View Switch */}
      <div className="absolute top-3.5 right-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border cursor-pointer ${
            autoRotate
              ? 'bg-[#1f1f1f] border-[#ffffff]/65 text-white'
              : 'bg-[#120A1D]/95 border-white/10 text-[#b7a9cd] hover:text-white'
          }`}
          aria-label="Attiva rotazione automatica 3D"
        >
          <RotateCw className="w-3 h-3" />
          Auto
        </button>
        <button
          type="button"
          onClick={() => setViewMode('2d')}
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 bg-[#120A1D]/95 border border-white/10 text-[#b7a9cd] hover:text-white cursor-pointer"
        >
          <Grid2x2 className="w-3 h-3 text-[#e5e5e5]" />
          2D Map
        </button>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="border-t border-white/[0.08] bg-[#0F0818]/95 px-4 py-2.5 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => handleSelectPreset(pid)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  activePreset === pid
                    ? 'bg-white text-black shadow-[0_0_12px_rgba(255,255,255,0.12)]'
                    : 'bg-white/[0.04] text-[#b7a9cd] hover:bg-white/[0.09] hover:text-white'
                }`}
              >
                {CAMERA_PRESETS[pid].label}
              </button>
            ))}

            <span className="text-white/15 mx-1 hidden sm:inline">|</span>

            {(Object.keys(STUDIO_MOODS) as StudioMoodId[]).map((mid) => (
              <button
                key={mid}
                type="button"
                onClick={() => handleSelectMood(mid)}
                className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer whitespace-nowrap border ${
                  studioMood === mid
                    ? 'bg-[#ffffff]/20 border-[#ffffff]/45 text-white'
                    : 'bg-transparent border-transparent text-[#8f80a8] hover:text-white'
                }`}
              >
                {STUDIO_MOODS[mid].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="text-[11px] font-medium text-[#9e8fb5] hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            {dockCollapsed ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
            {dockCollapsed ? 'Mostra RGB' : 'Nascondi RGB'}
          </button>
        </div>

        {!dockCollapsed && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1.5 border-t border-white/[0.06]">
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Colore illuminazione 3D"
            >
              {GLOW_THEMES.map((theme) => {
                const selected = glowHex.toLowerCase() === theme.hex.toLowerCase();
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onGlowHexChange(theme.hex)}
                    aria-label={`Imposta colore 3D ${theme.label}`}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider border cursor-pointer ${
                      selected
                        ? 'bg-[#1f1f1f] border-[#ffffff] text-white'
                        : 'bg-transparent border-transparent text-[#9e8fb5] hover:text-white'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-white/25"
                      style={{ backgroundColor: theme.hex }}
                    />
                    {theme.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 min-w-[190px]">
              <label
                htmlFor="glow-3d-slider"
                className="text-[11px] text-[#9e8fb5] whitespace-nowrap"
              >
                Glow
              </label>
              <input
                id="glow-3d-slider"
                type="range"
                min={10}
                max={100}
                value={glowIntensity}
                onChange={(e) => onGlowIntensityChange(Number(e.target.value))}
                className="w-full accent-[#ffffff] cursor-pointer"
              />
              <span className="font-mono text-[11px] text-[#ffffff] w-7 text-right">
                {glowIntensity}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
