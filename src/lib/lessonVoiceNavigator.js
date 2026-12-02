/**
 * lessonVoiceNavigator.js
 *
 * E06: Voice-first lesson navigation, structured whiteboard description,
 * accessible quiz option reading & unambiguous matching.
 */

export const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

/**
 * Builds a strict, structured verbal description of the whiteboard and any attached visual diagram.
 * Adheres strictly to structured lesson data (board.title, board.lines, boardAnim, boardSteps).
 * Does NOT invent absent visual details or hallucinate visual attributes not in the plan.
 *
 * @param {Object} params
 * @param {Object} params.board - { title: string, lines: string[] }
 * @param {Object} [params.boardAnim] - { kind: string, items: string[], caption: string }
 * @param {string[]} [params.boardSteps] - step by step solution strings if in doubt mode
 * @param {string} [params.phase] - current lesson phase
 * @param {string} [params.segmentHeading] - current segment heading
 * @returns {{ hasData: boolean, text: string }}
 */
export function describeWhiteboardData({ board, boardAnim, boardSteps, phase, segmentHeading }) {
  const parts = [];
  const title = (board?.title || segmentHeading || "").trim();
  if (title) {
    parts.push(`Whiteboard title: "${title}".`);
  }

  const lines = (board?.lines || []).filter(Boolean);
  if (lines.length > 0) {
    const cleanLines = lines.map((l) => l.replace(/^[•\-\d.]+\s*/, "").trim()).filter(Boolean);
    if (cleanLines.length > 0) {
      parts.push(`Notes on board: ${cleanLines.join("; ")}.`);
    }
  }

  if (boardAnim) {
    const kind = boardAnim.kind || "concept visual";
    const caption = (boardAnim.caption || "").trim();
    const items = Array.isArray(boardAnim.items) ? boardAnim.items.filter(Boolean) : [];

    let visualDesc = `Diagram: A ${kind} diagram.`;
    if (caption) visualDesc += ` Caption: "${caption}".`;
    if (items.length > 0) visualDesc += ` Depicted elements: ${items.join(", ")}.`;
    parts.push(visualDesc);
  }

  if (phase === "whiteboard" && Array.isArray(boardSteps) && boardSteps.length > 0) {
    parts.push(`Solution steps: ${boardSteps.join("; ")}.`);
  }

  if (parts.length === 0) {
    return {
      hasData: false,
      text: "The whiteboard currently has no diagram or notes for this segment. A teacher-authored description can be added.",
    };
  }

  return {
    hasData: true,
    text: parts.join(" "),
  };
}

/**
 * Matches user voice input to a quiz option unambiguously.
 * Returns:
 *  { status: 'MATCHED', selectedIndex, optionLetter, optionText }
 *  { status: 'AMBIGUOUS', matchedIndices, reason }
 *  { status: 'NO_MATCH', reason }
 *
 * @param {string} transcript - student speech input
 * @param {string[]} options - list of quiz options
 * @returns {Object}
 */
export function matchQuizOption(transcript, options) {
  if (!Array.isArray(options) || options.length === 0) {
    return { status: "NO_MATCH", reason: "No active quiz options" };
  }

  const clean = (transcript || "").toLowerCase().trim();
  if (!clean) {
    return { status: "NO_MATCH", reason: "Empty voice input" };
  }

  // 1. Direct letter / identifier match ("option a", "a", "choice a", "letter a")
  const letterMatch = clean.match(/(?:option|choice|letter|answer)?\s*([a-f])\b/i);
  if (letterMatch) {
    const letter = letterMatch[1].toUpperCase();
    const idx = OPTION_LETTERS.indexOf(letter);
    if (idx >= 0 && idx < options.length) {
      return {
        status: "MATCHED",
        selectedIndex: idx,
        optionLetter: letter,
        optionText: options[idx],
      };
    }
  }

  // 2. Ordinal matching ("first", "second", "third", "fourth")
  const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth"];
  for (let i = 0; i < ordinals.length; i++) {
    if (clean.includes(ordinals[i]) && i < options.length) {
      return {
        status: "MATCHED",
        selectedIndex: i,
        optionLetter: OPTION_LETTERS[i],
        optionText: options[i],
      };
    }
  }

  // 3. Numeric match ("option 1", "1", "choice 2")
  const numMatch = clean.match(/(?:option|choice|number)?\s*([1-6])\b/);
  if (numMatch) {
    const idx = parseInt(numMatch[1], 10) - 1;
    if (idx >= 0 && idx < options.length) {
      return {
        status: "MATCHED",
        selectedIndex: idx,
        optionLetter: OPTION_LETTERS[idx],
        optionText: options[idx],
      };
    }
  }

  // 4. Exact text or substring match against options
  const matches = [];
  options.forEach((opt, idx) => {
    const optClean = String(opt).toLowerCase().trim();
    if (optClean === clean || (clean.length > 2 && optClean.includes(clean)) || (optClean.length > 2 && clean.includes(optClean))) {
      matches.push(idx);
    }
  });

  if (matches.length === 1) {
    const idx = matches[0];
    return {
      status: "MATCHED",
      selectedIndex: idx,
      optionLetter: OPTION_LETTERS[idx],
      optionText: options[idx],
    };
  }

  if (matches.length > 1) {
    return {
      status: "AMBIGUOUS",
      matchedIndices: matches,
      reason: `Matches multiple options: ${matches.map((i) => `Option ${OPTION_LETTERS[i]} (${options[i]})`).join(", ")}`,
    };
  }

  return {
    status: "NO_MATCH",
    reason: "No matching option found for voice input",
  };
}

/**
 * Synthesizes accessible spoken prompt for quiz question and choices.
 *
 * @param {string} question
 * @param {string[]} options
 * @returns {string}
 */
export function formatQuizSpokenPrompt(question, options) {
  const choices = (options || [])
    .map((opt, i) => `Option ${OPTION_LETTERS[i] || i + 1}: ${opt}`)
    .join(". ");
  return `Quiz question: ${question}. The choices are: ${choices}. Say your choice, like Option A or Option B.`;
}
