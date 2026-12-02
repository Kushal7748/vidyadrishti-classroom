import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

interface Vidya3DCanvasProps {
  modelType?: "drishti" | "cosmos" | "geometry";
  interactive?: boolean;
}

export default function Vidya3DCanvas({
  modelType = "drishti",
  interactive = true,
}: Vidya3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [activeModel, setActiveModel] = useState<"drishti" | "cosmos" | "geometry">(modelType);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // --- SCENE SETUP ---
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      0.1,
      1000
    );
    camera.position.set(0, 0, 7.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    // --- LIGHTING ---
    // Warm Ivory Key Light
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    keyLight.position.set(5, 8, 6);
    scene.add(keyLight);

    // Vermillion Rim Light
    const vermillionLight = new THREE.PointLight(0xe03622, 4.5, 20);
    vermillionLight.position.set(-6, -3, 4);
    scene.add(vermillionLight);

    // Emerald Ambient/Fill Light
    const emeraldLight = new THREE.DirectionalLight(0x064e3b, 1.8);
    emeraldLight.position.set(0, -6, -4);
    scene.add(emeraldLight);

    const ambientLight = new THREE.AmbientLight(0xfaf7f2, 1.4);
    scene.add(ambientLight);

    // --- 3D MODEL ROOT GROUP ---
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    // Shared Colors
    const vermillionColor = new THREE.Color(0xe03622);
    const emeraldColor = new THREE.Color(0x064e3b);
    const goldColor = new THREE.Color(0xf59e0b);

    // Materials
    const vermillionMat = new THREE.MeshStandardMaterial({
      color: vermillionColor,
      roughness: 0.25,
      metalness: 0.8,
      emissive: new THREE.Color(0x3a0904),
      emissiveIntensity: 0.2,
    });

    const emeraldGlassMat = new THREE.MeshPhysicalMaterial({
      color: emeraldColor,
      roughness: 0.15,
      metalness: 0.1,
      transmission: 0.65,
      thickness: 1.2,
      ior: 1.5,
      transparent: true,
      opacity: 0.85,
    });

    // --- BUILD MODEL VARIANTS ---
    // --- GORGEOUS SCIENTIFIC 3D MODELS ---
    let ring1: THREE.Mesh | null = null;
    let ring2: THREE.Mesh | null = null;
    let ring3: THREE.Mesh | null = null;
    let coreMesh: THREE.Mesh | null = null;
    let satelliteNodes: THREE.Mesh[] = [];
    let extraNodes: THREE.Object3D[] = [];

    const buildEarthModel = () => {
      // 1. Photorealistic Stylized Earth Core with continents and oceans
      const earthGeo = new THREE.SphereGeometry(1.65, 64, 64);
      const earthMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x0284c7), // deep azure ocean
        roughness: 0.35,
        metalness: 0.15,
      });
      coreMesh = new THREE.Mesh(earthGeo, earthMat);
      modelGroup.add(coreMesh);

      // Continent landmasses overlay in emerald green
      const landGeo = new THREE.IcosahedronGeometry(1.66, 3);
      const landMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x059669),
        roughness: 0.6,
        wireframe: false,
      });
      const landMesh = new THREE.Mesh(landGeo, landMat);
      coreMesh.add(landMesh);

      // Luminous Atmospheric Glow shell
      const atmoGeo = new THREE.SphereGeometry(1.78, 32, 32);
      const atmoMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0x38bdf8),
        transmission: 0.85,
        opacity: 0.5,
        transparent: true,
        roughness: 0.1,
      });
      const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
      coreMesh.add(atmoMesh);

      // Orbiting Satellite / Moon
      const orbitGeo = new THREE.TorusGeometry(2.7, 0.02, 16, 100);
      const orbitMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.4 });
      ring1 = new THREE.Mesh(orbitGeo, orbitMat);
      ring1.rotation.x = Math.PI / 3;
      modelGroup.add(ring1);

      const moonGeo = new THREE.SphereGeometry(0.2, 16, 16);
      const moonMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.8 });
      const moon = new THREE.Mesh(moonGeo, moonMat);
      moon.position.set(2.7, 0, 0);
      ring1.add(moon);
      satelliteNodes.push(moon);
    };

    const buildSaturnModel = () => {
      // 1. Gas Giant Planetary Body (Golden Amber / Terracotta)
      const saturnGeo = new THREE.SphereGeometry(1.4, 64, 64);
      const saturnMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xf59e0b),
        roughness: 0.4,
        metalness: 0.1,
      });
      coreMesh = new THREE.Mesh(saturnGeo, saturnMat);
      modelGroup.add(coreMesh);

      // 2. High-Fidelity Multi-layered Saturn Rings
      const ringGeo1 = new THREE.RingGeometry(1.8, 2.4, 64);
      const ringMat1 = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xe03622),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        roughness: 0.3,
      });
      ring1 = new THREE.Mesh(ringGeo1, ringMat1);
      ring1.rotation.x = Math.PI / 2.3;
      ring1.rotation.y = Math.PI / 8;
      modelGroup.add(ring1);

      const ringGeo2 = new THREE.RingGeometry(2.5, 3.1, 64);
      const ringMat2 = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xfbbf24),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
        roughness: 0.4,
      });
      ring2 = new THREE.Mesh(ringGeo2, ringMat2);
      ring2.rotation.x = Math.PI / 2.3;
      ring2.rotation.y = Math.PI / 8;
      modelGroup.add(ring2);

      // 3. Orbiting Moons
      const moonGeo = new THREE.SphereGeometry(0.14, 16, 16);
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(moonGeo, vermillionMat);
        const angle = (i / 3) * Math.PI * 2;
        m.position.set(Math.cos(angle) * 3.4, Math.sin(angle) * 3.4, 0);
        ring2.add(m);
        satelliteNodes.push(m);
      }
    };

    const buildDnaHelixModel = () => {
      // Biology DNA Double Helix
      const dnaGroup = new THREE.Group();
      modelGroup.add(dnaGroup);
      extraNodes.push(dnaGroup);

      const sphereGeo = new THREE.SphereGeometry(0.12, 16, 16);
      const cylinderGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 8);

      const rungs = 24;
      const radius = 1.1;
      const height = 4.2;

      for (let i = 0; i < rungs; i++) {
        const t = (i / rungs) * Math.PI * 4; // two complete helix twists
        const y = ((i - rungs / 2) / rungs) * height;

        const x1 = Math.cos(t) * radius;
        const z1 = Math.sin(t) * radius;
        const x2 = -x1;
        const z2 = -z1;

        // Strand 1 node (Emerald)
        const node1 = new THREE.Mesh(sphereGeo, emeraldGlassMat);
        node1.position.set(x1, y, z1);
        dnaGroup.add(node1);

        // Strand 2 node (Vermillion)
        const node2 = new THREE.Mesh(sphereGeo, vermillionMat);
        node2.position.set(x2, y, z2);
        dnaGroup.add(node2);

        // Base pair connecting bridge
        const bridge = new THREE.Mesh(cylinderGeo, new THREE.MeshStandardMaterial({
          color: goldColor,
          roughness: 0.3,
          metalness: 0.7,
        }));
        bridge.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
        bridge.scale.set(1, Math.hypot(x2 - x1, z2 - z1), 1);
        bridge.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(x2 - x1, 0, z2 - z1).normalize()
        );
        dnaGroup.add(bridge);
      }

      // Gentle tilt for dynamic visual appeal
      dnaGroup.rotation.z = Math.PI / 6;
      coreMesh = dnaGroup as unknown as THREE.Mesh;
    };

    // Build the initial selected model
    if (activeModel === "drishti") buildEarthModel();
    else if (activeModel === "cosmos") buildSaturnModel();
    else buildDnaHelixModel();

    // Floating Ambient Dust Particles in Vermillion & Emerald
    const particleCount = 75;
    const particleGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount * 3; i += 3) {
      particlePositions[i] = (Math.random() - 0.5) * 14;
      particlePositions[i + 1] = (Math.random() - 0.5) * 12;
      particlePositions[i + 2] = (Math.random() - 0.5) * 8;
    }
    particleGeo.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: vermillionColor,
      size: 0.04,
      transparent: true,
      opacity: 0.6,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // --- INTERACTIVE MOUSE / GYRO INTERTIA ---
    let targetRotationX = 0;
    let targetRotationY = 0;
    let currentRotationX = 0;
    let currentRotationY = 0;
    let isDragging = false;
    let prevMouseX = 0;
    let prevMouseY = 0;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;

      if (!isDragging) {
        targetRotationY = x * 1.5;
        targetRotationX = y * 1.2;
      } else {
        const deltaX = e.clientX - prevMouseX;
        const deltaY = e.clientY - prevMouseY;
        targetRotationY += deltaX * 0.008;
        targetRotationX += deltaY * 0.008;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      isDragging = true;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    };

    const handleMouseUp = () => {
      isDragging = false;
    };

    if (interactive) {
      container.addEventListener("mousemove", handleMouseMove);
      container.addEventListener("mousedown", handleMouseDown);
      window.addEventListener("mouseup", handleMouseUp);
    }

    // --- ANIMATION LOOP ---
    let animationFrameId: number;
    let clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      // Smooth inertia lerp
      currentRotationX += (targetRotationX - currentRotationX) * 0.05;
      currentRotationY += (targetRotationY - currentRotationY) * 0.05;

      modelGroup.rotation.x = currentRotationX;
      modelGroup.rotation.y = currentRotationY + elapsedTime * 0.25;

      // Independent multi-axis ring rotation
      if (ring1) {
        ring1.rotation.z += 0.008;
      }
      if (ring2) {
        ring2.rotation.x += 0.006;
      }
      if (ring3 && (ring3 as THREE.Mesh).rotation) {
        (ring3 as THREE.Mesh).rotation.y -= 0.009;
      }
      if (coreMesh) {
        coreMesh.rotation.y += 0.012;
        coreMesh.rotation.z += 0.005;
      }

      // Gentle floating levitation bob
      modelGroup.position.y = Math.sin(elapsedTime * 1.8) * 0.12;

      // Particles subtle spin
      particles.rotation.y = elapsedTime * 0.03;

      renderer.render(scene, camera);
    };

    animate();

    // Resize Handler
    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", handleResize);
      if (interactive) {
        container.removeEventListener("mousemove", handleMouseMove);
        container.removeEventListener("mousedown", handleMouseDown);
        window.removeEventListener("mouseup", handleMouseUp);
      }
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [activeModel, interactive]);

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* 3D WebGL Canvas Container */}
      <div
        ref={mountRef}
        className="w-full h-full min-h-[380px] sm:min-h-[460px] md:min-h-[540px] cursor-grab active:cursor-grabbing"
      />

      {/* Floating 3D Model Switcher Bar */}
      {interactive && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 p-1.5 rounded-full bg-[#FAF7F2]/90 backdrop-blur-md border border-[#064E3B]/15 shadow-[0_8px_24px_rgba(6,78,59,0.08)]">
          {(
            [
              { id: "drishti", label: "Planet Earth", icon: "🌍" },
              { id: "cosmos", label: "Saturn & Rings", icon: "🪐" },
              { id: "geometry", label: "DNA Double Helix", icon: "🧬" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveModel(item.id)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wide transition-all duration-200 ${
                activeModel === item.id
                  ? "bg-[#E03622] text-white shadow-[0_4px_14px_rgba(224,54,34,0.35)]"
                  : "text-[#064E3B] hover:bg-[#064E3B]/5"
              }`}
            >
              <span>{item.icon}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Interactive Drag Hint */}
      <div
        className={`absolute top-4 right-4 pointer-events-none transition-opacity duration-300 text-[10px] font-mono-telemetry uppercase tracking-widest text-[#064E3B]/60 bg-[#FAF7F2]/80 backdrop-blur-sm border border-[#064E3B]/10 px-3 py-1 rounded-full ${
          isHovered ? "opacity-100" : "opacity-0"
        }`}
      >
        ✦ 3D Spatial Interactive (Drag to Rotate)
      </div>
    </div>
  );
}
