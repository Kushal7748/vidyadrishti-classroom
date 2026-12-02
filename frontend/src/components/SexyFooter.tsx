import { useEffect, useState, useRef } from "react";
import { ArrowUp, ArrowUpRight, Check } from "lucide-react";

export default function SexyFooter() {
  const launcherRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [time, setTime] = useState("");

  // Magnetic launcher dial
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!launcherRef.current) return;
      const rect = launcherRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const dx = e.clientX - centerX;
      const dy = e.clientY - centerY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      const padding = 160;
      const strength = 3;

      if (distance < padding) {
        setPosition({ x: dx / strength, y: dy / strength });
      } else {
        setPosition({ x: 0, y: 0 });
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  // Live local clock
  useEffect(() => {
    const tick = () =>
      setTime(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        })
      );
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
    setTimeout(() => setSubscribed(false), 4000);
  };

  const linkColumns = [
    {
      title: "3D SPATIAL CURRICULUM",
      links: [
        { text: "Class 1 · Living World & Shapes", href: "#curriculum" },
        { text: "Class 2 · Numeracy in Space", href: "#curriculum" },
        { text: "Class 3 · Solar System & Planetary Orbits", href: "#curriculum" },
        { text: "Class 4 · Geometry & Physical Science", href: "#curriculum" },
      ],
    },
    {
      title: "EDGE VISION & PRIVACY",
      links: [
        { text: "100% Local Webcam Processing", href: "#security" },
        { text: "Client-Side MediaPipe Gestures", href: "#security" },
        { text: "Automated Eye-Rest Breaks", href: "#security" },
        { text: "Child-Safe Multi-Agent Guardrails", href: "#security" },
      ],
    },
    {
      title: "SPATIAL ARCHITECTURE",
      links: [
        { text: "Three.js WebGL 3D Viewport", href: "#3d-lab" },
        { text: "Gemma 4 Multi-Agent Reasoning", href: "#intelligence" },
        { text: "Sarvam Indian Regional Voice AI", href: "#intelligence" },
        { text: "Excalidraw Live Synchronized Board", href: "#3d-lab" },
      ],
    },
  ];

  const hasOffset = position.x !== 0 || position.y !== 0;
  const transition = hasOffset ? "transform 0.3s ease-out" : "transform 0.6s ease-in-out";

  return (
    <footer className="relative w-full min-h-screen bg-[#FAF7F2] border-t border-[#064E3B]/10 flex flex-col justify-between px-6 sm:px-10 md:px-14 pt-20 pb-8 overflow-hidden select-none">
      
      {/* 1. Big CTA row: headline + magnetic launcher */}
      <div className="w-full max-w-7xl mx-auto flex flex-col lg:flex-row items-start lg:items-center justify-between gap-12 z-10 relative">
        <div className="text-left max-w-[640px]">
          <span className="text-[10px] font-bold tracking-[0.3em] text-[#E03622] uppercase block mb-4 font-mono-telemetry">
            Interactive Spatial AI Classroom · Ready to Explore
          </span>
          <h2 className="text-[clamp(2.4rem,5.5vw,4.8rem)] font-outfit font-black text-[#022C22] tracking-tight leading-[0.98]">
            Step Into the Future of
            <br />
            <span className="font-serif-italic font-normal text-[#E03622]">
              Living 3D Education.
            </span>
          </h2>
          <p className="text-[#065F46] text-sm sm:text-base font-medium leading-relaxed max-w-[460px] mt-6">
            A single click launches a classroom alive with real 3D depth, touchless gesture interaction, and AI companions speaking your child&apos;s language.
          </p>
        </div>

        {/* Floating Magnetic Launcher Dial in Vermillion */}
        <div
          ref={launcherRef}
          style={{
            transform: `translate(${position.x}px, ${position.y}px)`,
            transition,
          }}
          className="relative group cursor-pointer shrink-0 mx-auto lg:mx-0"
        >
          {/* Decorative Vermillion Orbiting Rings */}
          <div className="absolute inset-0 rounded-full border border-[#E03622]/30 scale-110 pointer-events-none group-hover:scale-125 transition-transform duration-500" />
          <div className="absolute inset-0 rounded-full border border-dashed border-[#064E3B]/20 scale-[1.24] pointer-events-none group-hover:rotate-45 transition-transform duration-700" />

          <a
            href="http://localhost:5173"
            className="w-48 h-48 sm:w-56 sm:h-56 rounded-full bg-gradient-to-tr from-[#E03622] to-[#FF5E4D] text-white flex flex-col items-center justify-center p-8 text-center transition-all duration-300 shadow-[0_16px_40px_rgba(224,54,34,0.4)] hover:scale-[1.04] border border-white/20"
          >
            <span className="text-[10px] font-bold uppercase tracking-widest text-white/90 mb-2 font-mono-telemetry">
              Launch Portal
            </span>
            <span className="text-xl sm:text-2xl font-outfit font-black uppercase leading-tight tracking-tight mb-3">
              Enter 3D
              <br />
              Classroom
            </span>
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center group-hover:bg-white group-hover:text-[#E03622] transition-colors duration-300">
              <ArrowUpRight size={14} className="text-white group-hover:text-[#E03622]" />
            </div>
          </a>
        </div>
      </div>

      {/* 2. Live system telemetry strip */}
      <div className="w-full max-w-7xl mx-auto z-10 relative mt-16">
        <div className="w-full bg-[#F4EFE6] border border-[#064E3B]/10 rounded-3xl px-6 py-5 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-5">
          {[
            { label: "SPATIAL ENGINE", value: "Three.js WebGL Active" },
            { label: "EDGE VISION", value: "MediaPipe 100% Local" },
            { label: "AI TUTOR", value: "Gemma 4 Multi-Agent Online" },
          ].map((item) => (
            <div key={item.label} className="flex items-center gap-3">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E03622] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#E03622]"></span>
              </span>
              <div className="text-left">
                <span className="text-[9px] font-bold text-[#065F46] font-mono-telemetry uppercase block leading-none mb-1">
                  {item.label}
                </span>
                <span className="text-xs font-outfit font-extrabold text-[#022C22]">{item.value}</span>
              </div>
            </div>
          ))}
          <div className="flex items-center gap-3 border-t sm:border-t-0 sm:border-l border-[#064E3B]/10 pt-4 sm:pt-0 sm:pl-6">
            <div className="text-left">
              <span className="text-[9px] font-bold text-[#065F46] font-mono-telemetry uppercase block leading-none mb-1">
                LOCAL TIME · IST
              </span>
              <span className="text-sm font-outfit font-black text-[#022C22] tabular-nums">{time}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Link columns + newsletter */}
      <div className="w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-14 pt-16 pb-14 z-10 relative">
        <div className="lg:col-span-2 flex flex-col items-start text-left">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-2xl bg-[#E03622] flex items-center justify-center text-white font-bold text-sm shadow-sm">
              3D
            </div>
            <span className="font-outfit font-black text-2xl text-[#022C22]">
              Vidya<span className="text-[#E03622]">Drishti</span>
            </span>
          </div>
          
          <p className="text-[#065F46] text-xs sm:text-sm font-medium leading-relaxed max-w-[340px] mb-6">
            Empowering early-primary learners through direct visual perception, touchless gesture recognition, and interactive 3D spatial simulations.
          </p>

          <div className="w-full max-w-[320px]">
            <span className="text-[10px] font-bold text-[#E03622] font-mono-telemetry tracking-widest block mb-2 uppercase">
              Stay in the 3D loop
            </span>
            <form
              onSubmit={handleSubscribe}
              className="flex items-center border-b border-[#064E3B]/20 focus-within:border-[#E03622] transition-colors py-1.5 w-full"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter educator email"
                className="bg-transparent text-xs font-semibold text-[#022C22] placeholder-[#064E3B]/40 outline-none flex-1 font-outfit"
              />
              <button
                type="submit"
                aria-label="Subscribe"
                className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors text-white ${
                  subscribed ? "bg-[#047857]" : "bg-[#022C22] hover:bg-[#E03622]"
                }`}
              >
                {subscribed ? <Check size={10} /> : <ArrowUpRight size={10} />}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-8 w-full">
          {linkColumns.map((col, idx) => (
            <div key={idx} className="flex flex-col items-start text-left">
              <span className="text-[10px] font-bold text-[#E03622] font-mono-telemetry tracking-widest block mb-5 uppercase">
                {col.title}
              </span>
              <ul className="flex flex-col gap-3.5 w-full">
                {col.links.map((link, lIdx) => (
                  <li key={lIdx}>
                    <a
                      href={link.href}
                      className="group flex items-center gap-1.5 text-[#065F46] hover:text-[#022C22] font-outfit text-xs font-semibold tracking-wide transition-all duration-200"
                    >
                      <span className="w-0 group-hover:w-2.5 h-px bg-[#E03622] transition-all duration-300" />
                      <span className="group-hover:translate-x-0.5 transition-transform duration-300">
                        {link.text}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Giant subtle English background wordmark */}
      <div className="w-full text-center overflow-hidden z-0 pointer-events-none opacity-[0.03] text-[15vw] font-black font-outfit leading-none select-none text-[#022C22]">
        VIDYADRISHTI
      </div>

      {/* 5. Bottom metadata bar */}
      <div className="w-full max-w-7xl mx-auto z-10 relative">
        <div className="w-full flex flex-col sm:flex-row justify-between items-center pt-6 border-t border-[#064E3B]/10 gap-4">
          <p className="text-[11px] text-[#065F46] font-mono-telemetry font-bold uppercase tracking-wider flex flex-wrap items-center gap-2">
            <span>© {new Date().getFullYear()} VidyaDrishti 3D</span>
            <span>·</span>
            <span>Direct 3D Perception · Zero VR Gear Needed</span>
          </p>

          <button
            onClick={handleScrollTop}
            className="flex items-center gap-2 text-[10px] font-mono-telemetry font-bold uppercase tracking-widest text-[#022C22] hover:text-[#E03622] transition-colors group"
          >
            Back to top
            <span className="w-6 h-6 rounded-full bg-[#064E3B]/10 flex items-center justify-center group-hover:bg-[#E03622] transition-all duration-300">
              <ArrowUp size={12} className="text-[#022C22] group-hover:text-white transition-colors" />
            </span>
          </button>
        </div>
      </div>
    </footer>
  );
}
