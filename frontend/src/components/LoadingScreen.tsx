import { useEffect, useState } from "react";
import { motion } from "framer-motion";

interface LoadingScreenProps {
  onComplete: () => void;
}

export default function LoadingScreen({ onComplete }: LoadingScreenProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const duration = 300; // fast 300ms smooth entry
    const timer = setInterval(() => {
      const elapsed = Date.now() - start;
      const nextProgress = Math.min(100, Math.floor((elapsed / duration) * 100));
      setProgress(nextProgress);
      if (nextProgress >= 100) {
        clearInterval(timer);
        setTimeout(onComplete, 250);
      }
    }, 25);
    return () => clearInterval(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, y: -24 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 bg-[#FAF7F2] z-[9999] flex flex-col items-center justify-center text-[#064E3B] select-none overflow-hidden sacred-grid-bg"
    >
      {/* 3D Geometric Orbiting Sanskrit Logo Symbol */}
      <motion.div
        animate={{
          rotate: 360,
        }}
        transition={{
          duration: 20,
          repeat: Infinity,
          ease: "linear",
        }}
        className="relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center mb-6"
      >
        {/* Outer Vermillion Geometric Rings */}
        <div className="absolute inset-0 rounded-full border-2 border-dashed border-[#E03622]/40 animate-[spin_12s_linear_infinite]" />
        <div className="absolute inset-4 rounded-full border border-[#064E3B]/20 animate-[spin_8s_linear_infinite_reverse]" />
        
        {/* Center Glowing Vermillion Core with 3D Symbol */}
        <div className="w-24 h-24 rounded-3xl bg-gradient-to-tr from-[#E03622] to-[#FF5E4D] shadow-[0_12px_36px_rgba(224,54,34,0.4)] flex items-center justify-center text-white text-3xl font-black font-outfit">
          3D
        </div>

        {/* Orbiting Satellite Nodes */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#E03622] shadow-[0_0_12px_#E03622]" />
        <div className="absolute bottom-2 right-6 w-3 h-3 rounded-full bg-[#064E3B]" />
      </motion.div>

      {/* Brand Title */}
      <div className="text-center mb-8">
        <h2 className="text-3xl sm:text-4xl font-outfit font-black text-[#022C22] tracking-tight">
          Vidya<span className="text-[#E03622]">Drishti</span>
        </h2>
        <p className="text-xs font-mono-telemetry uppercase tracking-widest text-[#065F46] mt-1">
          Direct Spatial 3D Perception · AI Classroom
        </p>
      </div>

      {/* Progress Bar Container */}
      <div className="w-56 sm:w-64 flex flex-col items-center gap-2">
        <div className="w-full h-1.5 bg-[#064E3B]/10 rounded-full overflow-hidden relative">
          <motion.div
            style={{ width: `${progress}%` }}
            className="h-full bg-gradient-to-r from-[#E03622] to-[#FF5E4D] rounded-full"
            transition={{ ease: "easeOut" }}
          />
        </div>
        <div className="flex justify-between w-full text-[11px] font-mono-telemetry font-bold text-[#065F46]">
          <span>INITIALIZING 3D SPATIAL ENGINE</span>
          <span className="text-[#E03622]">{progress}%</span>
        </div>
      </div>
    </motion.div>
  );
}
