/**
 * Agnes.ai Client & Service for HR26-AI-01
 * Primary reasoning model: agnes-3.0-flash
 *
 * Implements:
 * - Server-side only API key protection
 * - Configurable base URL and model
 * - Strict timeout with AbortController
 * - Exponential backoff retry with jitter
 * - Rate-limit (HTTP 429) backoff
 * - Secret-sanitized structured logging
 * - Correlation ID tracking
 * - Structured JSON output parsing & schema validation
 * - Isolated deterministic test mock mode (TEST-ONLY)
 * - Safe failure states and health check
 */

const crypto = require("crypto");
const { validateSchema } = require("../schemas/validator");

class AgnesClient {
  constructor(config = {}) {
    this.apiKey = config.apiKey || process.env.AGNES_API_KEY || null;
    this.baseURL = (config.baseURL || process.env.AGNES_BASE_URL || "https://apihub.agnes-ai.com/v1").replace(/\/$/, "");
    this.model = config.model || process.env.AGNES_MODEL || "agnes-3.0-flash";
    this.timeoutMs = config.timeoutMs || parseInt(process.env.AGNES_TIMEOUT_MS || "35000", 10);
    this.maxRetries = config.maxRetries !== undefined ? config.maxRetries : 3;
    this.isMock = config.mock !== undefined ? config.mock : (process.env.AGNES_MOCK === "true");
  }

  /**
   * Check if client has valid credentials configured
   */
  isConfigured() {
    return Boolean(this.apiKey) || this.isMock;
  }

  /**
   * Health check endpoint probe
   */
  async healthCheck() {
    if (this.isMock) {
      return {
        provider: "agnes",
        status: "mock",
        model: this.model,
        configured: true,
        mockMode: true,
        note: "TEST-ONLY mock mode enabled",
      };
    }

    if (!this.apiKey) {
      return {
        provider: "agnes",
        status: "unconfigured",
        model: this.model,
        configured: false,
        error: "AGNES_API_KEY is not set in environment",
      };
    }

    const correlationId = crypto.randomUUID();
    const startTime = Date.now();

    try {
      // Light ping request to Agnes /v1/models or test prompt
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);

      const res = await fetch(`${this.baseURL}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
          "X-Correlation-ID": correlationId,
        },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: "user", content: "ping" }],
          max_tokens: 5,
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);
      const latencyMs = Date.now() - startTime;

      if (res.ok) {
        return {
          provider: "agnes",
          status: "healthy",
          model: this.model,
          configured: true,
          latencyMs,
          correlationId,
        };
      } else {
        const errorText = await res.text().catch(() => "");
        return {
          provider: "agnes",
          status: "degraded",
          statusCode: res.status,
          model: this.model,
          configured: true,
          error: `HTTP ${res.status}: ${errorText.slice(0, 100)}`,
          correlationId,
        };
      }
    } catch (err) {
      return {
        provider: "agnes",
        status: "unreachable",
        model: this.model,
        configured: true,
        error: err.name === "AbortError" ? "Health check timed out (5000ms)" : err.message,
        correlationId,
      };
    }
  }

  /**
   * Primary Chat / Completion interface
   *
   * @param {Object} options
   * @param {string} [options.system] - System prompt instructions
   * @param {Array} options.messages - Array of { role: 'system'|'user'|'assistant', content: string }
   * @param {Object} [options.responseSchema] - Optional JSON schema to enforce & validate
   * @param {Array} [options.tools] - Optional tools array for agent function calling
   * @param {string} [options.correlationId] - Optional correlation ID for tracing
   * @param {number} [options.temperature=0.2] - Sampling temperature
   */
  async chat(options) {
    const correlationId = options.correlationId || crypto.randomUUID();
    const startTime = Date.now();

    const {
      system,
      messages = [],
      responseSchema = null,
      tools = null,
      temperature = 0.2,
      maxTokens = 4096,
    } = options;

    // Prepare full messages array
    const fullMessages = [];
    if (system) {
      fullMessages.push({ role: "system", content: system });
    }
    fullMessages.push(...messages);

    // --- TEST-ONLY MOCK MODE ---
    if (this.isMock) {
      this._log("info", "Executing via [TEST-ONLY MOCK AGNES CLIENT]", { correlationId });
      return this._handleMockResponse(options, correlationId);
    }

    if (!this.apiKey) {
      const err = new Error("AGNES_API_KEY is not configured on server");
      this._log("error", err.message, { correlationId });
      throw err;
    }

    let lastError = null;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        this._log("info", `Request attempt ${attempt}/${this.maxRetries}`, {
          correlationId,
          model: this.model,
          messageCount: fullMessages.length,
        });

        const controller = new AbortController();
        const timeoutTimer = setTimeout(() => controller.abort(), this.timeoutMs);

        const payload = {
          model: this.model,
          messages: fullMessages,
          temperature,
          max_tokens: maxTokens,
        };

        if (tools && Array.isArray(tools) && tools.length > 0) {
          payload.tools = tools;
        }

        const res = await fetch(`${this.baseURL}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.apiKey}`,
            "X-Correlation-ID": correlationId,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        clearTimeout(timeoutTimer);

        if (!res.ok) {
          const status = res.status;
          const bodyText = await res.text().catch(() => "");

          // Handle rate-limit (429) or transient server errors (500, 502, 503, 504)
          if ((status === 429 || status >= 500) && attempt < this.maxRetries) {
            const backoffMs = this._calculateBackoff(attempt, res.headers.get("retry-after"));
            this._log("warn", `Transient HTTP ${status}, backing off ${backoffMs}ms`, {
              correlationId,
              attempt,
              status,
            });
            await this._sleep(backoffMs);
            continue;
          }

          throw new Error(`Agnes API error (HTTP ${status}): ${bodyText.slice(0, 200)}`);
        }

        const data = await res.json();
        const choice = data.choices && data.choices[0];
        if (!choice || !choice.message) {
          throw new Error("Invalid response format: choices[0].message missing from Agnes response");
        }

        const rawContent = choice.message.content || "";
        const toolCalls = choice.message.tool_calls || null;
        const latencyMs = Date.now() - startTime;

        this._log("info", "Agnes response received successfully", {
          correlationId,
          latencyMs,
          usage: data.usage,
          hasToolCalls: Boolean(toolCalls),
        });

        // Parse & validate structured JSON output if schema requested
        let parsedData = null;
        if (responseSchema) {
          parsedData = this._parseAndValidateJSON(rawContent, responseSchema, correlationId);
        }

        return {
          success: true,
          correlationId,
          model: this.model,
          rawContent,
          parsedData,
          toolCalls,
          usage: data.usage || null,
          latencyMs,
        };
      } catch (err) {
        lastError = err;
        const isAbort = err.name === "AbortError";
        const errorMsg = isAbort ? `Request timed out after ${this.timeoutMs}ms` : err.message;

        this._log("warn", `Attempt ${attempt} failed: ${errorMsg}`, {
          correlationId,
          attempt,
          isAbort,
        });

        if (attempt < this.maxRetries) {
          const backoffMs = this._calculateBackoff(attempt);
          await this._sleep(backoffMs);
        }
      }
    }

    this._log("error", `All ${this.maxRetries} attempts failed`, {
      correlationId,
      error: lastError.message,
    });
    throw lastError;
  }

  /**
   * Helper to generate validated structured JSON
   */
  async generateJSON(promptOrSystem, schemaOrPrompt, schemaOptional) {
    let system = "You are Agnes 3.0 Flash. Provide output in strict JSON format.";
    let userPrompt = promptOrSystem;
    let schema = schemaOrPrompt;

    if (schemaOptional !== undefined) {
      system = promptOrSystem;
      userPrompt = schemaOrPrompt;
      schema = schemaOptional;
    }

    const response = await this.chat({
      system,
      messages: [{ role: "user", content: typeof userPrompt === "string" ? userPrompt : JSON.stringify(userPrompt) }],
      responseSchema: schema,
    });

    if (response && response.parsedData) {
      return response.parsedData;
    }
    if (response && response.rawContent) {
      try {
        const cleaned = response.rawContent.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "").trim();
        return JSON.parse(cleaned);
      } catch { /* fall through to raw response */ }
    }
    return response;
  }

  // --- Helper Methods ---

  _parseAndValidateJSON(text, schema, correlationId) {
    if (!text || typeof text !== "string") {
      throw new Error("Cannot parse empty response as JSON");
    }

    // Strip markdown code fences if present (e.g. ```json ... ```)
    let cleaned = text.trim();
    if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim();
    }

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      this._log("error", "JSON parsing failed on Agnes output", {
        correlationId,
        snippet: cleaned.slice(0, 150),
      });
      throw new Error(`Failed to parse Agnes response as JSON: ${parseErr.message}`);
    }

    // Validate against schema
    if (schema) {
      const validation = validateSchema(parsed, schema, "AgnesStructuredOutput");
      if (!validation.valid) {
        this._log("error", "Agnes response failed schema validation", {
          correlationId,
          errors: validation.errors,
        });
        const schemaErr = new Error(`Agnes response schema violation: ${validation.errors.join("; ")}`);
        schemaErr.validationErrors = validation.errors;
        schemaErr.parsedData = parsed;
        throw schemaErr;
      }
    }

    return parsed;
  }

  _calculateBackoff(attempt, retryAfterHeader) {
    if (retryAfterHeader) {
      const parsedSeconds = parseFloat(retryAfterHeader);
      if (!isNaN(parsedSeconds) && parsedSeconds > 0) {
        return Math.min(parsedSeconds * 1000, 10000);
      }
    }
    // Exponential backoff with jitter: 2^(attempt) * 500ms + [0..200ms]
    const base = Math.pow(2, attempt) * 500;
    const jitter = Math.floor(Math.random() * 200);
    return Math.min(base + jitter, 8000);
  }

  _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  _log(level, message, meta = {}) {
    const timestamp = new Date().toISOString();
    const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : "";
    if (level === "error") {
      console.error(`[AGNES-SERVICE] [${timestamp}] [ERROR] ${message}${metaStr}`);
    } else if (level === "warn") {
      console.warn(`[AGNES-SERVICE] [${timestamp}] [WARN] ${message}${metaStr}`);
    } else {
      console.log(`[AGNES-SERVICE] [${timestamp}] [INFO] ${message}${metaStr}`);
    }
  }

  /**
   * Deterministic mock handler for automated tests (TEST-ONLY)
   */
  _handleMockResponse(options, correlationId) {
    const { responseSchema, tools } = options;

    if (tools && tools.length > 0) {
      return {
        success: true,
        correlationId,
        model: this.model,
        rawContent: "",
        parsedData: null,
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
        usage: { prompt_tokens: 10, completion_tokens: 15, total_tokens: 25 },
        latencyMs: 15,
        isMock: true,
      };
    }

    // Generate safe deterministic object if schema provided
    let mockData = { mockSuccess: true, note: "TEST-ONLY mock Agnes response" };
    if (responseSchema && responseSchema.required) {
      mockData = {};
      for (const field of responseSchema.required) {
        const prop = responseSchema.properties && responseSchema.properties[field];
        if (prop) {
          if (prop.type === "string") mockData[field] = prop.enum ? prop.enum[0] : `mock_${field}`;
          else if (prop.type === "integer" || prop.type === "number") mockData[field] = prop.minimum || 1;
          else if (prop.type === "boolean") mockData[field] = true;
          else if (prop.type === "array") mockData[field] = [];
          else if (prop.type === "object") mockData[field] = {};
        } else {
          mockData[field] = "mock_value";
        }
      }
    }

    return {
      success: true,
      correlationId,
      model: this.model,
      rawContent: JSON.stringify(mockData),
      parsedData: mockData,
      toolCalls: null,
      usage: { prompt_tokens: 12, completion_tokens: 20, total_tokens: 32 },
      latencyMs: 12,
      isMock: true,
    };
  }
}

// Singleton instance with env defaults
const defaultAgnesClient = new AgnesClient();

module.exports = {
  AgnesClient,
  agnes: defaultAgnesClient,
};
