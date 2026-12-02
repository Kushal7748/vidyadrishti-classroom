import { useState } from "react";
import Vidya3DCanvas from "./Vidya3DCanvas";
import { Eye, Sparkles, Orbit, Layers, Compass } from "lucide-react";

export default function Interactive3DLab() {
  const [activeTab, setActiveTab] = useState<"drishti" | "cosmos" | "geometry">("cosmos");

  const labFeatures = [
    {
      id: "drishti",
      title: "Direct Spatial Perception",
      sanskrit: "Interactive 3D Vision",
      desc: "Abstract concepts in science and mathematics become tangible 3D objects you can orbit around, inspect, and explore from any angle.",
      icon: Eye,
      tag: "Spatial 3D Vision",
    },
    {
      id: "cosmos",
      title: "Solar System & Planetary Orbits",
      sanskrit: "Orbital Mechanics",
      desc: "Fly through the 3D Solar System, orbit planetary bodies, or dive into atomic geometry without leaving the browser.",
      icon: Orbit,
      tag: "Interactive Physics & Astro",
    },
    {
      id: "geometry",
      title: "Mathematical 3D Solids",
      sanskrit: "Spatial Geometry",
      desc: "Hands-on volumetric intuition: Platonic polyhedra, cross-sections, and spatial geometry designed for young inquisitive minds.",
      icon: Layers,
      tag: "Dynamic 3D Geometry",
    },
  ];

  return (
    <section id="3d-lab" className="relative w-full bg-[#F4EFE6] py-24 px-6 sm:px-10 lg:px-16 border-y border-[#064E3B]/10 overflow-hidden">
      
      {/* Background Sacred Geometric Decors */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-[#E03622]/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-96 h-96 bg-[#064E3B]/5 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-7xl mx-auto">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E03622]/10 border border-[#E03622]/20 text-[#E03622] text-xs font-bold uppercase tracking-widest mb-4">
            <Sparkles size={14} />
            <span>Interactive 3D Spatial Lab</span>
          </div>
          
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-outfit font-black text-[#022C22] tracking-tight leading-tight mb-5">
            Touch, Rotate, and Understand in{" "}
            <span className="font-serif-italic font-normal text-[#E03622]">Living 3D Space</span>
          </h2>
          
          <p className="text-base sm:text-lg text-[#065F46] font-medium leading-relaxed">
            Textbooks are flat. The universe is three-dimensional. VidyaDrishti lets students build deep physical intuition by interacting with high-fidelity WebGL 3D models directly in the browser.
          </p>
        </div>

        {/* 3D Lab Interactive Workspace Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          
          {/* Left Column: Interactive 3D Model Canvas Frame */}
          <div className="lg:col-span-7 relative h-[480px] sm:h-[560px] rounded-[32px] bg-[#FAF7F2] border border-[#064E3B]/15 shadow-[0_24px_64px_-16px_rgba(6,78,59,0.15)] overflow-hidden flex flex-col justify-between p-6">
            
            {/* Top Lab Header Info */}
            <div className="flex items-center justify-between z-20">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-[#E03622] animate-ping" />
                <span className="text-xs font-mono-telemetry font-bold text-[#022C22] uppercase tracking-wider">
                  Live 3D Renderer · 60 FPS
                </span>
              </div>

              <div className="text-[11px] font-mono-telemetry text-[#065F46] bg-[#F4EFE6] px-3 py-1 rounded-full border border-[#064E3B]/10">
                Active Solid: <strong className="text-[#E03622] uppercase">{activeTab}</strong>
              </div>
            </div>

            {/* 3D Model Instance */}
            <div className="absolute inset-0 pt-12 pb-16">
              <Vidya3DCanvas modelType={activeTab} interactive={true} />
            </div>

            {/* Bottom Lab Controls Bar */}
            <div className="z-20 flex items-center justify-between pt-4 border-t border-[#064E3B]/10 bg-[#FAF7F2]/90 backdrop-blur-sm -mx-6 -mb-6 px-6 py-4">
              <span className="text-xs text-[#065F46] font-semibold flex items-center gap-1.5">
                <Compass size={14} className="text-[#E03622]" /> Click and drag to orbit in 3D
              </span>
              <a
                href="http://localhost:5173"
                className="btn-vermillion text-xs font-bold px-4 py-2 rounded-full shadow-md"
              >
                Launch Full Classroom
              </a>
            </div>

          </div>

          {/* Right Column: Interactive Feature Selector Cards */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {labFeatures.map((feat) => {
              const Icon = feat.icon;
              const isSelected = activeTab === feat.id;

              return (
                <div
                  key={feat.id}
                  onClick={() => setActiveTab(feat.id as any)}
                  className={`cursor-pointer rounded-2xl p-6 transition-all duration-300 border ${
                    isSelected
                      ? "bg-[#FAF7F2] border-[#E03622] shadow-[0_12px_32px_-8px_rgba(224,54,34,0.18)] translate-x-2"
                      : "bg-[#FAF7F2]/70 border-[#064E3B]/10 hover:bg-[#FAF7F2] hover:border-[#064E3B]/25"
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                        isSelected
                          ? "bg-[#E03622] text-white shadow-md"
                          : "bg-[#064E3B]/10 text-[#064E3B]"
                      }`}
                    >
                      <Icon size={20} />
                    </div>

                    <span className="text-[10px] font-mono-telemetry font-bold text-[#E03622] uppercase tracking-wider bg-[#E03622]/10 px-2.5 py-1 rounded-full">
                      {feat.sanskrit}
                    </span>
                  </div>

                  <h3 className="text-lg font-outfit font-bold text-[#022C22] mb-1.5">
                    {feat.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-[#065F46] leading-relaxed font-medium">
                    {feat.desc}
                  </p>
                </div>
              );
            })}
          </div>

        </div>

      </div>
    </section>
  );
}
