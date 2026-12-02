import { useEffect, useState, useRef } from "react";
import { ArrowUpRight, Activity } from "lucide-react";

export default function Analytics() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(false);

  const [countVal1, setCountVal1] = useState(100.0);
  const [countVal2, setCountVal2] = useState(10.0);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
        }
      },
      { threshold: 0.1, rootMargin: "-100px" }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isInView) return;

    let startTimestamp: number | null = null;
    const duration = 1200;

    const animate = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = timestamp - startTimestamp;
      const t = Math.min(progress / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3); // Cubic Ease Out

      const val1 = 100 + (14250 - 100) * eased;
      const val2 = 10 + (925 - 10) * eased;

      setCountVal1(val1);
      setCountVal2(val2);

      if (t < 1) {
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  }, [isInView]);

  return (
    <section
      ref={containerRef}
      id="curriculum"
      className="relative w-full bg-[#FAF7F2] py-24 px-6 md:px-12 overflow-hidden flex flex-col items-center border-t border-[#064E3B]/10"
    >
      {/* Header */}
      <div className="text-center mb-16 max-w-2xl">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E03622]/10 border border-[#E03622]/20 text-[#E03622] text-xs font-bold uppercase tracking-widest mb-4">
          <Activity size={14} />
          <span>LEARNING TELEMETRY</span>
        </div>
        
        <h2 className="text-3xl sm:text-4xl md:text-5xl font-outfit font-black text-[#022C22] tracking-tight leading-tight">
          Smarter Student Focus{" "}
          <span className="font-serif-italic font-normal text-[#E03622] block sm:inline">
            Insights in Real Time
          </span>
        </h2>
        <p className="text-[#065F46] text-sm sm:text-base mt-4 font-medium leading-relaxed">
          Classroom attention logs, active gesture events, and concept mastery curves are tracked in safe, local edge memory.
        </p>
      </div>

      {/* Cards Row */}
      <div className="w-full max-w-7xl flex flex-col lg:flex-row gap-6 items-stretch">
        
        {/* CARD 1 - LEFT */}
        <div className="flex-[1.4] rounded-[28px] overflow-hidden relative min-h-[460px] border border-[#064E3B]/15 bg-[#F4EFE6] p-8 flex flex-col justify-between">
          
          <div className="bg-[#FAF7F2] border border-[#064E3B]/10 rounded-2xl p-6 shadow-sm">
            <div className="flex justify-between items-center mb-4">
              <span className="text-[10px] font-bold tracking-wider text-[#065F46] uppercase font-mono-telemetry">
                LEARNING EXPLORATION TOTAL
              </span>
              <span className="text-[10px] font-bold text-[#E03622] font-mono-telemetry uppercase">
                THIS TERM
              </span>
            </div>

            {/* Big count-up value */}
            <div className="text-3xl sm:text-4xl font-black font-outfit text-[#022C22] tracking-tight tabular-nums mb-6">
              {countVal1.toLocaleString("en-US", {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}{" "}
              <span className="text-xs text-[#065F46] font-normal font-mono-telemetry">MINUTES IN 3D</span>
            </div>

            <div className="w-full border-t border-dashed border-[#064E3B]/15 mb-6" />

            {/* Progress Rows */}
            <div className="flex flex-col gap-4">
              <div>
                <div className="flex justify-between text-xs text-[#022C22] mb-1.5 font-bold font-outfit">
                  <span>3D Concept Comprehension</span>
                  <span className="text-[#E03622]">98.2%</span>
                </div>
                <div className="w-full h-1.5 bg-[#064E3B]/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#E03622] transition-all duration-1000 rounded-full"
                    style={{ width: isInView ? "98%" : "0%" }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-[#022C22] mb-1.5 font-bold font-outfit">
                  <span>Interactive Doubts Answered</span>
                  <span className="text-[#064E3B]">4,250</span>
                </div>
                <div className="w-full h-1.5 bg-[#064E3B]/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#064E3B] transition-all duration-1000 rounded-full"
                    style={{ width: isInView ? "78%" : "0%" }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-[#022C22] mb-1.5 font-bold font-outfit">
                  <span>Touchless Hand-Raise Interactions</span>
                  <span className="text-[#047857]">88%</span>
                </div>
                <div className="w-full h-1.5 bg-[#064E3B]/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#047857] transition-all duration-1000 rounded-full"
                    style={{ width: isInView ? "88%" : "0%" }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6">
            <h3 className="font-outfit text-xl font-bold text-[#022C22] mb-1">
              Holistic Learner Progress
            </h3>
            <p className="text-xs text-[#065F46] leading-relaxed">
              Educators can track which 3D concepts were explored, how many questions each child posed, and where peer interactions were most beneficial.
            </p>
          </div>
        </div>

        {/* CARD 2 - RIGHT */}
        <div className="flex-1 rounded-[28px] overflow-hidden relative min-h-[460px] border border-[#064E3B]/15 bg-[#F4EFE6] p-8 flex flex-col justify-between">
          <div className="bg-[#FAF7F2] border border-[#064E3B]/10 rounded-2xl p-6 shadow-sm">
            <span className="text-[10px] font-bold tracking-wider text-[#065F46] uppercase font-mono-telemetry block mb-2">
              CURRICULUM REASONING INDEX
            </span>
            <div className="text-4xl font-black font-outfit text-[#E03622] tracking-tight tabular-nums mb-4">
              +{countVal2.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}%
            </div>
            <p className="text-xs text-[#065F46] leading-relaxed">
              Higher retention when students can manipulate 3D models with their hands compared to traditional slide presentations.
            </p>
          </div>

          <div className="pt-6">
            <h3 className="font-outfit text-xl font-bold text-[#022C22] mb-1">
              Curriculum Coherence
            </h3>
            <p className="text-xs text-[#065F46] leading-relaxed">
              Aligned with national early-primary benchmarks across English, Science, Mathematics, and Indian Heritage.
            </p>
            <div className="mt-4">
              <a
                href="http://localhost:5173"
                className="btn-vermillion text-xs font-bold px-4 py-2 rounded-full inline-flex items-center gap-1.5"
              >
                <span>Open Teacher Portal</span>
                <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}
