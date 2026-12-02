import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import Hero from "./components/Hero";
import Interactive3DLab from "./components/Interactive3DLab";
import MarqueeSection from "./components/MarqueeSection";
import AIIntelligence from "./components/AIIntelligence";
import Analytics from "./components/Analytics";
import SecuritySection from "./components/SecuritySection";
import StoryCardShowcase from "./components/StoryCardShowcase";
import SexyFooter from "./components/SexyFooter";
import LoadingScreen from "./components/LoadingScreen";
import ClassroomJourney from "./components/ClassroomJourney";

export default function App() {
  const [isLoading, setIsLoading] = useState(true);

  return (
    <>
      <AnimatePresence mode="wait">
        {isLoading && <LoadingScreen onComplete={() => setIsLoading(false)} />}
      </AnimatePresence>

      <div className="bg-[#FAF7F2] text-[#064E3B] selection:bg-[#E03622]/20 selection:text-[#022C22] min-h-screen w-full">
        {/* Section 1: Hero with Real-Time Interactive Three.js 3D Canvas */}
        <Hero />

        {/* Section 2: Subject Marquee */}
        <MarqueeSection />

        {/* Section 3: Interactive 3D Model Lab (Direct 3D Perception Sandbox) */}
        <Interactive3DLab />

        {/* Section 4: Gemma 4 Multi-Agent AI Intelligence Engine */}
        <AIIntelligence />

        {/* Section 5: Metrics Telemetry Analytics */}
        <Analytics />

        {/* Section 6: Edge Vision & Camera Privacy */}
        <SecuritySection />

        {/* Section 7: 3D Classroom Walkthrough */}
        <StoryCardShowcase />

        {/* Section 8: Spatial Classroom Journey Flow */}
        <ClassroomJourney />

        {/* Section 9: Fullscreen VidyaDrishti Footer */}
        <SexyFooter />
      </div>
    </>
  );
}
