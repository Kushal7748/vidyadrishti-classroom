/**
 * Unit & Integration Test for Phase 05: Concept Graph + Curriculum Mapping
 * Run with: node tools/test_concept_graph.cjs
 */

const assert = require("assert");
const {
  ConceptGraph,
  curriculumGraph,
  getConceptsForTopic,
} = require("../proxy-server/services/conceptGraph");

console.log("=== Testing Concept Graph & Curriculum Mapping (Phase 05) ===\n");

let passed = 0;
let total = 0;

function runTests() {
  // Test 1: Validate seed curriculum graph integrity
  total++;
  const validation = curriculumGraph.buildEdgesAndValidate();
  assert.strictEqual(validation.valid, true);
  assert.ok(validation.nodeCount >= 10);
  assert.ok(validation.edgeCount >= 8);
  console.log(`✓ Test 1: Seed curriculum graph verified (${validation.nodeCount} nodes, ${validation.edgeCount} edges)`);
  passed++;

  // Test 2: Cycle detection rejects cyclic graphs
  total++;
  let cycleCaught = false;
  try {
    const cyclicGraph = new ConceptGraph();
    cyclicGraph.addConcept({ id: "C_A", name: "Concept A", prerequisiteConceptIds: [] });
    cyclicGraph.addConcept({ id: "C_B", name: "Concept B", prerequisiteConceptIds: ["C_A"] });
    cyclicGraph.addConcept({ id: "C_C", name: "Concept C", prerequisiteConceptIds: ["C_B"] });
    // Add cycle: A requires C
    cyclicGraph.nodes.get("C_A").prerequisiteConceptIds.push("C_C");
    cyclicGraph.buildEdgesAndValidate();
  } catch (err) {
    cycleCaught = true;
    assert.ok(err.message.includes("Cycle detected"));
  }
  assert.strictEqual(cycleCaught, true);
  console.log("✓ Test 2: Cycle detection successfully caught circular dependency");
  passed++;

  // Test 3: Dangling prerequisite detection
  total++;
  let danglingCaught = false;
  try {
    const danglingGraph = new ConceptGraph();
    danglingGraph.addConcept({ id: "C_X", name: "Concept X", prerequisiteConceptIds: ["NON_EXISTENT"] });
    danglingGraph.buildEdgesAndValidate();
  } catch (err) {
    danglingCaught = true;
    assert.ok(err.message.includes("Dangling prerequisite"));
  }
  assert.strictEqual(danglingCaught, true);
  console.log("✓ Test 3: Dangling prerequisite caught and rejected");
  passed++;

  // Test 4: Transitive prerequisite resolution for C_EARTH_MOON
  total++;
  // C_EARTH_MOON -> C_INNER_PLANETS -> C_GRAVITY_ORBIT -> C_SUN_SOURCE
  const prereqsEarth = curriculumGraph.getAllPrerequisites("C_EARTH_MOON");
  const prereqIdsEarth = prereqsEarth.map((n) => n.id);
  assert.strictEqual(prereqsEarth.length, 3);
  assert.ok(prereqIdsEarth.includes("C_SUN_SOURCE"));
  assert.ok(prereqIdsEarth.includes("C_GRAVITY_ORBIT"));
  assert.ok(prereqIdsEarth.includes("C_INNER_PLANETS"));
  console.log(`✓ Test 4: Transitive prerequisites for Earth & Moon resolved: [${prereqIdsEarth.join(" -> ")}]`);
  passed++;

  // Test 5: Transitive prerequisite resolution for C_PLANETARY_RINGS
  total++;
  // C_PLANETARY_RINGS -> C_OUTER_PLANETS -> C_INNER_PLANETS -> C_GRAVITY_ORBIT -> C_SUN_SOURCE
  const prereqsRings = curriculumGraph.getAllPrerequisites("C_PLANETARY_RINGS");
  const prereqIdsRings = prereqsRings.map((n) => n.id);
  assert.strictEqual(prereqsRings.length, 4);
  assert.ok(prereqIdsRings.includes("C_OUTER_PLANETS"));
  assert.ok(prereqIdsRings.includes("C_SUN_SOURCE"));
  console.log(`✓ Test 5: Transitive prerequisites for Planetary Rings resolved: [${prereqIdsRings.join(" -> ")}]`);
  passed++;

  // Test 6: Downstream dependency propagation
  total++;
  const dependentsSun = curriculumGraph.getDependents("C_SUN_SOURCE");
  assert.strictEqual(dependentsSun.length, 1);
  assert.strictEqual(dependentsSun[0].id, "C_GRAVITY_ORBIT");

  const dependentsInner = curriculumGraph.getDependents("C_INNER_PLANETS");
  const depIdsInner = dependentsInner.map((n) => n.id);
  assert.ok(depIdsInner.includes("C_EARTH_MOON"));
  assert.ok(depIdsInner.includes("C_OUTER_PLANETS"));
  console.log(`✓ Test 6: Downstream dependency propagation verified: [${depIdsInner.join(", ")}]`);
  passed++;

  // Test 7: Topic to concepts mapping
  total++;
  const solarConcepts = getConceptsForTopic("The Solar System 🪐");
  assert.strictEqual(solarConcepts.length, 7);
  assert.strictEqual(solarConcepts[0].id, "C_SUN_SOURCE");
  console.log(`✓ Test 7: Mapped topic 'The Solar System 🪐' to ${solarConcepts.length} sequential concepts`);
  passed++;

  console.log(`\nAll concept graph tests passed: ${passed}/${total}`);
}

runTests();
