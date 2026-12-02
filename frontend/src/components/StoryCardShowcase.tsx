import { useEffect, useRef } from "react";
import * as THREE from "three";
import { Sparkles, Zap, Globe, BookOpen } from "lucide-react";

function MiniCanvas({ color }: { color: string }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const w = el.clientWidth || 200;
    const h = el.clientHeight || 200;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 0, 4);

    // Ambient + directional light
    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(3, 4, 5);
    scene.add(dir);

    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: 0.35,
      metalness: 0.55,
      wireframe: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    scene.add(mesh);

    // Wire overlay
    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      wireframe: true,
      transparent: true,
      opacity: 0.15,
    });
    const wire = new THREE.Mesh(geo.clone(), wireMat);
    wire.scale.setScalar(1.04);
    scene.add(wire);

    let raf: number;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      mesh.rotation.x += 0.005;
      mesh.rotation.y += 0.008;
      wire.rotation.copy(mesh.rotation);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, [color]);

  return <div ref={mountRef} className="w-full h-full" />;
}

const features = [
  {
    icon: Globe,
    title: "3D Spatial Worlds",
    desc: "Every subject lives inside a real-time WebGL world — from the Solar System to underwater biology.",
    color: "#064E3B",
    accent: "#064E3B",
  },
  {
    icon: Zap,
    title: "Touchless Gestures",
    desc: "MediaPipe hand-tracking lets students raise their hand, navigate, and interact — no touch needed.",
    color: "#E03622",
    accent: "#E03622",
  },
  {
    icon: BookOpen,
    title: "Live AI Tutor",
    desc: "Gemma 4 multi-agent AI plans every lesson, answers doubts on a live 3D whiteboard, paces breaks.",
    color: "#047857",
    accent: "#047857",
  },
];

export default function StoryCardShowcase() {
  return (
    <section className="relative w-full bg-[#FAF7F2] py-24 px-6 sm:px-10 lg:px-16 overflow-hidden border-t border-[#064E3B]/10">
      {/* Ambient blobs */}
      <div className="absolute top-0 left-0 w-[500px] h-[500px] rounded-full bg-[#064E3B]/4 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[400px] h-[400px] rounded-full bg-[#E03622]/4 blur-[100px] pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col items-center text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E03622]/10 border border-[#E03622]/20 text-[#E03622] text-xs font-bold uppercase tracking-widest mb-4">
            <Sparkles size={14} />
            <span>How It Works</span>
          </div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-outfit font-black text-[#022C22] tracking-tight leading-tight mb-4">
            Step Inside the{" "}
            <span className="font-serif-italic font-normal text-[#E03622]">
              3D Classroom
            </span>
          </h2>
          <p className="text-[#065F46] text-sm sm:text-base font-medium leading-relaxed max-w-2xl">
            VidyaDrishti merges real-time 3D spatial models, live AI tutoring, and touchless student
            interaction — all inside your browser, no headset required.
          </p>
        </div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
          {features.map((f, i) => (
            <div
              key={i}
              className="group relative rounded-[28px] bg-[#F4EFE6] border border-[#064E3B]/10 overflow-hidden hover:shadow-[0_24px_60px_-12px_rgba(6,78,59,0.15)] transition-all duration-500 hover:-translate-y-1"
            >
              {/* Mini 3D Canvas */}
              <div className="h-48 w-full overflow-hidden">
                <MiniCanvas color={f.color} />
              </div>

              {/* Card Body */}
              <div className="p-6">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                  style={{ background: `${f.accent}15`, border: `1px solid ${f.accent}25` }}
                >
                  <f.icon size={20} style={{ color: f.accent }} />
                </div>
                <h3 className="text-lg font-outfit font-bold text-[#022C22] mb-2">{f.title}</h3>
                <p className="text-sm text-[#065F46] leading-relaxed">{f.desc}</p>
              </div>

              {/* Bottom accent line */}
              <div
                className="absolute bottom-0 left-0 right-0 h-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                style={{ background: `linear-gradient(90deg, transparent, ${f.accent}, transparent)` }}
              />
            </div>
          ))}
        </div>

        {/* Wide Stats Banner */}
        <div className="rounded-[28px] bg-[#022C22] px-8 py-10 grid grid-cols-2 sm:grid-cols-4 gap-8 text-center">
          {[
            { val: "100%", label: "Touchless Interaction" },
            { val: "10+", label: "Indian Languages" },
            { val: "60fps", label: "Real-time WebGL" },
            { val: "0", label: "Headsets Required" },
          ].map((s, i) => (
            <div key={i}>
              <div className="text-3xl font-outfit font-black text-[#E03622] mb-1">{s.val}</div>
              <div className="text-xs font-semibold text-[#FAF7F2]/60 uppercase tracking-wider">{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
