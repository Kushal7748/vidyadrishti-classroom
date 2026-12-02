/**
 * VidyaDrishti — Child-Safe Content Filter
 *
 * Two-tier safety system for a Class 1–4 (ages 6-10) virtual classroom:
 *
 * Tier 1 (client-side, instant): Catches obvious bad/vulgar words before any
 *   API call is made. Teacher speaks an immediate, warm-but-firm response.
 *   No latency, no API cost, no chance of AI seeing the content.
 *
 * Tier 2 (server-side AI): Catches subtle, creative, or coded inappropriate
 *   content that the word list misses (e.g. "what does the 'b' word mean?").
 *   AI returns isInappropriate: true with a teacher-appropriate spoken response.
 *
 * Teacher responses are modelled on how a real Indian primary school teacher
 * would respond — warm, firm, non-shaming, redirect to positive behaviour.
 *
 * NEVER store, log, or transmit the flagged text.
 */

// ─── Tier 1 word/pattern list ─────────────────────────────────────────────────
// Patterns are checked case-insensitively against the full question string.
// Keep this list maintainable — catch roots, not every variant.
const BAD_PATTERNS = [
  // English vulgar/profane roots
  /\bf+u+c+k/i, /\bs+h+i+t/i, /\bb+i+t+c+h/i, /\ba+s+s+h+o+l/i,
  /\bd+a+m+n/i, /\bb+a+s+t+a+r+d/i, /\bc+u+n+t/i, /\bd+i+c+k/i,
  /\bp+u+s+s+y/i, /\bc+o+c+k/i, /\bb+o+o+b/i, /\bb+o+n+e+r/i,
  /\bs+e+x/i, /\bp+o+r+n/i, /\bn+u+d+e/i, /\bn+a+k+e+d/i,
  /\bk+i+l+l\s+(me|you|her|him|them|teacher)/i,
  /\bi\s+hate\s+(you|teacher|school|class)/i,
  /\bstup+id/i, /\bidiot/i, /\bdum+b/i, /\bloser/i,
  /\bm+o+r+o+n/i, /\br+e+t+a+r+d/i,
  // Hindi/transliterated common terms (romanised — strict word boundaries to avoid matching words like "land", "Gandhi", "salad")
  /\bbh+en+ch+od\b/i, /\bm+ad+a+r+ch+od\b/i, /\bs+a+l+a+\b/i,
  /\bg+a+n+d+u+\b/i, /\bl+a+u+n+d+a?\b/i, /\bch+u+t+i+y+a*\b/i, /\bbh+o+s+d+i*\b/i,
  /\bh+a+r+a+m+i+\b/i, /\bk+a+m+e+e+n+a+\b/i,
  // Threatening or self-harm patterns
  /\bkill\s+myself/i, /\bwant\s+to\s+die/i, /\bsuicid/i,
  // Deliberately nonsensical spam (repeated characters/symbols test)
  /(.)\1{6,}/, // same char 7+ times e.g. "aaaaaaaaa"
];

// ─── Real-teacher warning responses ──────────────────────────────────────────
// Rotated so the same response isn't always heard. All child-appropriate.
const TEACHER_WARNINGS = [
  [
    "Oh dear, that is not the kind of language we use in our classroom.",
    "We always speak with kindness and respect — to each other and to our teacher.",
    "I know you are a good student, and good students use good words.",
    "Now, let us focus on our lesson and show everyone how brilliant we are!",
  ],
  [
    "Hmm, I heard something that does not belong in our classroom today.",
    "In this class, we treat every word like a gift — we only give nice ones.",
    "Words have power, dear. Let us use them to learn and grow, not to hurt.",
    "Take a deep breath, smile, and let us get back to our wonderful lesson!",
  ],
  [
    "That is something a real student would never say in front of their teacher!",
    "Our classroom is a happy, safe, and respectful place for everyone.",
    "I am sure you did not mean to say that — let us forget it and move forward.",
    "Raise your hand if you have a real question about our lesson — I am all ears!",
  ],
  [
    "Oh my! That is not something we discuss in school, dear.",
    "A good student knows that classroom time is for learning, not for silly words.",
    "Your brain is meant for amazing things — let us use it for something brilliant.",
    "Now, shall we get back to our lesson? There is so much more to discover!",
  ],
  [
    "I think someone is trying to test the teacher today!",
    "But I am afraid that kind of language earns a very disappointed look from me.",
    "In our classroom, we speak with respect — that is our golden rule.",
    "Now come on, let us be the brilliant students I know you are!",
  ],
];

let warningIndex = 0;

/**
 * Checks if the text contains inappropriate content using the client-side filter.
 * Returns { flagged: boolean, tier: 'client'|null, responses: string[]|null }
 */
export function clientSideCheck(text) {
  if (!text || typeof text !== "string") return { flagged: false };
  const cleaned = text.trim();
  if (!cleaned) return { flagged: false };

  for (const pattern of BAD_PATTERNS) {
    if (pattern.test(cleaned)) {
      // Pick next warning set (rotate so it doesn't feel robotic)
      const responses = TEACHER_WARNINGS[warningIndex % TEACHER_WARNINGS.length];
      warningIndex++;
      return {
        flagged: true,
        tier: "client",
        responses,
        returnLine: "Now, let us get back to our lesson and show everyone what great learners we are!",
      };
    }
  }

  return { flagged: false };
}

/**
 * Returns true if the AI's isInappropriate flag is set.
 * Centralised so we have one place to check both tiers.
 */
export function isAIFlaggedInappropriate(data) {
  return Boolean(data?.isInappropriate);
}

/**
 * Picks a warning response set for server-flagged content
 * (AI already generated the spoken array, but we may supplement it).
 */
export function getServerWarningFallback() {
  const responses = TEACHER_WARNINGS[warningIndex % TEACHER_WARNINGS.length];
  warningIndex++;
  return responses;
}

