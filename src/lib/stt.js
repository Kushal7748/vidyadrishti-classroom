/**
 * E04 — Speech-to-Text Client Engine (Sarvam Saaras + Web Speech)
 *
 * Implements reliable speech recognition:
 * 1. Web Speech API (SpeechRecognition / webkitSpeechRecognition) when available:
 *    Provides instant word-by-word streaming transcript into the input box ("auto writing").
 * 2. Server-side Sarvam Saaras (/api/stt/transcribe with saaras:v3) when Web Speech is unavailable.
 * 3. Immediate microphone hardware release on stop or cancel.
 * 4. Proper lifecycle: stop() finishes transcription and returns final text to onEnd().
 */

const SpeechRecognition =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

export const sttSupported =
  Boolean(SpeechRecognition) ||
  (typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia));

/**
 * Start listening for speech input.
 *
 * @param {object} options
 * @param {Function} options.onTranscript - Called in real-time with recognized text as words are spoken
 * @param {Function} options.onEnd        - Called when speech finishes with the final recognized text
 * @param {Function} options.onError      - Called with an error message
 * @param {string} [options.language]     - Language code (default "en-IN")
 * @param {string[]} [options.keyterms]   - Optional curriculum terms
 * @returns {Function} stopListening      - Function to finish recording. Pass true to cancel without callbacks.
 */
export function startListening({ onTranscript, onEnd, onError, language = "en-IN", keyterms = [] }) {
  let isCancelled = false;
  let isStopped = false;
  let mediaStream = null;
  let mediaRecorder = null;
  let audioChunks = [];
  let browserRec = null;

  const releaseMic = () => {
    if (mediaStream) {
      try {
        mediaStream.getTracks().forEach((track) => track.stop());
      } catch { /* ignore media track stop error */ }
      mediaStream = null;
    }
  };

  // Primary for streaming in Chrome/Edge/Safari: Web Speech API
  if (SpeechRecognition) {
    try {
      browserRec = new SpeechRecognition();
      browserRec.lang = language;
      browserRec.continuous = true;
      browserRec.interimResults = true;
      browserRec.maxAlternatives = 1;

      let accumulatedFinal = "";

      browserRec.onresult = (event) => {
        if (isCancelled) return;
        let interim = "";
        let newlyFinal = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || "";
          if (res.isFinal) {
            newlyFinal += text + " ";
            accumulatedFinal += text + " ";
          } else {
            interim += text;
          }
        }
        const currentText = (accumulatedFinal + interim).trim();
        const latestSentence = (newlyFinal || interim).trim();
        if (currentText) {
          onTranscript?.(currentText, Boolean(newlyFinal), latestSentence);
        }
      };

      browserRec.onerror = (e) => {
        if (isCancelled) return;
        const errCode = e.error || "unknown";
        if (errCode === "not-allowed") {
          onError?.("Microphone access was denied. Please allow microphone permissions.");
        } else if (errCode !== "aborted" && errCode !== "no-speech") {
          onError?.(`Voice input error (${errCode}).`);
        }
      };

      browserRec.onend = () => {
        if (isCancelled) return;
        const finalText = accumulatedFinal.trim();
        onEnd?.(finalText);
      };

      browserRec.start();

      const stopFn = (cancel = false) => {
        if (cancel) {
          isCancelled = true;
        } else {
          isStopped = true;
        }
        try {
          browserRec.stop();
        } catch { /* ignore already stopped SpeechRecognition */ }
      };
      stopFn.reset = () => {
        accumulatedFinal = "";
      };
      return stopFn;
    } catch (err) {
      console.warn("[stt] Browser speech failed to initialize, falling back to MediaRecorder", err);
    }
  }

  // Fallback / MediaRecorder + Sarvam Saaras backend
  if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") {
    navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then((stream) => {
        if (isCancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStream = stream;

        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
          ? "audio/ogg;codecs=opus"
          : "audio/wav";

        try {
          mediaRecorder = new MediaRecorder(stream, { mimeType });
        } catch (_) {
          mediaRecorder = new MediaRecorder(stream);
        }

        audioChunks = [];
        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunks.push(e.data);
          }
        };

        mediaRecorder.onstop = async () => {
          releaseMic();
          if (isCancelled) return;

          if (audioChunks.length === 0) {
            onEnd?.("");
            return;
          }

          const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || "audio/webm" });
          audioChunks = [];

          const reader = new FileReader();
          reader.onloadend = async () => {
            const base64Audio = reader.result;
            try {
              const res = await fetch("/api/stt/transcribe", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  audio: base64Audio,
                  mimeType: blob.type,
                  language,
                  keyterms,
                }),
              });

              if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                onError?.(data.error || "Speech transcription failed.");
                onEnd?.("");
                return;
              }

              const result = await res.json();
              const transcript = (result.transcript || "").trim();
              if (transcript && !isCancelled) {
                onTranscript?.(transcript);
                onEnd?.(transcript);
              } else if (!isCancelled) {
                onError?.("No speech was detected. Please try speaking closer to your mic.");
                onEnd?.("");
              }
            } catch (err) {
              if (!isCancelled) {
                onError?.("Network error during speech recognition.");
                onEnd?.("");
              }
            }
          };
          reader.readAsDataURL(blob);
        };

        mediaRecorder.start(250);
      })
      .catch((err) => {
        releaseMic();
        if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
          onError?.("Microphone permission was denied. Please allow microphone access in your browser settings.");
        } else {
          onError?.("Could not access microphone.");
        }
      });

    return (cancel = false) => {
      if (cancel) {
        isCancelled = true;
      } else {
        isStopped = true;
      }
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        try {
          mediaRecorder.stop();
        } catch { /* ignore already stopped MediaRecorder */ }
      } else {
        releaseMic();
      }
    };
  }

  onError?.("Speech recognition is not supported in this browser.");
  return () => {};
}
