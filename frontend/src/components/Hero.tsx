import Vidya3DCanvas from "./Vidya3DCanvas";
import { ArrowUpRight, Sparkles, Box } from "lucide-react";

export default function Hero() {
  const modelMode = "drishti";

  return (
    <section id="perception" className="relative w-full min-h-screen bg-[#FAF7F2] text-[#064E3B] flex flex-col pt-24 pb-16 px-6 sm:px-10 lg:px-16 sacred-grid-bg overflow-hidden z-10">
      
      {/* Ambient Vermillion & Emerald Background Glow Blobs */}
      <div className="absolute top-[-10vw] left-[-8vw] w-[45vw] h-[45vw] rounded-full bg-[#E03622]/5 filter blur-[100px] pointer-events-none" />
      <div className="absolute top-[20vh] right-[-10vw] w-[40vw] h-[40vw] rounded-full bg-[#064E3B]/5 filter blur-[90px] pointer-events-none" />
      
      {/* 1. TOP NAVBAR */}
      <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 sm:px-10 py-4 bg-[#FAF7F2]/80 backdrop-blur-md border-b border-[#064E3B]/10">
        
        {/* Brand Logo & Name */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl overflow-hidden shadow-[0_4px_16px_rgba(224,54,34,0.25)] flex-shrink-0">
            <img src="/vidyadrishti_logo.jpg" alt="VidyaDrishti Logo" className="w-full h-full object-cover" />
          </div>
          <div className="flex flex-col">
            <span className="font-outfit font-black text-xl tracking-tight text-[#022C22] leading-none">
              Vidya<span className="text-[#E03622]">Drishti</span>
            </span>
            <span className="text-[10px] font-mono-telemetry uppercase tracking-widest text-[#065F46] mt-0.5">
              3D Spatial Learning
            </span>
          </div>
        </div>

        {/* Center Navigation Links */}
        <div className="hidden md:flex items-center gap-1.5 p-1 rounded-full bg-[#F4EFE6]/90 border border-[#064E3B]/10 backdrop-blur-sm">
          {[
            { label: "Direct Perception", href: "#perception" },
            { label: "3D Model Lab", href: "#3d-lab" },
            { label: "AI Intelligence", href: "#intelligence" },
            { label: "Edge Security", href: "#security" },
          ].map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="text-[#064E3B] hover:text-[#022C22] hover:bg-[#064E3B]/5 px-4 py-1.5 rounded-full text-xs font-semibold tracking-wide transition-all"
            >
              {item.label}
            </a>
          ))}
        </div>

        {/* Action CTAs */}
        <div className="flex items-center gap-3">
          <a
            href="http://localhost:5173/login"
            className="text-xs font-bold text-[#064E3B] hover:text-[#022C22] px-4 py-2 rounded-full border border-[#064E3B]/15 hover:bg-[#064E3B]/5 transition-all"
          >
            Login
          </a>
          <a
            href="http://localhost:5173"
            className="btn-vermillion text-xs font-bold px-5 py-2.5 rounded-full flex items-center gap-1.5 shadow-[0_4px_16px_rgba(224,54,34,0.3)] tracking-wide"
          >
            <span>Launch 3D</span>
            <ArrowUpRight size={14} />
          </a>
        </div>
      </nav>

      {/* 2. HERO CONTENT GRID */}
      <div className="w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center my-auto pt-6">
        
        {/* Left Column: Vision & Copy */}
        <div className="lg:col-span-7 flex flex-col items-start text-left z-20">
          
          {/* Modern Innovation Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E03622]/10 border border-[#E03622]/25 text-[#E03622] text-xs font-semibold mb-6 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-[#E03622] animate-ping" />
            <span className="font-outfit uppercase tracking-wider font-bold">Spatial AI Classroom</span>
            <span className="text-[#064E3B]/70">· Experiential 3D Learning</span>
          </div>

          {/* Main Headline */}
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-outfit font-extrabold text-[#022C22] tracking-tight leading-[1.08] mb-6">
            Learning through{" "}
            <span className="relative inline-block text-[#E03622] font-serif-italic font-normal">
              Direct Perception
              <svg
                className="absolute left-0 -bottom-2 w-full h-3 text-[#E03622]/40"
                viewBox="0 0 100 20"
                preserveAspectRatio="none"
              >
                <path d="M0 15 Q50 0 100 15" stroke="currentColor" strokeWidth="4" fill="none" />
              </svg>
            </span>{" "}
            in 3D Space.
          </h1>

          {/* Body Paragraph */}
          <p className="text-base sm:text-lg text-[#065F46] font-medium leading-relaxed max-w-2xl mb-8">
            Step beyond flat, passive screens into <strong className="text-[#022C22] font-bold">VidyaDrishti</strong> — an interactive 3D spatial classroom where concepts live before your eyes. Touchless vision gestures, Gemma 4 multi-agent tutoring, and multilingual Indian voices unite to empower young explorers.
          </p>

          {/* Action CTAs */}
          <div className="flex flex-wrap items-center gap-4 mb-10">
            <a
              href="http://localhost:5173"
              className="btn-vermillion text-sm font-bold px-7 py-3.5 rounded-full flex items-center gap-2 text-white shadow-lg tracking-wide group"
            >
              <span>Enter 3D Classroom</span>
              <ArrowUpRight size={16} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </a>
            
            <a
              href="#3d-lab"
              className="px-6 py-3.5 rounded-full bg-[#FAF7F2] border border-[#064E3B]/20 text-[#022C22] text-sm font-bold hover:bg-[#F4EFE6] transition-all flex items-center gap-2 shadow-sm"
            >
              <Box size={16} className="text-[#E03622]" />
              <span>Explore 3D Lab</span>
            </a>
          </div>

          {/* Feature Micro-Badges */}
          <div className="grid grid-cols-3 gap-4 pt-6 border-t border-[#064E3B]/10 w-full max-w-lg">
            <div>
              <div className="text-2xl font-black text-[#022C22] font-outfit">100%</div>
              <div className="text-xs font-semibold text-[#065F46] mt-0.5">Touchless Gestures</div>
            </div>
            <div>
              <div className="text-2xl font-black text-[#E03622] font-outfit">10+</div>
              <div className="text-xs font-semibold text-[#065F46] mt-0.5">Indian Languages</div>
            </div>
            <div>
              <div className="text-2xl font-black text-[#022C22] font-outfit">3D</div>
              <div className="text-xs font-semibold text-[#065F46] mt-0.5">Real-time WebGL</div>
            </div>
          </div>

        </div>

        {/* Right Column: Interactive 3D Modelled Canvas & Spatial Deck */}
        <div className="lg:col-span-5 relative w-full h-[480px] sm:h-[540px] flex items-center justify-center">
          
          {/* Vermillion Geometric Orbital Ring Backing */}
          <div className="absolute w-[340px] h-[340px] sm:w-[420px] sm:h-[420px] rounded-full border-2 border-[#E03622]/20 pointer-events-none animate-[spin_60s_linear_infinite]" />
          <div className="absolute w-[280px] h-[280px] sm:w-[350px] sm:h-[350px] rounded-full border border-[#064E3B]/15 pointer-events-none animate-[spin_40s_linear_infinite_reverse]" />
          
          {/* Subtle Geometric Card Container */}
          <div className="relative w-full h-full rounded-[36px] bg-[#FAF7F2]/60 backdrop-blur-md border border-[#064E3B]/10 shadow-[0_32px_80px_-24px_rgba(6,78,59,0.12),0_12px_32px_-8px_rgba(224,54,34,0.08)] overflow-hidden">
            
            {/* Top Bar inside 3D Card */}
            <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E03622] animate-pulse" />
              <span className="text-[11px] font-mono-telemetry font-bold text-[#022C22] tracking-wider uppercase">
                VidyaDrishti Spatial Core
              </span>
            </div>

            {/* The Actual Three.js WebGL 3D Model Canvas */}
            <Vidya3DCanvas modelType={modelMode} interactive={true} />
          </div>

          {/* Floating Spatial Badge 1: Touchless Hand Tracking */}
          <div className="absolute -bottom-4 -left-4 z-30 p-3.5 rounded-2xl bg-[#FAF7F2]/95 backdrop-blur-md border border-[#064E3B]/15 shadow-xl flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E03622]/10 border border-[#E03622]/20 flex items-center justify-center text-[#E03622]">
              ✋
            </div>
            <div>
              <div className="text-xs font-bold text-[#022C22]">Touchless Hand-Raise</div>
              <div className="text-[10px] text-[#065F46] font-mono-telemetry">MediaPipe Edge Vision</div>
            </div>
          </div>

          {/* Floating Spatial Badge 2: Multi-Agent AI */}
          <div className="absolute -top-4 -right-4 z-30 p-3.5 rounded-2xl bg-[#FAF7F2]/95 backdrop-blur-md border border-[#064E3B]/15 shadow-xl flex items-center gap-3 hidden sm:flex">
            <div className="w-9 h-9 rounded-xl bg-[#064E3B]/10 border border-[#064E3B]/20 flex items-center justify-center text-[#064E3B]">
              <Sparkles size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-[#022C22]">Gemma 4 Multi-Agent</div>
              <div className="text-[10px] text-[#065F46] font-mono-telemetry">Active Peer Reasoning</div>
            </div>
          </div>

        </div>

      </div>

    </section>
  );
}
