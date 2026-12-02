/**
 * Phase 18 Test: Real Knowledge Trust Agent
 * Tests:
 * 1. End-to-end multi-source conflict resolution (recency/authority supersedes older textbook)
 * 2. Educator manual override forces decision (TEACHER_LOCK)
 * 3. Ambiguous conflict causes agent to abstain and request educator review (NEEDS_REVIEW)
 * 4. Full agent run trace persistence and retrieval (OBSERVE → COMPARE → DECIDE → ACT)
 * 5. Immutable Knowledge Snapshot generation with provenance
 */
"use strict";

require("../proxy-server/node_modules/dotenv").config({ path: require("path").join(__dirname, "../proxy-server/.env") });

const assert = require("assert");
const { sourceIngestionService } = require("../proxy-server/services/sourceIngestion");
const { KnowledgeTrustAgent, STATUS, TOOLS } = require("../proxy-server/services/knowledgeTrustAgent");
const { agentRunRepo, sourceRepo } = require("../proxy-server/db");

async function runTests() {
  console.log("=== Testing Phase 18: Knowledge Trust Agent ===\n");

  const agent = new KnowledgeTrustAgent();

  // Ingest Source 1: Outdated 1998 textbook claiming 9 planets
  const s1 = await sourceIngestionService.ingestSource({
    id: `SRC_TEST_BOOK_1998_${Date.now()}`,
    title: "1998 Solar Astronomy Elementary Book",
    type: "textbook",
    versionDate: "1998-04-10",
    authority: 0.70,
    educatorStatus: "provisional",
    rawText: "The solar system has 9 planets in total including Pluto. Pluto is the ninth planet.",
  });

  // Ingest Source 2: Modern 2024 curriculum guide claiming 8 planets
  const s2 = await sourceIngestionService.ingestSource({
    id: `SRC_TEST_GUIDE_2024_${Date.now()}`,
    title: "2024 Science Standards Curriculum Guide",
    type: "curriculum_doc",
    versionDate: "2024-01-15",
    authority: 0.95,
    educatorStatus: "approved",
    rawText: "There are 8 planets in our solar system. Pluto is classified as a dwarf planet.",
  });

  // ── Test 1: End-to-End Conflict Resolution via Agent Loop ─────────────
  console.log("1. Testing end-to-end conflict resolution via agent loop...");
  const run1 = await agent.run({
    sourceIds: [s1.source.id, s2.source.id],
    educatorOverrides: {},
    topic: "Solar System",
  });

  assert(run1.id.startsWith("AGENT_RUN_"), "Run should have a valid agent run ID");
  assert(run1.startedAt, "Run should have startedAt");
  assert(run1.completedAt, "Run should have completedAt");
  assert(Array.isArray(run1.toolCalls), "Run should record toolCalls");
  assert(run1.toolCalls.length >= 5, "Run should execute multiple discrete tools in the loop");
  assert.strictEqual(run1.finalStatus, STATUS.SUCCESS, "Expected SUCCESS status for clean resolution");
  assert(run1.decision.totalConflicts >= 1, "Should detect at least 1 conflict between the 2 sources");
  assert(run1.action.knowledgeSnapshotId, "Action must yield a saved knowledge snapshot ID");
  assert(run1.outcome.snapshotCreated, "Outcome must confirm snapshot created");

  const toolNames = run1.toolCalls.map((t) => t.tool);
  assert(toolNames.includes(TOOLS.listSources), "Should use listSources tool");
  assert(toolNames.includes(TOOLS.retrieveSourceContext), "Should use retrieveSourceContext tool");
  assert(toolNames.includes(TOOLS.inspectMetadata), "Should use inspectMetadata tool");
  assert(toolNames.includes(TOOLS.extractClaims), "Should use extractClaims tool");
  assert(toolNames.includes(TOOLS.compareClaims), "Should use compareClaims tool");
  assert(toolNames.includes(TOOLS.proposeTrustDecision), "Should use proposeTrustDecision tool");
  assert(toolNames.includes(TOOLS.saveKnowledgeSnapshot), "Should use saveKnowledgeSnapshot tool");

  console.log(`✓ Agent run completed with status: ${run1.finalStatus}`);
  console.log(`  Executed tools: ${toolNames.join(" → ")}`);
  console.log(`  Resolved snapshot ID: ${run1.action.knowledgeSnapshotId}`);

  // ── Test 2: Teacher Manual Override Scenario ──────────────────────────
  console.log("\n2. Testing educator manual override scenario...");
  const run2 = await agent.run({
    sourceIds: [s1.source.id, s2.source.id],
    educatorOverrides: {
      "solar_system.planet_count": s2.source.id,
    },
    topic: "Solar System (Locked)",
  });

  assert(run2.id.startsWith("AGENT_RUN_"), "Run 2 should have valid ID");
  assert.strictEqual(run2.finalStatus, STATUS.TEACHER_LOCK, "Status must reflect TEACHER_LOCK");
  assert.strictEqual(run2.decision.teacherLockCount, 1, "Should record 1 teacher lock");
  console.log(`✓ Teacher lock verified with status: ${run2.finalStatus}`);

  // ── Test 3: Ambiguous Conflict causes Abstention (NEEDS_REVIEW) ────────
  console.log("\n3. Testing ambiguous conflict abstention (NEEDS_REVIEW)...");
  // Ingest two equally dated and equally authoritative sources with conflicting claims
  const sAmb1 = await sourceIngestionService.ingestSource({
    id: `SRC_AMB_1_${Date.now()}`,
    title: "Research Blog Alpha 2024",
    type: "web_article",
    versionDate: "2024-01-01",
    authority: 0.60,
    educatorStatus: "provisional",
    rawText: "The solar system has 8 planets.",
  });
  const sAmb2 = await sourceIngestionService.ingestSource({
    id: `SRC_AMB_2_${Date.now()}`,
    title: "Research Blog Beta 2024",
    type: "web_article",
    versionDate: "2024-01-01",
    authority: 0.60,
    educatorStatus: "provisional",
    rawText: "The solar system has 9 planets.",
  });

  const run3 = await agent.run({
    sourceIds: [sAmb1.source.id, sAmb2.source.id],
    educatorOverrides: {},
    topic: "Ambiguous Astronomy",
  });

  assert(run3.id.startsWith("AGENT_RUN_"), "Run 3 should have valid ID");
  assert.strictEqual(run3.finalStatus, STATUS.NEEDS_REVIEW, "Status must be NEEDS_REVIEW when ambiguous");
  assert(run3.decision.unresolvedCount >= 1, "Should have at least 1 unresolved conflict");
  const run3Tools = run3.toolCalls.map((t) => t.tool);
  assert(run3Tools.includes(TOOLS.requestEducatorReview), "Must call requestEducatorReview tool to abstain");
  console.log(`✓ Agent correctly abstained with status: ${run3.finalStatus} and requested educator review`);

  // ── Test 4: Agent Run Trace Persistence and Retrieval ─────────────────
  console.log("\n4. Verifying agent run trace persistence...");
  const retrievedRun = await agentRunRepo.get(run1.id);
  assert(retrievedRun, "Persisted agent run must be retrievable");
  assert.strictEqual(retrievedRun.id, run1.id, "Retrieved run ID must match");
  assert(retrievedRun.toolCalls.length >= 5, "Retrieved run must preserve all tool calls");
  console.log(`✓ Agent run persisted and retrieved successfully: ${retrievedRun.id}`);

  // ── Test 5: Verify Immutable Knowledge Snapshot Provenance ───────────
  console.log("\n5. Verifying knowledge snapshot provenance...");
  const snapshot = await sourceRepo.getSnapshot(run1.action.knowledgeSnapshotId);
  assert(snapshot, "Snapshot must exist in repository");
  assert.strictEqual(snapshot.source_ids.length, 2, "Snapshot must preserve all contributing source IDs");
  assert(snapshot.resolved_conflict_ids.length >= 1, "Snapshot must record resolved conflict IDs");
  assert(snapshot.metadata.trusted_claims.length >= 1, "Snapshot must contain verified trusted claims");
  console.log(`✓ Knowledge snapshot verified with ${snapshot.metadata.trusted_claims.length} trusted claims`);

  console.log("\n✅ ALL 5/5 PHASE 18 KNOWLEDGE TRUST AGENT TESTS PASSED! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err.message || err);
  process.exit(1);
});
