"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export interface LandingStage3DProps {
  mode: "light" | "dark";
  reducedMotion: boolean;
  /** Live interactive states reflected inside the 3D scene */
  logMode: "succeeded" | "failed";
  ssoPulseSeq: number;
  activeRole: "Owner" | "Admin" | "Developer";
  /** Optional callback to report damped scroll progress & active chapter (0..4) */
  onChapterChange?: (chapter: number) => void;
}

interface MonolithSpec {
  id: string;
  textureBase: string;
  width: number;
  height: number;
  radius: number;
  position: THREE.Vector3;
  rotationY: number;
  chapterIndex: number;
  isPhone?: boolean;
}

interface BuiltMonolith {
  spec: MonolithSpec;
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  bezelMat: THREE.MeshStandardMaterial;
  rimMat: THREE.LineBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
  basePos: THREE.Vector3;
  baseRotY: number;
}

interface ConduitBundle {
  curve: THREE.CatmullRomCurve3;
  tubeMat: THREE.MeshBasicMaterial;
  pulses: { mesh: THREE.Mesh; offset: number; speed: number }[];
  kind: "project" | "console" | "analytics" | "mobile";
}

function readCssColor(prop: string, fallback: string): THREE.Color {
  if (typeof window === "undefined") return new THREE.Color(fallback);
  const raw = getComputedStyle(document.documentElement).getPropertyValue(prop).trim();
  if (!raw) return new THREE.Color(fallback);
  try {
    return new THREE.Color(raw);
  } catch {
    return new THREE.Color(fallback);
  }
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + width - r, y);
  s.quadraticCurveTo(x + width, y, x + width, y + r);
  s.lineTo(x + width, y + height - r);
  s.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  s.lineTo(x + r, y + height);
  s.quadraticCurveTo(x, y + height, x, y + height - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function createDotSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.75)");
    grad.addColorStop(0.75, "rgba(255,255,255,0.14)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MONOLITH_SPECS: MonolithSpec[] = [
  {
    id: "overview",
    textureBase: "labs-overview",
    width: 4.35,
    height: 4.35 / 1.619,
    radius: 0.16,
    position: new THREE.Vector3(4.5, -0.3, -3.5),
    rotationY: -0.34,
    chapterIndex: 0,
  },
  {
    id: "project",
    textureBase: "labs-project",
    width: 4.65,
    height: 4.65 / 1.619,
    radius: 0.16,
    position: new THREE.Vector3(-3.35, 0.15, -9.2),
    rotationY: 0.25,
    chapterIndex: 1,
  },
  {
    id: "console",
    textureBase: "console-overview",
    width: 4.65,
    height: 4.65 / 1.619,
    radius: 0.16,
    position: new THREE.Vector3(3.55, 0.2, -16.8),
    rotationY: -0.25,
    chapterIndex: 2,
  },
  {
    id: "analytics",
    textureBase: "labs-analytics",
    width: 4.55,
    height: 4.55 / 1.619,
    radius: 0.16,
    position: new THREE.Vector3(-3.3, 0.18, -24.4),
    rotationY: 0.24,
    chapterIndex: 3,
  },
  {
    id: "mobile",
    textureBase: "labs-mobile",
    width: 1.92,
    height: 1.92 / 0.462,
    radius: 0.28,
    position: new THREE.Vector3(2.45, 0.05, -31.8),
    rotationY: -0.26,
    chapterIndex: 4,
    isPhone: true,
  },
];

// Desktop camera choreography across the 5 spatial chapters (Catmull-Rom spline)
const DESKTOP_CAM_POINTS = [
  new THREE.Vector3(-0.15, 0.55, 7.6),
  new THREE.Vector3(-1.25, 0.35, -1.9),
  new THREE.Vector3(1.45, 0.45, -9.5),
  new THREE.Vector3(-1.2, 0.4, -17.1),
  new THREE.Vector3(0.55, 0.25, -24.4),
];

const DESKTOP_LOOK_POINTS = [
  new THREE.Vector3(0.75, 0.1, -0.8),
  new THREE.Vector3(-1.55, 0.1, -9.2),
  new THREE.Vector3(1.75, 0.18, -16.8),
  new THREE.Vector3(-1.5, 0.12, -24.4),
  new THREE.Vector3(0.75, 0.04, -31.8),
];

// Mobile camera choreography centers each 3D slab cleanly in the upper viewport half
const MOBILE_CAM_POINTS = [
  new THREE.Vector3(2.6, 0.95, 7.6),
  new THREE.Vector3(-3.35, 0.65, -1.2),
  new THREE.Vector3(3.55, 0.7, -8.8),
  new THREE.Vector3(-3.3, 0.65, -16.4),
  new THREE.Vector3(2.45, 0.55, -23.0),
];

const MOBILE_LOOK_POINTS = [
  new THREE.Vector3(2.5, -1.05, -0.8),
  new THREE.Vector3(-3.35, -1.35, -9.2),
  new THREE.Vector3(3.55, -1.3, -16.8),
  new THREE.Vector3(-3.3, -1.35, -24.4),
  new THREE.Vector3(2.45, -1.5, -31.8),
];

export function LandingStage3D({
  mode,
  reducedMotion,
  logMode,
  ssoPulseSeq,
  activeRole,
  onChapterChange,
}: LandingStage3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Refs synced from React props so the WebGL loop reads latest interactive state cleanly
  const modeRef = useRef(mode);
  const logModeRef = useRef(logMode);
  const roleRef = useRef(activeRole);
  const chapterCbRef = useRef(onChapterChange);
  const ssoBurstRef = useRef<number>(0);
  const themeSyncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    modeRef.current = mode;
    themeSyncRef.current?.();
  }, [mode]);

  useEffect(() => {
    logModeRef.current = logMode;
    themeSyncRef.current?.();
  }, [logMode]);

  useEffect(() => {
    roleRef.current = activeRole;
  }, [activeRole]);

  useEffect(() => {
    chapterCbRef.current = onChapterChange;
  }, [onChapterChange]);

  useEffect(() => {
    if (ssoPulseSeq > 0) {
      ssoBurstRef.current = 1.0;
    }
  }, [ssoPulseSeq]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      // Defer state update slightly so lint doesn't flag synchronous setState inside effect
      const id = window.setTimeout(() => setWebglFailed(true), 0);
      return () => window.clearTimeout(id);
    }

    const disposables: { dispose: () => void }[] = [];
    const textureCache = new Map<string, THREE.Texture>();
    const textureLoader = new THREE.TextureLoader();

    const isMobileViewport = () => window.innerWidth < 1024;
    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = modeRef.current === "dark" ? 1.1 : 1.02;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileViewport() ? 1.35 : 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialBg = modeRef.current === "dark" ? new THREE.Color("#13120f") : new THREE.Color("#f3f1ea");
    scene.background = initialBg;
    const fog = new THREE.FogExp2(initialBg.getHex(), 0.036);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      isMobileViewport() ? 50 : 40,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      95,
    );

    const desktopCamCurve = new THREE.CatmullRomCurve3(DESKTOP_CAM_POINTS, false, "catmullrom", 0.35);
    const desktopLookCurve = new THREE.CatmullRomCurve3(DESKTOP_LOOK_POINTS, false, "catmullrom", 0.35);
    const mobileCamCurve = new THREE.CatmullRomCurve3(MOBILE_CAM_POINTS, false, "catmullrom", 0.35);
    const mobileLookCurve = new THREE.CatmullRomCurve3(MOBILE_LOOK_POINTS, false, "catmullrom", 0.35);

    // -------------------------------------------------------------------------
    // Lighting Rig (Studio Architectural Key + Rim + Accent Core Glow)
    // -------------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight(0xfefcf7, 0x1d1c19, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.65);
    keyLight.position.set(6, 10, 9);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x2dd4bf, 1.1);
    rimLight.position.set(-8, 4, -6);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight(0x2dd4bf, 5.5, 18, 1.7);
    coreLight.position.set(1.55, 0.78, 1.35);
    scene.add(coreLight);

    // -------------------------------------------------------------------------
    // Central Architectural Command Core (Hero Centerpiece — Resend / Linear)
    // -------------------------------------------------------------------------
    const coreGroup = new THREE.Group();
    coreGroup.position.set(1.55, 0.78, 1.35);
    coreGroup.scale.setScalar(0.76);
    scene.add(coreGroup);

    const outerCrystalGeo = new THREE.IcosahedronGeometry(1.12, 0);
    const outerCrystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x1f2624,
      metalness: 0.16,
      roughness: 0.1,
      transmission: 0.32,
      thickness: 1.1,
      ior: 1.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.84,
    });
    const outerCrystal = new THREE.Mesh(outerCrystalGeo, outerCrystalMat);
    coreGroup.add(outerCrystal);
    disposables.push(outerCrystalGeo, outerCrystalMat);

    const outerEdgesGeo = new THREE.EdgesGeometry(outerCrystalGeo);
    const outerEdgesMat = new THREE.LineBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.72,
    });
    const outerEdges = new THREE.LineSegments(outerEdgesGeo, outerEdgesMat);
    outerCrystal.add(outerEdges);
    disposables.push(outerEdgesGeo, outerEdgesMat);

    const innerNucleusGeo = new THREE.OctahedronGeometry(0.44, 0);
    const innerNucleusMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x2dd4bf,
      emissiveIntensity: 0.95,
      metalness: 0.35,
      roughness: 0.2,
    });
    const innerNucleus = new THREE.Mesh(innerNucleusGeo, innerNucleusMat);
    coreGroup.add(innerNucleus);
    disposables.push(innerNucleusGeo, innerNucleusMat);

    const ring1Geo = new THREE.TorusGeometry(1.66, 0.014, 16, 128);
    const ring1Mat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.42,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.set(1.18, 0.32, 0.15);
    coreGroup.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(2.08, 0.009, 16, 128);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.set(-0.92, 0.65, 0.4);
    coreGroup.add(ring2);
    disposables.push(ring1Geo, ring1Mat, ring2Geo, ring2Mat);

    // Orbital satellite beacons on ring1 & ring2
    const satGeo = new THREE.SphereGeometry(0.055, 16, 16);
    const satMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
    const satellites: { mesh: THREE.Mesh; radius: number; angle: number; speed: number; parent: THREE.Object3D }[] = [];
    for (let i = 0; i < 3; i++) {
      const sMesh = new THREE.Mesh(satGeo, satMat);
      const parent = i < 2 ? ring1 : ring2;
      parent.add(sMesh);
      satellites.push({
        mesh: sMesh,
        radius: i < 2 ? 1.66 : 2.08,
        angle: (i * Math.PI * 2) / 3,
        speed: i < 2 ? 0.48 : -0.34,
        parent,
      });
    }
    disposables.push(satGeo, satMat);

    // -------------------------------------------------------------------------
    // Floating 3D Glass Monoliths Textured With Real Local App Screenshots
    // -------------------------------------------------------------------------
    const getScreenTexture = (baseName: string, theme: "light" | "dark"): THREE.Texture => {
      const key = `${baseName}-${theme}`;
      const cached = textureCache.get(key);
      if (cached) return cached;
      const url = `/landing/${key}.webp`;
      const tex = textureLoader.load(url, () => {
        if (reducedMotion) renderFrame(0);
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAnisotropy;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      textureCache.set(key, tex);
      disposables.push(tex);
      return tex;
    };

    const monoliths: BuiltMonolith[] = [];

    for (const spec of MONOLITH_SPECS) {
      const group = new THREE.Group();
      group.position.copy(spec.position);
      group.rotation.y = spec.rotationY;

      const pad = spec.isPhone ? 0.14 : 0.16;
      const bezelW = spec.width + pad * 2;
      const bezelH = spec.height + pad * 2;
      const bezelDepth = spec.isPhone ? 0.12 : 0.09;

      const shape = createRoundedRectShape(bezelW, bezelH, spec.radius);
      const bezelGeo = new THREE.ExtrudeGeometry(shape, {
        depth: bezelDepth,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 3,
      });
      bezelGeo.center();

      const bezelMat = new THREE.MeshStandardMaterial({
        color: 0x1c1b18,
        metalness: 0.72,
        roughness: 0.26,
      });
      const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
      group.add(bezelMesh);

      // Luminous milled perimeter rim
      const rimPts = shape.getPoints(36).map((p) => new THREE.Vector3(p.x, p.y, bezelDepth / 2 + 0.028));
      const rimGeo = new THREE.BufferGeometry().setFromPoints(rimPts);
      const rimMat = new THREE.LineBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.42,
      });
      const rimLoop = new THREE.LineLoop(rimGeo, rimMat);
      group.add(rimLoop);

      // Subtle frosted back-halo plane for layered glass depth
      const haloShape = createRoundedRectShape(bezelW + 0.34, bezelH + 0.34, spec.radius + 0.12);
      const haloGeo = new THREE.ShapeGeometry(haloShape);
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const haloMesh = new THREE.Mesh(haloGeo, glowMat);
      haloMesh.position.z = -bezelDepth / 2 - 0.1;
      group.add(haloMesh);

      // Real app screenshot screen plane (dark diffuse base + crisp emissiveMap prevents light-mode washout while preserving glass specular sheen)
      const screenGeo = new THREE.PlaneGeometry(spec.width, spec.height);
      const tex = getScreenTexture(spec.textureBase, modeRef.current);
      const screenMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x161614),
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: modeRef.current === "dark" ? 0.94 : 0.88,
        roughness: 0.18,
        metalness: 0.1,
      });
      const screenMesh = new THREE.Mesh(screenGeo, screenMat);
      screenMesh.position.z = bezelDepth / 2 + 0.032;
      group.add(screenMesh);

      // Phone monolith gets subtle floating notification pulse rings behind it
      if (spec.isPhone) {
        const waveGeo = new THREE.RingGeometry(1.55, 1.59, 64);
        const waveMat = new THREE.MeshBasicMaterial({
          color: 0x2dd4bf,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
        });
        const wave1 = new THREE.Mesh(waveGeo, waveMat);
        wave1.position.z = -0.35;
        wave1.name = "phoneWave1";
        group.add(wave1);

        const wave2Geo = new THREE.RingGeometry(2.15, 2.18, 64);
        const wave2Mat = new THREE.MeshBasicMaterial({
          color: 0x2dd4bf,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
        });
        const wave2 = new THREE.Mesh(wave2Geo, wave2Mat);
        wave2.position.z = -0.55;
        wave2.name = "phoneWave2";
        group.add(wave2);

        disposables.push(waveGeo, waveMat, wave2Geo, wave2Mat);
      }

      scene.add(group);
      disposables.push(bezelGeo, bezelMat, rimGeo, rimMat, haloGeo, glowMat, screenGeo, screenMat);

      monoliths.push({
        spec,
        group,
        screenMat,
        bezelMat,
        rimMat,
        glowMat,
        basePos: spec.position.clone(),
        baseRotY: spec.rotationY,
      });
    }

    // Subtle secondary depth slab behind Analytics for Linear-style layered parallax
    const companionGroup = new THREE.Group();
    companionGroup.position.set(-5.7, -0.55, -26.8);
    companionGroup.rotation.y = 0.44;
    const compGeo = new THREE.PlaneGeometry(3.2, 3.2 / 1.619);
    const compTex = getScreenTexture("labs-overview", modeRef.current);
    const compMat = new THREE.MeshStandardMaterial({
      map: compTex,
      emissiveMap: compTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0.56,
      roughness: 0.3,
    });
    const compMesh = new THREE.Mesh(compGeo, compMat);
    companionGroup.add(compMesh);
    scene.add(companionGroup);
    disposables.push(compGeo, compMat);

    // -------------------------------------------------------------------------
    // Luminous 3D Spline Conduits & Traveling Telemetry Pulses (Stripe-inspired)
    // -------------------------------------------------------------------------
    const conduits: ConduitBundle[] = [];
    const pulseSphereGeo = new THREE.SphereGeometry(0.065, 14, 14);
    disposables.push(pulseSphereGeo);

    const conduitDefs: { kind: ConduitBundle["kind"]; points: THREE.Vector3[] }[] = [
      {
        kind: "project",
        points: [
          new THREE.Vector3(1.55, 0.2, 1.1),
          new THREE.Vector3(0.45, -1.65, -4.4),
          new THREE.Vector3(-3.35, -1.42, -9.55),
        ],
      },
      {
        kind: "console",
        points: [
          new THREE.Vector3(-3.35, -1.42, -9.55),
          new THREE.Vector3(0.1, -1.85, -13.1),
          new THREE.Vector3(3.55, -1.38, -17.15),
        ],
      },
      {
        kind: "analytics",
        points: [
          new THREE.Vector3(3.55, -1.38, -17.15),
          new THREE.Vector3(0.0, -1.85, -20.6),
          new THREE.Vector3(-3.3, -1.4, -24.75),
        ],
      },
      {
        kind: "mobile",
        points: [
          new THREE.Vector3(-3.3, -1.4, -24.75),
          new THREE.Vector3(-0.3, -1.95, -28.2),
          new THREE.Vector3(2.45, -2.05, -32.15),
        ],
      },
    ];

    for (const def of conduitDefs) {
      const curve = new THREE.CatmullRomCurve3(def.points);
      const tubeGeo = new THREE.TubeGeometry(curve, 56, 0.014, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.24,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      scene.add(tube);
      disposables.push(tubeGeo, tubeMat);

      const pulses: ConduitBundle["pulses"] = [];
      for (let i = 0; i < 2; i++) {
        const pMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
        const pMesh = new THREE.Mesh(pulseSphereGeo, pMat);
        scene.add(pMesh);
        disposables.push(pMat);
        pulses.push({
          mesh: pMesh,
          offset: i * 0.5,
          speed: 0.22 + i * 0.04,
        });
      }

      conduits.push({ curve, tubeMat, pulses, kind: def.kind });
    }

    // -------------------------------------------------------------------------
    // Architectural Horizon Grid Floor + Soft Circular Depth Motes
    // -------------------------------------------------------------------------
    const gridVerts: number[] = [];
    const gridY = -2.75;
    const minX = -18;
    const maxX = 18;
    const minZ = -42;
    const maxZ = 12;
    const step = 2.0;

    for (let x = minX; x <= maxX; x += step) {
      gridVerts.push(x, gridY, minZ, x, gridY, maxZ);
    }
    for (let z = minZ; z <= maxZ; z += step) {
      gridVerts.push(minX, gridY, z, maxX, gridY, z);
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridVerts, 3));
    const gridMat = new THREE.LineBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.13,
    });
    const gridMesh = new THREE.LineSegments(gridGeo, gridMat);
    scene.add(gridMesh);
    disposables.push(gridGeo, gridMat);

    // Soft ambient coordinate particles
    const dotTex = createDotSpriteTexture();
    const particleCount = isMobileViewport() ? 110 : 190;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      // Deterministic pseudo-random distribution for repeatable framing
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 1.3) * 43758.5453;
      const s3 = Math.sin(i * 39.425 + 2.7) * 43758.5453;
      const rx = s1 - Math.floor(s1);
      const ry = s2 - Math.floor(s2);
      const rz = s3 - Math.floor(s3);
      particlePositions[i * 3] = (rx - 0.5) * 26;
      particlePositions[i * 3 + 1] = (ry - 0.35) * 8.5;
      particlePositions[i * 3 + 2] = 6 - rz * 44;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      size: 0.16,
      map: dotTex,
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);
    disposables.push(dotTex, particleGeo, particleMat);

    // -------------------------------------------------------------------------
    // Live Theme & 6-Palette Synchronization (No WebGL Context Rebuild)
    // -------------------------------------------------------------------------
    const syncPaletteAndTheme = () => {
      const dark = modeRef.current === "dark";
      const accent = readCssColor("--color-primary", dark ? "#2dd4bf" : "#0f766e");
      const bg = dark ? new THREE.Color("#13120f") : new THREE.Color("#f3f1ea");
      const statusColor =
        logModeRef.current === "failed"
          ? new THREE.Color(dark ? "#f87171" : "#dc2626")
          : new THREE.Color(dark ? "#4ade80" : "#16a34a");

      scene.background = bg;
      fog.color.copy(bg);
      fog.density = dark ? 0.036 : 0.031;
      renderer.toneMappingExposure = dark ? 1.1 : 1.0;

      hemiLight.color.setHex(dark ? 0xf7f4ec : 0xffffff);
      hemiLight.groundColor.setHex(dark ? 0x161512 : 0xdad6cb);
      hemiLight.intensity = dark ? 1.15 : 1.55;
      keyLight.intensity = dark ? 1.65 : 1.35;
      rimLight.color.copy(accent);
      rimLight.intensity = dark ? 1.15 : 0.75;
      coreLight.color.copy(accent);
      coreLight.intensity = dark ? 5.8 : 2.6;

      outerCrystalMat.color.setHex(dark ? 0x1c211f : 0xf4f2eb);
      outerCrystalMat.opacity = dark ? 0.84 : 0.74;
      outerEdgesMat.color.copy(accent);
      outerEdgesMat.opacity = dark ? 0.74 : 0.58;
      innerNucleusMat.color.copy(accent);
      innerNucleusMat.emissive.copy(accent);
      innerNucleusMat.emissiveIntensity = dark ? 0.95 : 0.55;

      ring1Mat.color.copy(accent);
      ring1Mat.opacity = dark ? 0.44 : 0.36;
      ring2Mat.color.setHex(dark ? 0xf4f1ea : 0x1c1b18);
      ring2Mat.opacity = dark ? 0.2 : 0.14;
      satMat.color.copy(accent);

      gridMat.color.copy(dark ? accent : new THREE.Color("#6e6a60"));
      gridMat.opacity = dark ? 0.13 : 0.16;
      particleMat.color.copy(accent);
      particleMat.opacity = dark ? 0.44 : 0.32;

      // Hot-swap crisp local dark/light textures on every 3D monolith
      for (const m of monoliths) {
        const nextTex = getScreenTexture(m.spec.textureBase, dark ? "dark" : "light");
        if (m.screenMat.map !== nextTex) {
          m.screenMat.map = nextTex;
          m.screenMat.emissiveMap = nextTex;
          m.screenMat.needsUpdate = true;
        }
        m.screenMat.emissiveIntensity = dark ? 0.94 : 0.88;
        m.bezelMat.color.setHex(dark ? 0x1e1d1a : 0xcfcac0);
        m.bezelMat.metalness = dark ? 0.74 : 0.42;
        m.bezelMat.roughness = dark ? 0.25 : 0.34;
        m.rimMat.color.copy(m.spec.id === "project" ? statusColor : accent);
        m.glowMat.color.copy(m.spec.id === "project" ? statusColor : accent);
        m.glowMat.opacity = dark ? 0.09 : 0.05;
      }

      const nextCompTex = getScreenTexture("labs-overview", dark ? "dark" : "light");
      if (compMat.map !== nextCompTex) {
        compMat.map = nextCompTex;
        compMat.emissiveMap = nextCompTex;
        compMat.needsUpdate = true;
      }
      compMat.emissiveIntensity = dark ? 0.48 : 0.42;

      for (const c of conduits) {
        const col = c.kind === "project" ? statusColor : accent;
        c.tubeMat.color.copy(col);
        c.tubeMat.opacity = dark ? 0.28 : 0.22;
        for (const p of c.pulses) {
          (p.mesh.material as THREE.MeshBasicMaterial).color.copy(col);
        }
      }
    };

    themeSyncRef.current = syncPaletteAndTheme;
    syncPaletteAndTheme();

    // Observe data-palette & data-theme attribute mutations directly on <html>
    const mo = new MutationObserver(() => {
      syncPaletteAndTheme();
      if (reducedMotion) renderFrame(0);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-palette"] });

    // -------------------------------------------------------------------------
    // "One-Value Rule" Damped Scroll + Pointer Input (Never Mutates 3D in Events)
    // -------------------------------------------------------------------------
    const readScrollProgress = (): number => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      return Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };

    let targetScroll = readScrollProgress();
    let smoothScroll = targetScroll;
    let lastReportedChapter = -1;

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

    const onScroll = () => {
      targetScroll = readScrollProgress();
      if (reducedMotion) {
        smoothScroll = targetScroll;
        renderFrame(0);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointer.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onResize = () => {
      const mobile = isMobileViewport();
      camera.fov = mobile ? 50 : 40;
      camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.35 : 1.75));
      renderer.setSize(window.innerWidth, window.innerHeight);
      targetScroll = readScrollProgress();
      if (reducedMotion) {
        smoothScroll = targetScroll;
        renderFrame(0);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    // Scratch vectors (zero per-frame GC allocation)
    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const pulsePos = new THREE.Vector3();

    let elapsed = 0;

    function renderFrame(dt: number) {
      const mobile = isMobileViewport();
      const roleSpeed = roleRef.current === "Owner" ? 1.0 : roleRef.current === "Admin" ? 0.72 : 0.48;

      if (!reducedMotion) {
        const damp = 1 - Math.exp(-7.5 * dt);
        smoothScroll += (targetScroll - smoothScroll) * damp;
        pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-5.0 * dt));
        pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-5.0 * dt));
        elapsed += dt;
      }

      const chapter = Math.min(4, Math.max(0, Math.round(smoothScroll * 4)));
      if (chapter !== lastReportedChapter) {
        lastReportedChapter = chapter;
        chapterCbRef.current?.(chapter);
      }

      // 1. Sample 3D Camera Spline & LookAt Spline
      const camCurve = mobile ? mobileCamCurve : desktopCamCurve;
      const lookCurve = mobile ? mobileLookCurve : desktopLookCurve;
      camCurve.getPointAt(smoothScroll, camPos);
      lookCurve.getPointAt(smoothScroll, lookTarget);

      if (!mobile && !reducedMotion) {
        camPos.x += pointer.x * 0.42;
        camPos.y -= pointer.y * 0.24;
      }

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);

      // 2. Animate Central Architectural Command Core
      if (!reducedMotion) {
        outerCrystal.rotation.y = elapsed * 0.22 * roleSpeed;
        outerCrystal.rotation.x = Math.sin(elapsed * 0.28) * 0.16;
        innerNucleus.rotation.y = -elapsed * 0.55;
        innerNucleus.rotation.z = elapsed * 0.35;
        const breathe = 1 + Math.sin(elapsed * 1.9) * 0.055;
        innerNucleus.scale.setScalar(breathe);

        ring1.rotation.z = elapsed * 0.18 * roleSpeed;
        ring2.rotation.z = -elapsed * 0.13 * roleSpeed;
        for (const sat of satellites) {
          sat.angle += dt * sat.speed * roleSpeed;
          sat.mesh.position.set(Math.cos(sat.angle) * sat.radius, Math.sin(sat.angle) * sat.radius, 0);
        }
      } else {
        for (const sat of satellites) {
          sat.mesh.position.set(Math.cos(sat.angle) * sat.radius, Math.sin(sat.angle) * sat.radius, 0);
        }
      }

      // 3. Animate 5 Floating 3D Product Monoliths (proximity focus + gentle float + pointer tilt)
      const continuousChapter = smoothScroll * 4;
      for (const m of monoliths) {
        const dist = Math.abs(continuousChapter - m.spec.chapterIndex);
        const focus = Math.max(0, 1 - dist * 1.15);

        const floatY = reducedMotion ? 0 : Math.sin(elapsed * 1.15 + m.spec.chapterIndex * 1.4) * 0.08;
        m.group.position.set(m.basePos.x, m.basePos.y + floatY, m.basePos.z);

        const targetScale = 0.96 + focus * 0.065;
        m.group.scale.setScalar(targetScale);

        const tiltY = mobile || reducedMotion ? 0 : pointer.x * 0.08 * (0.35 + focus * 0.65);
        const tiltX = mobile || reducedMotion ? 0 : pointer.y * 0.045 * (0.35 + focus * 0.65);
        m.group.rotation.y = m.baseRotY + tiltY;
        m.group.rotation.x = tiltX;

        m.rimMat.opacity = 0.2 + focus * 0.55;
        m.glowMat.opacity = (modeRef.current === "dark" ? 0.05 : 0.03) + focus * (modeRef.current === "dark" ? 0.1 : 0.05);

        // Animate concentric notification ripples behind Phone monolith
        if (m.spec.isPhone && !reducedMotion) {
          const w1 = m.group.getObjectByName("phoneWave1");
          const w2 = m.group.getObjectByName("phoneWave2");
          if (w1) {
            const p1 = (elapsed * 0.42) % 1;
            w1.scale.setScalar(0.85 + p1 * 0.65);
            ((w1 as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - p1) * 0.36;
          }
          if (w2) {
            const p2 = (elapsed * 0.42 + 0.5) % 1;
            w2.scale.setScalar(0.85 + p2 * 0.65);
            ((w2 as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - p2) * 0.28;
          }
        }
      }

      // 4. Animate Luminous Conduit Telemetry Pulses (plus SSO burst acceleration!)
      if (ssoBurstRef.current > 0 && !reducedMotion) {
        ssoBurstRef.current = Math.max(0, ssoBurstRef.current - dt * 0.55);
      }

      for (const c of conduits) {
        const burstBoost = c.kind === "console" ? 1 + ssoBurstRef.current * 3.8 : 1;
        if (c.kind === "console") {
          c.tubeMat.opacity = (modeRef.current === "dark" ? 0.28 : 0.22) + ssoBurstRef.current * 0.45;
        }
        for (const p of c.pulses) {
          const u = reducedMotion ? p.offset : (elapsed * p.speed * burstBoost + p.offset) % 1;
          c.curve.getPointAt(u, pulsePos);
          p.mesh.position.copy(pulsePos);
          const s = c.kind === "console" ? 1 + ssoBurstRef.current * 0.85 : 1;
          p.mesh.scale.setScalar(s);
        }
      }

      // 5. Gentle drift on ambient coordinate motes
      if (!reducedMotion) {
        particles.rotation.y = Math.sin(elapsed * 0.08) * 0.04;
      }

      renderer.render(scene, camera);
    }

    // Initial synchronous paint
    renderFrame(0);

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      rafId = 0;
      if (document.hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      renderFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (reducedMotion || rafId) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    if (!reducedMotion) {
      startLoop();
    }

    return () => {
      themeSyncRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      mo.disconnect();
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [reducedMotion]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-stage-fallback={webglFailed ? "true" : "false"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
        overflow: "hidden",
        background: webglFailed
          ? "radial-gradient(circle at 72% 34%, var(--color-primary-soft), transparent 58%), var(--color-canvas)"
          : "var(--color-canvas)",
      }}
    />
  );
}
