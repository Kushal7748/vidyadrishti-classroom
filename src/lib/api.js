// Same-origin: Vite dev server proxies /api → the AI proxy (port 3001).
const API_BASE = "";

async function post(path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json;
}

export async function checkHealth() {
  const res = await fetch(`${API_BASE}/api/health`);
  return res.json();
}

/** Returns { provider, data: lessonPlan } */
export function fetchLesson(config) {
  return post("/api/lesson", {
    classLevel: config.classLevel,
    subject: config.subject,
    topic: config.topic,
    teacherName: config.teacher.name,
    teacherStyle: config.teacher.style,
    studentNames: config.studentNames,
    customDoubt: config.customDoubt,
    segmentCount: 3,
  });
}

/** Returns { provider, data: { stops:[{id,title,spoken,board}] } } */
export function fetchTour(config) {
  return post("/api/tour", {
    classLevel: config?.classLevel ?? 3,
    teacherName: config?.teacher?.name ?? "Miss Anaya",
  });
}

/** Returns { provider, data: { spoken:[], boardSteps:[] } } */
export function askDoubt(question, config, extra = {}) {
  return post("/api/doubt", {
    question,
    topic: config.topic,
    classLevel: config.classLevel,
    teacherName: config.teacher.name,
    studentName: extra.studentName ?? config.userName ?? "",
    reexplain: Boolean(extra.reexplain),
  });
}

// ---- Learner Intelligence APIs (HR26-AI-01) ----
export function createOrResolveLearner(data) {
  return post("/api/learners", data);
}

export async function fetchLearner(id) {
  const res = await fetch(`${API_BASE}/api/learners/${encodeURIComponent(id)}`);
  return res.json();
}

export async function fetchLearnerModel(id) {
  const res = await fetch(`${API_BASE}/api/learners/${encodeURIComponent(id)}/model`);
  return res.json();
}

export function recordLearnerOutcome(id, outcome) {
  return post(`/api/learners/${encodeURIComponent(id)}/outcome`, outcome);
}

export function submitEvidence(event) {
  return post("/api/evidence", event).catch((err) => {
    console.warn("[evidence] Failed to submit non-blocking evidence event:", err.message);
  });
}

export async function fetchEvidenceSummary(learnerId, conceptId) {
  const query = conceptId ? `?conceptId=${encodeURIComponent(conceptId)}` : "";
  const res = await fetch(`${API_BASE}/api/evidence/summary/${encodeURIComponent(learnerId)}${query}`);
  return res.json();
}

export async function fetchLearnerPredictions(learnerId) {
  const res = await fetch(`${API_BASE}/api/learners/${encodeURIComponent(learnerId)}/predictions`);
  return res.json().catch(() => ({ predictions: [] }));
}

export async function fetchLearnerPath(learnerId) {
  const res = await fetch(`${API_BASE}/api/learners/${encodeURIComponent(learnerId)}/path`);
  return res.json().catch(() => null);
}

export async function fetchLearnerPathHistory(learnerId) {
  const res = await fetch(`${API_BASE}/api/learners/${encodeURIComponent(learnerId)}/path/history`);
  return res.json().catch(() => []);
}

export async function fetchSourceConflicts() {
  const res = await fetch(`${API_BASE}/api/sources/detect-conflicts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  return res.json().catch(() => ({ conflictGroups: [] }));
}

export async function fetchAgentRuns(learnerId) {
  const res = await fetch(`${API_BASE}/api/agent/runs/${encodeURIComponent(learnerId)}`);
  return res.json().catch(() => []);
}

export async function sendVoiceCommand({ command, role = "learner", learnerId = "current" }) {
  return post("/api/agent/voice", { command, role, learnerId });
}

export async function fetchCurriculumGraph() {
  const res = await fetch(`${API_BASE}/api/curriculum/graph`);
  return res.json().catch(() => ({ nodes: [], edges: [] }));
}

export async function seedGoldDemo() {
  return post("/api/demo/seed", {});
}
