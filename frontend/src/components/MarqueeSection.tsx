import { Sparkles, Globe2, Atom, Calculator, Orbit, Palette, BookOpen } from "lucide-react";

export default function MarqueeSection() {
  const subjects = [
    { title: "Solar System 3D", icon: Orbit, grade: "Class 1–4" },
    { title: "Plant Life Cycles", icon: Sparkles, grade: "Science" },
    { title: "Direct Spatial Geometry", icon: Calculator, grade: "Maths" },
    { title: "Languages of India", icon: Globe2, grade: "10 Dialects" },
    { title: "Atomic Elements", icon: Atom, grade: "Physical World" },
    { title: "Vedic Numerals", icon: BookOpen, grade: "Foundations" },
    { title: "Interactive Whiteboard", icon: Palette, grade: "Excalidraw" },
  ];

  return (
    <section className="relative w-full py-8 bg-[#FAF7F2] border-y border-[#064E3B]/10 overflow-hidden">
      <div className="flex w-max animate-marquee gap-4">
        {[...subjects, ...subjects].map((subj, idx) => {
          const Icon = subj.icon;
          return (
            <div
              key={idx}
              className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-[#F4EFE6] border border-[#064E3B]/10 hover:border-[#E03622]/40 transition-colors shadow-sm select-none"
            >
              <div className="w-8 h-8 rounded-xl bg-[#E03622]/10 text-[#E03622] flex items-center justify-center">
                <Icon size={16} />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-outfit font-bold text-[#022C22]">
                  {subj.title}
                </span>
                <span className="text-[10px] font-mono-telemetry text-[#065F46]">
                  {subj.grade}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
