#!/usr/bin/env node
/**
 * E02 — Voice Audition Script
 *
 * Usage:
 *   SARVAM_API_KEY=your_key node tools/sarvam_voice_audition.cjs [en-IN|hi-IN|kn-IN]
 *
 * Synthesizes a fixed set of educational samples across speakers and saves
 * results to ./audition_output/<lang>/<speaker>/<index>.wav
 * Prints a comparison table: latency, audio size, status.
 *
 * Purpose: Let educators/teachers compare voice personas blind-coded before
 * committing to a default. DO NOT use this to choose a voice based solely on
 * personal preference — get at least a few teacher/learner evaluations.
 *
 * NOTE: Requires SARVAM_API_KEY set in environment.
 *       Run from the project root.
 */

"use strict";

const fs = require("fs");
const path = require("path");
// Auto-load proxy-server/.env if not passed via shell
const envPath = path.resolve(__dirname, "../proxy-server/.env");
if (fs.existsSync(envPath)) {
  const dotenv = require("../proxy-server/node_modules/dotenv");
  dotenv.config({ path: envPath });
}
const { SarvamTTSProvider, KNOWN_SARVAM_SPEAKERS } = require("../proxy-server/services/sarvamTTSProvider");

const TARGET_LANG = process.argv[2] || "en-IN";
const API_KEY = process.env.SARVAM_API_KEY;

if (!API_KEY) {
  console.error("\n❌ SARVAM_API_KEY not set in environment.");
  console.error("   Set it with: SARVAM_API_KEY=your_key node tools/sarvam_voice_audition.cjs\n");
  process.exit(1);
}

// ── Educational sample sentences (identical across voices for fair comparison) ──
const SAMPLES = {
  "en-IN": [
    "Good morning class! Today we will learn about fractions.",
    "One-half means dividing something into two equal parts.",
    "The Earth takes 365 days to go around the Sun.",
    "Can you tell me what 3 plus 4 equals?",
    "Excellent! 3 plus 4 equals 7. Well done!",
    "There are 100 centimetres in one metre.",
    "Let us look at the water cycle together.",
    "17th August 2024. Remember this date for your test.",
    "Today's lesson: Fractions, decimals and percentages.",
    "If Priya has 8 apples and gives 3 to Rahul, how many does she have?",
  ],
  "hi-IN": [
    "सुप्रभात! आज हम भिन्न संख्याएँ सीखेंगे।",
    "आधा मतलब किसी चीज़ को दो बराबर भागों में बाँटना।",
    "पृथ्वी सूरज के चारों ओर 365 दिनों में एक चक्कर लगाती है।",
    "क्या आप बता सकते हैं 3 और 4 को जोड़ने पर क्या होता है?",
    "शाबाश! 3 और 4 को जोड़ने पर 7 होता है।",
    "एक मीटर में 100 सेंटीमीटर होते हैं।",
    "चलो जल-चक्र को मिलकर समझते हैं।",
    "17 अगस्त 2024. यह तारीख याद रखें।",
    "आज का पाठ: भिन्न, दशमलव और प्रतिशत।",
    "प्रिया के पास 8 सेब हैं। वह राहुल को 3 दे देती है। अब कितने बचे?",
  ],
  "kn-IN": [
    "ಶುಭೋದಯ! ಇಂದು ನಾವು ಭಿನ್ನರಾಶಿಗಳನ್ನು ಕಲಿಯಲಿದ್ದೇವೆ.",
    "ಅರ್ಧ ಎಂದರೆ ಒಂದು ವಸ್ತುವನ್ನು ಎರಡು ಸಮಾನ ಭಾಗಗಳಾಗಿ ಮಾಡುವುದು.",
    "ಭೂಮಿಯು ಸೂರ್ಯನ ಸುತ್ತ ಒಂದು ಸುತ್ತು ಹಾಕಲು 365 ದಿನಗಳು ಬೇಕಾಗುತ್ತದೆ.",
    "3 ಮತ್ತು 4ರ ಮೊತ್ತ ಎಷ್ಟು ಎಂದು ಹೇಳಬಲ್ಲಿರಾ?",
    "ಶಾಬಾಷ್! 3 ಮತ್ತು 4ರ ಮೊತ್ತ 7.",
    "ಒಂದು ಮೀಟರ್‌ನಲ್ಲಿ 100 ಸೆಂಟಿಮೀಟರ್ ಇರುತ್ತದೆ.",
    "ಜಲಚಕ್ರವನ್ನು ಒಟ್ಟಿಗೆ ನೋಡೋಣ.",
    "17 ಆಗಸ್ಟ್ 2024. ಪರೀಕ್ಷೆಗಾಗಿ ಈ ದಿನಾಂಕ ನೆನಪಿಟ್ಟುಕೊಳ್ಳಿ.",
    "ಇಂದಿನ ಪಾಠ: ಭಿನ್ನರಾಶಿ, ದಶಮಾಂಶ ಮತ್ತು ಶೇಕಡಾ.",
    "ಪ್ರಿಯಳ ಬಳಿ 8 ಸೇಬುಗಳಿವೆ. ಅವಳು ರಾಹುಲ್‌ಗೆ 3 ಕೊಟ್ಟಳು. ಎಷ್ಟು ಉಳಿಯಿತು?",
  ],
};

async function auditionSpeaker(provider, speaker, samples, lang, outDir) {
  const speakerDir = path.join(outDir, speaker);
  fs.mkdirSync(speakerDir, { recursive: true });

  const rows = [];
  for (let i = 0; i < samples.length; i++) {
    const startMs = Date.now();
    const result = await provider.synthesize({
      text: samples[i],
      language: lang,
      voiceId: speaker,
      requestId: `audition-${speaker}-${i}`,
      pace: 0.85,
    });
    const latencyMs = Date.now() - startMs;

    if (result.status === "ok" && result.audio) {
      const buf = Buffer.from(result.audio, "base64");
      const wavPath = path.join(speakerDir, `sample_${i + 1}.wav`);
      fs.writeFileSync(wavPath, buf);
      rows.push({
        index: i + 1,
        speaker,
        lang,
        latencyMs,
        audioKB: (buf.length / 1024).toFixed(1),
        status: "ok",
        wavPath,
      });
    } else {
      rows.push({
        index: i + 1,
        speaker,
        lang,
        latencyMs,
        audioKB: 0,
        status: result.status,
        error: result.error,
      });
    }
  }
  return rows;
}

async function main() {
  const samples = SAMPLES[TARGET_LANG];
  if (!samples) {
    console.error(`No samples defined for language: ${TARGET_LANG}`);
    console.error(`Available: ${Object.keys(SAMPLES).join(", ")}`);
    process.exit(1);
  }

  const provider = new SarvamTTSProvider({ apiKey: API_KEY });
  const outDir = path.join(__dirname, "..", "audition_output", TARGET_LANG);
  fs.mkdirSync(outDir, { recursive: true });

  // Run a subset of speakers to keep costs low (all 10 samples × N speakers)
  // Adjust SPEAKERS_TO_TEST as needed for the language
  const SPEAKERS_TO_TEST = KNOWN_SARVAM_SPEAKERS.slice(0, 6);

  console.log(`\n🔊 Sarvam Voice Audition — ${TARGET_LANG}`);
  console.log(`   Speakers: ${SPEAKERS_TO_TEST.join(", ")}`);
  console.log(`   Samples: ${samples.length} per speaker`);
  console.log(`   Output: ${outDir}\n`);

  const allResults = [];
  for (const speaker of SPEAKERS_TO_TEST) {
    process.stdout.write(`  Testing speaker '${speaker}'... `);
    const rows = await auditionSpeaker(provider, speaker, samples, TARGET_LANG, outDir);
    const ok = rows.filter((r) => r.status === "ok").length;
    const avgLatency = (rows.reduce((sum, r) => sum + r.latencyMs, 0) / rows.length).toFixed(0);
    console.log(`${ok}/${rows.length} ok, avg ${avgLatency}ms`);
    allResults.push(...rows);
  }

  // Summary table
  const reportPath = path.join(outDir, "AUDITION_REPORT.md");
  const header = "| Speaker | Sample # | Status | Latency ms | Audio KB | Notes |\n|---|---|---|---|---|---|";
  const tableRows = allResults.map((r) =>
    `| ${r.speaker} | ${r.index} | ${r.status} | ${r.latencyMs} | ${r.audioKB || "-"} | ${r.error || ""} |`
  );

  const report = `# Sarvam Voice Audition Report\n\n**Language:** ${TARGET_LANG}  \n**Date:** ${new Date().toISOString()}  \n**Model:** ${process.env.SARVAM_TTS_MODEL || "bulbul:v1"}  \n**Pace:** 0.85 (candidate instructional)  \n\n> This report is for internal teacher/educator review only.  \n> Choose the final voice based on teacher + learner evaluations, not personal preference alone.  \n> Do not commit audio files or this report to the repository.\n\n## Results\n\n${header}\n${tableRows.join("\n")}\n\n## Next Steps\n\n1. Listen to each speaker's samples in order.\n2. Rate each speaker for: pronunciation, warmth, intelligibility on phone speakers, pace, age-appropriateness.\n3. Get at least 2 teacher and 2 learner evaluations.\n4. Set SARVAM_TTS_DEFAULT_VOICE in .env after evaluation is complete.\n5. Do NOT call this "best voice" until evaluated.\n`;

  fs.writeFileSync(reportPath, report);
  console.log(`\n✅ Audition complete. Report: ${reportPath}`);
  console.log("   Audio files saved to:", outDir);
  console.log("   Next: share samples with teachers for blind evaluation.\n");
}

main().catch((err) => {
  console.error("Audition failed:", err.message);
  process.exit(1);
});
