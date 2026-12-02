/**
 * Deterministic Offline NCERT Doubt & Solar Tour Resolver
 * Guarantees child-safe, structured, age-appropriate explanations (Classes 1-4)
 * with zero external API dependencies when cloud LLM keys are absent or offline.
 */

"use strict";

const UNSAFE_WORDS_RE =
  /\b(fuck|shit|bitch|asshole|bastard|dick|cock|pussy|porn|nude|sex|kill yourself|suicide|chutiya|madarchod|behenchod|bhosdike|randi)\b/i;

const DOUBT_TOPICS = [
  {
    keywords: ["orbit", "gravity", "solar", "planet", "sun", "mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune", "moon"],
    spoken: [
      "The huge Sun pulls gently on every planet using an invisible force called gravity.",
      "Just like spinning a ball tied to a string, gravity keeps planets moving in smooth paths called orbits.",
      "Our Earth is the third planet from the Sun and takes one whole year to complete a trip around it!",
    ],
    simplerSpoken: [
      "Imagine tying a toy ball to a string and holding the center.",
      "The Sun acts like your hand holding the string gently.",
      "Gravity pulls just enough so planets keep spinning safely without flying away!",
    ],
    boardSteps: [
      "Sun sits at the center of our Solar System",
      "Gravity = invisible pull toward the Sun",
      "Orbit = curved path around the Sun",
      "Earth takes 365 days for 1 full orbit",
    ],
  },
  {
    keywords: ["fraction", "half", "quarter", "numerator", "denominator", "equal part", "whole", "divide"],
    spoken: [
      "A fraction simply means sharing one whole thing into equal fair parts!",
      "The bottom number is the denominator, showing how many equal pieces we cut altogether.",
      "The top number is the numerator, counting how many pieces we pick.",
    ],
    simplerSpoken: [
      "Imagine cutting one warm chapati or pizza into two equal halves.",
      "Each fair piece is written as one by two, or one-half!",
      "Bottom number = total equal cuts; top number = pieces on your plate.",
    ],
    boardSteps: [
      "Fraction = Part / Whole",
      "Numerator (Top) = Pieces chosen",
      "Denominator (Bottom) = Total equal parts",
      "Example: 1/2 means 1 of 2 fair pieces",
    ],
  },
  {
    keywords: ["plant", "leaf", "leaves", "root", "seed", "photosynthesis", "germination", "flower", "tree"],
    spoken: [
      "Green plants are amazing chefs that cook their own food right inside their leaves!",
      "Their roots drink water from soil, while leaves catch bright sunlight and fresh air.",
      "This sunlight cooking process is called photosynthesis, and it keeps plants tall and healthy.",
    ],
    simplerSpoken: [
      "Think of a green leaf as a tiny solar kitchen!",
      "Roots sip water like a straw, and sunlight powers the kitchen.",
      "Together they make plant food and clean fresh oxygen for us!",
    ],
    boardSteps: [
      "Roots = Drink water and hold soil",
      "Stem = Carries water up to leaves",
      "Leaves = Use sunlight + air + water",
      "Result = Food for plant + fresh oxygen",
    ],
  },
  {
    keywords: ["water cycle", "rain", "cloud", "evaporation", "condensation", "steam", "ice", "liquid"],
    spoken: [
      "Sunlight warms water in ponds and oceans until tiny invisible droplets rise up as vapour!",
      "High in the cool sky, water vapour joins together to form fluffy clouds.",
      "When clouds grow heavy, droplets fall back as rain to fill rivers again!",
    ],
    simplerSpoken: [
      "Sun heats puddle water so it floats up into the sky like invisible steam.",
      "Up in the chilly sky, droplets hug together into a cloud.",
      "Too many droplets fall down as happy raindrops!",
    ],
    boardSteps: [
      "1. Sun warms water -> Evaporation",
      "2. Cool sky makes clouds -> Condensation",
      "3. Heavy clouds drop rain -> Precipitation",
      "Water travels in a continuous circle!",
    ],
  },
  {
    keywords: ["add", "plus", "subtract", "minus", "multiply", "times", "table", "place value", "tens", "ones"],
    spoken: [
      "Numbers become super easy when we group them into tidy tens and single ones!",
      "When adding or subtracting, always line up the ones column first and work neatly leftwards.",
      "Multiplication is just a speedy shortcut for adding equal groups together!",
    ],
    simplerSpoken: [
      "Imagine counting pencils by bundling ten pencils with one rubber band.",
      "Bundles sit on the left as tens, and loose pencils sit on the right as ones!",
      "Add loose ones first, then add your bundles of ten.",
    ],
    boardSteps: [
      "Group big numbers into Tens and Ones",
      "Always start from the Ones place",
      "Multiply = Fast repeated addition",
      "Example: 3 x 4 means 4 + 4 + 4 = 12",
    ],
  },
  {
    keywords: ["noun", "verb", "adjective", "grammar", "sentence", "vowel", "letter", "word"],
    spoken: [
      "Every clear sentence works like a team where different words play helpful roles!",
      "Nouns name a person, place, animal, or thing, while verbs show the exciting action.",
      "Adjectives are describing words that add colour, size, and life to nouns.",
    ],
    simplerSpoken: [
      "A noun is a naming word, like dog, school, or mango.",
      "A verb is an action word, like jump, read, or smile.",
      "Put them together and you build a complete story!",
    ],
    boardSteps: [
      "Noun = Naming word (dog, school, mango)",
      "Verb = Action word (run, read, smile)",
      "Adjective = Describing word (happy, blue)",
      "Example: The happy dog runs fast.",
    ],
  },
];

const OFF_TOPIC_HINTS = [
  {
    keywords: ["cricket", "football", "soccer", "ipl", "kohli", "dhoni", "sachin"],
    answer: "Cricket and football are joyful outdoor sports that build teamwork, speed, and focus.",
  },
  {
    keywords: ["cartoon", "movie", "game", "minecraft", "mario"],
    answer: "Fun games and stories spark creativity, especially when balanced neatly with school learning!",
  },
];

function resolveOfflineDoubt({
  question = "",
  topic = "our lesson",
  classLevel = 3,
  teacherName = "Miss Anaya",
  studentName = "",
  reexplain = false,
} = {}) {
  const cleanQuestion = String(question || "").trim();
  const cleanTopic = String(topic || "today's lesson").trim();
  const prefix = studentName ? `${studentName}, ` : "";

  if (UNSAFE_WORDS_RE.test(cleanQuestion)) {
    return {
      spoken: [
        "Oh my, I think I heard something that does not belong in our classroom today.",
        "In our class, we always use kind, respectful words — that is our golden rule.",
        "I know you are a wonderful student, and I am sure you will choose kinder words.",
      ],
      boardSteps: [],
      isOffTopic: false,
      isInappropriate: true,
      returnLine: `Now let us return happily to our lesson on ${cleanTopic}!`,
    };
  }

  const hay = `${cleanQuestion} ${cleanTopic}`.toLowerCase();

  for (const hint of OFF_TOPIC_HINTS) {
    if (hint.keywords.some((kw) => cleanQuestion.toLowerCase().includes(kw)) && !cleanTopic.toLowerCase().includes(hint.keywords[0])) {
      return {
        spoken: [
          `${prefix}${hint.answer}`,
          "You will get to explore even more activities like this after our class time!",
          `For now, let us keep exploring ${cleanTopic} together!`,
        ],
        boardSteps: [],
        isOffTopic: true,
        isInappropriate: false,
        returnLine: `Now, let us continue our exciting lesson on ${cleanTopic}!`,
      };
    }
  }

  for (const entry of DOUBT_TOPICS) {
    if (entry.keywords.some((kw) => hay.includes(kw))) {
      const chosen = reexplain ? entry.simplerSpoken : entry.spoken;
      return {
        spoken: [
          `${prefix}${reexplain ? `let me explain that more simply for Class ${classLevel}!` : "that is a wonderful question!"}`,
          ...chosen,
        ],
        boardSteps: entry.boardSteps,
        isOffTopic: false,
        isInappropriate: false,
        returnLine: "",
      };
    }
  }

  return {
    spoken: [
      `${prefix}${reexplain ? "let us look at this with an even simpler everyday example!" : `${teacherName} loves how curious you are!`}`,
      `When studying ${cleanTopic}, start by noticing the main idea and breaking it into tiny steps.`,
      "Every big Class " + classLevel + " concept becomes clear once we compare what stays the same and what changes!",
    ],
    boardSteps: [
      `Topic: ${cleanTopic.slice(0, 32)}`,
      "Step 1: Spot the key idea",
      "Step 2: Connect with an everyday example",
      "Step 3: Check your answer step by step",
    ],
    isOffTopic: false,
    isInappropriate: false,
    returnLine: "",
  };
}

module.exports = {
  resolveOfflineDoubt,
};
