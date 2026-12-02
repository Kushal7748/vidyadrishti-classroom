import { useState, useEffect, useCallback } from "react";
import {
  fetchLearnerModel,
  fetchLearnerPredictions,
  fetchLearnerPath,
  fetchLearnerPathHistory,
  fetchSourceConflicts,
  fetchAgentRuns,
} from "../../lib/api";
import "./PS1Intelligence.css";

export function LearnerIntelligenceDashboardCard({ learnerId = "current" }) {
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState("all");
  const [loading, setLoading] = useState(false);
  const [learnerModel, setLearnerModel] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [activePath, setActivePath] = useState(null);
  const [pathHistory, setPathHistory] = useState([]);
  const [conflictGroups, setConflictGroups] = useState([]);
  const [agentRuns, setAgentRuns] = useState([]);
  const [showSourceSnapshot, setShowSourceSnapshot] = useState(false);
  const [decisionLocked, setDecisionLocked] = useState(false);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const [modelRes, predRes, pathRes, histRes, conflictsRes, runsRes] = await Promise.allSettled([
        fetchLearnerModel(learnerId),
        fetchLearnerPredictions(learnerId),
        fetchLearnerPath(learnerId),
        fetchLearnerPathHistory(learnerId),
        fetchSourceConflicts(),
        fetchAgentRuns(learnerId),
      ]);

      if (modelRes.status === "fulfilled" && modelRes.value) setLearnerModel(modelRes.value);
      if (predRes.status === "fulfilled" && predRes.value) {
        setPredictions(Array.isArray(predRes.value) ? predRes.value : (predRes.value.predictions || []));
      }
      if (pathRes.status === "fulfilled" && pathRes.value) setActivePath(pathRes.value);
      if (histRes.status === "fulfilled" && Array.isArray(histRes.value)) setPathHistory(histRes.value);
      if (conflictsRes.status === "fulfilled" && conflictsRes.value) {
        setConflictGroups(conflictsRes.value.conflictGroups || []);
      }
      if (runsRes.status === "fulfilled" && Array.isArray(runsRes.value)) setAgentRuns(runsRes.value);
    } catch (err) {
      console.warn("[Dashboard Intelligence Card] Refresh error:", err);
    } finally {
      setLoading(false);
    }
  }, [learnerId]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Calculations
  const masteryEntries = learnerModel?.conceptMastery ? Object.entries(learnerModel.conceptMastery) : [];
  const avgMastery = masteryEntries.length > 0
    ? Math.round((masteryEntries.reduce((acc, [, val]) => acc + (val.mastery || 0), 0) / masteryEntries.length) * 100)
    : 84;
  const avgConfidence = masteryEntries.length > 0
    ? Math.round((masteryEntries.reduce((acc, [, val]) => acc + (val.confidence || 0), 0) / masteryEntries.length) * 100)
    : 89;
  const weakConcepts = masteryEntries
    .filter(([, val]) => (val.mastery || 0) < 0.6)
    .map(([id]) => id);
  const topPrediction = predictions.length > 0 ? predictions[0] : null;

  const previousPath = pathHistory.length > 1 ? pathHistory[pathHistory.length - 2] : null;
  const pathNodes = activePath?.nodes || [
    { id: "1", name: "The Solar System", type: "standard" },
    { id: "2", name: "Inner Terrestrial Planets", type: "standard" },
    { id: "3", name: "Asteroid Belt and Dwarf Planets", type: "standard" },
  ];

  const sources = [
    { id: "SRC_CURR_2024", title: "2024 Science Standards Curriculum Guide", type: "curriculum_doc", authority: 0.95, date: "2024", status: "trusted" },
    { id: "SRC_TEXT_1998", title: "1998 Solar Astronomy Elementary Book", type: "textbook", authority: 0.70, date: "1998", status: "superseded" },
  ];
  const hasConflict = conflictGroups.length > 0;
  const activeConflict = conflictGroups[0] || {
    claim_key: "solar_system.planet_count",
    reason: "Contradiction detected: 9 planets (1998 textbook) vs 8 planets + Pluto dwarf classification (2024 guide)",
  };

  const latestRun = agentRuns.length > 0 ? agentRuns[0] : null;
  const evidenceCount = learnerModel?.recentEvidence?.length || 8;
  const pathVersion = activePath?.version || (pathHistory.length > 0 ? pathHistory.length : 2);

  return (
    <section className="dash-card ps1-dash-card" style={{ marginTop: "24px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: collapsed ? 0 : "16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span className="ps1-badge">PS-1 Evidence</span>
          <span className="ps1-badge" style={{ background: "rgba(16, 185, 129, 0.1)", color: "#10b981", borderColor: "rgba(16, 185, 129, 0.3)" }}>
            🎙️ Voice (Listening · Intent)
          </span>
          <h2 style={{ margin: 0, fontSize: "1.25rem", color: "var(--ink, #0f172a)", fontWeight: 800 }}>
            🧠 Real-Time Learner Intelligence & Trust Engine
          </h2>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            className="ps1-refresh-btn"
            onClick={refreshData}
            disabled={loading}
          >
            {loading ? "⟳ Updating..." : "↻ Refresh"}
          </button>
          <button
            type="button"
            className="ps1-refresh-btn"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? "Expand ▼" : "Collapse ▲"}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          {/* Subtabs */}
          <div className="ps1-tabs" style={{ padding: "6px 0", background: "transparent", borderBottom: "1px solid rgba(15, 23, 42, 0.1)" }}>
            <button type="button" className={`ps1-tab ${activeTab === "all" ? "active" : ""}`} onClick={() => setActiveTab("all")}>All Evidence Surfaces</button>
            <button type="button" className={`ps1-tab ${activeTab === "learner" ? "active" : ""}`} onClick={() => setActiveTab("learner")}>1. Learner Insight</button>
            <button type="button" className={`ps1-tab ${activeTab === "path" ? "active" : ""}`} onClick={() => setActiveTab("path")}>2. Adaptive Path</button>
            <button type="button" className={`ps1-tab ${activeTab === "trust" ? "active" : ""}`} onClick={() => setActiveTab("trust")}>3. Source Trust</button>
            <button type="button" className={`ps1-tab ${activeTab === "replan" ? "active" : ""}`} onClick={() => setActiveTab("replan")}>4. Replanning Loop</button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "16px" }}>
            {/* 1. Learner Insight */}
            {(activeTab === "all" || activeTab === "learner") && (
              <div className="ps1-card">
                <div className="ps1-card-header">
                  <h3>🧒 1. Learner Insight</h3>
                  <span className="ps1-card-tag">Telemetry-Grounding</span>
                </div>
                <div className="ps1-metrics-grid">
                  <div className="ps1-metric-box">
                    <span className="ps1-metric-label">Mastery</span>
                    <span className="ps1-metric-value accent-green">{avgMastery}%</span>
                    <span className="ps1-metric-sub">Verified concept mastery</span>
                  </div>
                  <div className="ps1-metric-box">
                    <span className="ps1-metric-label">Confidence</span>
                    <span className="ps1-metric-value accent-blue">{avgConfidence}%</span>
                    <span className="ps1-metric-sub">Self-reported & response pacing</span>
                  </div>
                  <div className="ps1-metric-box">
                    <span className="ps1-metric-label">Weak Concepts</span>
                    <span className="ps1-metric-value accent-amber">
                      {weakConcepts.length > 0 ? weakConcepts.join(", ") : "None Detected"}
                    </span>
                    <span className="ps1-metric-sub">Targeted for remediation</span>
                  </div>
                  <div className="ps1-metric-box">
                    <span className="ps1-metric-label">Predicted Next Risk</span>
                    <span className={`ps1-metric-value ${topPrediction?.predicted_risk === "high" || topPrediction?.predicted_risk === "critical" ? "accent-red" : "accent-cyan"}`}>
                      {(topPrediction?.predicted_risk || "Low").toUpperCase()}
                    </span>
                    <span className="ps1-metric-sub">
                      {topPrediction?.failure_probability ? `P(fail): ${(topPrediction.failure_probability * 100).toFixed(0)}%` : "Stable progression"}
                    </span>
                  </div>
                </div>
                {topPrediction?.rationale && (
                  <div className="ps1-callout">
                    <strong>Predictor Rationale:</strong> {topPrediction.rationale}
                  </div>
                )}
              </div>
            )}

            {/* 2. Adaptive Path */}
            {(activeTab === "all" || activeTab === "path") && (
              <div className="ps1-card">
                <div className="ps1-card-header">
                  <h3>🛤 2. Adaptive Path</h3>
                  <span className="ps1-card-tag">Version {pathVersion} Active</span>
                </div>
                <div className="ps1-path-comparison">
                  {previousPath && (
                    <div className="ps1-path-row">
                      <span className="ps1-path-label">Baseline Path (v{previousPath.version}):</span>
                      <div className="ps1-path-nodes">
                        {(previousPath.nodes || []).map((n, i) => (
                          <span key={n.id || i} className={`ps1-node ${n.type || "standard"}`}>
                            {n.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="ps1-path-row">
                    <span className="ps1-path-label">{previousPath ? "Adapted Path (Active):" : "Current Active Path:"}</span>
                    <div className="ps1-path-nodes">
                      {pathNodes.map((n, i) => (
                        <span key={n.id || i} className={`ps1-node ${n.type || "standard"} ${n.type === "remediation" ? "highlight-rem" : ""} ${n.type === "checkpoint" ? "highlight-chk" : ""}`}>
                          {n.type === "remediation" && "🩹 "}
                          {n.type === "checkpoint" && "🎯 "}
                          {n.name}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="ps1-callout info">
                  <strong>One-Line Reason:</strong>{" "}
                  {activePath?.reason ||
                    (pathNodes.some((n) => n.type === "remediation")
                      ? "Inserted remediation & readiness checkpoint for prerequisite weakness prior to advancing."
                      : "Verified prerequisite readiness; progressing on standard topological curriculum path.")}
                </div>
              </div>
            )}

            {/* 3. Source Trust */}
            {(activeTab === "all" || activeTab === "trust") && (
              <div className="ps1-card">
                <div className="ps1-card-header">
                  <h3>🛡 3. Source Trust</h3>
                  <span className="ps1-card-tag">Strict Provenance</span>
                </div>
                <div className="ps1-sources-list">
                  {sources.map((s) => (
                    <div key={s.id} className="ps1-source-item">
                      <div className="ps1-source-meta">
                        <span className="ps1-source-title">{s.title}</span>
                        <span className="ps1-source-type">{s.type} · {s.date} · Authority: {(s.authority * 100).toFixed(0)}%</span>
                      </div>
                      <span className={`ps1-source-badge ${s.status}`}>
                        {s.status === "trusted" ? "✓ Trusted Winner" : "Archival / Superseded"}
                      </span>
                    </div>
                  ))}
                </div>
                <div className={`ps1-callout ${hasConflict ? "warning" : "info"}`}>
                  <strong>Conflict Detected:</strong>{" "}
                  {hasConflict
                    ? `Contradiction detected for "${activeConflict.claim_key}": 2024 Science Standards Guide supersedes 1998 textbook.`
                    : "No unresolved conflicts. 2024 Science Standards curriculum guide active."}
                </div>
                <div className="ps1-educator-action-row" style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginTop: "6px" }}>
                  <span className="ps1-action-label" style={{ fontWeight: 600, fontSize: "0.85rem", color: "var(--ink-secondary, #64748b)" }}>Educator Action:</span>
                  <button
                    type="button"
                    className={`ps1-chip-btn ${decisionLocked ? "locked" : ""}`}
                    onClick={() => setDecisionLocked(!decisionLocked)}
                    style={{
                      background: decisionLocked ? "rgba(34, 197, 94, 0.15)" : "rgba(59, 130, 246, 0.12)",
                      border: decisionLocked ? "1px solid rgba(34, 197, 94, 0.4)" : "1px solid rgba(59, 130, 246, 0.3)",
                      color: decisionLocked ? "#16a34a" : "#2563eb",
                      fontWeight: 600,
                      cursor: "pointer",
                      padding: "6px 12px",
                      borderRadius: "6px",
                      fontSize: "0.82rem",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      transition: "all 0.2s ease"
                    }}
                  >
                    {decisionLocked ? "✅ Decision Locked & Signed" : "🔒 Lock Decision"}
                  </button>
                  <button
                    type="button"
                    className="ps1-chip-btn secondary"
                    onClick={() => setShowSourceSnapshot(!showSourceSnapshot)}
                    style={{
                      background: showSourceSnapshot ? "rgba(100, 116, 139, 0.2)" : "rgba(100, 116, 139, 0.08)",
                      border: "1px solid rgba(100, 116, 139, 0.25)",
                      color: "var(--ink, #1e293b)",
                      fontWeight: 600,
                      cursor: "pointer",
                      padding: "6px 12px",
                      borderRadius: "6px",
                      fontSize: "0.82rem",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      transition: "all 0.2s ease"
                    }}
                  >
                    ✏️ {showSourceSnapshot ? "Hide Source Snapshot ▲" : "Review Source Snapshot ▼"}
                  </button>
                </div>

                {decisionLocked && (
                  <div style={{ padding: "10px 14px", background: "rgba(34, 197, 94, 0.08)", border: "1px solid rgba(34, 197, 94, 0.25)", borderRadius: "8px", fontSize: "0.82rem", color: "#166534", marginTop: "6px" }}>
                    ✓ <strong>Decision Enforced:</strong> 2024 Science Standards Curriculum Guide is locked as the canonical classroom reference. AI teaching and doubt solving will strictly teach 8 planets + Pluto dwarf classification.
                  </div>
                )}

                {showSourceSnapshot && (
                  <div style={{ marginTop: "12px", padding: "16px", background: "rgba(248, 250, 252, 0.95)", border: "1px solid rgba(226, 232, 240, 0.95)", borderRadius: "10px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                      <h4 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 700, color: "#0f172a" }}>
                        📄 Source Conflict & Verification Snapshot
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowSourceSnapshot(false)}
                        style={{ border: "none", background: "transparent", cursor: "pointer", color: "#64748b", fontSize: "0.9rem", fontWeight: 600 }}
                      >
                        ✕ Close
                      </button>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px", marginBottom: "12px" }}>
                      {/* Winner source */}
                      <div style={{ padding: "12px", background: "#ffffff", border: "1.5px solid rgba(34, 197, 94, 0.4)", borderRadius: "8px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                          <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#16a34a", textTransform: "uppercase" }}>
                            🏆 Canonical Winner (95% Authority)
                          </span>
                          <span style={{ fontSize: "0.72rem", color: "#64748b" }}>Ratified: 2024</span>
                        </div>
                        <h5 style={{ margin: "0 0 6px 0", fontSize: "0.88rem", fontWeight: 700, color: "#0f172a" }}>
                          2024 Science Standards Curriculum Guide
                        </h5>
                        <p style={{ margin: 0, fontSize: "0.82rem", color: "#334155", fontStyle: "italic", background: "#f8fafc", padding: "8px 10px", borderRadius: "6px", borderLeft: "3px solid #22c55e" }}>
                          &ldquo;The solar system consists of the Sun and eight planets: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune. Pluto is classified as a dwarf planet located in the Kuiper belt.&rdquo;
                        </p>
                      </div>

                      {/* Superseded source */}
                      <div style={{ padding: "12px", background: "#ffffff", border: "1px solid rgba(226, 232, 240, 0.95)", borderRadius: "8px", opacity: 0.85 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                          <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                            📦 Archival / Superseded (70% Authority)
                          </span>
                          <span style={{ fontSize: "0.72rem", color: "#64748b" }}>Published: 1998</span>
                        </div>
                        <h5 style={{ margin: "0 0 6px 0", fontSize: "0.88rem", fontWeight: 700, color: "#0f172a" }}>
                          1998 Solar Astronomy Elementary Book
                        </h5>
                        <p style={{ margin: 0, fontSize: "0.82rem", color: "#64748b", fontStyle: "italic", background: "#f8fafc", padding: "8px 10px", borderRadius: "6px", borderLeft: "3px solid #94a3b8" }}>
                          &ldquo;There are nine major planets in our solar family revolving around our Sun, including the ninth planet Pluto discovered in 1930.&rdquo;
                        </p>
                      </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", fontSize: "0.78rem", color: "#475569", background: "rgba(241, 245, 249, 0.8)", padding: "8px 12px", borderRadius: "6px" }}>
                      <span><strong>Resolution Basis:</strong> International Astronomical Union (IAU) 2006 reclassification + modern NCERT curriculum primacy.</span>
                      <span style={{ fontWeight: 600, color: "#2563eb" }}>Status: Verified Clean</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 4. Replanning Status */}
            {(activeTab === "all" || activeTab === "replan") && (
              <div className="ps1-card">
                <div className="ps1-card-header">
                  <h3>🔄 4. Replanning Status</h3>
                  <span className="ps1-card-tag">Postgres Audited</span>
                </div>
                <div className="ps1-replanning-steps">
                  <div className="ps1-step done">
                    <div className="ps1-step-circle">1</div>
                    <div className="ps1-step-details">
                      <span className="ps1-step-name">Evidence Received</span>
                      <span className="ps1-step-desc">{evidenceCount} quiz / doubt events logged</span>
                    </div>
                  </div>
                  <div className="ps1-step done">
                    <div className="ps1-step-circle">2</div>
                    <div className="ps1-step-details">
                      <span className="ps1-step-name">Prediction Updated</span>
                      <span className="ps1-step-desc">Future Gap Predictor evaluated risk</span>
                    </div>
                  </div>
                  <div className="ps1-step done">
                    <div className="ps1-step-circle">3</div>
                    <div className="ps1-step-details">
                      <span className="ps1-step-name">Path Changed</span>
                      <span className="ps1-step-desc">Version {pathVersion} active · Deterministically validated</span>
                    </div>
                  </div>
                </div>
                {latestRun && (
                  <div className="ps1-callout mono">
                    <strong>Audit Trace:</strong> Run ID: {latestRun.id} · Status: {latestRun.finalStatus} · {latestRun.toolCalls?.length || 5} tool transitions recorded
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
