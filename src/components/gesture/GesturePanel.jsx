import { useEffect, useRef, useState } from "react";
import { gestureState, gestureEvents } from "../../lib/gestureState";
import { useLessonStore } from "../../store/useLessonStore";
import { SleepinessTracker, calculateEyeMetrics } from "../../lib/sleepinessDetector";
import { eyeGazeEngine } from "../../lib/eyeGazeEngine";
import "./GesturePanel.css";

const WASM_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const FACE_LANDMARKER_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

const RAISE_MS = 3000;
const RAISE_COOLDOWN_MS = 6000;
// two-hand zoom (from the classic touchless virtual-mouse): spread both index
// fingertips apart to zoom IN, bring them together to zoom OUT
const ZOOM_STEP = 0.045; // normalized spread change to register — slight/tremor movements do nothing
const ZOOM_GAIN = 1.8; // spread change → zoom level
// virtual-mouse tuning (inspired by the classic PyAutoGUI touchless mouse)
const FRAME_REDUCTION = 0.16; // dead border of the camera frame
const SMOOTHENING = 5; // cursor easing divisor
const CLICK_ON = 0.55; // index↔middle tip distance / hand size → click
const CLICK_OFF = 0.75; // must separate past this to re-arm (no repeat clicks)
// anti-jitter deviation gates: natural hand tremor below these thresholds is
// ignored entirely, so the cursor/camera/zoom hold perfectly still.
const CURSOR_DEADZONE = 0.01; // normalized screen units
const LOOK_DEADZONE = 0.015; // palm-steering channel
const PINCH_DEADBAND = 0.03; // pinch ratio — tiny finger tremble ≠ zoom change
const LOOK_EMA = 0.18; // extra low-pass on the look channel

const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function analyse(lm) {
  // extended finger: tip further from wrist than its pip joint
  const wrist = lm[0];
  const ext = {};
  for (const [name, tip, pip] of [["index", 8, 6], ["middle", 12, 10], ["ring", 16, 14], ["pinky", 20, 18]]) {
    ext[name] = dist(lm[tip], wrist) > dist(lm[pip], wrist) * 1.15;
  }
  const extended = Object.values(ext).filter(Boolean).length;
  const handSize = Math.max(dist(wrist, lm[9]), 1e-3);
  return {
    palmOpen: extended >= 4,
    pointing: ext.index && !ext.middle && !ext.ring && !ext.pinky, // ☝️ cursor
    clickPose: ext.index && ext.middle && !ext.ring && !ext.pinky, // ✌️ click
    clickDist: dist(lm[8], lm[12]) / handSize, // index↔middle gap
    pinch: dist(lm[4], lm[8]) / handSize, // thumb↔index (zoom)
    ix: lm[8].x, // index fingertip (cursor)
    iy: lm[8].y,
    px: lm[9].x, // palm centre (look-around)
    py: lm[9].y,
  };
}

// map camera coords to screen with a dead border, like np.interp + clamp
const interp = (v) => Math.min(1, Math.max(0, (v - FRAME_REDUCTION) / (1 - 2 * FRAME_REDUCTION)));

// mirrored skeleton overlay for any number of hands
function drawHands(ctx, canvas, hands, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  for (const lm of hands) {
    for (const [i, j] of CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo((1 - lm[i].x) * canvas.width, lm[i].y * canvas.height);
      ctx.lineTo((1 - lm[j].x) * canvas.width, lm[j].y * canvas.height);
      ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    for (const p of lm) {
      ctx.beginPath();
      ctx.arc((1 - p.x) * canvas.width, p.y * canvas.height, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Gesture-first control panel: always-on webcam preview (bottom-right) with
 * live hand-landmark skeleton, plus the gesture interpreter that feeds
 * gestureState (look/zoom) and fires discrete events (hand raise, pinch tap).
 * All processing is local — no frames ever leave the browser.
 */
export function GesturePanel() {
  const isBlindMode = useLessonStore((s) => s.isBlindMode);
  const [on, setOn] = useState(true);
  const [status, setStatus] = useState("starting"); // starting | on | error
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    gestureState.enabled = on && status === "on" && !isBlindMode;
  }, [on, status, isBlindMode]);

  useEffect(() => {
    if (isBlindMode) {
      setStatus("blind_mode");
      return;
    }
    if (!on) {
      setStatus("starting");
      return;
    }
    let cancelled = false;
    let stream, landmarker, faceLandmarker, faceDetector, raf;
    let raisedSince = 0;
    let raiseCooldownUntil = 0;
    let clickArmed = true; // latched: one click per ✌️-close, no repeats while held
    let zoomPrevDist = null; // two-hand spread from the previous frame
    const sleepinessTracker = new SleepinessTracker();

    // Active student tracking & locking
    let lockedFace = null; // { centerX, centerY, width, height, chinY, foreheadY }
    let lastPersonSeenAt = 0;
    let personLocked = false;

    (async () => {
      try {
        const { FilesetResolver, HandLandmarker, FaceLandmarker, FaceDetector } = await import("@mediapipe/tasks-vision");
        const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
        landmarker = await HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
          runningMode: "VIDEO",
          numHands: 4, // detect up to 4 hands to prioritize the student's 2 nearest hands over intruders
        });

        // Face & eye landmark detection for sleepiness monitoring, attention & student lock
        try {
          faceLandmarker = await FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: FACE_LANDMARKER_URL, delegate: "GPU" },
            runningMode: "VIDEO",
            outputFaceBlendshapes: true,
            numFaces: 2, // detect multiple faces to select foreground active student
          });
        } catch (e) {
          console.warn("FaceLandmarker unavailable, trying FaceDetector fallback:", e.message);
          try {
            faceDetector = await FaceDetector.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "GPU" },
              runningMode: "VIDEO",
            });
          } catch (err) {
            console.warn("Face detector unavailable:", err.message);
          }
        }

        let lastFaceCheck = 0;
        let lastHandCheck = 0;
        let lastRes = null;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, frameRate: 24 },
        });
        if (cancelled) return;
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        setStatus("on");

        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");

        const tick = () => {
          if (cancelled) return;
          raf = requestAnimationFrame(tick);
          if (!video || video.readyState < 2) return;

          // Only resize canvas if video dimensions changed, avoiding expensive layout reflows
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }

          // mirrored preview
          ctx.save();
          ctx.scale(-1, 1);
          ctx.drawImage(video, -canvas.width, 0);
          ctx.restore();

          // Attention & sleepiness monitoring + active student face tracking (~4x/sec)
          const nowMs = Date.now();
          if (nowMs - lastFaceCheck > 200) {
            lastFaceCheck = nowMs;
            try {
              if (faceLandmarker) {
                const faceRes = faceLandmarker.detectForVideo(video, performance.now());
                const metrics = calculateEyeMetrics(faceRes);
                gestureState.facePresent = metrics.facePresent;
                if (metrics.facePresent) gestureState.lastFaceAt = nowMs;
                else if (!gestureState.lastFaceAt) gestureState.lastFaceAt = nowMs;

                // Mobility Impaired Eye Gaze & Dwell tracking
                if (faceRes.faceLandmarks?.[0]) {
                  const pupil = eyeGazeEngine.extractPupilVector(faceRes.faceLandmarks[0]);
                  if (pupil) {
                    eyeGazeEngine.updateGaze(pupil);
                  }
                }

                // Active Student Selection & Lock from face landmarks:
                // Find foreground student: closest to center (0.5) and largest face area
                const allFaces = faceRes.faceLandmarks || [];
                if (allFaces.length > 0) {
                  let bestFace = null;
                  let bestScore = -1;

                  for (const f of allFaces) {
                    let minX = 1, maxX = 0, minY = 1, maxY = 0;
                    for (const pt of f) {
                      if (pt.x < minX) minX = pt.x;
                      if (pt.x > maxX) maxX = pt.x;
                      if (pt.y < minY) minY = pt.y;
                      if (pt.y > maxY) maxY = pt.y;
                    }
                    const w = Math.max(0.04, maxX - minX);
                    const h = Math.max(0.04, maxY - minY);
                    const cx = (minX + maxX) / 2;
                    const cy = (minY + maxY) / 2;
                    const distFromCenter = Math.abs(cx - 0.5);
                    const area = w * h;
                    const score = area * 2.0 - distFromCenter * 0.4;

                    if (score > bestScore) {
                      bestScore = score;
                      const chinY = f[152]?.y ?? maxY;
                      const foreheadY = f[10]?.y ?? minY;
                      bestFace = { centerX: cx, centerY: cy, width: w, height: h, chinY, foreheadY };
                    }
                  }

                  if (bestFace) {
                    lastPersonSeenAt = nowMs;
                    personLocked = true;
                    if (!lockedFace) {
                      lockedFace = bestFace;
                    } else {
                      // Smooth EMA filter so face anchor stays steady
                      const alpha = 0.3;
                      lockedFace = {
                        centerX: lockedFace.centerX + (bestFace.centerX - lockedFace.centerX) * alpha,
                        centerY: lockedFace.centerY + (bestFace.centerY - lockedFace.centerY) * alpha,
                        width: lockedFace.width + (bestFace.width - lockedFace.width) * alpha,
                        height: lockedFace.height + (bestFace.height - lockedFace.height) * alpha,
                        chinY: lockedFace.chinY + (bestFace.chinY - lockedFace.chinY) * alpha,
                        foreheadY: lockedFace.foreheadY + (bestFace.foreheadY - lockedFace.foreheadY) * alpha,
                      };
                    }
                  }
                } else if (nowMs - lastPersonSeenAt > 2500) {
                  personLocked = false;
                  lockedFace = null;
                }

                // Check active gestures: eye closure alone is NOT sleepiness if student is actively gesturing
                const gestureActive = gestureState.raiseProgress > 0 || gestureState.twoHands || gestureState.pointing || gestureState.clickPose;
                const sleepyStatus = sleepinessTracker.processFrame({
                  ...metrics,
                  gestureActive,
                  timestamp: nowMs,
                });

                gestureState.eyesClosed = sleepyStatus.eyesClosed;
                gestureState.sleepyProgress = sleepyStatus.progress;
                if (sleepyStatus.triggered) {
                  gestureState.isSleepy = true;
                  gestureEvents.dispatchEvent(new Event("sleepiness-detected"));
                }
              } else if (faceDetector) {
                const faces = faceDetector.detectForVideo(video, performance.now());
                const detections = faces.detections || [];
                gestureState.facePresent = detections.length > 0;
                if (gestureState.facePresent) {
                  gestureState.lastFaceAt = nowMs;
                  lastPersonSeenAt = nowMs;
                  personLocked = true;
                  const bb = detections[0].boundingBox;
                  if (bb && video.videoWidth && video.videoHeight) {
                    const cx = (bb.originX + bb.width / 2) / video.videoWidth;
                    const cy = (bb.originY + bb.height / 2) / video.videoHeight;
                    const w = bb.width / video.videoWidth;
                    const h = bb.height / video.videoHeight;
                    lockedFace = { centerX: cx, centerY: cy, width: w, height: h, chinY: cy + h / 2, foreheadY: cy - h / 2 };
                  }
                } else if (nowMs - lastPersonSeenAt > 2500) {
                  personLocked = false;
                  lockedFace = null;
                }
              }
            } catch { /* keep last state on frame hiccup */ }
          }

          // Throttle hand detection to match webcam frame availability (~30fps / 33ms)
          if (nowMs - lastHandCheck >= 33) {
            lastHandCheck = nowMs;
            try {
              lastRes = landmarker.detectForVideo(video, performance.now());
            } catch { /* retain last landmarks on frame hiccup */ }
          }
          const res = lastRes || { landmarks: [] };
          const rawHands = res.landmarks ?? [];

          // Nearest-Hand & Foreground Student Locking Filter:
          // 1. Sort all detected hands by apparent size (depth in camera: largest = nearest to camera)
          // 2. Select the top 2 hands that anatomically belong to the foreground student
          let allHands = rawHands;
          if (rawHands.length > 0) {
            // Calculate apparent size and proximity for each hand
            const scoredHands = rawHands.map((hand) => {
              const wrist = hand[0];
              const palm = hand[9];
              // Apparent hand size is inversely proportional to distance (larger = closer/nearest to user)
              const handSize = Math.hypot(wrist.x - palm.x, wrist.y - palm.y);

              // Proximity to locked student's torso/face
              let torsoScore = 1.0;
              if (personLocked && lockedFace) {
                const distToFaceCenter = Math.hypot(palm.x - lockedFace.centerX, palm.y - (lockedFace.chinY + 0.15));
                // Severe penalty if hand is far away laterally or too small compared to the student's face
                if (handSize < lockedFace.height * 0.15) torsoScore *= 0.1;
                torsoScore /= (1 + distToFaceCenter * 2.0);
              }

              // Overall priority score: closest / largest hand with highest torso connection
              const totalScore = handSize * 2.0 * torsoScore;
              return { hand, handSize, totalScore };
            });

            // Sort by priority score descending: nearest 2 hands win!
            scoredHands.sort((a, b) => b.totalScore - a.totalScore);

            // Lock strictly to the student's 2 nearest hands
            allHands = scoredHands.slice(0, 2).map((item) => item.hand);
          }

          gestureState.twoHands = allHands.length === 2;

          // Draw active student lock reticle on the preview canvas
          if (personLocked && lockedFace) {
            const mirrorCx = (1 - lockedFace.centerX) * canvas.width;
            const cy = lockedFace.centerY * canvas.height;
            const hw = (lockedFace.width * canvas.width) / 1.6;
            const hh = (lockedFace.height * canvas.height) / 1.6;

            ctx.save();
            ctx.strokeStyle = "#38e07d";
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(mirrorCx - hw, cy - hh, hw * 2, hh * 2);
            ctx.setLineDash([]);
            ctx.fillStyle = "#38e07d";
            ctx.font = "10px sans-serif";
            ctx.fillText("● STUDENT LOCKED", mirrorCx - hw, cy - hh - 4);
            ctx.restore();
          }

          if (allHands.length === 0) {
            gestureState.present = false;
            gestureState.palmOpen = false;
            gestureState.pointing = false;
            gestureState.clickPose = false;
            gestureState.pinching = false;
            gestureState.raiseProgress = 0;
            gestureState.zoomVel = 0;
            zoomPrevDist = null;
            raisedSince = 0;
            clickArmed = true;
            return;
          }

          // --- 🙌 TWO-HAND ZOOM: spread index tips apart = in, together = out ---
          if (allHands.length === 2) {
            const p = allHands[0][8];
            const q = allHands[1][8];
            const spread = Math.hypot(p.x - q.x, p.y - q.y);
            if (zoomPrevDist == null) zoomPrevDist = spread;
            const delta = spread - zoomPrevDist;
            if (Math.abs(delta) > ZOOM_STEP) {
              gestureState.zoomK = Math.min(1, Math.max(0, gestureState.zoomK + delta * ZOOM_GAIN));
              gestureState.zoomVel = delta;
              zoomPrevDist = spread;
            } else {
              gestureState.zoomVel = 0;
            }
            // zoom mode suspends the one-hand channels
            gestureState.present = true;
            gestureState.palmOpen = false;
            gestureState.pointing = false;
            gestureState.clickPose = false;
            gestureState.raiseProgress = 0;
            raisedSince = 0;
            clickArmed = true;

            // draw both skeletons + the zoom line between index tips
            drawHands(ctx, canvas, allHands, "#5fd4ff");
            ctx.strokeStyle = "#ffd166";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo((1 - p.x) * canvas.width, p.y * canvas.height);
            ctx.lineTo((1 - q.x) * canvas.width, q.y * canvas.height);
            ctx.stroke();
            return;
          }

          zoomPrevDist = null;
          gestureState.zoomVel = 0;
          const lm = allHands[0];
          const a = analyse(lm);
          const now = Date.now();
          gestureState.present = true;
          gestureState.palmOpen = a.palmOpen;
          gestureState.pointing = a.pointing;
          gestureState.clickPose = a.clickPose;
          // pinch: deadband + low-pass so a slight finger tremble while
          // holding a zoom doesn't make the camera jitter
          if (Math.abs(a.pinch - gestureState.pinch) > PINCH_DEADBAND) {
            gestureState.pinch += (a.pinch - gestureState.pinch) * 0.35;
          }
          // look-around channel: palm centre, mirrored, deadzoned + smoothed
          const lx = 1 - a.px;
          const ly = a.py;
          if (Math.hypot(lx - gestureState.lookX, ly - gestureState.lookY) > LOOK_DEADZONE) {
            gestureState.lookX += (lx - gestureState.lookX) * LOOK_EMA;
            gestureState.lookY += (ly - gestureState.lookY) * LOOK_EMA;
          }

          // --- ☝️ cursor: index fingertip, dead-border mapped + smoothed ---
          if (a.pointing || a.clickPose) {
            const tx = interp(1 - a.ix); // mirror
            const ty = interp(a.iy);
            // deviation gate: hold still inside the deadzone, then follow with
            // adaptive easing (small moves glide, big moves snap)
            const d = Math.hypot(tx - gestureState.x, ty - gestureState.y);
            if (d > CURSOR_DEADZONE) {
              const ease = Math.min(0.5, Math.max(1 / SMOOTHENING, d * 2.5));
              gestureState.x += (tx - gestureState.x) * ease;
              gestureState.y += (ty - gestureState.y) * ease;
            }
          }

          // --- ✌️ click: index+middle together = ONE click, re-arm on separation ---
          if (a.clickPose) {
            if (clickArmed && a.clickDist < CLICK_ON) {
              clickArmed = false;
              const cx = gestureState.x * window.innerWidth;
              const cy = gestureState.y * window.innerHeight;
              const el = document.elementFromPoint(cx, cy);
              if (el && el.tagName !== "CANVAS" && !el.closest(".gesture-panel")) {
                el.click?.();
                el.focus?.();
              } else {
                gestureEvents.dispatchEvent(
                  new CustomEvent("pinch-select", {
                    detail: { x: gestureState.x, y: gestureState.y },
                  })
                );
              }
            } else if (!clickArmed && a.clickDist > CLICK_OFF) {
              clickArmed = true;
            }
          } else {
            clickArmed = true;
          }

          // --- ✋ hand raise: open palm held above chest level ---
          // When locked to person, use chest/chin height relative to student; fallback to py < 0.55
          const isAboveChest = (personLocked && lockedFace)
            ? a.py < (lockedFace.chinY + lockedFace.height * 0.7)
            : a.py < 0.55;
          const raised = a.palmOpen && isAboveChest;

          if (raised && now > raiseCooldownUntil) {
            if (!raisedSince) raisedSince = now;
            gestureState.raiseProgress = Math.min(1, (now - raisedSince) / RAISE_MS);
            if (gestureState.raiseProgress >= 1) {
              raisedSince = 0;
              raiseCooldownUntil = now + RAISE_COOLDOWN_MS;
              gestureState.raiseProgress = 0;
              gestureEvents.dispatchEvent(new Event("hand-raised"));
              useLessonStore.getState().raiseUserHand();
            }
          } else {
            raisedSince = 0;
            gestureState.raiseProgress = 0;
          }

          // --- draw skeleton (mirrored) ---
          const color = a.clickPose
            ? "#c17bff"
            : a.pointing
              ? "#5fd4ff"
              : a.palmOpen
                ? "#38e07d"
                : "#ffd166";
          drawHands(ctx, canvas, [lm], color);
          // raise progress ring
          if (gestureState.raiseProgress > 0) {
            ctx.strokeStyle = "#ffd166";
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(
              canvas.width / 2,
              canvas.height / 2,
              40,
              -Math.PI / 2,
              -Math.PI / 2 + gestureState.raiseProgress * Math.PI * 2
            );
            ctx.stroke();
          }
        };
        tick();
      } catch (err) {
        console.error("Gesture panel failed:", err);
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
      faceLandmarker?.close();
      faceDetector?.close();
      gestureState.enabled = false;
      gestureState.present = false;
      gestureState.eyesClosed = false;
      gestureState.sleepyProgress = 0;
      gestureState.isSleepy = false;
    };
  }, [on, isBlindMode]);

  if (isBlindMode) {
    return (
      <div className="gesture-panel collapsed" style={{ opacity: 0.85 }}>
        <div style={{
          padding: "8px 12px",
          background: "rgba(6, 78, 59, 0.95)",
          color: "#34d399",
          borderRadius: "10px",
          fontSize: "12px",
          fontWeight: 700,
          display: "flex",
          alignItems: "center",
          gap: "6px"
        }}>
          <span>🦯</span>
          <span>Voice-First Mode (Camera Bypassed)</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`gesture-panel ${on ? "" : "collapsed"}`}>
      {on && (
        <div className="gesture-view">
          <video ref={videoRef} muted playsInline style={{ display: "none" }} />
          <canvas ref={canvasRef} className="gesture-canvas" />
          {status === "starting" && <div className="gesture-status">Starting camera…</div>}
          {status === "error" && <div className="gesture-status">⚠️ Camera unavailable</div>}
          <div className="gesture-legend">
            ✋ 3s ask · 🖐 look · ☝️ cursor · ✌️ close = click · 🙌 two hands = zoom
          </div>
        </div>
      )}
      <button className="gesture-toggle" onClick={() => setOn(!on)}>
        {on ? "Hide 📷" : "📷 Gestures"}
      </button>
    </div>
  );
}
