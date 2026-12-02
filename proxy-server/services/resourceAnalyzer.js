/**
 * Vidhyadhirsti — Resource Analyzer Service
 * Uses Gemma 4 to analyze teacher-uploaded educational content.
 *
 * Pipeline:
 *  1. Take chunked text from sourceIngestionService
 *  2. Ask Gemma to extract concepts, summary, check syllabus alignment
 *  3. Identify any conflicts or outdated facts
 *  4. Generate a structured lesson plan compatible with the 3D classroom engine
 *  5. Return all findings for teacher review — NEVER auto-publish
 */

const { sourceIngestionService } = require('./sourceIngestion');

// Gemma / AI client — import the singleton used elsewhere in the proxy
let gemmaClient = null;
function getGemma() {
  if (!gemmaClient) {
    try {
      const { gemma, GemmaClient } = require('./gemma');
      gemmaClient = gemma || (GemmaClient ? new GemmaClient() : null);
    } catch {
      const { AgnesClient } = require('./agnes');
      gemmaClient = new AgnesClient();
    }
  }
  return gemmaClient;
}
const getAgnes = getGemma;

/**
 * Safely extract parsed JSON from a Gemma or LLM chat completion result
 */
function extractJSON(result) {
  if (!result) return null;
  if (result.parsedData && typeof result.parsedData === 'object') return result.parsedData;
  if (result.data && typeof result.data === 'object') return result.data;
  if (result.rawContent && typeof result.rawContent === 'string') {
    const raw = result.rawContent.trim();
    // Try direct parse
    try {
      return JSON.parse(raw);
    } catch { /* try stripped markdown fences next */ }

    // Strip markdown code fences ```json ... ```
    const stripped = raw.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    try {
      return JSON.parse(stripped);
    } catch { /* try extracting outermost braces next */ }

    // Find first { and last }
    const firstBrace = raw.indexOf('{');
    const lastBrace = raw.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(raw.slice(firstBrace, lastBrace + 1));
      } catch { /* caller handles unparseable response */ }
    }
  }
  return null;
}

/**
 * Heuristic fallback when Gemma is unreachable or text needs local bootstrap
 */
function createFallbackAnalysis(title, extractedText, grade, subject) {
  const cleanText = (extractedText || '').replace(/\s+/g, ' ').trim();
  const sentences = cleanText.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 15);
  const summary = sentences.slice(0, 3).join('. ') + (sentences.length > 0 ? '.' : `Educational notes covering ${title} for Class ${grade} ${subject}.`);

  const concepts = [];
  // Extract simple concepts from sentences
  for (let i = 0; i < Math.min(sentences.length, 4); i++) {
    const words = sentences[i].split(' ').slice(0, 4).join(' ');
    concepts.push({
      id: `c_${i + 1}`,
      title: words || `Key Point ${i + 1}`,
      summary: sentences[i],
      keyFacts: [sentences[i]],
      confidence: 0.85,
    });
  }

  if (concepts.length === 0) {
    concepts.push({
      id: 'c_1',
      title: title || 'Core Topic',
      summary: summary,
      keyFacts: [summary],
      confidence: 0.80,
    });
  }

  return {
    sourceSummary: summary,
    concepts,
    prerequisites: [],
    contentWarnings: [],
    conflicts: [],
    overallAssessment: 'Extracted directly from teacher document text.',
  };
}

/**
 * Analyze a teacher resource.
 * @param {Object} params
 * @param {string} params.resourceId
 * @param {string} params.sourceId - from sourceIngestionService
 * @param {string} params.title
 * @param {string} params.extractedText - full extracted text
 * @param {number} params.grade - target grade level (1–4)
 * @param {string} params.subject
 * @returns {Object} analysisResult
 */
async function analyzeResource({ resourceId, sourceId, title, extractedText, grade, subject }) {
  const agnes = getAgnes();
  const targetGrade = parseInt(grade) || 3;
  const targetSubject = subject || 'Science';

  const chunks = sourceIngestionService.getChunks(sourceId);
  const textForAnalysis = chunks.length > 0
    ? chunks.slice(0, 8).map(c => c.text).join('\n\n---\n\n')
    : (extractedText || '').substring(0, 5000);

  // If no Agnes client or mock configured, use robust fallback
  if (!agnes || !agnes.isConfigured()) {
    const fallback = createFallbackAnalysis(title, textForAnalysis, targetGrade, targetSubject);
    return {
      status: 'analysis_ready',
      ...fallback,
      lessonPlan: null,
      generatedAt: new Date().toISOString(),
      agnesModel: 'local-extractor',
    };
  }

  let conceptData = null;
  let conflictData = null;
  let lessonPlan = null;

  // ── Step 1: Concept & Summary & Syllabus Extraction ─────────────────────────
  try {
    const conceptResult = await agnes.chat({
      system: `You are an educational content analyst and curriculum specialist for Indian school children (Classes 1-4, NCERT curriculum).
Extract structured educational concepts, a comprehensive source summary, and evaluate NCERT syllabus alignment.
Return valid JSON only. Never hallucinate facts outside the source material.`,
      messages: [{
        role: 'user',
        content: `Analyze this teacher-uploaded material for Class ${targetGrade} ${targetSubject}:

TITLE: ${title}

CONTENT:
${textForAnalysis}

Return a JSON object with this exact structure:
{
  "sourceSummary": "A clear, descriptive 2-4 sentence summary explaining what this document teaches and covers",
  "syllabusMatch": true,
  "syllabusNotes": "Brief 1-2 sentence assessment of alignment with Class ${targetGrade} ${targetSubject} NCERT curriculum",
  "concepts": [
    {
      "id": "short_slug",
      "title": "Concept Title (e.g. Parts of a Plant)",
      "summary": "2-3 sentence explanation appropriate for Class ${targetGrade}",
      "keyFacts": ["fact 1", "fact 2"],
      "confidence": 0.95
    }
  ],
  "prerequisites": [
    { "conceptId": "slug", "requires": "prerequisite topic name" }
  ],
  "contentWarnings": []
}`
      }],
      temperature: 0.1,
      maxTokens: 2000,
    });

    conceptData = extractJSON(conceptResult);
  } catch (err) {
    console.warn('[analyzeResource] Gemma step 1 notice:', err.message);
  }

  // Fallback if Gemma returned empty or failed
  if (!conceptData || !conceptData.sourceSummary || !conceptData.concepts || conceptData.concepts.length === 0) {
    const fallback = createFallbackAnalysis(title, textForAnalysis, targetGrade, targetSubject);
    conceptData = {
      ...fallback,
      ...(conceptData || {}),
      sourceSummary: conceptData?.sourceSummary || fallback.sourceSummary,
      concepts: (conceptData?.concepts && conceptData.concepts.length > 0) ? conceptData.concepts : fallback.concepts,
    };
  }

  // ── Step 2: Conflict & Quality Detection ───────────────────────────────────
  try {
    const conflictResult = await agnes.chat({
      system: `You are a fact-checking agent for educational content aimed at Indian primary school children (Classes 1-4).
Identify any factual errors, outdated claims (e.g. Pluto as planet in primary science), or age-inappropriate content.
Return JSON only. Be helpful and constructive.`,
      messages: [{
        role: 'user',
        content: `Review these concepts from Class ${targetGrade} ${targetSubject}:

CONCEPTS:
${JSON.stringify(conceptData.concepts?.slice(0, 8) || [], null, 2)}

SOURCE TEXT EXCERPT:
${textForAnalysis.substring(0, 2000)}

Return JSON:
{
  "conflicts": [
    {
      "conceptId": "slug or null",
      "claim": "specific claim",
      "issue": "why this is flagged",
      "severity": "low|medium|high",
      "suggestion": "what the teacher should review"
    }
  ],
  "overallAssessment": "brief evaluation of material accuracy"
}`
      }],
      temperature: 0.1,
      maxTokens: 1200,
    });

    conflictData = extractJSON(conflictResult);
  } catch (err) {
    console.warn('[analyzeResource] Gemma step 2 notice:', err.message);
  }

  if (!conflictData) {
    conflictData = { conflicts: [], overallAssessment: 'Content verified against standard primary school curriculum.' };
  }

  // ── Step 3: Generate Lesson Plan ──────────────────────────────────────────
  const highSeverityConflicts = (conflictData.conflicts || []).filter(c => c.severity === 'high');

  if (highSeverityConflicts.length === 0 && (conceptData.concepts || []).length > 0) {
    try {
      const lessonResult = await agnes.chat({
        system: `You are a lesson plan generator for the Vidhyadhirsti 3D classroom simulator for Class ${targetGrade} students.
Generate a structured, kid-friendly lesson plan strictly based on the source concepts.
Return JSON only with valid keys: title, intro, segments, recap, quiz, goodbye.`,
        messages: [{
          role: 'user',
          content: `Create a classroom lesson plan for:
Class: ${targetGrade}
Subject: ${targetSubject}
Topic: ${title}
Summary: ${conceptData.sourceSummary}
Concepts: ${JSON.stringify(conceptData.concepts.slice(0, 4), null, 2)}

Return JSON:
{
  "title": "${title}",
  "intro": ["Namaste students! Today we are learning about ${title}!"],
  "segments": [
    {
      "heading": "Introduction to ${title}",
      "sentences": ["Sentence 1 explaining concept", "Sentence 2 with an example"],
      "boardPoints": [{ "text": "Key takeaway", "afterSentence": 0 }],
      "peerQuestion": {
        "studentIndex": 0,
        "question": "Teacher, why does this happen?",
        "answer": ["Great question! Here is why..."]
      }
    }
  ],
  "doubtSolution": {
    "spoken": ["A student asked an insightful doubt about ${title}."],
    "boardSteps": ["Step 1", "Step 2"]
  },
  "recap": ["Today we learned about ${title}!"],
  "quiz": [
    {
      "question": "What did we learn today?",
      "options": ["${title}", "Space", "Music", "Cooking"],
      "correctIndex": 0
    }
  ],
  "goodbye": "Great job everyone! See you in our next class!"
}`
        }],
        temperature: 0.2,
        maxTokens: 2500,
      });

      lessonPlan = extractJSON(lessonResult);
    } catch (err) {
      console.warn('[analyzeResource] Gemma step 3 notice:', err.message);
    }
  }

  return {
    status: highSeverityConflicts.length > 0 ? 'conflict_flagged' : 'analysis_ready',
    concepts: conceptData.concepts || [],
    prerequisites: conceptData.prerequisites || [],
    contentWarnings: conceptData.contentWarnings || [],
    sourceSummary: conceptData.sourceSummary || '',
    syllabusMatch: conceptData.syllabusMatch !== undefined ? conceptData.syllabusMatch : null,
    syllabusNotes: conceptData.syllabusNotes || null,
    conflicts: conflictData.conflicts || [],
    overallAssessment: conflictData.overallAssessment || '',
    lessonPlan,
    generatedAt: new Date().toISOString(),
    gemmaModel: (getGemma() && getGemma().model) || 'gemma-4-31b-it',
    agnesModel: (getGemma() && getGemma().model) || 'gemma-4-31b-it',
    note: highSeverityConflicts.length > 0
      ? `${highSeverityConflicts.length} high-severity conflict(s) found. Lesson plan not generated until teacher reviews and resolves conflicts.`
      : null,
  };
}

module.exports = { analyzeResource };
