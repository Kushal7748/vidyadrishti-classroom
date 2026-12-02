/**
 * Database Foundation for Vidhyadhirsti HR26-AI-01
 * Supports Supabase Postgres with seamless in-memory fallback for local/offline execution.
 */

const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL || null;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || null;

const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

const isRemoteDbDisabled =
  process.env.NODE_ENV === "test" || process.env.DISABLE_REMOTE_DB === "true";

let supabase = null;
if (isSupabaseConfigured && !isRemoteDbDisabled) {
  try {
    const client = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });
    // Fast probe: check if Supabase actually responds within 1200ms
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1200);
    fetch(`${supabaseUrl}/rest/v1/`, {
      headers: { apikey: supabaseKey },
      signal: ctrl.signal,
    })
      .then((res) => {
        clearTimeout(timer);
        if (res && res.ok) {
          supabase = client;
          console.log("[DB] Supabase online and responsive:", supabaseUrl);
        } else {
          console.log("[DB] Supabase returned " + (res ? res.status : "unknown") + ", active zero-latency memoryStore engaged.");
        }
      })
      .catch(() => {
        clearTimeout(timer);
        console.log("[DB] Supabase unreachable, active zero-latency memoryStore engaged.");
      });
  } catch (err) {
    console.warn("[DB] Failed to initialize Supabase client, falling back to in-memory store:", err.message);
  }
}

// In-Memory Storage Tables (Fallback and Fast Local Test Store)
const memoryStore = {
  learners: new Map(),
  learner_preferences: new Map(),
  concepts: new Map(),
  concept_edges: [],
  evidence_events: [],
  learner_concepts: new Map(), // key: `${learner_id}:${concept_id}`
  predictions: [],
  sources: new Map(),
  source_claims: [],
  conflict_groups: new Map(),
  knowledge_snapshots: new Map(),
  learning_paths: [],
  path_changes: [],
  agent_runs: new Map(),
  teacher_overrides: [],
  lesson_runs: [],
};

// --- Repository Implementations ---

const learnerRepo = {
  async createLearner(data) {
    const record = {
      ...data,
      created_at: data.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    memoryStore.learners.set(record.id, record);
    if (supabase) {
      const dbRecord = {
        id: record.id,
        name: record.name || record.display_name || "Student",
        grade: parseInt(record.grade || record.grade_level, 10) || 3,
        language: record.language || "en-IN",
        created_at: record.created_at,
        updated_at: record.updated_at,
      };
      const { data: inserted, error } = await supabase.from("learners").insert([dbRecord]).select().maybeSingle();
      if (error) {
        console.warn("[DB] learners Supabase insert failed, using memoryStore:", error.message);
        return record;
      }
      return { ...record, ...inserted };
    }
    return record;
  },

  async getLearner(id) {
    const mem = memoryStore.learners.get(id);
    if (supabase) {
      try {
        const { data, error } = await supabase.from("learners").select("*").eq("id", id).maybeSingle();
        if (error) return mem || null;
        return mem ? { ...data, ...mem } : data;
      } catch {
        return mem || null;
      }
    }
    return mem || null;
  },

  async updateLearner(id, updates) {
    const updatedRecord = { ...updates, updated_at: new Date().toISOString() };
    const current = memoryStore.learners.get(id) || {};
    const merged = { ...current, ...updatedRecord };
    memoryStore.learners.set(id, merged);

    if (supabase) {
      const dbRecord = {
        updated_at: updatedRecord.updated_at,
      };
      if (updates.name !== undefined) dbRecord.name = updates.name;
      if (updates.grade !== undefined) dbRecord.grade = parseInt(updates.grade, 10) || 3;
      if (updates.language !== undefined) dbRecord.language = updates.language;

      const { data, error } = await supabase.from("learners").update(dbRecord).eq("id", id).select().maybeSingle();
      if (error) {
        console.warn("[DB] learners Supabase update failed, using memoryStore:", error.message);
        return merged;
      }
      return { ...merged, ...data };
    }
    return merged;
  },

  async ensureLearner(id, displayName = "Student", gradeLevel = 3) {
    try {
      const existing = await this.getLearner(id);
      if (existing) return existing;
      return await this.createLearner({ id, display_name: displayName, grade_level: gradeLevel });
    } catch {
      return { id, display_name: displayName, grade_level: gradeLevel };
    }
  },

  async getPreference(learnerId) {
    if (supabase) {
      const { data, error } = await supabase.from("learner_preferences").select("*").eq("learner_id", learnerId).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }
    return memoryStore.learner_preferences.get(learnerId) || null;
  },

  async upsertPreference(data) {
    const record = { ...data, updated_at: new Date().toISOString() };
    if (supabase) {
      const { data: upserted, error } = await supabase.from("learner_preferences").upsert([record]).select().single();
      if (error) throw new Error(error.message);
      return upserted;
    }
    memoryStore.learner_preferences.set(data.learner_id, record);
    return record;
  },

  async getConceptState(learnerId, conceptId) {
    if (supabase) {
      const { data, error } = await supabase
        .from("learner_concepts")
        .select("*")
        .eq("learner_id", learnerId)
        .eq("concept_id", conceptId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }
    return memoryStore.learner_concepts.get(`${learnerId}:${conceptId}`) || null;
  },

  async upsertConceptState(data) {
    const record = { ...data, last_seen: new Date().toISOString() };
    memoryStore.learner_concepts.set(`${data.learner_id}:${data.concept_id}`, record);
    if (supabase) {
      const dbRecord = {
        learner_id: record.learner_id,
        concept_id: record.concept_id,
        mastery: parseFloat(record.mastery) || 0.5,
        confidence: parseFloat(record.confidence) || 0.5,
        attempts: parseInt(record.attempts, 10) || 0,
        correct: parseInt(record.correct || record.successes, 10) || 0,
        errors: parseInt(record.errors, 10) || 0,
        wrong_streak: parseInt(record.wrong_streak || record.consecutive_errors, 10) || 0,
        last_seen: record.last_seen,
      };
      const { data: upserted, error } = await supabase.from("learner_concepts").upsert([dbRecord]).select().single();
      if (error) {
        console.warn("[DB] learner_concepts Supabase upsert failed, using memoryStore:", error.message);
        return record;
      }
      return upserted;
    }
    return record;
  },

  async getAllConceptStates(learnerId) {
    if (supabase) {
      const { data, error } = await supabase.from("learner_concepts").select("*").eq("learner_id", learnerId);
      if (error || !data || data.length === 0) {
        const memResults = [];
        for (const [key, val] of memoryStore.learner_concepts.entries()) {
          if (key.startsWith(`${learnerId}:`)) memResults.push(val);
        }
        return memResults;
      }
      return data || [];
    }
    const results = [];
    for (const [key, val] of memoryStore.learner_concepts.entries()) {
      if (key.startsWith(`${learnerId}:`)) results.push(val);
    }
    return results;
  },
};

const conceptRepo = {
  async upsertConcept(data) {
    if (supabase) {
      const { data: upserted, error } = await supabase.from("concepts").upsert([data]).select().single();
      if (error) throw new Error(error.message);
      return upserted;
    }
    memoryStore.concepts.set(data.id, data);
    return data;
  },

  async getConcept(id) {
    if (supabase) {
      const { data, error } = await supabase.from("concepts").select("*").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }
    return memoryStore.concepts.get(id) || null;
  },

  async addEdge(edgeData) {
    if (supabase) {
      const { data, error } = await supabase.from("concept_edges").upsert([edgeData]).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    memoryStore.concept_edges.push(edgeData);
    return edgeData;
  },

  async getPrerequisites(conceptId) {
    if (supabase) {
      const { data, error } = await supabase
        .from("concept_edges")
        .select("*, concepts!from_concept_id(*)")
        .eq("to_concept_id", conceptId)
        .eq("relationship_type", "prerequisite");
      if (error) throw new Error(error.message);
      return data || [];
    }
    return memoryStore.concept_edges.filter(
      (e) => e.to_concept_id === conceptId && e.relationship_type === "prerequisite"
    );
  },
};

const evidenceRepo = {
  async record(event) {
    const record = { ...event, created_at: event.created_at || new Date().toISOString() };
    memoryStore.evidence_events.push(record);
    if (supabase) {
      const dbRecord = {
        id: record.id,
        learner_id: record.learner_id || record.learnerId,
        concept_id: record.concept_id || record.conceptId,
        type: record.type || record.event_type || "quiz_answer",
        value: record.value || record.details || {},
        metadata: record.metadata || {},
        created_at: record.created_at,
      };
      const { data, error } = await supabase.from("evidence_events").insert([dbRecord]).select().single();
      if (error) {
        console.warn("[DB] evidence_events Supabase insert failed, using memoryStore:", error.message);
        return record;
      }
      return { ...record, ...data };
    }
    return record;
  },

  async getByLearner(learnerId, limit = 50) {
    if (supabase) {
      const { data, error } = await supabase
        .from("evidence_events")
        .select("*")
        .eq("learner_id", learnerId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return data || [];
    }
    return memoryStore.evidence_events
      .filter((e) => e.learner_id === learnerId)
      .slice(-limit)
      .reverse();
  },
};

const predictionRepo = {
  async save(prediction) {
    const record = { ...prediction, created_at: prediction.created_at || new Date().toISOString() };
    memoryStore.predictions.push(record);
    if (supabase) {
      const dbRecord = {
        id: record.id,
        learner_id: record.learner_id || record.learnerId,
        concept_id: record.concept_id || record.conceptId,
        predicted_risk: (record.predicted_risk || record.riskLevel || "low").toLowerCase(),
        failure_probability: parseFloat(record.failure_probability || record.riskScore) || 0.0,
        prerequisite_gap_concept_ids: record.prerequisite_gap_concept_ids || record.prerequisiteGapConceptIds || [],
        rationale: record.rationale || record.reason || "Predictive evaluation",
        recommended_action: record.recommended_action || record.action || "none",
        created_at: record.created_at,
      };
      const { data, error } = await supabase.from("predictions").insert([dbRecord]).select().single();
      if (error) {
        console.warn("[DB] predictions Supabase insert failed, using memoryStore:", error.message);
        return record;
      }
      return { ...record, ...data };
    }
    return record;
  },

  async getByLearner(learnerId, limit = 10) {
    if (supabase) {
      const { data, error } = await supabase
        .from("predictions")
        .select("*")
        .eq("learner_id", learnerId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return data || [];
    }
    return memoryStore.predictions
      .filter((p) => p.learner_id === learnerId)
      .slice(-limit)
      .reverse();
  },
};

const pathRepo = {
  async savePath(learningPath) {
    const record = { ...learningPath, created_at: learningPath.created_at || new Date().toISOString() };
    if (supabase) {
      const dbRecord = {
        id: record.id,
        learner_id: record.learner_id || record.learnerId,
        version: record.version || 1,
        nodes: record.nodes || [],
        status: record.status || "active",
        reason: record.reason || null,
        created_at: record.created_at,
      };
      const { data, error } = await supabase.from("learning_paths").upsert([dbRecord]).select().single();
      if (error) {
        console.warn("[DB] learning_paths Supabase upsert failed, using memoryStore:", error.message);
        memoryStore.learning_paths.push(record);
        return record;
      }
      memoryStore.learning_paths.push(record);
      return { ...record, ...data };
    }
    memoryStore.learning_paths.push(record);
    return record;
  },

  async getActivePath(learnerId) {
    if (supabase) {
      const { data, error } = await supabase
        .from("learning_paths")
        .select("*")
        .eq("learner_id", learnerId)
        .eq("status", "active")
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }
    const paths = memoryStore.learning_paths.filter((p) => p.learner_id === learnerId && p.status === "active");
    return paths.length > 0 ? paths[paths.length - 1] : null;
  },

  async getPaths(learnerId) {
    if (supabase) {
      const { data, error } = await supabase
        .from("learning_paths")
        .select("*")
        .eq("learner_id", learnerId)
        .order("version", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    }
    return memoryStore.learning_paths.filter((p) => p.learner_id === learnerId);
  },

  async recordChange(pathChange) {
    const record = { ...pathChange, created_at: pathChange.created_at || new Date().toISOString() };
    if (supabase) {
      const { data, error } = await supabase.from("path_changes").insert([record]).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    memoryStore.path_changes.push(record);
    return record;
  },

  async getHistory(learnerId) {
    if (supabase) {
      const { data, error } = await supabase
        .from("path_changes")
        .select("*")
        .eq("learner_id", learnerId)
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    }
    return memoryStore.path_changes.filter((pc) => pc.learner_id === learnerId);
  },
};

const sourceRepo = {
  async saveSource(source) {
    const record = { ...source, created_at: source.created_at || new Date().toISOString() };
    memoryStore.sources.set(record.id, record);
    if (supabase) {
      const dbRecord = {
        id: record.id,
        title: record.title,
        type: record.type,
        version_date: record.version_date || record.versionDate || null,
        authority: parseFloat(record.authority) || 0.8,
        educator_status: record.educator_status || record.educatorStatus || "pending_review",
        content_hash: record.content_hash || null,
        created_at: record.created_at,
      };
      const { data, error } = await supabase.from("sources").upsert([dbRecord]).select().single();
      if (error) {
        console.warn("[DB] sources Supabase upsert failed, using memoryStore:", error.message);
        return record;
      }
      return { ...record, ...data };
    }
    return record;
  },

  async getSource(id) {
    if (memoryStore.sources.has(id)) {
      return memoryStore.sources.get(id);
    }
    if (supabase) {
      const { data, error } = await supabase.from("sources").select("*").eq("id", id).maybeSingle();
      if (error) {
        console.warn("[DB] getSource Supabase error:", error.message);
        return null;
      }
      return data;
    }
    return null;
  },

  async listSources() {
    if (memoryStore.sources.size > 0) {
      return Array.from(memoryStore.sources.values());
    }
    if (supabase) {
      const { data, error } = await supabase.from("sources").select("*");
      if (error) {
        console.warn("[DB] listSources Supabase query failed, falling back to memoryStore:", error.message);
        return Array.from(memoryStore.sources.values());
      }
      return data || [];
    }
    return Array.from(memoryStore.sources.values());
  },

  async saveClaim(claim) {
    memoryStore.source_claims.push(claim);
    if (supabase) {
      const { data, error } = await supabase.from("source_claims").upsert([claim]).select().single();
      if (error) {
        console.warn("[DB] source_claims Supabase upsert failed, using memoryStore:", error.message);
        return claim;
      }
      return data;
    }
    return claim;
  },

  async listAllClaims() {
    if (supabase) {
      const { data, error } = await supabase.from("source_claims").select("*").limit(500);
      if (error) {
        return [...memoryStore.source_claims];
      }
      // Merge Supabase results with in-memory (in-memory takes precedence for recency)
      const merged = [...(data || [])];
      for (const mem of memoryStore.source_claims) {
        if (!merged.find((d) => d.id === mem.id)) merged.push(mem);
      }
      return merged;
    }
    return [...memoryStore.source_claims];
  },

  async getClaimsByConcept(conceptId) {
    if (supabase) {
      const { data, error } = await supabase.from("source_claims").select("*").eq("concept_id", conceptId);
      if (error) {
        return memoryStore.source_claims.filter((c) => c.concept_id === conceptId);
      }
      return data && data.length > 0 ? data : memoryStore.source_claims.filter((c) => c.concept_id === conceptId);
    }
    return memoryStore.source_claims.filter((c) => c.concept_id === conceptId);
  },

  async saveConflictGroup(conflict) {
    memoryStore.conflict_groups.set(conflict.id, conflict);
    if (supabase) {
      const dbRecord = {
        id: conflict.id,
        claim_key: conflict.claim_key,
        status: conflict.status || "unresolved",
        decision_source_id: conflict.decision_source_id || null,
        reason: conflict.reason || null,
        review_required: Boolean(conflict.review_required),
      };
      const { data, error } = await supabase.from("conflict_groups").upsert([dbRecord]).select().single();
      if (error) {
        console.warn("[DB] conflict_groups Supabase upsert failed, using memoryStore:", error.message);
        return conflict;
      }
      return { ...conflict, ...data };
    }
    return conflict;
  },

  async saveSnapshot(snapshot) {
    const record = { ...snapshot, created_at: snapshot.created_at || new Date().toISOString() };
    memoryStore.knowledge_snapshots.set(record.id, record);
    if (supabase) {
      const dbRecord = {
        id: record.id,
        source_ids: record.source_ids || [],
        resolved_conflict_ids: record.resolved_conflict_ids || [],
        locked_claim_ids: record.locked_claim_ids || [],
        created_at: record.created_at,
      };
      const { data, error } = await supabase.from("knowledge_snapshots").upsert([dbRecord]).select().single();
      if (error) {
        console.warn("[DB] knowledge_snapshots Supabase upsert failed, using memoryStore:", error.message);
        return record;
      }
      return { ...record, ...data };
    }
    return record;
  },

  async getSnapshot(id) {
    if (memoryStore.knowledge_snapshots.has(id)) {
      return memoryStore.knowledge_snapshots.get(id);
    }
    if (supabase) {
      const { data, error } = await supabase.from("knowledge_snapshots").select("*").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }
    return null;
  },
};

const agentRepo = {
  async recordRun(agentRun) {
    // Full record for in-memory store (all fields preserved)
    const fullRecord = {
      ...agentRun,
      learner_id: agentRun.learnerId || agentRun.learner_id,
      created_at: agentRun.created_at || new Date().toISOString(),
    };

    if (supabase) {
      // Map to Supabase agent_runs table schema
      const dbRecord = {
        id:               agentRun.id,
        agent_type:       agentRun.agentType || "learner_adaptation_agent",
        session_id:       agentRun.sessionId || agentRun.topic || agentRun.learnerId || agentRun.learner_id || "unknown",
        input_hash:       agentRun.currentPathId || null,
        tool_calls:       agentRun.toolCalls || [],
        decision:         agentRun.decision || {},
        validation_result: agentRun.finalStatus === "SUCCESS"
          ? "valid"
          : agentRun.finalStatus === "TEACHER_LOCK"
            ? "override_required"
            : "rejected",
        created_at: agentRun.startedAt || new Date().toISOString(),
      };
      const { data, error } = await supabase.from("agent_runs").insert([dbRecord]).select().single();
      if (error) {
        // Fall through to in-memory on schema mismatch
        console.warn("[DB] agent_runs Supabase insert failed, using memoryStore:", error.message);
        memoryStore.agent_runs.set(fullRecord.id, fullRecord);
        return fullRecord;
      }
      // Store full record in memory for retrieval by tests
      memoryStore.agent_runs.set(fullRecord.id, fullRecord);
      return fullRecord;
    }
    memoryStore.agent_runs.set(fullRecord.id, fullRecord);
    return fullRecord;
  },


  async getRun(id) {
    if (memoryStore.agent_runs.has(id)) {
      return memoryStore.agent_runs.get(id);
    }
    if (supabase) {
      const { data, error } = await supabase.from("agent_runs").select("*").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      if (data) {
        return {
          ...data,
          learnerId: data.session_id,
        };
      }
      return null;
    }
    return memoryStore.agent_runs.get(id) || null;
  },

  async listByLearner(learnerId) {
    if (supabase) {
      const { data, error } = await supabase
        .from("agent_runs")
        .select("*")
        .eq("learner_id", learnerId)
        .order("started_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    }
    return Array.from(memoryStore.agent_runs.values()).filter((r) => r.learnerId === learnerId);
  },
};

// Alias: agentRunRepo — used by Phase 17+ agent services
const agentRunRepo = {
  async save(agentRun) { return agentRepo.recordRun(agentRun); },
  async get(id)       { return agentRepo.getRun(id); },
  async listByLearner(learnerId) { return agentRepo.listByLearner(learnerId); },
};


const teacherOverrideRepo = {
  async recordOverride(override) {
    const record = { ...override, created_at: override.created_at || new Date().toISOString() };
    memoryStore.teacher_overrides.push(record);
    if (supabase) {
      const dbRecord = {
        id: record.id,
        teacher_id: record.teacher_id || "TEACHER_DEFAULT",
        learner_id: record.learner_id || "system",
        path_version: record.path_version || null,
        action: record.action,
        target_id: record.target_id || null,
        reason: record.reason,
        created_at: record.created_at,
      };
      const { data, error } = await supabase.from("teacher_overrides").insert([dbRecord]).select().single();
      if (error) {
        console.warn("[DB] teacher_overrides Supabase insert failed, using memoryStore:", error.message);
        return record;
      }
      return { ...record, ...data };
    }
    return record;
  },

  async getByLearner(learnerId) {
    if (supabase) {
      const { data, error } = await supabase
        .from("teacher_overrides")
        .select("*")
        .eq("learner_id", learnerId)
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    }
    return memoryStore.teacher_overrides.filter((o) => o.learner_id === learnerId);
  },
};

module.exports = {
  supabase,
  isSupabaseConfigured,
  memoryStore,
  learnerRepo,
  conceptRepo,
  evidenceRepo,
  predictionRepo,
  pathRepo,
  sourceRepo,
  agentRepo,
  agentRunRepo,
  teacherOverrideRepo,
};

