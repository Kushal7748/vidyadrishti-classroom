/**
 * Vidhyadhirsti — Backend & AI Services Architectural Gateway
 * 
 * Provides unified, structured access to the 5 core AI and backend subsystems:
 * 1. AI Agents: Autonomous orchestration agents (voice action, setup, adaptation, trust)
 * 2. AI Core & Reasoning: LLM integrations (Agnes 3.0 Flash, lesson composer, safety guardrails)
 * 3. Pedagogy & Adaptive Engine: Bayesian learner modeling, prerequisite graph, gap prediction
 * 4. Multimodal Voice Subsystem: Indian-language TTS (Bulbul) and STT (Saaras)
 * 5. Edge & Offline Runtime: Low-data pack loaders, offline evidence queuing, and sync
 */

// 1. AI Agents Subsystem
const voiceActionAgentModule = require("./voiceActionAgent");
const voiceSetupAgentModule = require("./voiceSetupAgent");
const learnerAdaptationAgentModule = require("./learnerAdaptationAgent");
const knowledgeTrustAgentModule = require("./knowledgeTrustAgent");

// 2. AI Core & Reasoning Subsystem
const agnesModule = require("./agnes");
const lessonComposerModule = require("./lessonComposer");
const lessonSafetyValidatorModule = require("./lessonSafetyValidator");
const resourceAnalyzerModule = require("./resourceAnalyzer");
const resourceProcessorModule = require("./resourceProcessor");

// 3. Pedagogy & Adaptive Engine Subsystem
const conceptGraphModule = require("./conceptGraph");
const learnerModelModule = require("./learnerModel");
const evidenceEngineModule = require("./evidenceEngine");
const gapDetectorModule = require("./gapDetector");
const predictorModule = require("./predictor");
const pathPlannerModule = require("./pathPlanner");
const pathValidatorModule = require("./pathValidator");
const masteryAggregatorModule = require("./masteryAggregator");
const educatorControlModule = require("./educatorControl");

// 4. Multimodal Voice Subsystem
const sarvamTTSModule = require("./sarvamTTSProvider");
const sarvamSTTModule = require("./sarvamSTTProvider");
const speechInterfaceModule = require("./speechProviderInterface");
const offlineVoiceRouterModule = require("./offlineVoiceRouter");
const lessonVoiceNavigatorModule = require("./lessonVoiceNavigator");

// 5. Edge & Offline Runtime Subsystem
const offlinePackLoaderModule = require("./offlinePackLoader");
const offlineEvidenceQueueModule = require("./offlineEvidenceQueue");
const packManifestModule = require("./packManifest");

module.exports = {
  // Subsystem Namespaces
  aiAgents: {
    VoiceActionAgent: voiceActionAgentModule.VoiceActionAgent,
    voiceActionAgent: voiceActionAgentModule.voiceActionAgent,
    VoiceSetupAgent: voiceSetupAgentModule.VoiceSetupAgent,
    voiceSetupAgent: voiceSetupAgentModule.voiceSetupAgent,
    LearnerAdaptationAgent: learnerAdaptationAgentModule.LearnerAdaptationAgent,
    learnerAdaptationAgent: learnerAdaptationAgentModule.learnerAdaptationAgent,
    KnowledgeTrustAgent: knowledgeTrustAgentModule.KnowledgeTrustAgent,
    knowledgeTrustAgent: knowledgeTrustAgentModule.knowledgeTrustAgent,
  },

  aiCore: {
    agnes: agnesModule.agnes,
    AgnesClient: agnesModule.AgnesClient,
    composeLesson: lessonComposerModule.composeLesson,
    validateLessonSafety: lessonSafetyValidatorModule.validateLessonSafety,
    resourceAnalyzer: resourceAnalyzerModule.resourceAnalyzer,
    resourceProcessor: resourceProcessorModule.resourceProcessor,
  },

  pedagogyEngine: {
    conceptGraph: conceptGraphModule,
    learnerModel: learnerModelModule,
    evidenceEngine: evidenceEngineModule,
    gapDetector: gapDetectorModule,
    futureGapPredictor: predictorModule.futureGapPredictor,
    pathPlanner: pathPlannerModule.pathPlanner,
    pathValidator: pathValidatorModule,
    masteryAggregator: masteryAggregatorModule,
    educatorControlService: educatorControlModule.educatorControlService,
  },

  voiceEngine: {
    SarvamTTSProvider: sarvamTTSModule.SarvamTTSProvider,
    sarvamTTS: sarvamTTSModule.sarvamTTS,
    SarvamSTTProvider: sarvamSTTModule.SarvamSTTProvider,
    sarvamSTT: sarvamSTTModule.sarvamSTT,
    SpeechProviderInterface: speechInterfaceModule.SpeechProviderInterface,
    offlineVoiceRouter: offlineVoiceRouterModule,
    lessonVoiceNavigator: lessonVoiceNavigatorModule,
  },

  offlineEngine: {
    offlinePackLoader: offlinePackLoaderModule,
    offlineEvidenceQueue: offlineEvidenceQueueModule,
    packManifest: packManifestModule,
  },
};
