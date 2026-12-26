"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import styles from "./LandingPage.module.css";

type Props = {
  mode: "light" | "dark";
  reducedMotion: boolean;
};

type NodeOrbit = {
  angle: number;
  radius: number;
  yOffset: number;
  speed: number;
  scale: number;
  phase: number;
};

function readAccentHex(mode: "light" | "dark"): { primary: string; secondary: string } {
  if (typeof window === "undefined") {
    return mode === "light"
      ? { primary: "#0f766e", secondary: "#6e6a60" }
      : { primary: "#2dd4bf", secondary: "#989286" };
  }
  const cs = getComputedStyle(document.documentElement);
  const primary = cs.getPropertyValue("--color-primary").trim() || (mode === "light" ? "#0f766e" : "#2dd4bf");
  const secondary = cs.getPropertyValue("--color-text-muted").trim() || (mode === "light" ? "#6e6a60" : "#989286");
  return { primary, secondary };
}

/**
 * Hardware-accelerated Three.js ambient 3D backdrop for the Legend Labs landing page:
 * - Sculptural harmonic wireframe ribbon terrain
 * - Precision counter-rotating orbital gyroscope rings
 * - Instanced architectural crystal nodes (single draw call) + micro signal particles
 * - Smooth scroll-choreographed camera glide + pointer parallax
 * - Adapts live to Dark/Light mode and all 6 colour palettes; pauses on reduced-motion & hidden tabs
 */
export function LandingThreeScene({ mode, reducedMotion }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef(mode);
  const reducedRef = useRef(reducedMotion);

  // Keep refs updated for the live render loop without rebuilding the WebGL context.
  useEffect(() => {
    modeRef.current = mode;
    reducedRef.current = reducedMotion;
  }, [mode, reducedMotion]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      // Gracefully skip if WebGL is unavailable on this device.
      return;
    }

    const isMobile = window.innerWidth < 768;
    const maxDpr = isMobile ? 1.25 : 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = styles.threeCanvas;
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 80);
    camera.position.set(0, 0.8, 10.5);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const colors = readAccentHex(modeRef.current);
    const primaryColor = new THREE.Color(colors.primary);
    const secondaryColor = new THREE.Color(colors.secondary);

    // 1. Harmonic Topographic Ribbon Lattice
    const segX = isMobile ? 28 : 44;
    const segY = isMobile ? 16 : 24;
    const ribbonGeo = new THREE.PlaneGeometry(22, 12, segX, segY);
    const ribbonPos = ribbonGeo.attributes.position as THREE.BufferAttribute;
    const baseRibbonZ = new Float32Array(ribbonPos.count);
    for (let i = 0; i < ribbonPos.count; i++) {
      baseRibbonZ[i] = ribbonPos.getZ(i);
    }

    const ribbonWireMat = new THREE.MeshBasicMaterial({
      color: primaryColor,
      wireframe: true,
      transparent: true,
      opacity: modeRef.current === "light" ? 0.16 : 0.22,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonWireMat);
    ribbonMesh.rotation.x = -Math.PI * 0.36;
    ribbonMesh.position.set(0, -1.9, -2.2);
    rootGroup.add(ribbonMesh);

    // 2. Precision Counter-Rotating Orbital Gyroscope Rings
    const ringGroup = new THREE.Group();
    ringGroup.position.set(isMobile ? 0 : -2.6, 0.55, -0.8);
    rootGroup.add(ringGroup);

    const ringSpecs = [
      { radius: 2.25, tube: 0.014, rx: 1.08, ry: 0.35, opLight: 0.32, opDark: 0.44 },
      { radius: 3.05, tube: 0.011, rx: -0.78, ry: 0.62, opLight: 0.22, opDark: 0.32 },
      { radius: 3.9, tube: 0.009, rx: 0.44, ry: -0.95, opLight: 0.16, opDark: 0.24 },
    ];
    const ringGeos: THREE.TorusGeometry[] = [];
    const ringMats: THREE.MeshBasicMaterial[] = [];
    const rings: THREE.Mesh[] = [];
    for (const spec of ringSpecs) {
      const geo = new THREE.TorusGeometry(spec.radius, spec.tube, 10, 96);
      const mat = new THREE.MeshBasicMaterial({
        color: primaryColor,
        transparent: true,
        opacity: modeRef.current === "light" ? spec.opLight : spec.opDark,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(spec.rx, spec.ry, 0);
      ringGroup.add(mesh);
      ringGeos.push(geo);
      ringMats.push(mat);
      rings.push(mesh);
    }

    // 3. Instanced Architectural Nodes (Single Draw Call)
    const nodeCount = isMobile ? 24 : 42;
    const nodeGeo = new THREE.OctahedronGeometry(0.11, 0);
    const nodeMat = new THREE.MeshBasicMaterial({
      color: primaryColor,
      wireframe: true,
      transparent: true,
      opacity: modeRef.current === "light" ? 0.42 : 0.58,
    });
    const instancedNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    rootGroup.add(instancedNodes);

    // Deterministic pseudo-random orbits (no Math.random flicker across renders)
    const orbits: NodeOrbit[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233 + 4.56) * 19341.1234;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.425 + 7.89) * 28471.9876;
      const r3 = s3 - Math.floor(s3);
      orbits.push({
        angle: r1 * Math.PI * 2,
        radius: 2.2 + r2 * 6.4,
        yOffset: (r3 - 0.5) * 4.8,
        speed: (0.08 + r2 * 0.14) * (i % 2 === 0 ? 1 : -1),
        scale: 0.65 + r3 * 1.15,
        phase: r1 * Math.PI * 2,
      });
    }

    // 4. Subtle Depth Signal Particles
    const particleCount = isMobile ? 70 : 140;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const a = Math.sin(i * 17.31) * 43758.5453;
      const b = Math.sin(i * 43.17) * 24634.6345;
      const c = Math.sin(i * 91.73) * 15731.7431;
      particlePositions[i * 3] = ((a - Math.floor(a)) - 0.5) * 20;
      particlePositions[i * 3 + 1] = ((b - Math.floor(b)) - 0.5) * 11;
      particlePositions[i * 3 + 2] = ((c - Math.floor(c)) - 0.5) * 10 - 2;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: secondaryColor,
      size: isMobile ? 0.045 : 0.04,
      transparent: true,
      opacity: modeRef.current === "light" ? 0.34 : 0.42,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    rootGroup.add(particles);

    // Sync materials whenever data-theme or data-palette changes on <html>
    const syncColors = () => {
      const isLight = document.documentElement.dataset.theme === "light";
      const next = readAccentHex(isLight ? "light" : "dark");
      const pCol = new THREE.Color(next.primary);
      const sCol = new THREE.Color(next.secondary);
      ribbonWireMat.color.copy(pCol);
      ribbonWireMat.opacity = isLight ? 0.16 : 0.22;
      ringMats.forEach((mat, idx) => {
        mat.color.copy(pCol);
        mat.opacity = isLight ? ringSpecs[idx].opLight : ringSpecs[idx].opDark;
      });
      nodeMat.color.copy(pCol);
      nodeMat.opacity = isLight ? 0.42 : 0.58;
      particleMat.color.copy(sCol);
      particleMat.opacity = isLight ? 0.34 : 0.42;
    };

    const themeObserver = new MutationObserver(() => {
      syncColors();
      if (reducedRef.current) renderer.render(scene, camera);
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-palette"],
    });

    // Pointer & Scroll tracking (smoothly damped inside RAF)
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let scrollTarget = 0;
    let scrollCurrent = 0;

    const readScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollTarget = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };
    readScroll();
    scrollCurrent = scrollTarget;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointer.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onResize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.25 : 1.75));
      renderer.setSize(w, h);
      ringGroup.position.x = w < 768 ? 0 : -2.6;
      readScroll();
      if (reducedRef.current) renderer.render(scene, camera);
    };

    const dummy = new THREE.Object3D();
    let rafId = 0;
    let disposed = false;
    const startMs = performance.now();

    const updateScene = (elapsed: number) => {
      // Smooth scroll & pointer interpolation
      scrollCurrent += (scrollTarget - scrollCurrent) * 0.065;
      pointer.x += (pointer.tx - pointer.x) * 0.045;
      pointer.y += (pointer.ty - pointer.y) * 0.045;

      // Update harmonic topographic wave
      const scrollWave = scrollCurrent * 3.8;
      for (let i = 0; i < ribbonPos.count; i++) {
        const vx = ribbonPos.getX(i);
        const vy = ribbonPos.getY(i);
        const wave =
          Math.sin(vx * 0.42 + elapsed * 0.65 + scrollWave) * 0.52 +
          Math.cos(vy * 0.48 - elapsed * 0.45 + scrollWave * 0.7) * 0.38;
        ribbonPos.setZ(i, baseRibbonZ[i] + wave);
      }
      ribbonPos.needsUpdate = true;

      // Counter-rotate precision orbital gyroscope rings
      rings[0].rotation.z = elapsed * 0.18 + scrollCurrent * 1.6;
      rings[0].rotation.x = ringSpecs[0].rx + Math.sin(elapsed * 0.25) * 0.08;
      rings[1].rotation.z = -elapsed * 0.13 - scrollCurrent * 1.15;
      rings[1].rotation.y = ringSpecs[1].ry + Math.cos(elapsed * 0.2) * 0.1;
      rings[2].rotation.z = elapsed * 0.09 + scrollCurrent * 0.85;

      // Update instanced orbital crystal nodes
      for (let i = 0; i < nodeCount; i++) {
        const o = orbits[i];
        const a = o.angle + elapsed * o.speed + scrollCurrent * 1.4;
        const x = Math.cos(a) * o.radius + (window.innerWidth < 768 ? 0 : -1.4);
        const z = Math.sin(a) * (o.radius * 0.55) - 2.4;
        const y = o.yOffset + Math.sin(elapsed * 0.9 + o.phase) * 0.32;
        dummy.position.set(x, y, z);
        dummy.rotation.set(elapsed * 0.4 + o.phase, elapsed * 0.55 + o.phase, 0);
        dummy.scale.setScalar(o.scale);
        dummy.updateMatrix();
        instancedNodes.setMatrixAt(i, dummy.matrix);
      }
      instancedNodes.instanceMatrix.needsUpdate = true;

      // Subtle particle drift
      particles.rotation.y = elapsed * 0.025 + scrollCurrent * 0.45;
      particles.rotation.x = scrollCurrent * 0.18;

      // Choreographed 3D camera path tied to scroll progress + gentle pointer parallax
      const camX = Math.sin(scrollCurrent * Math.PI * 1.35) * 1.45 + pointer.x * 0.48;
      const camY = 0.85 - scrollCurrent * 1.25 - pointer.y * 0.34;
      const camZ = 10.4 - Math.sin(scrollCurrent * Math.PI) * 1.8;
      camera.position.set(camX, camY, camZ);
      camera.lookAt(pointer.x * 0.25, -0.35 - scrollCurrent * 0.55, -1.6);

      renderer.render(scene, camera);
    };

    const tick = (now: number) => {
      if (disposed) return;
      if (document.visibilityState === "visible") {
        updateScene((now - startMs) * 0.001);
      }
      if (!reducedRef.current) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    // Render first frame immediately; loop only when reduced-motion is off.
    updateScene(0);
    if (!reducedRef.current) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);

      ribbonGeo.dispose();
      ribbonWireMat.dispose();
      ringGeos.forEach((g) => g.dispose());
      ringMats.forEach((m) => m.dispose());
      nodeGeo.dispose();
      nodeMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={hostRef} className={styles.threeHost} aria-hidden="true" />;
}
