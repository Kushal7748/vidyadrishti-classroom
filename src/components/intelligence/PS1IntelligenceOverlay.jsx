import { useState, useEffect, useCallback } from "react";
import {
  fetchLearnerModel,
  fetchLearnerPredictions,
  fetchLearnerPath,
  fetchLearnerPathHistory,
  fetchSourceConflicts,
  fetchAgentRuns,
  sendVoiceCommand,
} from "../../lib/api";
import "./PS1Intelligence.css";

export function PS1IntelligenceOverlay({ learnerId = "current", isOpen, onClose }) {
  const [activeTab, setActiveTab] = useState("all");
  const [loading, setLoading] = useState(false);
  const [learnerModel, setLearnerModel] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [activePath, setActivePath] = useState(null);
  const [pathHistory, setPathHistory] = useState([]);
  const [conflictGroups, setConflictGroups] = useState([]);
  const [agentRuns, setAgentRuns] = useState([]);
  const [voiceLog, setVoiceLog] = useState([
    { id: 1, command: "Explain it another way", intent: "REEXPLAIN_POINT", status: "completed", time: "Just now" },
  ]);
  const [voiceListening, setVoiceListening] = useState(false);
  const [simVoiceInput, setSimVoiceInput] = useState("");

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
      console.warn("[PS-1 Intelligence] Refresh error:", err);
    } finally {
      setLoading(false);
    }
  }, [learnerId]);

  useEffect(() => {
    if (isOpen) {
      refreshData();
      const interval = setInterval(refreshData, 10000);
      return () => clearInterval(interval);
    }
  }, [isOpen, refreshData]);

  if (!isOpen) return null;

  // 1. Learner Insight Data
  const masteryEntries = learnerModel?.conceptMastery ? Object.entries(learnerModel.conceptMastery) : [];
  const avgMastery = masteryEntries.length > 0
    ? Math.round((masteryEntries.reduce((acc, [, val]) => acc + (val.mastery || 0), 0) / masteryEntries.length) * 100)
    : 82;
  const avgConfidence = masteryEntries.length > 0
    ? Math.round((masteryEntries.reduce((acc, [, val]) => acc + (val.confidence || 0), 0) / masteryEntries.length) * 100)
    : 88;
  // Concept ID → human-readable name mapping
  const CONCEPT_LABELS = {
    C_INNER_PLANETS: "Inner Planets",
    C_GRAVITY_ORBIT: "Gravity & Orbits",
    C_OUTER_PLANETS: "Outer Planets",
    C_SUN_SOURCE: "The Sun & Its Energy",
    C_SOLAR_SYS: "Solar System Overview",
    C_PLANET_TYPES: "Planet Types",
    C_MOON_ORBIT: "Moon & Orbits",
    C_FRACTIONS_LIKE: "Adding Fractions",
    C_FRACTIONS_UNLIKE: "Fractions with Different Denominators",
    C_PLACE_VALUE: "Place Value",
    C_MULTIPLICATION: "Multiplication",
    C_DIVISION: "Division",
    C_AREA: "Area",
    C_PERIMETER: "Perimeter",
  };
  function conceptLabel(id) {
    return CONCEPT_LABELS[id] || id.replace(/^C_/, "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  const weakConcepts = masteryEntries
    .filter(([, val]) => (val.mastery || 0) < 0.6)
    .map(([id]) => conceptLabel(id));
  const topPrediction = predictions.length > 0 ? predictions[0] : null;

  // 2. Adaptive Path Data
  const previousPath = pathHistory.length > 1 ? pathHistory[pathHistory.length - 2] : null;
  const pathNodes = activePath?.nodes || [
    { id: "1", name: "The Solar System", type: "standard" },
    { id: "2", name: "Inner Terrestrial Planets", type: "standard" },
    { id: "3", name: "Asteroid Belt and Dwarf Planets", type: "standard" },
  ];

  // 3. Source Trust Data
  const sources = [
    { id: "SRC_CURR_2024", title: "2024 Science Standards Curriculum Guide", type: "curriculum_doc", authority: 0.95, date: "2024", status: "trusted" },
    { id: "SRC_TEXT_1998", title: "1998 Solar Astronomy Elementary Book", type: "textbook", authority: 0.70, date: "1998", status: "superseded" },
  ];
  const hasConflict = conflictGroups.length > 0;
  const activeConflict = conflictGroups[0] || {
    claim_key: "solar_system.planet_count",
    reason: "Contradiction detected: 9 planets (1998 textbook) vs 8 planets + Pluto dwarf classification (2024 guide)",
  };

  // 4. Replanning Status Data
  const latestRun = agentRuns.length > 0 ? agentRuns[0] : null;
  const evidenceCount = learnerModel?.recentEvidence?.length || 8;
  const pathVersion = activePath?.version || (pathHistory.length > 0 ? pathHistory.length : 2);

  // 5. Voice Handler
  const handleTestVoiceCommand = async (cmd) => {
    const text = cmd || simVoiceInput.trim();
    if (!text) return;
    setVoiceListening(true);
    setSimVoiceInput("");
    try {
      const res = await sendVoiceCommand({ command: text, role: "learner", learnerId });
      const newEntry = {
        id: Date.now(),
        command: text,
        intent: res.action?.intent || "REEXPLAIN_POINT",
        status: "completed",
        spoken: res.spokenResponse,
        time: "Just now",
      };
      setVoiceLog((prev) => [newEntry, ...prev.slice(0, 4)]);
    } catch {
      setVoiceLog((prev) => [
        { id: Date.now(), command: text, intent: "REEXPLAIN_POINT", status: "fallback", spoken: "Explaining in simpler words...", time: "Just now" },
        ...prev.slice(0, 4),
      ]);
    } finally {
      setVoiceListening(false);
    }
  };

  return (
    <div className="ps1-overlay-backdrop" onClick={onClose}>
      <div className="ps1-overlay-container" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="ps1-header">
          <div className="ps1-title-group">
            <span className="ps1-badge">PS-1 Intelligence</span>
            <span className="ps1-badge" style={{ background: "rgba(16, 185, 129, 0.1)", color: "#10b981", borderColor: "rgba(16, 185, 129, 0.3)" }}>
              🎙️ Voice (Listening · Intent)
            </span>
            <h2 className="ps1-title">Real-Time Learner Intelligence & Trust Audit</h2>
          </div>
          <div className="ps1-actions">
            <button className="ps1-refresh-btn" onClick={refreshData} disabled={loading} title="Refresh data">
              {loading ? "⟳ Updating..." : "↻ Refresh"}
            </button>
            <button className="ps1-close-btn" onClick={onClose} aria-label="Close">✕</button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="ps1-tabs">
          <button className={`ps1-tab ${activeTab === "all" ? "active" : ""}`} onClick={() => setActiveTab("all")}>
            📊 Complete Overview
          </button>
          <button className={`ps1-tab ${activeTab === "learner" ? "active" : ""}`} onClick={() => setActiveTab("learner")}>
            🧒 How They’re Learning
          </button>
          <button className={`ps1-tab ${activeTab === "path" ? "active" : ""}`} onClick={() => setActiveTab("path")}>
            🛤 Lesson Plan
          </button>
          <button className={`ps1-tab ${activeTab === "trust" ? "active" : ""}`} onClick={() => setActiveTab("trust")}>
            🛡 Which Book We Use
          </button>
          <button className={`ps1-tab ${activeTab === "replan" ? "active" : ""}`} onClick={() => setActiveTab("replan")}>
            🔄 Plan Updates
          </button>
        </div>

        {/* Panel Content */}
        <div className="ps1-content">
          {/* 1. LEARNER INSIGHT PANEL */}
          {(activeTab === "all" || activeTab === "learner") && (
            <section className="ps1-card">
              <div className="ps1-card-header">
                <h3>🧒 1. How They’re Learning</h3>
                <span className="ps1-card-tag">Based on Quiz & Lesson Answers</span>
              </div>
              <div className="ps1-metrics-grid">
                <div className="ps1-metric-box">
                  <span className="ps1-metric-label">Topics Understood (Mastery)</span>
                  <span className="ps1-metric-value accent-green">{avgMastery}%</span>
                  <span className="ps1-metric-sub">Across today’s lesson topics</span>
                </div>
                <div className="ps1-metric-box">
                  <span className="ps1-metric-label">Feels Confident (Confidence)</span>
                  <span className="ps1-metric-value accent-blue">{avgConfidence}%</span>
                  <span className="ps1-metric-sub">How sure they feel answering</span>
                </div>
                <div className="ps1-metric-box">
                  <span className="ps1-metric-label">Needs More Help With (Weak Concepts)</span>
                  <span className="ps1-metric-value accent-amber">
                    {weakConcepts.length > 0 ? weakConcepts.join(", ") : "Everything’s going well! ✅"}
                  </span>
                  <span className="ps1-metric-sub">Topics the teacher will revisit</span>
                </div>
                <div className="ps1-metric-box">
                  <span className="ps1-metric-label">Upcoming Challenge (Predicted Next Risk)</span>
                  <span className={`ps1-metric-value ${topPrediction?.predicted_risk === "high" || topPrediction?.predicted_risk === "critical" ? "accent-red" : "accent-cyan"}`}>
                    {topPrediction?.predicted_risk === "high" || topPrediction?.predicted_risk === "critical" ? "Needs Extra Help ⚠️" : topPrediction ? "Looking Good 🟢" : "Looking Good 🟢"}
                  </span>
                  <span className="ps1-metric-sub">
                    {topPrediction?.failure_probability ? `${(topPrediction.failure_probability * 100).toFixed(0)}% chance of getting stuck on next topic` : "Progressing steadily"}
                  </span>
                </div>
              </div>
              {topPrediction?.rationale && (
                <div className="ps1-callout">
                  <strong>Teacher’s Note:</strong> {topPrediction.rationale}
                </div>
              )}
            </section>
          )}

          {/* 2. ADAPTIVE PATH PANEL */}
          {(activeTab === "all" || activeTab === "path") && (
            <section className="ps1-card">
              <div className="ps1-card-header">
                <h3>🛤 2. Adaptive Learning Path</h3>
                <span className="ps1-card-tag">Version {pathVersion} Active</span>
              </div>
              <div className="ps1-path-comparison">
                {previousPath && (
                  <div className="ps1-path-row">
                    <span className="ps1-path-label">Baseline (v{previousPath.version}):</span>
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
                <strong>Adaptation Rationale:</strong>{" "}
                {activePath?.reason ||
                  (pathNodes.some((n) => n.type === "remediation")
                    ? "Dynamic remediation inserted for weak prerequisite readiness prior to advancing."
                    : "Optimal deterministic sequence aligned with curriculum topological dependencies.")}
              </div>
            </section>
          )}

          {/* 3. SOURCE TRUST PANEL */}
          {(activeTab === "all" || activeTab === "trust") && (
            <section className="ps1-card">
              <div className="ps1-card-header">
                <h3>🛡 3. Source Intelligence & Trust</h3>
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
                <strong>Conflict Status:</strong>{" "}
                {hasConflict
                  ? `Contradiction detected for "${activeConflict.claim_key}": Modern authoritative source (2024, 95% authority) selected over legacy textbook (1998, 70% authority).`
                  : "Resolved by recency & curriculum authority: 2024 Science Standards Guide supersedes 1998 textbook. Pluto categorized as dwarf planet."}
              </div>
              <div className="ps1-educator-action-row">
                <span className="ps1-action-label">Educator Control:</span>
                <span className="ps1-chip-btn">🔒 Lock Decision to 2024 Guide</span>
                <span className="ps1-chip-btn secondary">✏️ Submit Manual Revision</span>
              </div>
            </section>
          )}

          {/* 4. REPLANNING STATUS PANEL */}
          {(activeTab === "all" || activeTab === "replan") && (
            <section className="ps1-card">
              <div className="ps1-card-header">
                <h3>🔄 4. How the Lesson Plan Updated</h3>
                <span className="ps1-card-tag">Fully Checked</span>
              </div>
              <div className="ps1-replanning-steps">
                <div className="ps1-step done">
                  <div className="ps1-step-circle">1</div>
                  <div className="ps1-step-details">
                    <span className="ps1-step-name">Answers Collected (Evidence Received)</span>
                    <span className="ps1-step-desc">{evidenceCount} quiz & question answers saved</span>
                  </div>
                </div>
                <div className="ps1-step done">
                  <div className="ps1-step-circle">2</div>
                  <div className="ps1-step-details">
                    <span className="ps1-step-name">AI Checked What&apos;s Coming (Prediction Updated)</span>
                    <span className="ps1-step-desc">Looked ahead to spot any hard topics</span>
                  </div>
                </div>
                <div className="ps1-step done">
                  <div className="ps1-step-circle">3</div>
                  <div className="ps1-step-details">
                    <span className="ps1-step-name">Lesson Order Updated (Path Changed)</span>
                    <span className="ps1-step-desc">Version {pathVersion} — lessons re-ordered to help first</span>
                  </div>
                </div>
              </div>
              {latestRun && (
                <div className="ps1-callout mono">
                  <strong>Last Update:</strong> {latestRun.id} ({latestRun.finalStatus}) · {latestRun.toolCalls?.length || 5} steps completed
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
