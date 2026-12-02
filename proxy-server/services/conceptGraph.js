/**
 * Concept Graph & Curriculum Mapping Service (HR26-AI-01 Phase 05)
 *
 * Implements:
 * - Prerequisite-aware Directed Acyclic Graph (DAG) for curriculum concepts.
 * - Topological sort & cycle detection.
 * - Transitive prerequisite closure (“What must be understood before X?”).
 * - Forward dependency propagation.
 * - Topic-to-concept mapping for existing curriculum topics.
 */

class ConceptGraph {
  constructor() {
    this.nodes = new Map(); // id -> ConceptNode
    this.edges = []; // { from, to, relationship, weight }
  }

  /**
   * Register a concept in the graph
   */
  addConcept(concept) {
    if (!concept || !concept.id) {
      throw new Error("Concept must have an id");
    }
    if (this.nodes.has(concept.id)) {
      throw new Error(`Duplicate concept ID: ${concept.id}`);
    }

    const node = {
      id: concept.id,
      name: concept.name || concept.title,
      subject: concept.subject,
      grade: concept.grade,
      description: concept.description || "",
      difficulty: concept.difficulty || "medium",
      lessonObjective: concept.lessonObjective || "",
      prerequisiteConceptIds: Array.isArray(concept.prerequisiteConceptIds)
        ? [...concept.prerequisiteConceptIds]
        : [],
      dependentConceptIds: [],
      metadata: concept.metadata || {},
    };

    this.nodes.set(concept.id, node);
    return node;
  }

  /**
   * Finalize connections and validate DAG integrity
   */
  buildEdgesAndValidate() {
    this.edges = [];

    // 1. Populate dependentConceptIds and build edges
    for (const [id, node] of this.nodes.entries()) {
      node.dependentConceptIds = [];
    }

    for (const [id, node] of this.nodes.entries()) {
      for (const prereqId of node.prerequisiteConceptIds) {
        // Dangling check
        if (!this.nodes.has(prereqId)) {
          throw new Error(
            `Dangling prerequisite: Concept '${id}' requires non-existent '${prereqId}'`
          );
        }

        const prereqNode = this.nodes.get(prereqId);
        if (!prereqNode.dependentConceptIds.includes(id)) {
          prereqNode.dependentConceptIds.push(id);
        }

        this.edges.push({
          from: prereqId,
          to: id,
          relationship: "prerequisite",
          weight: 1.0,
        });
      }
    }

    // 2. Cycle Detection via DFS (Tarjan / 3-color topological sort)
    const visited = new Map(); // 0 = unvisited, 1 = visiting (grey), 2 = visited (black)
    for (const id of this.nodes.keys()) {
      visited.set(id, 0);
    }

    const dfs = (currId, path = []) => {
      visited.set(currId, 1);
      const currNode = this.nodes.get(currId);

      for (const nextId of currNode.dependentConceptIds) {
        const state = visited.get(nextId);
        if (state === 1) {
          throw new Error(
            `Cycle detected in concept graph: ${[...path, currId, nextId].join(" -> ")}`
          );
        }
        if (state === 0) {
          dfs(nextId, [...path, currId]);
        }
      }
      visited.set(currId, 2);
    };

    for (const id of this.nodes.keys()) {
      if (visited.get(id) === 0) {
        dfs(id);
      }
    }

    return {
      valid: true,
      nodeCount: this.nodes.size,
      edgeCount: this.edges.length,
    };
  }

  /**
   * Get single concept node
   */
  getConcept(id) {
    return this.nodes.get(id) || null;
  }

  /**
   * Get immediate prerequisites of concept X
   */
  getImmediatePrerequisites(conceptId) {
    const node = this.nodes.get(conceptId);
    if (!node) return [];
    return node.prerequisiteConceptIds.map((id) => this.nodes.get(id));
  }

  /**
   * Get transitive prerequisite closure for concept X
   * Answers PS-1 question: “What concepts must be understood before concept X?”
   * Returns list in topologically sorted order (earliest prerequisite first).
   */
  getAllPrerequisites(conceptId) {
    if (!this.nodes.has(conceptId)) return [];

    const result = [];
    const visited = new Set();

    const collect = (currId) => {
      const node = this.nodes.get(currId);
      if (!node) return;

      for (const pId of node.prerequisiteConceptIds) {
        if (!visited.has(pId)) {
          visited.add(pId);
          collect(pId);
          result.push(this.nodes.get(pId));
        }
      }
    };

    collect(conceptId);
    return result;
  }

  /**
   * Get downstream dependents of concept X (concepts unlocked or affected by X)
   */
  getDependents(conceptId) {
    const node = this.nodes.get(conceptId);
    if (!node) return [];
    return node.dependentConceptIds.map((id) => this.nodes.get(id));
  }

  /**
   * Return full graph representation
   */
  toJSON() {
    return {
      nodes: Array.from(this.nodes.values()),
      edges: this.edges,
    };
  }
}

// ---------------------------------------------------------------------------
// Standard Seed Graph: Class 4 Science (Solar System) & Math (Fractions)
// ---------------------------------------------------------------------------
function createStandardCurriculumGraph() {
  const graph = new ConceptGraph();

  // --- Solar System Domain (Primary Demo Track) ---
  graph.addConcept({
    id: "C_SOLAR_SYSTEM",
    name: "The Solar System",
    subject: "Science",
    grade: 4,
    description: "Overview of our sun, planetary system, celestial bodies, and orbital mechanics.",
    difficulty: "introductory",
    lessonObjective: "Understand the structure and primary components of the Solar System.",
    prerequisiteConceptIds: [],
  });

  graph.addConcept({
    id: "C_SUN_SOURCE",
    name: "The Sun: Star & Center of Heat",
    subject: "Science",
    grade: 4,
    description: "The Sun is our closest star, providing light and thermal energy that sustains life.",
    difficulty: "introductory",
    lessonObjective: "Understand that the Sun is at the center of the solar system and provides light and heat.",
    prerequisiteConceptIds: [],
  });

  graph.addConcept({
    id: "C_GRAVITY_ORBIT",
    name: "Gravity and Planetary Orbits",
    subject: "Science",
    grade: 4,
    description: "The Sun's gravitational pull keeps planets traveling along predictable curved orbital paths.",
    difficulty: "medium",
    lessonObjective: "Explain how gravity creates orbital motion around the Sun.",
    prerequisiteConceptIds: ["C_SUN_SOURCE"],
  });

  graph.addConcept({
    id: "C_INNER_PLANETS",
    name: "Inner Terrestrial Planets",
    subject: "Science",
    grade: 4,
    description: "Mercury, Venus, Earth, and Mars: rocky surfaces, closer to the Sun, shorter years.",
    difficulty: "medium",
    lessonObjective: "Name the 4 inner rocky planets and compare their physical characteristics.",
    prerequisiteConceptIds: ["C_GRAVITY_ORBIT"],
  });

  graph.addConcept({
    id: "C_EARTH_MOON",
    name: "Earth's Rotation vs Revolution",
    subject: "Science",
    grade: 4,
    description: "Daily spinning on axis causes day and night; yearly orbital revolution causes seasons.",
    difficulty: "medium",
    lessonObjective: "Differentiate between 24-hour axial rotation and 365-day orbital revolution.",
    prerequisiteConceptIds: ["C_INNER_PLANETS"],
  });

  graph.addConcept({
    id: "C_OUTER_PLANETS",
    name: "Outer Gas Giants",
    subject: "Science",
    grade: 4,
    description: "Jupiter, Saturn, Uranus, and Neptune: massive gas atmospheres, ring systems, many moons.",
    difficulty: "medium",
    lessonObjective: "Identify gas giants and explain why they differ from rocky inner planets.",
    prerequisiteConceptIds: ["C_INNER_PLANETS"],
  });

  graph.addConcept({
    id: "C_PLANETARY_RINGS",
    name: "Planetary Rings and Moons",
    subject: "Science",
    grade: 4,
    description: "Saturn's spectacular ice-particle rings and natural satellites in orbit.",
    difficulty: "advanced",
    lessonObjective: "Describe ring composition and moon dynamics around gas giants.",
    prerequisiteConceptIds: ["C_OUTER_PLANETS"],
  });

  graph.addConcept({
    id: "C_DWARF_PLANETS",
    name: "Asteroid Belt and Dwarf Planets",
    subject: "Science",
    grade: 4,
    description: "The rocky boundary between Mars and Jupiter, and Kuiper belt dwarf planets like Pluto.",
    difficulty: "advanced",
    lessonObjective: "Identify the asteroid belt and understand the definition of dwarf planets.",
    prerequisiteConceptIds: ["C_OUTER_PLANETS"],
  });

  // --- Mathematics: Fractions Track ---
  graph.addConcept({
    id: "C_EQUAL_PARTS",
    name: "Equal Parts and Wholes",
    subject: "Math",
    grade: 4,
    description: "Dividing continuous shapes and sets into identical equal portions.",
    difficulty: "introductory",
    lessonObjective: "Recognize that fractions require precisely equal parts.",
    prerequisiteConceptIds: [],
  });

  graph.addConcept({
    id: "C_NUM_DENOM",
    name: "Numerators and Denominators",
    subject: "Math",
    grade: 4,
    description: "Numerator counts parts taken; denominator states total equal parts in whole.",
    difficulty: "medium",
    lessonObjective: "Identify and interpret the top and bottom terms of a fraction.",
    prerequisiteConceptIds: ["C_EQUAL_PARTS"],
  });

  graph.addConcept({
    id: "C_LIKE_FRACTIONS",
    name: "Comparing Like Fractions",
    subject: "Math",
    grade: 4,
    description: "Comparing fractions with matching denominators using numerators.",
    difficulty: "medium",
    lessonObjective: "Compare and order fractions having the same denominator.",
    prerequisiteConceptIds: ["C_NUM_DENOM"],
  });

  graph.addConcept({
    id: "C_FRACTION_ADD",
    name: "Adding Like Fractions",
    subject: "Math",
    grade: 4,
    description: "Adding parts when denominators match without changing the denominator.",
    difficulty: "advanced",
    lessonObjective: "Calculate sums of fractions with identical denominators.",
    prerequisiteConceptIds: ["C_LIKE_FRACTIONS"],
  });

  graph.buildEdgesAndValidate();
  return graph;
}

// Global initialized curriculum graph
const curriculumGraph = createStandardCurriculumGraph();

// Topic Mapping helper: connects existing Dashboard dropdown options to graph concepts
const TOPIC_CONCEPT_MAP = {
  "The Solar System 🪐": [
    "C_SUN_SOURCE",
    "C_GRAVITY_ORBIT",
    "C_INNER_PLANETS",
    "C_EARTH_MOON",
    "C_OUTER_PLANETS",
    "C_PLANETARY_RINGS",
    "C_DWARF_PLANETS",
  ],
  "The Solar System": [
    "C_SUN_SOURCE",
    "C_GRAVITY_ORBIT",
    "C_INNER_PLANETS",
    "C_EARTH_MOON",
    "C_OUTER_PLANETS",
    "C_PLANETARY_RINGS",
    "C_DWARF_PLANETS",
  ],
  "Fractions Introduction": ["C_EQUAL_PARTS", "C_NUM_DENOM"],
  "Fractions and Decimals": ["C_EQUAL_PARTS", "C_NUM_DENOM", "C_LIKE_FRACTIONS", "C_FRACTION_ADD"],
};

function normalizeTopicKey(t = "") {
  return String(t).replace(/[^\w\s]/g, "").trim().toLowerCase();
}

function getConceptsForTopic(topic = "") {
  const norm = normalizeTopicKey(topic);
  for (const [k, v] of Object.entries(TOPIC_CONCEPT_MAP)) {
    if (normalizeTopicKey(k) === norm || norm.includes(normalizeTopicKey(k)) || normalizeTopicKey(k).includes(norm)) {
      return v.map((id) => curriculumGraph.getConcept(id)).filter(Boolean);
    }
  }
  const all = [...curriculumGraph.nodes.values()];
  if (norm.includes("fraction") || norm.includes("math") || norm.includes("number") || norm.includes("addition") || norm.includes("multiplication") || norm.includes("division")) {
    const math = all.filter((c) => c.subject === "Math");
    return math.length > 0 ? math : all;
  }
  const science = all.filter((c) => c.subject === "Science");
  return science.length > 0 ? science : all;
}

module.exports = {
  ConceptGraph,
  curriculumGraph,
  getConceptsForTopic,
  createStandardCurriculumGraph,
};
