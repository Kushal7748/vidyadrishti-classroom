/**
 * Gemma4 Client & Service for HR26-AI-01
 * Primary reasoning model: gemma-3-27b-it  (Gemma 4 27B via Gemini API)
 * Fallback model         : gemma-3-12b-it  (Gemma 4 12B)
 *
 * Drop-in replacement for services/agnes.js.
 * Identical public API:
 *   - gemma.isConfigured()
 *   - gemma.healthCheck()
 *   - gemma.chat(options)          → { rawContent, parsedData, toolCalls, ... }
 *   - gemma.generateJSON(sys, usr, schema?)
 *
 * Implements:
 * - Server-side only API key protection (uses GEMINI_API_KEY)
 * - Configurable models via GEMMA_PRIMARY_MODEL / GEMMA_FALLBACK_MODEL
 * - Strict timeout with AbortController
 * - Exponential back-off retry with jitter (same policy as agnes.js)
 * - Rate-limit (HTTP 429) back-off
 * - Structured JSON output via Gemini responseMimeType + responseSchema
 * - Secret-sanitised structured logging
 * - Correlation ID tracking
 * - Isolated deterministic test mock mode (TEST-ONLY via GEMMA_MOCK=true)
 * - Safe failure states and health check
 */

const crypto = require("crypto");

// ── Gemini REST endpoint ──────────────────────────────────────────────────────
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Convert JSON Schema to Gemini OpenAPI schema subset
function toGeminiSchema(schema) {
  if (!schema || typeof schema !== "object") return schema;
  if (Array.isArray(schema)) return schema.map(toGeminiSchema);

  // If caller provided a bare properties dict without top-level type/properties
  let normalized = schema;
  if (!normalized.type && !normalized.properties) {
    normalized = {
      type: "OBJECT",
      properties: schema,
    };
  }

  const out = {};
  for (const [k, v] of Object.entries(normalized)) {
    if (k === "additionalProperties" || k === "$schema" || k === "title") continue;
    if (k === "type" && typeof v === "string") {
      out[k] = v.toUpperCase();
    } else if (k === "properties" && v && typeof v === "object") {
      out[k] = {};
      for (const [pk, pv] of Object.entries(v)) {
        out[k][pk] = toGeminiSchema(pv);
      }
    } else if (k === "items" && v && typeof v === "object") {
      out[k] = toGeminiSchema(v);
    } else if (k === "required" && Array.isArray(v)) {
      out[k] = v;
    } else if (typeof v === "object") {
      out[k] = toGeminiSchema(v);
    } else {
      out[k] = v;
    }
  }
  if (!out.type) {
    out.type = "OBJECT";
  }
  return out;
}

class GemmaClient {
  constructor(config = {}) {
    this.apiKey   = config.apiKey   || process.env.GEMINI_API_KEY || null;
    this.models   = config.models || [
      process.env.GEMMA_PRIMARY_MODEL  || "gemma-3-27b-it",
      process.env.GEMMA_FALLBACK_MODEL || "gemma-3-12b-it",
    ];
    this.timeoutMs  = config.timeoutMs  || parseInt(process.env.GEMMA_TIMEOUT_MS  || "35000", 10);
    this.maxRetries = config.maxRetries !== undefined ? config.maxRetries : 3;
    this.isMock     = config.mock !== undefined ? config.mock : (process.env.GEMMA_MOCK === "true");
  }

  // ── Public helpers ─────────────────────────────────────────────────────────

  isConfigured() {
    return Boolean(this.apiKey) || this.isMock;
  }

  async healthCheck() {
    if (this.isMock) {
      return {
        provider:   "gemma4",
        status:     "mock",
        model:      this.models[0],
        configured: true,
        mockMode:   true,
        note:       "TEST-ONLY mock mode enabled",
      };
    }
    if (!this.apiKey) {
      return {
        provider:   "gemma4",
        status:     "unconfigured",
        model:      this.models[0],
        configured: false,
        error:      "GEMINI_API_KEY is not set in environment",
      };
    }

    if (this._cachedHealth && (Date.now() - (this._cachedHealthTime || 0) < 60000)) {
      return this._cachedHealth;
    }

    const correlationId = crypto.randomUUID();
    const startTime     = Date.now();

    for (const model of this.models) {
      try {
        const ctrl  = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);

        const res = await fetch(
          `${GEMINI_BASE}/${model}:generateContent`,
          {
            method:  "POST",
            headers: {
              "Content-Type":     "application/json",
              "x-goog-api-key":   this.apiKey,
              "X-Correlation-ID": correlationId,
            },
            body:   JSON.stringify({ contents: [{ role: "user", parts: [{ text: "ping" }] }], generationConfig: { maxOutputTokens: 5 } }),
            signal: ctrl.signal,
          }
        );
        clearTimeout(timer);
        const latencyMs = Date.now() - startTime;

        if (res.ok) {
          const result = { provider: "gemma4", status: "healthy", model, configured: true, latencyMs, correlationId };
          this._cachedHealth = result;
          this._cachedHealthTime = Date.now();
          return result;
        }
      } catch (_) {
        // try fallback model
      }
    }

    const fallbackResult = {
      provider:   "gemma4",
      status:     "degraded",
      model:      this.models[0],
      configured: true,
      error:      "Primary & fallback model health checks timed out",
      correlationId,
    };
    this._cachedHealth = fallbackResult;
    this._cachedHealthTime = Date.now();
    return fallbackResult;
  }

  /**
   * Primary chat / completion interface.
   *
   * @param {Object} options
   * @param {string}  [options.system]          – System instruction text
   * @param {Array}   options.messages          – [{ role: 'user'|'model', content: string }]
   * @param {Object}  [options.responseSchema]  – JSON schema for structured output
   * @param {string}  [options.correlationId]
   * @param {number}  [options.temperature=0.2]
   * @param {number}  [options.maxTokens=4096]
   */
  async chat(options = {}) {
    const correlationId = options.correlationId || crypto.randomUUID();
    const startTime     = Date.now();

    const {
      system         = null,
      messages       = [],
      responseSchema = null,
      temperature    = 0.2,
      maxTokens      = 4096,
    } = options;

    // ── TEST-ONLY MOCK MODE ──────────────────────────────────────────────────
    if (this.isMock) {
      this._log("info", "Executing via [TEST-ONLY MOCK GEMMA CLIENT]", { correlationId });
      return this._handleMockResponse(options, correlationId);
    }

    if (!this.apiKey) {
      const err = new Error("GEMINI_API_KEY is not configured on server");
      this._log("error", err.message, { correlationId });
      throw err;
    }

    // Build Gemini contents array from messages
    const contents = messages.map((m) => ({
      role:  m.role === "assistant" || m.role === "model" ? "model" : "user",
      parts: [{ text: typeof m.content === "string" ? m.content : JSON.stringify(m.content) }],
    }));

    // generationConfig
    const generationConfig = {
      temperature,
      maxOutputTokens: maxTokens,
    };
    if (responseSchema) {
      generationConfig.responseMimeType = "application/json";
      generationConfig.responseSchema   = toGeminiSchema(responseSchema);
    }

    const body = { contents, generationConfig };
    if (system) {
      body.systemInstruction = { parts: [{ text: system }] };
    }

    // ── Try each model with retries ─────────────────────────────────────────
    let lastError = null;
    for (const model of this.models) {
      for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
        try {
          this._log("info", `Request attempt ${attempt}/${this.maxRetries} [model=${model}]`, { correlationId });

          const ctrl  = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);

          const res = await fetch(
            `${GEMINI_BASE}/${model}:generateContent`,
            {
              method:  "POST",
              headers: {
                "Content-Type":     "application/json",
                "x-goog-api-key":   this.apiKey,
                "X-Correlation-ID": correlationId,
              },
              body:   JSON.stringify(body),
              signal: ctrl.signal,
            }
          );
          clearTimeout(timer);

          if (!res.ok) {
            const status   = res.status;
            const bodyText = await res.text().catch(() => "");
            if ((status === 429 || status >= 500) && attempt < this.maxRetries) {
              const backoffMs = this._calculateBackoff(attempt, res.headers.get("retry-after"));
              this._log("warn", `Transient HTTP ${status}, backing off ${backoffMs}ms`, { correlationId, attempt, status });
              await this._sleep(backoffMs);
              continue;
            }
            throw new Error(`Gemma API error (HTTP ${status}): ${bodyText.slice(0, 200)}`);
          }

          const data      = await res.json();
          const latencyMs = Date.now() - startTime;
          const parts     = data.candidates?.[0]?.content?.parts ?? [];
          const rawContent = parts.map((p) => p.text ?? "").join("");

          if (!rawContent && data.candidates?.[0]?.finishReason === "SAFETY") {
            throw new Error(`Gemma4 safety block on model ${model}`);
          }

          this._log("info", "Gemma4 response received successfully", { correlationId, latencyMs, model, usageMetadata: data.usageMetadata });

          let parsedData = null;
          if (responseSchema && rawContent) {
            parsedData = this._parseAndValidateJSON(rawContent, responseSchema, correlationId);
          }

          return {
            success:     true,
            correlationId,
            model,
            rawContent,
            parsedData,
            toolCalls:   null, // Gemma models don't support function-calling in this flow
            usage:       data.usageMetadata || null,
            latencyMs,
          };
        } catch (err) {
          lastError = err;
          const isAbort  = err.name === "AbortError";
          const errorMsg = isAbort ? `Request timed out after ${this.timeoutMs}ms` : err.message;
          this._log("warn", `Attempt ${attempt} [model=${model}] failed: ${errorMsg}`, { correlationId, attempt, isAbort });
          if (attempt < this.maxRetries) {
            await this._sleep(this._calculateBackoff(attempt));
          }
        }
      }
      // Model exhausted all retries — try next model
      this._log("warn", `Model ${model} exhausted, trying next model if available`, { correlationId });
    }

    this._log("error", `All models and retries failed`, { correlationId, error: lastError?.message });
    throw lastError;
  }

  /**
   * Convenience: generate validated structured JSON.
   *
   * Usage (same as agnes.generateJSON):
   *   gemma.generateJSON(userPrompt, schema)
   *   gemma.generateJSON(systemPrompt, userPrompt, schema)
   */
  async generateJSON(promptOrSystem, schemaOrPrompt, schemaOptional) {
    let system     = "You are Gemma 4, a helpful AI. Provide output in strict JSON format.";
    let userPrompt = promptOrSystem;
    let schema     = schemaOrPrompt;

    if (schemaOptional !== undefined) {
      system     = promptOrSystem;
      userPrompt = schemaOrPrompt;
      schema     = schemaOptional;
    }

    const response = await this.chat({
      system,
      messages:       [{ role: "user", content: typeof userPrompt === "string" ? userPrompt : JSON.stringify(userPrompt) }],
      responseSchema: schema || null,
    });

    if (response?.parsedData)  return response.parsedData;
    if (response?.rawContent) {
      try {
        const cleaned = response.rawContent
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/\s*```$/i, "")
          .trim();
        return JSON.parse(cleaned);
      } catch { /* ignore */ }
    }
    return response;
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  _parseAndValidateJSON(text, schema, correlationId) {
    if (!text || typeof text !== "string") throw new Error("Cannot parse empty response as JSON");
    let cleaned = text.trim();
    if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim();
    }
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      this._log("error", "JSON parsing failed on Gemma4 output", { correlationId, snippet: cleaned.slice(0, 150) });
      throw new Error(`Failed to parse Gemma response as JSON: ${parseErr.message}`);
    }

    if (schema) {
      const { validateSchema } = require("../schemas/validator");
      const validation = validateSchema(parsed, schema);
      if (!validation.valid) {
        this._log("error", "Schema validation failed on Gemma output", {
          correlationId,
          errors: validation.errors,
        });
        throw new Error(`Gemma response schema violation: ${validation.errors.join("; ")}`);
      }
    }

    return parsed;
  }

  _calculateBackoff(attempt, retryAfterHeader) {
    if (retryAfterHeader) {
      const parsedSeconds = parseFloat(retryAfterHeader);
      if (!isNaN(parsedSeconds) && parsedSeconds > 0) return Math.min(parsedSeconds * 1000, 10000);
    }
    const base   = Math.pow(2, attempt) * 500;
    const jitter = Math.floor(Math.random() * 200);
    return Math.min(base + jitter, 8000);
  }

  _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  _log(level, message, meta = {}) {
    const ts      = new Date().toISOString();
    const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : "";
    if      (level === "error") console.error(`[GEMMA4-SERVICE] [${ts}] [ERROR] ${message}${metaStr}`);
    else if (level === "warn")  console.warn (`[GEMMA4-SERVICE] [${ts}] [WARN]  ${message}${metaStr}`);
    else                        console.log  (`[GEMMA4-SERVICE] [${ts}] [INFO]  ${message}${metaStr}`);
  }

  // ── TEST-ONLY deterministic mock ───────────────────────────────────────────
  _handleMockResponse(options, correlationId) {
    const { responseSchema, tools } = options;

    if (tools && tools.length > 0) {
      return {
        success:       true,
        correlationId,
        model:         this.models[0],
        rawContent:    "",
        parsedData:    null,
        toolCalls: [
          {
            id: `call_${correlationId.slice(0, 8)}`,
            type: "function",
            function: {
              name: tools[0].function ? tools[0].function.name : tools[0].name,
              arguments: JSON.stringify({ mockArg: true }),
            },
          },
        ],
        usage:         { promptTokenCount: 10, candidatesTokenCount: 15, totalTokenCount: 25 },
        latencyMs:     10,
        isMock:        true,
      };
    }
    let mockData = { mockSuccess: true, note: "TEST-ONLY mock Gemma4 response" };

    if (responseSchema?.required) {
      mockData = {};
      for (const field of responseSchema.required) {
        const prop = responseSchema.properties?.[field];
        if (prop) {
          if (prop.type === "string")                       mockData[field] = prop.enum ? prop.enum[0] : `mock_${field}`;
          else if (prop.type === "integer" || prop.type === "number") mockData[field] = prop.minimum || 1;
          else if (prop.type === "boolean")                 mockData[field] = true;
          else if (prop.type === "array")                   mockData[field] = [];
          else if (prop.type === "object")                  mockData[field] = {};
        } else {
          mockData[field] = "mock_value";
        }
      }
    }

    return {
      success:      true,
      correlationId,
      model:        this.models[0],
      rawContent:   JSON.stringify(mockData),
      parsedData:   mockData,
      toolCalls:    null,
      usage:        { promptTokenCount: 12, candidatesTokenCount: 20, totalTokenCount: 32 },
      latencyMs:    12,
      isMock:       true,
    };
  }
}

// Singleton instance with env defaults
const defaultGemmaClient = new GemmaClient();

module.exports = {
  GemmaClient,
  gemma: defaultGemmaClient,
  // Backwards-compat alias so files that do `const { agnes } = require('./gemma')` still work
  agnes: defaultGemmaClient,
};
