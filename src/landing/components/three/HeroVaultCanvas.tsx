import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createBrushedMetalTexture,
  createRadialGlowTexture,
  createStudioEnvironment,
  detectSoftwareWebGL,
  scheduleAfterDraw,
} from './webglUtils';

export interface PrismWarmupState {
  ready: boolean;
  framesRendered: number;
  listeners: Set<() => void>;
}

interface HeroVaultCanvasProps {
  /** Active landing page theme mode for adaptive lighting & fog contrast */
  isDark?: boolean;
  /** Normalized cursor coordinates (-1..1) driven from the hero section */
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  /** Optional pulse boost when hovering primary CTA */
  boostRef?: React.MutableRefObject<number>;
  /** Mutable flag pausing parallax, drag, and ResizeObserver re-layout during intro flight */
  introActiveRef?: React.MutableRefObject<boolean>;
  /** Shared warmup signal resolved after shader compile + 3 real WebGL render frames */
  prismWarmupRef?: React.MutableRefObject<PrismWarmupState>;
}

const _dummy = new THREE.Object3D();

/**
 * Builds an elongated sculptural hexagonal crystal monolith / vault prism
 * with beveled upper/lower crowns and sharp flat facets.
 */
function createMonolithGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -1.78),
    new THREE.Vector2(0.56, -1.16),
    new THREE.Vector2(0.92, -0.34),
    new THREE.Vector2(0.92, 0.34),
    new THREE.Vector2(0.56, 1.16),
    new THREE.Vector2(0.001, 1.78),
  ];
  const geo = new THREE.LatheGeometry(profile, 6);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Builds a sleek inner suspended emerald crystal core prism.
 */
function createInnerCoreGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.92),
    new THREE.Vector2(0.42, -0.22),
    new THREE.Vector2(0.42, 0.22),
    new THREE.Vector2(0.001, 0.92),
  ];
  const geo = new THREE.LatheGeometry(profile, 6);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

export function HeroVaultCanvas({
  isDark = true,
  pointerRef,
  boostRef,
  introActiveRef,
  prismWarmupRef,
}: HeroVaultCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const isDarkRef = useRef(isDark);
  const applyThemeRef = useRef<((dark: boolean) => void) | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    isDarkRef.current = isDark;
    applyThemeRef.current?.(isDark);
  }, [isDark]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const signalWarmupReady = (frames: number) => {
      if (!prismWarmupRef) return;
      prismWarmupRef.current.framesRendered = frames;
      if (prismWarmupRef.current.ready) return;
      prismWarmupRef.current.ready = true;
      const listeners = Array.from(prismWarmupRef.current.listeners);
      prismWarmupRef.current.listeners.clear();
      listeners.forEach((cb) => cb());
    };

    if (prismWarmupRef) {
      prismWarmupRef.current.ready = false;
      prismWarmupRef.current.framesRendered = 0;
    }

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      signalWarmupReady(0);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 280);
    const maxDpr = window.innerWidth < 768 ? 1.75 : 2;
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxDpr));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setClearColor(0x000000, 0);

    const canvasEl = renderer.domElement;
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.display = 'block';
    canvasEl.setAttribute('aria-label', '3D Refractive Obsidian and Emerald Crystal Monolith');
    container.innerHTML = '';
    container.appendChild(canvasEl);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070909, 0.042);

    const envTexture = createStudioEnvironment(renderer);
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    camera.position.set(0, 0.35, 7.15);
    camera.lookAt(0, 0, 0);

    // Balanced 3-Point Studio Lighting Rig (warm specular key + cool teal hemisphere + crisp emerald rim)
    const hemiLight = new THREE.HemisphereLight(0x5eead4, 0x050909, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e8, 2.35);
    keyLight.position.set(4.8, 6.4, 5.6);
    scene.add(keyLight);

    const emeraldRim = new THREE.DirectionalLight(0x34d399, 2.8);
    emeraldRim.position.set(-5.0, 2.2, -4.2);
    scene.add(emeraldRim);

    const crownAccent = new THREE.PointLight(0x10b981, 2.6, 12, 1.8);
    crownAccent.position.set(0.4, -2.4, 2.0);
    scene.add(crownAccent);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const brushedTex = createBrushedMetalTexture(maxAniso);
    const glowTex = createRadialGlowTexture();

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    // Root levitating assembly (mouse parallax + drag orbit target)
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Sculptural Obsidian-Emerald Refractive Crystal Monolith (Composite Assembly)
    const monolithGroup = new THREE.Group();
    monolithGroup.rotation.z = 0.08;
    rootGroup.add(monolithGroup);

    const outerCrystalGeo = trackGeo(createMonolithGeometry());
    const outerCrystalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0b1d19,
        emissive: 0x042f24,
        emissiveIntensity: 0.42,
        metalness: isSoftwareGl ? 0.28 : 0.08,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        ior: 1.88,
        transmission: isSoftwareGl ? 0 : 0.72,
        thickness: 1.65,
        attenuationColor: new THREE.Color(0x10b981),
        attenuationDistance: 2.2,
        transparent: true,
        opacity: isSoftwareGl ? 0.56 : 1.0,
        depthWrite: false,
        flatShading: true,
        envMapIntensity: 1.6,
      })
    );
    const outerCrystal = new THREE.Mesh(outerCrystalGeo, outerCrystalMat);
    outerCrystal.renderOrder = 3;
    monolithGroup.add(outerCrystal);

    // 2. Crisp Emerald Edge Specular Light Wireframe along Monolith Facets
    const edgeGeo = trackGeo(new THREE.EdgesGeometry(outerCrystalGeo, 12));
    const edgeMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.68,
      })
    );
    const crystalEdges = new THREE.LineSegments(edgeGeo, edgeMat);
    crystalEdges.scale.setScalar(1.003);
    crystalEdges.renderOrder = 4;
    monolithGroup.add(crystalEdges);

    // 3. Inner Suspended Emerald Heart Prism (counter-rotates inside translucent shell)
    const innerCoreGeo = trackGeo(createInnerCoreGeometry());
    const innerCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 1.35,
        metalness: 0.35,
        roughness: 0.18,
        flatShading: true,
      })
    );
    const innerCore = new THREE.Mesh(innerCoreGeo, innerCoreMat);
    innerCore.renderOrder = 2;
    monolithGroup.add(innerCore);

    // 4. Equatorial Structural Collar Bezel around Crystal Waist
    const collarGeo = trackGeo(new THREE.TorusGeometry(0.97, 0.014, 12, 6));
    const collarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc9d6d2,
        metalness: 0.94,
        roughness: 0.18,
        bumpMap: brushedTex,
        bumpScale: 0.008,
      })
    );
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.rotation.z = Math.PI / 6;
    monolithGroup.add(collar);

    // 5. Primary Thin Orbiting Precision Degree Ring + 36 Instanced Degree Ticks
    const primaryOrbitGroup = new THREE.Group();
    primaryOrbitGroup.rotation.set(0.36, 0.18, -0.22);
    rootGroup.add(primaryOrbitGroup);

    const degreeRingGeo = trackGeo(new THREE.TorusGeometry(1.96, 0.011, 14, 128));
    const degreeRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        emissive: 0x064e3b,
        emissiveIntensity: 0.4,
        metalness: 0.92,
        roughness: 0.22,
      })
    );
    const degreeRing = new THREE.Mesh(degreeRingGeo, degreeRingMat);
    degreeRing.rotation.x = Math.PI / 2;
    primaryOrbitGroup.add(degreeRing);

    const tickGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.012, 0.085));
    const tickMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.85,
        metalness: 0.7,
        roughness: 0.25,
      })
    );
    const tickCount = 36;
    const tickInst = new THREE.InstancedMesh(tickGeo, tickMat, tickCount);
    for (let i = 0; i < tickCount; i++) {
      const angle = (i / tickCount) * Math.PI * 2;
      const isMajor = i % 9 === 0;
      const r = 1.96;
      _dummy.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
      _dummy.rotation.set(0, -angle + Math.PI / 2, 0);
      _dummy.scale.set(isMajor ? 1.5 : 0.8, 1, isMajor ? 1.8 : 0.85);
      _dummy.updateMatrix();
      tickInst.setMatrixAt(i, _dummy.matrix);
    }
    tickInst.instanceMatrix.needsUpdate = true;
    tickInst.computeBoundingSphere();
    primaryOrbitGroup.add(tickInst);

    // 6. Secondary Whisper-Thin Tilted Orbital Hairline Ring
    const secondaryOrbitGroup = new THREE.Group();
    secondaryOrbitGroup.rotation.set(-0.54, 0.35, 0.42);
    rootGroup.add(secondaryOrbitGroup);

    const outerRingGeo = trackGeo(new THREE.TorusGeometry(2.26, 0.007, 10, 128));
    const outerRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.9,
        metalness: 0.65,
        roughness: 0.2,
        transparent: true,
        opacity: 0.65,
      })
    );
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI / 2;
    secondaryOrbitGroup.add(outerRing);

    // 7. Soft Grounded Emerald Aura Floor Reflection Disc
    const shadowPlaneGeo = trackGeo(new THREE.PlaneGeometry(4.4, 4.4));
    const shadowPlaneMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -2.28;
    scene.add(shadowPlane);

    const applySceneTheme = (dark: boolean) => {
      if (dark) {
        scene.fog = new THREE.FogExp2(0x070909, 0.042);
        hemiLight.color.setHex(0x5eead4);
        hemiLight.groundColor.setHex(0x050909);
        hemiLight.intensity = 0.85;
        keyLight.intensity = 2.35;
        emeraldRim.color.setHex(0x34d399);
        emeraldRim.intensity = 2.8;
        outerCrystalMat.color.setHex(0x0b1d19);
        outerCrystalMat.emissive.setHex(0x042f24);
        outerCrystalMat.emissiveIntensity = 0.42;
        edgeMat.color.setHex(0x34d399);
        edgeMat.opacity = 0.68;
        degreeRingMat.color.setHex(0x94a3b8);
        degreeRingMat.emissiveIntensity = 0.4;
        outerRingMat.color.setHex(0x34d399);
        outerRingMat.opacity = 0.65;
        shadowPlaneMat.opacity = 0.45;
      } else {
        scene.fog = new THREE.FogExp2(0xf8fafc, 0.016);
        hemiLight.color.setHex(0xd1fae5);
        hemiLight.groundColor.setHex(0x94a3b8);
        hemiLight.intensity = 1.25;
        keyLight.intensity = 2.6;
        emeraldRim.color.setHex(0x059669);
        emeraldRim.intensity = 2.5;
        outerCrystalMat.color.setHex(0x064e3b);
        outerCrystalMat.emissive.setHex(0x065f46);
        outerCrystalMat.emissiveIntensity = 0.34;
        edgeMat.color.setHex(0x059669);
        edgeMat.opacity = 0.82;
        degreeRingMat.color.setHex(0x334155);
        degreeRingMat.emissiveIntensity = 0.25;
        outerRingMat.color.setHex(0x059669);
        outerRingMat.opacity = 0.72;
        shadowPlaneMat.opacity = 0.2;
      }
    };

    applyThemeRef.current = applySceneTheme;
    applySceneTheme(isDarkRef.current);

    // Pre-compile all shaders and material programs upfront before Frame 0
    try {
      renderer.compile(scene, camera);
    } catch {
      // Ignore compile quirks on restricted software GL contexts; warmup renders still compile programs
    }

    // Smooth Drag Orbit + Mouse Parallax Interaction
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let targetOrbitY = 0;
    let targetOrbitX = 0;
    let currentOrbitY = 0;
    let currentOrbitX = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (introActiveRef?.current) return;
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvasEl.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging || introActiveRef?.current) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      targetOrbitY += dx * 0.006;
      targetOrbitX = Math.max(-0.55, Math.min(0.55, targetOrbitX + dy * 0.005));
    };
    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      if (canvasEl.hasPointerCapture(e.pointerId)) {
        canvasEl.releasePointerCapture(e.pointerId);
      }
    };

    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('pointercancel', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvasEl.addEventListener('webglcontextlost', onContextLost);

    const resizeObserver = new ResizeObserver(() => {
      // Never trigger WebGL buffer re-allocation / re-layout while intro flight is running
      if (introActiveRef?.current) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    let isInViewport = true;
    let isLoopActive = false;
    let frameId = 0;
    let elapsed = 0;
    let lastTimestamp = performance.now();

    const cancelScheduledFrame = () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      frameId = 0;
      isLoopActive = false;
    };

    const WARMUP_TARGET_FRAMES = 3;
    let warmupFramesCompleted = 0;
    let warmupSignaled = false;
    canvasEl.dataset.warmupReady = 'false';
    canvasEl.dataset.warmupFrames = '0';

    const renderFrame = () => {
      if (disposed || !isInViewport) {
        isLoopActive = false;
        return;
      }

      isLoopActive = true;
      const now = performance.now();
      const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
      lastTimestamp = now;
      const boost = boostRef ? boostRef.current : 0;
      const speedMult = reducedMotion ? 0.12 : 1 + boost * 1.1;
      elapsed += dt * speedMult;

      // Silky damped mouse parallax + drag orbit (disabled strictly during intro flight)
      const introActive = Boolean(introActiveRef?.current);
      const px = introActive ? 0 : pointerRef.current.x;
      const py = introActive ? 0 : pointerRef.current.y;
      currentOrbitY = THREE.MathUtils.damp(currentOrbitY, targetOrbitY + px * 0.36, 4.5, dt);
      currentOrbitX = THREE.MathUtils.damp(currentOrbitX, targetOrbitX + py * 0.24, 4.5, dt);

      rootGroup.rotation.y = currentOrbitY;
      rootGroup.rotation.x = currentOrbitX;
      rootGroup.position.y = Math.sin(elapsed * 1.15) * 0.12;

      // Sculptural prism continuous rotation & inner counter-rotation
      monolithGroup.rotation.y = elapsed * 0.34;
      innerCore.rotation.y = -elapsed * 0.62;
      const corePulse = 1.2 + Math.sin(elapsed * 1.9) * 0.24 + boost * 0.55;
      innerCoreMat.emissiveIntensity = corePulse;

      // Orbiting precision degree rings
      primaryOrbitGroup.rotation.y = elapsed * 0.24;
      secondaryOrbitGroup.rotation.y = -elapsed * 0.18;
      secondaryOrbitGroup.rotation.z = 0.42 + Math.sin(elapsed * 0.6) * 0.06;

      renderer.render(scene, camera);

      if (!warmupSignaled) {
        warmupFramesCompleted += 1;
        canvasEl.dataset.warmupFrames = String(warmupFramesCompleted);
        if (warmupFramesCompleted >= WARMUP_TARGET_FRAMES) {
          warmupSignaled = true;
          canvasEl.dataset.warmupReady = 'true';
          signalWarmupReady(warmupFramesCompleted);
        }
      }

      if (disposed || !isInViewport) {
        isLoopActive = false;
        return;
      }

      // Run the initial 3 warmup frames strictly across 3 real requestAnimationFrame ticks
      if (!warmupSignaled || !isSoftwareGl) {
        frameId = window.requestAnimationFrame(renderFrame);
      } else {
        scheduleAfterDraw(renderer, renderFrame, (id) => {
          frameId = id;
        });
      }
    };

    // Auto-pause WebGL loop whenever Hero section scrolls out of view (120px preload margin)
    // and resume seamlessly from the exact same rotation/elapsed state with zero jump
    canvasEl.dataset.loopPaused = 'false';
    const observeTarget = document.getElementById('hero') ?? container;
    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visibleNow = entry.isIntersecting;
        isInViewport = visibleNow;
        canvasEl.dataset.loopPaused = visibleNow ? 'false' : 'true';
        if (visibleNow && !isLoopActive && !disposed) {
          lastTimestamp = performance.now();
          renderFrame();
        } else if (!visibleNow) {
          cancelScheduledFrame();
        }
      },
      { rootMargin: '120px 0px', threshold: 0 }
    );
    visibilityObserver.observe(observeTarget);

    // Schedule Frame 1 of the 3-frame rAF pre-warm sequence
    frameId = window.requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      cancelScheduledFrame();
      visibilityObserver.disconnect();
      resizeObserver.disconnect();
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('pointercancel', onPointerUp);
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      brushedTex.dispose();
      glowTex.dispose();
      envTexture.dispose();
      renderer.dispose();
      applyThemeRef.current = null;
      if (container.contains(canvasEl)) {
        container.removeChild(canvasEl);
      }
    };
  }, [pointerRef, boostRef, introActiveRef, prismWarmupRef]);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="w-40 h-56 rounded-2xl border border-emerald-600/30 dark:border-emerald-400/25 bg-gradient-to-b from-emerald-500/20 via-teal-500/10 to-transparent rotate-12" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full cursor-grab active:cursor-grabbing select-none"
    />
  );
}
