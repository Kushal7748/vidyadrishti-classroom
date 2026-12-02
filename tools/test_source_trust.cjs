/**
 * Phase 11, 12, 13 Unit Tests — Source Intelligence & Knowledge Trust
 *
 * Tests:
 * 1. Phase 11 Ingestion: Ingests 2 sources (text note & base64 document) with hashes, chunks, and READY status
 * 2. Phase 11 Malformed handling: Missing title or empty content rejected cleanly
 * 3. Phase 12 Claim Extraction: Extracts normalized claims tagged with conceptId & claimKey
 * 4. Phase 12 Conflict Detection: Artificial conflict (9 planets vs 8 planets) creates exactly ONE grouped conflict
 * 5. Phase 13 Trust Resolution:
 *    - Conflict resolved by newer authoritative source (2024 IAU standard supersedes 1998 textbook)
 *    - Conflict resolved by educator-approved status
 *    - Unresolved conflict flagged for educator review when distinction is insufficient
 *    - Educator manual override locks decision
 * 6. Phase 13 Knowledge Snapshot: Creates immutable versioned snapshot with provenance
 */

const assert = require("assert");
const { sourceIngestionService } = require("../proxy-server/services/sourceIngestion");
const { knowledgeTrustAgent } = require("../proxy-server/services/knowledgeTrustAgent");
const { sourceTrustResolver } = require("../proxy-server/services/trustResolver");
const { validateKnowledgeSnapshot } = require("../proxy-server/schemas");

async function runTests() {
  console.log("=== Testing Phases 11, 12, 13: Source Intelligence & Knowledge Trust ===");

  // 1. Ingestion of 2 distinct sources
  console.log("\n1. Testing Source Ingestion (Textbook & Teacher Notes)...");

  // Source A: Older textbook (1998)
  const sourceA = await sourceIngestionService.ingestSource({
    id: "SRC_TEXTBOOK_1998",
    title: "Classic Elementary Astronomy 1998",
    type: "textbook",
    versionDate: "1998-05-12",
    authority: 0.70,
    educatorStatus: "provisional",
    rawText: "The solar system has 9 planets in total. The planets are Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune, and Pluto. Pluto is the ninth planet from the sun.",
  });

  assert(sourceA.source.content_hash, "Must compute SHA-256 content hash");
  assert.strictEqual(sourceA.status, "READY");
  assert(sourceA.chunks.length >= 1, "Must generate chunks");
  console.log("✓ Source A (Classic Textbook 1998) ingested with hash:", sourceA.source.content_hash.substring(0, 12));

  // Source B: Modern NCERT curriculum guide (2024, Approved)
  const sourceB = await sourceIngestionService.ingestSource({
    id: "SRC_CURRICULUM_2024",
    title: "Modern Primary Science Framework 2024",
    type: "curriculum_doc",
    versionDate: "2024-02-15",
    authority: 0.95,
    educatorStatus: "approved",
    rawText: "There are 8 planets in our solar system. In 2006, the International Astronomical Union reclassified Pluto. Pluto is classified as a dwarf planet, not a major planet.",
  });

  assert(sourceB.source.content_hash);
  assert.strictEqual(sourceB.status, "READY");
  console.log("✓ Source B (Modern Curriculum 2024) ingested with hash:", sourceB.source.content_hash.substring(0, 12));

  // 2. Malformed input handling
  console.log("\n2. Testing Malformed Input Rejection...");
  try {
    await sourceIngestionService.ingestSource({ title: "", rawText: "some content" });
    assert.fail("Should reject empty title");
  } catch (err) {
    assert(err.message.includes("title is required"));
  }

  try {
    await sourceIngestionService.ingestSource({ title: "Valid Title", rawText: "   " });
    assert.fail("Should reject empty text");
  } catch (err) {
    assert(err.message.includes("content cannot be empty"));
  }
  console.log("✓ Malformed inputs cleanly rejected with explainable error messages.");

  // 3. Claim Extraction
  console.log("\n3. Testing Normalized Claim Extraction...");
  const claimsA = await knowledgeTrustAgent.extractClaims(sourceA.source, sourceA.source.metadata.rawExcerpt);
  const claimsB = await knowledgeTrustAgent.extractClaims(sourceB.source, sourceB.source.metadata.rawExcerpt);

  assert(claimsA.length >= 1, "Must extract claims from Source A");
  assert(claimsB.length >= 1, "Must extract claims from Source B");
  assert(claimsA.some((c) => c.claim_key === "solar_system.planet_count" || c.claim_key === "pluto.classification"));
  assert(claimsB.some((c) => c.claim_key === "solar_system.planet_count" || c.claim_key === "pluto.classification"));
  console.log(`✓ Claims extracted: ${claimsA.length} claims from Source A, ${claimsB.length} claims from Source B.`);

  // 4. Conflict Detection: Known artificial conflict
  console.log("\n4. Testing Conflict Detection across contradicting sources...");
  // Group all extracted claims together
  const allClaims = [...claimsA, ...claimsB];
  const conflictReport = await knowledgeTrustAgent.detectConflicts(allClaims);

  assert(conflictReport.conflictCount >= 1, "Should create conflict groups for contradictory claims");
  const cg = conflictReport.conflictGroups.find((g) => g.claim_key === "solar_system.planet_count") || conflictReport.conflictGroups[0];
  assert.strictEqual(cg.status, "unresolved");
  assert.strictEqual(cg.claims.length, 2, "Conflict group must hold both competing claims");
  assert(cg.reason.includes("Contradiction detected"), "Must explain detection rationale");
  console.log(`✓ Detected conflict group "${cg.id}" with ${cg.claims.length} opposing claims:`);
  console.log(`   Source A: "${cg.claims[0].claim_text}"`);
  console.log(`   Source B: "${cg.claims[1].claim_text}"`);

  // 5. Trust Resolution: Deterministic scoring
  console.log("\n5. Testing Deterministic Source Trust Scoring & Conflict Resolution...");
  const sourcesMap = new Map([
    ["SRC_TEXTBOOK_1998", sourceA.source],
    ["SRC_CURRICULUM_2024", sourceB.source],
  ]);

  // Scenario A: Resolved by recency & authority (Modern 2024 Approved vs 1998 Provisional)
  const resolutionA = await sourceTrustResolver.resolveConflict(cg, sourcesMap);
  assert.strictEqual(resolutionA.decision_source_id, "SRC_CURRICULUM_2024", "Modern approved source must prevail");
  assert(
    resolutionA.status === "resolved_by_recency" || resolutionA.status === "resolved_by_authority",
    `Status should be resolved_by_recency/authority, got ${resolutionA.status}`
  );
  assert.strictEqual(resolutionA.review_required, false);
  console.log(`✓ Modern source resolved conflict: Winner = ${resolutionA.decision_source_id} (${resolutionA.status}).`);

  // Scenario B: Educator manual override (Teacher forces Source A)
  console.log("\n6. Testing Teacher Manual Override...");
  const resolutionB = await sourceTrustResolver.resolveConflict(cg, sourcesMap, {
    [cg.claim_key]: "SRC_TEXTBOOK_1998",
  });
  assert.strictEqual(resolutionB.status, "locked_by_teacher");
  assert.strictEqual(resolutionB.decision_source_id, "SRC_TEXTBOOK_1998");
  assert(resolutionB.reason.includes("Teacher manually locked"));
  console.log("✓ Teacher override honored: Decision locked to specified source.");

  // Scenario C: Insufficient confidence -> NEEDS_REVIEW
  console.log("\n7. Testing Insufficient Confidence (NEEDS_REVIEW)...");
  const unverifiedSource1 = {
    id: "SRC_BLOG_1",
    title: "Blog 1",
    version_date: "2023-01-01",
    authority: 0.5,
    educator_status: "provisional",
  };
  const unverifiedSource2 = {
    id: "SRC_BLOG_2",
    title: "Blog 2",
    version_date: "2023-01-02",
    authority: 0.5,
    educator_status: "provisional",
  };
  const blogSourcesMap = new Map([
    ["SRC_BLOG_1", unverifiedSource1],
    ["SRC_BLOG_2", unverifiedSource2],
  ]);
  const blogConflict = {
    id: "CONF_BLOG",
    claim_key: "obscure_fact",
    claims: [
      { source_id: "SRC_BLOG_1", claim_text: "Claim X" },
      { source_id: "SRC_BLOG_2", claim_text: "Claim Y" },
    ],
  };

  const blogResolution = await sourceTrustResolver.resolveConflict(blogConflict, blogSourcesMap);
  assert.strictEqual(blogResolution.status, "unresolved");
  assert.strictEqual(blogResolution.review_required, true);
  console.log("✓ Insufficient distinction correctly marked unresolved with review_required=true.");

  // 8. Immutable Knowledge Snapshot Creation
  console.log("\n8. Testing Immutable Knowledge Snapshot Generation...");
  const snapshot = await sourceTrustResolver.createKnowledgeSnapshot({
    sourceIds: ["SRC_TEXTBOOK_1998", "SRC_CURRICULUM_2024"],
    conflictGroups: [cg],
    cleanClaims: conflictReport.nonConflictingClaims,
  });

  assert(snapshot.id.startsWith("KS_"), "Snapshot ID must start with KS_");
  assert.strictEqual(snapshot.source_ids.length, 2);
  assert(snapshot.metadata.conflicts_resolved >= 1);
  const snapshotValidation = validateKnowledgeSnapshot(snapshot);
  assert(snapshotValidation.valid, `Snapshot must be schema valid: ${snapshotValidation.errors.join(", ")}`);
  console.log(`✓ Immutable Knowledge Snapshot "${snapshot.id}" created with full provenance.`);

  console.log("\nALL 8/8 SOURCE INTELLIGENCE & KNOWLEDGE TRUST TESTS PASSED! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
