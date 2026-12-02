/**
 * Inclusive Visual & Haptic Notification Engine
 * Supports students with hearing, mobility, or communication difficulties
 * via Web Vibration API cadences, pseudonymous help signals, and visual status alerts.
 */

export const HAPTIC_PATTERNS = {
  requestSent: [120],
  teacherAcknowledged: [200, 100, 200],
  lessonStep: [80, 50, 80, 50, 80],
  sensoryBreak: [150, 80, 150],
};

export const ASSISTANCE_PRESETS = [
  {
    id: "help",
    emoji: "🙋",
    label: "Need Help",
    ariaLabel: "Silently request teacher help",
    priority: "high",
    alertType: "info",
    ackTitle: "Teacher Acknowledged",
    ackMessage: "Help is on the way — take your time!",
  },
  {
    id: "repeat",
    emoji: "🔁",
    label: "Repeat",
    ariaLabel: "Ask teacher to repeat the explanation",
    priority: "normal",
    alertType: "info",
    ackTitle: "Repeating Concept",
    ackMessage: "Teacher is re-explaining the concept step-by-step.",
  },
  {
    id: "slow",
    emoji: "🐢",
    label: "Slow Down",
    ariaLabel: "Slow down teacher speaking pace",
    priority: "normal",
    alertType: "info",
    ackTitle: "Pace Adjusted",
    ackMessage: "Teacher pace slowed down for comfortable listening.",
  },
  {
    id: "break",
    emoji: "⏸",
    label: "Take Break",
    ariaLabel: "Take a calm sensory break",
    priority: "high",
    alertType: "break",
    ackTitle: "Sensory Break",
    ackMessage: "Class paused — breathe and rest whenever you need.",
  },
];

/**
 * Derive a deterministic, privacy-preserving pseudonymous student code
 * so real learner names never appear in shared alert feeds.
 */
export function buildPseudonymousCode(rawId = "Explorer") {
  const input = String(rawId || "Explorer");
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(4, "0").slice(0, 4);
  return `Learner-${hex}`;
}

/**
 * Trigger a browser vibration pattern safely when supported (Android Chrome / compatible devices).
 */
export function triggerHaptic(patternKey = "requestSent") {
  const pattern = HAPTIC_PATTERNS[patternKey] || HAPTIC_PATTERNS.requestSent;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      return Boolean(navigator.vibrate(pattern));
    }
  } catch {
    // Vibration unavailable or blocked in desktop/iOS browsers — visual cues remain active
  }
  return false;
}

/**
 * Create a structured, privacy-safe help request payload.
 */
export function createAssistanceSignal({ presetId = "help", studentIdentity = "Explorer", topic = "" }) {
  const preset = ASSISTANCE_PRESETS.find((p) => p.id === presetId) || ASSISTANCE_PRESETS[0];
  return {
    id: `AST_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: preset.id,
    priority: preset.priority,
    pseudonym: buildPseudonymousCode(studentIdentity),
    topic: String(topic || "").slice(0, 120),
    createdAt: Date.now(),
    acknowledged: false,
  };
}
