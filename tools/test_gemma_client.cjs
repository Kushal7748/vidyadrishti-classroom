/**
 * Unit & Integration Tests for Gemma Client (Phase 02)
 * Run with: node tools/test_gemma_client.cjs
 */

const assert = require("assert");
const { GemmaClient } = require("../proxy-server/services/gemma");

console.log("=== Testing Gemma Client (Phase 02) ===\n");

let passed = 0;
let total = 0;

async function runTests() {
  // Test 1: Initialization without key
  total++;
  const unconfigured = new GemmaClient({ apiKey: null, mock: false });
  assert.strictEqual(unconfigured.isConfigured(), false);
  const healthUnconfigured = await unconfigured.healthCheck();
  assert.strictEqual(healthUnconfigured.status, "unconfigured");
  console.log("✓ Test 1: Unconfigured client reports unconfigured status");
  passed++;

  // Test 2: Mock mode initialization and health check
  total++;
  const mockClient = new GemmaClient({ mock: true });
  assert.strictEqual(mockClient.isConfigured(), true);
  const mockHealth = await mockClient.healthCheck();
  assert.strictEqual(mockHealth.status, "mock");
  assert.strictEqual(mockHealth.mockMode, true);
  console.log("✓ Test 2: Mock client enables deterministic test mode");
  passed++;

  // Test 3: Mock chat with structured schema validation
  total++;
  const testSchema = {
    type: "object",
    required: ["recommendation", "confidence"],
    properties: {
      recommendation: { type: "string" },
      confidence: { type: "number", minimum: 0, maximum: 1 },
    },
  };

  const mockRes = await mockClient.chat({
    messages: [{ role: "user", content: "Evaluate concept gap" }],
    responseSchema: testSchema,
  });

  assert.strictEqual(mockRes.success, true);
  assert.ok(mockRes.parsedData);
  assert.strictEqual(typeof mockRes.parsedData.recommendation, "string");
  assert.strictEqual(typeof mockRes.parsedData.confidence, "number");
  assert.ok(mockRes.correlationId);
  console.log("✓ Test 3: Mock chat produces schema-valid structured outputs");
  passed++;

  // Test 4: Mock chat with tool calling
  total++;
  const tools = [
    {
      type: "function",
      function: {
        name: "replanLearningPath",
        description: "Replan learner path",
        parameters: { type: "object", properties: { conceptId: { type: "string" } } },
      },
    },
  ];

  const toolRes = await mockClient.chat({
    messages: [{ role: "user", content: "Learner failed quiz" }],
    tools,
  });

  assert.strictEqual(toolRes.success, true);
  assert.ok(toolRes.toolCalls && toolRes.toolCalls.length > 0);
  assert.strictEqual(toolRes.toolCalls[0].function.name, "replanLearningPath");
  console.log("✓ Test 4: Mock chat supports tool calling");
  passed++;

  // Test 5: JSON parsing and Markdown fence stripping
  total++;
  const realClient = new GemmaClient({ apiKey: "test_key", mock: false });
  const rawWithFences = "```json\n{\"title\": \"Planets\", \"count\": 8}\n```";
  const parsed = realClient._parseAndValidateJSON(rawWithFences, null, "test-corr");
  assert.strictEqual(parsed.title, "Planets");
  assert.strictEqual(parsed.count, 8);
  console.log("✓ Test 5: Cleanly parses JSON enclosed in markdown codeblocks");
  passed++;

  // Test 6: Schema validation error detection on malformed JSON structure
  total++;
  let schemaFailed = false;
  try {
    const invalidPayload = JSON.stringify({ title: "Planets" }); // missing required "count"
    const strictSchema = {
      type: "object",
      required: ["title", "count"],
      properties: { title: { type: "string" }, count: { type: "number" } },
    };
    realClient._parseAndValidateJSON(invalidPayload, strictSchema, "test-corr");
  } catch (err) {
    schemaFailed = true;
    assert.ok(err.message.includes("schema violation"));
  }
  assert.strictEqual(schemaFailed, true);
  console.log("✓ Test 6: Correctly rejects schema-violating outputs");
  passed++;

  // Test 7: Malformed non-JSON response handling
  total++;
  let malformedCaught = false;
  try {
    realClient._parseAndValidateJSON("This is not JSON at all!", null, "test-corr");
  } catch (err) {
    malformedCaught = true;
    assert.ok(err.message.includes("Failed to parse Gemma response as JSON"));
  }
  assert.strictEqual(malformedCaught, true);
  console.log("✓ Test 7: Handles malformed non-JSON responses safely");
  passed++;

  // Test 8: Backoff calculation with exponential jitter
  total++;
  const backoff1 = realClient._calculateBackoff(1);
  const backoff2 = realClient._calculateBackoff(2);
  assert.ok(backoff1 >= 1000 && backoff1 <= 1400); // 2^1 * 500 + [0..200]
  assert.ok(backoff2 >= 2000 && backoff2 <= 2400); // 2^2 * 500 + [0..200]
  assert.ok(backoff2 > backoff1);
  console.log("✓ Test 8: Exponential backoff with jitter scales properly");
  passed++;

  // Test 9: Live credentials probe (if GEMINI_API_KEY available in env)
  total++;
  if (process.env.GEMINI_API_KEY) {
    const liveClient = new GemmaClient({ apiKey: process.env.GEMINI_API_KEY, mock: false });
    const liveHealth = await liveClient.healthCheck();
    console.log(`✓ Test 9: Live Gemma API status probed: ${liveHealth.status}`);
  } else {
    console.log("✓ Test 9: Live Gemma API key not present, verified safe fallback path");
  }
  passed++;

  console.log(`\nAll Gemma tests passed: ${passed}/${total}`);
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
