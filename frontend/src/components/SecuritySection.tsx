import { ShieldCheck, EyeOff, Lock, Cpu, CheckCircle } from "lucide-react";

export default function SecuritySection() {
  const points = [
    {
      icon: EyeOff,
      title: "100% Client-Side Touchless Vision",
      desc: "MediaPipe hand tracking processes camera frames purely in your browser's local RAM. Zero video frames or webcam feeds are ever stored, sent, or uploaded to any server.",
    },
    {
      icon: Lock,
      title: "Zero Voice Recording Retention",
      desc: "Student spoken queries and classroom discussions are transcribed into text on device. No voice audio files are saved, ensuring complete student biometric safety.",
    },
    {
      icon: ShieldCheck,
      title: "Guardian & Curriculum Filter Rails",
      desc: "Gemma 4 multi-agent reasoning is hard-bounded with age-appropriate safety guardrails tailored strictly for early primary school learning (Classes 1–4).",
    },
    {
      icon: Cpu,
      title: "Zero Specialized Hardware Needed",
      desc: "No expensive, bulky VR goggles or heavy gear required. Works smoothly on standard school desktop PCs and laptops with ordinary webcams.",
    },
  ];

  return (
    <section id="security" className="relative w-full bg-[#FAF7F2] py-24 px-6 sm:px-10 lg:px-16 overflow-hidden flex flex-col items-center border-t border-[#064E3B]/10">
      
      <div className="w-full max-w-7xl mx-auto flex flex-col lg:flex-row items-center gap-16">
        
        {/* Left Side: 3D Edge Perception Graphic (No VR Headsets!) */}
        <div className="flex-1 flex justify-center relative w-full max-w-lg">
          
          {/* Vermillion Ambient Pulse */}
          <div className="absolute inset-0 bg-[#E03622]/5 rounded-full blur-[100px] pointer-events-none scale-75 animate-pulse" />
          
          <div className="relative w-full aspect-square rounded-[36px] bg-[#F4EFE6] border border-[#064E3B]/15 shadow-xl flex flex-col items-center justify-center p-8 overflow-hidden sacred-grid-bg">
            
            {/* Concentric Vermillion Geometric Rings */}
            <div className="absolute w-72 h-72 rounded-full border-2 border-[#E03622]/30 animate-[spin_30s_linear_infinite]" />
            <div className="absolute w-56 h-56 rounded-full border border-dashed border-[#064E3B]/25 animate-[spin_20s_linear_infinite_reverse]" />
            <div className="absolute w-40 h-40 rounded-full border-2 border-[#E03622]/50" />
            
            {/* Central Edge Vision Eye Symbol */}
            <div className="relative z-10 w-24 h-24 rounded-3xl bg-gradient-to-tr from-[#022C22] to-[#064E3B] text-white flex flex-col items-center justify-center shadow-2xl border border-[#FAF7F2]/20">
              <EyeOff size={36} className="text-[#E03622] mb-1" />
              <span className="text-[9px] font-mono-telemetry uppercase tracking-widest text-white/80">Local Edge</span>
            </div>

            {/* Orbiting Security Status Badges */}
            <div className="absolute top-6 left-6 z-20 flex items-center gap-2 bg-[#FAF7F2] border border-[#064E3B]/15 rounded-full px-3 py-1 shadow-sm">
              <CheckCircle size={12} className="text-[#047857]" />
              <span className="text-[10px] font-mono-telemetry font-bold text-[#022C22]">Webcam Stays Local</span>
            </div>

            <div className="absolute bottom-6 right-6 z-20 flex items-center gap-2 bg-[#FAF7F2] border border-[#E03622]/20 rounded-full px-3 py-1 shadow-sm">
              <Lock size={12} className="text-[#E03622]" />
              <span className="text-[10px] font-mono-telemetry font-bold text-[#022C22]">Encrypted Session</span>
            </div>

            <div className="absolute bottom-6 left-6 z-20 flex items-center gap-2 bg-[#FAF7F2] border border-[#064E3B]/15 rounded-full px-3 py-1 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-[#E03622] animate-ping" />
              <span className="text-[10px] font-mono-telemetry font-bold text-[#022C22]">Zero VR Gear</span>
            </div>

          </div>
        </div>

        {/* Right Side: Copy & Info Cards */}
        <div className="flex-1 flex flex-col items-start text-left">
          
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E03622]/10 border border-[#E03622]/20 text-[#E03622] text-xs font-bold uppercase tracking-wider mb-4">
            <span>Student Privacy First</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-outfit font-black text-[#022C22] tracking-tight leading-tight mb-6">
            Completely private,{" "}
            <span className="font-serif-italic font-normal text-[#E03622] block sm:inline">
              secured at the edge
            </span>
          </h2>

          <p className="text-sm sm:text-base text-[#065F46] font-medium leading-relaxed mb-8">
            Children's privacy is non-negotiable. VidyaDrishti is architected from the ground up to run neural gesture tracking locally in memory, with no cloud video processing.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
            {points.map((pt, idx) => {
              const Icon = pt.icon;
              return (
                <div
                  key={idx}
                  className="p-5 rounded-2xl bg-[#F4EFE6]/80 border border-[#064E3B]/10 hover:border-[#E03622]/30 hover:bg-[#F4EFE6] transition-all shadow-sm"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#E03622]/10 text-[#E03622] flex items-center justify-center mb-3">
                    <Icon size={18} />
                  </div>
                  <h3 className="text-sm font-outfit font-bold text-[#022C22] mb-1">
                    {pt.title}
                  </h3>
                  <p className="text-xs text-[#065F46] leading-relaxed font-medium">
                    {pt.desc}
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
