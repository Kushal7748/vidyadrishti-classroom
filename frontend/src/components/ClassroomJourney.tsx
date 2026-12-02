import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ArrowUpRight, Layers, Users, Brain, Eye } from "lucide-react";

// ─── Mini 3D Geometry ─────────────────────────────────────────────────────────
function FloatingShape({
  geoType,
  color,
  wireColor,
}: {
  geoType: "torus" | "octahedron" | "sphere" | "box";
  color: string;
  wireColor: string;
}) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const w = el.clientWidth || 300;
    const h = el.clientHeight || 300;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 0, 4.5);

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const d1 = new THREE.DirectionalLight(0xffffff, 1.4);
    d1.position.set(4, 5, 6);
    scene.add(d1);
    const d2 = new THREE.DirectionalLight(new THREE.Color(wireColor), 0.5);
    d2.position.set(-4, -2, -4);
    scene.add(d2);

    let geo: THREE.BufferGeometry;
    if (geoType === "torus") geo = new THREE.TorusGeometry(1, 0.35, 20, 60);
    else if (geoType === "octahedron") geo = new THREE.OctahedronGeometry(1.1, 0);
    else if (geoType === "sphere") geo = new THREE.SphereGeometry(1, 32, 32);
    else geo = new THREE.BoxGeometry(1.4, 1.4, 1.4);

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: 0.3,
      metalness: 0.6,
    });
    const mesh = new THREE.Mesh(geo, mat);
    scene.add(mesh);

    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(wireColor),
      wireframe: true,
      transparent: true,
      opacity: 0.18,
    });
    const wire = new THREE.Mesh(geo.clone(), wireMat);
    wire.scale.setScalar(1.05);
    scene.add(wire);

    let raf: number;
    const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      mesh.rotation.x = t * 0.3;
      mesh.rotation.y = t * 0.45;
      mesh.position.y = Math.sin(t * 0.8) * 0.12;
      wire.rotation.copy(mesh.rotation);
      wire.position.copy(mesh.position);
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!el) return;
      const nw = el.clientWidth;
      const nh = el.clientHeight;
      renderer.setSize(nw, nh);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, [geoType, color, wireColor]);

  return <div ref={mountRef} className="w-full h-full" />;
}

// ─── Journey Steps ─────────────────────────────────────────────────────────────
const steps = [
  { icon: Layers, label: "3D World Loads", desc: "Spatial environment renders at 60fps in browser" },
  { icon: Brain, label: "AI Plans Lesson", desc: "Gemma 4 orchestrates teaching flow & whiteboard" },
  { icon: Eye, label: "Gesture Detected", desc: "MediaPipe hand-tracking captures attention live" },
  { icon: Users, label: "Class Interaction", desc: "Doubts answered live on the 3D whiteboard" },
];

// ─── Staggered reveal hook ─────────────────────────────────────────────────────
function useReveal() {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { threshold: 0.12 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const style = (i: number): React.CSSProperties => ({
    opacity: visible ? 1 : 0,
    transform: visible ? "translateY(0)" : "translateY(28px)",
    transition: `opacity 0.65s cubic-bezier(0.16,1,0.3,1) ${i * 100}ms, transform 0.65s cubic-bezier(0.16,1,0.3,1) ${i * 100}ms`,
  });
  return { ref, style };
}

// ─── Main Component ────────────────────────────────────────────────────────────
export default function ClassroomJourney() {
  const r1 = useReveal();
  const r2 = useReveal();
  const r3 = useReveal();

  return (
    <div className="bg-[#FAF7F2] text-[#064E3B]">

      {/* ══════════════════════════════════════════════════════════
          PANEL 1 — How the Journey Flows
      ══════════════════════════════════════════════════════════ */}
      <section className="w-full px-6 sm:px-10 lg:px-16 py-24 border-t border-[#064E3B]/10 overflow-hidden">
        <div ref={r1.ref} className="max-w-7xl mx-auto">

          {/* Heading */}
          <div style={r1.style(0)} className="mb-14 max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-[#E03622] mb-3 block">
              Classroom Flow
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-outfit font-black text-[#022C22] leading-tight tracking-tight mb-4">
              How Every{" "}
              <span className="font-serif-italic font-normal text-[#E03622]">Lesson Unfolds</span>
            </h2>
            <p className="text-[#065F46] text-sm sm:text-base leading-relaxed font-medium">
              From the moment a student opens VidyaDrishti to the final understanding — every step is spatial, intelligent, and touchless.
            </p>
          </div>

          {/* Step Timeline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {steps.map((s, i) => (
              <div
                key={i}
                style={r1.style(i + 1)}
                className="group relative rounded-[24px] border border-[#064E3B]/12 bg-[#F4EFE6] p-6 overflow-hidden hover:border-[#E03622]/30 hover:shadow-[0_16px_40px_-8px_rgba(224,54,34,0.1)] transition-all duration-400"
              >
                {/* Step number */}
                <div className="absolute top-4 right-5 text-[80px] font-black text-[#064E3B]/5 leading-none select-none">
                  {String(i + 1).padStart(2, "0")}
                </div>

                {/* Icon */}
                <div className="w-11 h-11 rounded-2xl bg-[#022C22]/8 border border-[#064E3B]/15 flex items-center justify-center mb-5 group-hover:bg-[#E03622]/10 group-hover:border-[#E03622]/20 transition-all duration-300">
                  <s.icon size={20} className="text-[#064E3B] group-hover:text-[#E03622] transition-colors duration-300" />
                </div>

                <h3 className="text-base font-outfit font-bold text-[#022C22] mb-2 leading-tight">{s.label}</h3>
                <p className="text-xs text-[#065F46] leading-relaxed">{s.desc}</p>

                {/* Connector arrow (not last) */}
                {i < steps.length - 1 && (
                  <div className="hidden lg:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-[#FAF7F2] border border-[#064E3B]/15 items-center justify-center shadow-sm">
                    <ArrowUpRight size={12} className="text-[#E03622] rotate-45" />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Wide CTA Strip */}
          <div style={r1.style(5)} className="mt-10 rounded-[24px] bg-[#022C22] px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div>
              <p className="text-[#FAF7F2]/60 text-xs uppercase tracking-widest font-semibold mb-1">Ready to experience it?</p>
              <h3 className="text-[#FAF7F2] text-2xl font-outfit font-black tracking-tight">Enter Your 3D Classroom</h3>
            </div>
            <a
              href="http://localhost:5173"
              className="flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#E03622] text-white text-sm font-bold tracking-wide shadow-[0_6px_20px_rgba(224,54,34,0.4)] hover:bg-[#C52918] hover:shadow-[0_8px_24px_rgba(224,54,34,0.5)] transition-all duration-300 shrink-0 group"
            >
              <span>Launch VidyaDrishti</span>
              <ArrowUpRight size={16} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </a>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          PANEL 2 — 3D Lesson Worlds
      ══════════════════════════════════════════════════════════ */}
      <section className="w-full px-6 sm:px-10 lg:px-16 py-24 bg-[#022C22] overflow-hidden">
        <div ref={r2.ref} className="max-w-7xl mx-auto">

          <div style={r2.style(0)} className="mb-14 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="max-w-xl">
              <span className="text-xs font-bold uppercase tracking-widest text-[#E03622] mb-3 block">
                Lesson Worlds
              </span>
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-outfit font-black text-[#FAF7F2] leading-tight tracking-tight">
                Every Topic Becomes{" "}
                <span className="font-serif-italic font-normal text-[#E03622]">a Universe</span>
              </h2>
            </div>
            <p className="text-[#FAF7F2]/50 text-sm max-w-xs leading-relaxed lg:text-right">
              From deep-ocean biology to prehistoric earth — VidyaDrishti renders a unique 3D spatial world for each curriculum topic.
            </p>
          </div>

          {/* 3D Shape Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { geoType: "torus" as const, color: "#064E3B", wireColor: "#E03622", title: "Solar System", sub: "Space Science · Grade 4" },
              { geoType: "octahedron" as const, color: "#E03622", wireColor: "#FAF7F2", title: "Crystal Structure", sub: "Chemistry · Grade 5" },
              { geoType: "sphere" as const, color: "#047857", wireColor: "#064E3B", title: "Earth Layers", sub: "Geography · Grade 3" },
            ].map((item, i) => (
              <div
                key={i}
                style={r2.style(i + 1)}
                className="group rounded-[24px] border border-[#FAF7F2]/8 bg-[#FAF7F2]/4 overflow-hidden hover:bg-[#FAF7F2]/8 transition-all duration-400"
              >
                <div className="h-52 w-full">
                  <FloatingShape geoType={item.geoType} color={item.color} wireColor={item.wireColor} />
                </div>
                <div className="p-5 border-t border-[#FAF7F2]/8">
                  <h3 className="text-base font-outfit font-bold text-[#FAF7F2] mb-1">{item.title}</h3>
                  <p className="text-xs text-[#FAF7F2]/40">{item.sub}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Bottom tags */}
          <div style={r2.style(4)} className="mt-8 flex flex-wrap gap-3">
            {["Solar System", "Ocean Depths", "Prehistoric Earth", "Human Body", "Plant Kingdom", "Geometry Lab", "Atom Bonds", "Indian History"].map((t) => (
              <span
                key={t}
                className="px-4 py-1.5 rounded-full text-xs font-semibold border border-[#FAF7F2]/15 text-[#FAF7F2]/60 hover:border-[#E03622]/50 hover:text-[#E03622] hover:bg-[#E03622]/8 transition-all cursor-default"
              >
                {t}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          PANEL 3 — AI + Gesture Features
      ══════════════════════════════════════════════════════════ */}
      <section className="w-full px-6 sm:px-10 lg:px-16 py-24 bg-[#FAF7F2] border-t border-[#064E3B]/10 overflow-hidden">
        <div ref={r3.ref} className="max-w-7xl mx-auto">

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">

            {/* Left: 3D Shape */}
            <div style={r3.style(0)} className="relative">
              <div className="h-[400px] w-full rounded-[32px] overflow-hidden border border-[#064E3B]/12 bg-[#F4EFE6]">
                <FloatingShape geoType="box" color="#064E3B" wireColor="#E03622" />
              </div>
              {/* Floating tags */}
              <div className="absolute -bottom-5 -left-5 p-4 rounded-2xl bg-[#FAF7F2] border border-[#064E3B]/15 shadow-xl">
                <div className="text-2xl font-black font-outfit text-[#E03622]">✋ 0ms</div>
                <div className="text-xs font-semibold text-[#065F46]">Gesture Latency</div>
              </div>
              <div className="absolute -top-5 -right-5 p-4 rounded-2xl bg-[#022C22] border border-[#FAF7F2]/10 shadow-xl">
                <div className="text-2xl font-black font-outfit text-[#FAF7F2]">Gemma 4</div>
                <div className="text-xs font-semibold text-[#FAF7F2]/50">Multi-Agent AI</div>
              </div>
            </div>

            {/* Right: Feature list */}
            <div className="flex flex-col gap-6">
              <div style={r3.style(1)}>
                <span className="text-xs font-bold uppercase tracking-widest text-[#E03622] mb-3 block">
                  Core Technology
                </span>
                <h2 className="text-3xl sm:text-4xl font-outfit font-black text-[#022C22] leading-tight tracking-tight">
                  Intelligence &{" "}
                  <span className="font-serif-italic font-normal text-[#E03622]">Perception</span>{" "}
                  United
                </h2>
              </div>

              {[
                {
                  n: "01",
                  title: "Gemma 4 Multi-Agent Tutor",
                  desc: "Orchestrator + Subject Expert + Emotional Support agents collaborate in real-time to deliver a personalized lesson.",
                },
                {
                  n: "02",
                  title: "MediaPipe Edge Vision",
                  desc: "All gesture recognition happens locally in the browser. No frames are ever uploaded. Privacy by design.",
                },
                {
                  n: "03",
                  title: "10+ Indian Language Voices",
                  desc: "The AI tutor speaks in Hindi, Tamil, Telugu, Kannada, Bengali, and more — true mother-tongue learning.",
                },
                {
                  n: "04",
                  title: "Auto Eye-Care Breaks",
                  desc: "Smart wellness breaks guided by AI prevent digital eye strain and keep young learners energized.",
                },
              ].map((f, i) => (
                <div
                  key={i}
                  style={r3.style(i + 2)}
                  className="group flex items-start gap-5 p-5 rounded-[20px] border border-transparent hover:border-[#064E3B]/12 hover:bg-[#F4EFE6] transition-all duration-300"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#E03622]/10 border border-[#E03622]/20 flex items-center justify-center text-xs font-mono-telemetry font-bold text-[#E03622] shrink-0">
                    {f.n}
                  </div>
                  <div>
                    <h4 className="text-sm font-outfit font-bold text-[#022C22] mb-1">{f.title}</h4>
                    <p className="text-xs text-[#065F46] leading-relaxed">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>

          </div>
        </div>
      </section>

    </div>
  );
}
