import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUpRight, Sparkles } from "lucide-react";

export default function AIIntelligence() {
  const [isInView, setIsInView] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
        }
      },
      { threshold: 0.1, rootMargin: "-100px" }
    );
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // --- CARD 1: Q&A QIDX TIMER ---
  const [qIdx, setQIdx] = useState(0);
  const questions = [
    {
      q: "Teacher, why does the moon change shape every night?",
      a: "Great question! The moon doesn't really change shape — sunlight illuminates different parts of its 3D sphere as it orbits Earth. Let's inspect the phases together on the 3D whiteboard!",
    },
    {
      q: "How do fish breathe underwater without lungs?",
      a: "Fish have a marvelous biological adaptation called gills! Water flows over thin gill filaments, extracting dissolved oxygen. Watch our 3D model demonstrate this live!",
    },
    {
      q: "What is 7 × 8? I always mix this one up!",
      a: "Don't worry! Think of it as 7 groups of 8 = 56. Remember the sequence: 5, 6, 7, 8 (fifty-six = seven times eight)! Let's plot it in 3D grid blocks.",
    },
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      setQIdx((prev) => (prev + 1) % questions.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [questions.length]);

  const currentQA = questions[qIdx];

  return (
    <section
      ref={containerRef}
      id="intelligence"
      className="relative w-full bg-[#FAF7F2] py-24 px-6 md:px-12 overflow-hidden flex flex-col items-center border-t border-[#064E3B]/10"
    >
      {/* Eyebrow badge */}
      <div className="text-center mb-16 max-w-2xl">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E03622]/10 border border-[#E03622]/20 text-[#E03622] text-xs font-bold uppercase tracking-widest mb-4">
          <Sparkles size={14} />
          <span>GEMMA 4 MULTI-AGENT INTELLIGENCE</span>
        </div>

        {/* H2 title */}
        <motion.h2
          initial={{ opacity: 0, y: 30, filter: "blur(12px)" }}
          animate={isInView ? { opacity: 1, y: 0, filter: "blur(0px)" } : {}}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="text-3xl sm:text-4xl md:text-5xl font-outfit font-black text-[#022C22] tracking-tight leading-tight"
        >
          An AI Tutor Who{" "}
          <span className="font-serif-italic font-normal text-[#E03622] block sm:inline">
            Listens &amp; Directs
          </span>
        </motion.h2>

        {/* Subhead text */}
        <motion.p
          initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
          animate={isInView ? { opacity: 1, y: 0, filter: "blur(0px)" } : {}}
          transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
          className="text-[#065F46] text-sm sm:text-base mt-4 font-medium leading-relaxed"
        >
          Lessons are orchestrated in real time: adaptive lesson segments, simulated peer questions, and step-by-step whiteboard explanations tailored to your child.
        </motion.p>
      </div>

      {/* Cards Row Grid */}
      <div className="w-full max-w-7xl flex flex-col lg:flex-row gap-6 items-stretch mx-auto z-20">
        
        {/* CARD 1: LIVE DOUBT SOLVING */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, ease: "easeOut", delay: 0.2 }}
          className="flex-1 min-h-[540px] rounded-[28px] overflow-hidden relative border border-[#064E3B]/15 shadow-md group bg-[#F4EFE6]"
        >
          {/* Subtle Warm Ivory Card */}
          <div className="p-6 h-full flex flex-col justify-between">
            
            {/* Header Row */}
            <div className="bg-[#FAF7F2] border border-[#064E3B]/10 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-9 h-9 bg-[#E03622] rounded-xl flex items-center justify-center text-white font-bold font-outfit shadow-sm">
                  दृ
                </div>
                <div className="flex flex-col">
                  <span className="font-outfit font-bold text-sm text-[#022C22]">VidyaDrishti Tutor</span>
                  <span className="text-[10px] font-mono-telemetry text-[#047857]">Active Live Session</span>
                </div>
              </div>

              {/* Rotating Q&A Container */}
              <div className="relative h-[150px] overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={qIdx}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.5 }}
                    className="absolute inset-0 flex flex-col justify-start"
                  >
                    <p className="text-xs sm:text-sm font-outfit font-bold text-[#022C22] mb-2 leading-relaxed">
                      "{currentQA.q}"
                    </p>
                    <div className="bg-[#064E3B]/5 p-3 rounded-xl border border-[#064E3B]/10">
                      <p className="text-[11px] font-medium leading-relaxed text-[#065F46]">
                        {currentQA.a}
                      </p>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Bottom Actions */}
              <div className="flex justify-between items-center mt-3 pt-3 border-t border-[#064E3B]/10">
                <a
                  href="http://localhost:5173"
                  className="btn-vermillion text-xs font-bold px-3.5 py-1.5 rounded-full flex items-center gap-1.5"
                >
                  <span>Ask in 3D</span>
                  <ArrowUpRight size={12} />
                </a>
                <span className="text-[10px] font-mono-telemetry text-[#065F46] uppercase font-bold">
                  Zero Typing Needed
                </span>
              </div>
            </div>

            {/* Bottom Title Block */}
            <div className="pt-6">
              <span className="text-[10px] font-mono-telemetry font-bold text-[#E03622] uppercase tracking-wider block mb-1">
                Touchless Q&amp;A
              </span>
              <h3 className="font-outfit text-xl font-bold text-[#022C22] mb-1">
                Ask Any Doubt, Naturally
              </h3>
              <p className="text-xs text-[#065F46] leading-relaxed">
                Raise your physical hand to the webcam or speak in your own language — the virtual teacher pauses and answers with 3D whiteboard demonstrations.
              </p>
            </div>

          </div>
        </motion.div>

        {/* CARD 2: ATTENTION & REST CYCLES */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, ease: "easeOut", delay: 0.35 }}
          className="flex-1 min-h-[540px] rounded-[28px] overflow-hidden relative border border-[#064E3B]/15 shadow-md group bg-[#F4EFE6]"
        >
          <div className="p-6 h-full flex flex-col justify-between">
            
            {/* White rounded board with Chart */}
            <div className="bg-[#FAF7F2] border border-[#064E3B]/10 rounded-2xl p-6 shadow-sm text-center flex flex-col items-center">
              <span className="text-[10px] font-bold text-[#065F46] uppercase tracking-widest mb-1">
                Cognitive Engagement Loop
              </span>
              <span className="font-serif-italic text-5xl leading-none text-[#022C22] font-normal mb-3">
                98.4%
              </span>

              {/* Visual SVG Chart */}
              <div className="relative w-full max-w-[220px] h-[100px]">
                <svg className="w-full h-full" viewBox="0 0 200 90">
                  <path
                    d="M 10 70 Q 60 20 100 50 T 190 20"
                    fill="none"
                    stroke="#E03622"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <circle cx="100" cy="50" r="5" fill="#E03622" />
                  <circle cx="190" cy="20" r="5" fill="#064E3B" />
                </svg>
              </div>

              <div className="border border-[#064E3B]/10 bg-[#064E3B]/5 rounded-full px-4 py-1.5 mt-2 text-[10px] text-[#065F46] font-semibold">
                Auto-Guided 2-Minute Eye Rest Cycles
              </div>
            </div>

            {/* Bottom Title Block */}
            <div className="pt-6">
              <span className="text-[10px] font-mono-telemetry font-bold text-[#E03622] uppercase tracking-wider block mb-1">
                Healthy Learning
              </span>
              <h3 className="font-outfit text-xl font-bold text-[#022C22] mb-1">
                Child-Centric Pacing
              </h3>
              <p className="text-xs text-[#065F46] leading-relaxed">
                Adaptive pacing based on student response times, ensuring young minds stay fresh, curious, and never overwhelmed.
              </p>
            </div>

          </div>
        </motion.div>

        {/* CARD 3: MULTI-AGENT PEER SIMULATION */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, ease: "easeOut", delay: 0.5 }}
          className="flex-1 min-h-[540px] rounded-[28px] overflow-hidden relative border border-[#064E3B]/15 shadow-md group bg-[#F4EFE6]"
        >
          <div className="p-6 h-full flex flex-col justify-between">
            
            {/* Interactive Multi-agent tree */}
            <div className="bg-[#FAF7F2] border border-[#064E3B]/10 rounded-2xl p-5 shadow-sm flex flex-col items-center gap-3">
              <div className="border border-[#E03622]/30 bg-[#E03622]/10 px-4 py-1.5 rounded-full text-xs font-bold text-[#E03622]">
                VidyaDrishti Master Lesson
              </div>

              <div className="w-full flex justify-between px-2">
                <div className="border border-[#064E3B]/15 bg-[#FAF7F2] px-3 py-1 rounded-full text-[11px] font-bold text-[#022C22]">
                  3D Concept Delivery
                </div>
                <div className="border border-[#064E3B]/15 bg-[#FAF7F2] px-3 py-1 rounded-full text-[11px] font-bold text-[#022C22]">
                  Peer Dialogue
                </div>
              </div>

              <div className="w-full flex justify-between px-1">
                <div className="bg-[#064E3B]/5 p-2 rounded-xl text-[10px] text-[#065F46] max-w-[110px] text-center font-medium">
                  3D Model Visualization
                </div>
                <div className="bg-[#064E3B]/5 p-2 rounded-xl text-[10px] text-[#065F46] max-w-[110px] text-center font-medium">
                  AI Classmate Queries
                </div>
              </div>

              <div className="border border-[#064E3B]/15 bg-[#FAF7F2] px-4 py-1 rounded-full text-[11px] font-bold text-[#022C22]">
                Interactive 3D Whiteboard
              </div>
            </div>

            {/* Bottom Title Block */}
            <div className="pt-6">
              <span className="text-[10px] font-mono-telemetry font-bold text-[#E03622] uppercase tracking-wider block mb-1">
                Social Dynamics
              </span>
              <h3 className="font-outfit text-xl font-bold text-[#022C22] mb-1">
                AI Classmate Co-Learners
              </h3>
              <p className="text-xs text-[#065F46] leading-relaxed">
                Virtual peers sit beside the learner, asking relatable questions and encouraging active participation throughout the lesson.
              </p>
            </div>

          </div>
        </motion.div>

      </div>
    </section>
  );
}
