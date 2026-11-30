export type ModuleType = 'upskilling' | 'business_game' | 'recruitment' | 'onboarding';

export type PersonaMood = 'HOSTILE' | 'SKEPTICAL' | 'NEUTRAL' | 'OPEN' | 'CONVINCED';

export type RagComplianceStatus = 'RESPECTED' | 'VIOLATED' | 'NEUTRAL';

export interface SimulationMetric {
  id: string;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  criticalThreshold: number;
  targetThreshold: number;
  direction: 'higher_is_better' | 'lower_is_better';
}

export interface TacticalLever {
  id: string;
  label: string;
  description: string;
  applied: boolean;
  impacts: {
    metricId: string;
    delta: number;
  }[];
  ragRuleId?: string;
}

export interface RagComplianceEntry {
  turn: number;
  chunkId: string;
  ruleTitle: string;
  status: RagComplianceStatus;
  explanation: string;
}

export interface SimulationStateContract {
  schemaVersion: '1.0';
  moduleType: ModuleType;
  turn: {
    current: number;
    max: number;
    timeRemainingSeconds: number;
    periodLabel: string;
  };
  personaState: {
    name: string;
    role: string;
    company: string;
    channel: string;
    mood: PersonaMood;
    trustScore: number;
    stressLevel: number;
    hiddenAgenda: string;
  };
  metrics: SimulationMetric[];
  tacticalLevers: TacticalLever[];
  ragComplianceLog: RagComplianceEntry[];
  terminationRules: {
    instantFailureCondition: string;
    instantSuccessCondition: string;
  };
}

export interface MetricDeltaRecord {
  metricId: string;
  metricLabel: string;
  previousValue: number;
  newValue: number;
  delta: number;
  unit: string;
  reason: string;
}

export interface SimulationTurnEntry {
  turnNumber: number;
  periodLabel: string;
  timestamp: string;
  userMessage: string;
  appliedLeverIds: string[];
  aiNarrativeReply: string;
  tacticalEventTitle?: string;
  personaMoodAfter: PersonaMood;
  metricDeltas: MetricDeltaRecord[];
  ragAssessment?: RagComplianceEntry;
}

export interface CompetencyAxisScore {
  axisId: string;
  label: string;
  score: number; // 0 to 100
  benchmark: number; // Target benchmark 0 to 100
  justification: string;
}

export interface CriticalMomentAnalysis {
  turnNumber: number;
  userQuote: string;
  impactType: 'POSITIVE_BREAKTHROUGH' | 'CRITICAL_ERROR' | 'MISSED_OPPORTUNITY';
  kpiImpactSummary: string;
  analysis: string;
  recommendedAlternative: string;
}

export interface EvaluationReport {
  generatedAt: string;
  modelUsed: string;
  overallScore: number;
  verdict: 'CERTIFIED_EXCELLENCE' | 'OPERATIONAL_READINESS' | 'NEEDS_REINFORCEMENT' | 'CRITICAL_FAILURE';
  executiveSummary: string;
  ragComplianceScore: number;
  competencyRadar: CompetencyAxisScore[];
  criticalMoments: CriticalMomentAnalysis[];
  actionableTakeaways: string[];
}

export interface KnowledgeChunk {
  id: string;
  title: string;
  content: string;
  keywords: string[];
  mandatoryRule: string;
}

export interface KnowledgeDocument {
  id: string;
  organizationId: string;
  title: string;
  category:
    | 'sales_playbook'
    | 'hr_policy'
    | 'cyber_procedure'
    | 'finance_rules'
    | 'moroccan_compliance';
  version: string;
  rawContent: string;
  chunks: KnowledgeChunk[];
  createdAt: string;
}

export interface ScenarioDefinition {
  id: string;
  organizationId: string;
  knowledgeDocumentId: string;
  title: string;
  subtitle: string;
  moduleType: ModuleType;
  difficulty: 'Intermédiaire' | 'Avancé' | 'Expert';
  durationMinutes: number;
  objectives: string[];
  contextBrief: string;
  openingPersonaMessage: string;
  initialState: SimulationStateContract;
  evaluationRubric: {
    criteria: string[];
    passingScore: number;
  };
  isFlagship?: boolean;
}

export interface OrganizationTenant {
  id: string;
  name: string;
  slug: string;
  sector: string;
  planTier: 'Enterprise' | 'WhiteLabel' | 'Growth';
  brandColor: string;
  activeUsersCount: number;
}

export interface UserProfile {
  id: string;
  uid: string;
  name: string;
  email: string;
  role: 'Directeur Commercial' | 'DRH / Talent Lead' | 'Consultant / Coach' | 'Candidat / Apprenant';
  organizationId: string;
}

export interface SimulationSession {
  id: string;
  scenarioId: string;
  organizationId: string;
  userId: string;
  status: 'active' | 'won' | 'lost' | 'completed';
  statusReason?: string;
  currentState: SimulationStateContract;
  turnHistory: SimulationTurnEntry[];
  evaluationReport?: EvaluationReport;
  startedAt: string;
  completedAt?: string;
}

// ============================================================================
// 4-STAGE AI RECRUITMENT & ASSESSMENT FUNNEL TYPES (LOI 65-99 & CNDP 09-08)
// ============================================================================

export interface JobCriterion {
  id: string;
  label: string;
  category: 'experience' | 'skill' | 'education' | 'language' | 'certification' | 'legal';
  isMustHave: boolean;
  weight: number; // 1 to 10
  mandatoryRule?: string;
}

export interface JobPostingRequirement {
  id: string;
  organizationId: string;
  title: string;
  department: string;
  location: string;
  contractType: 'CDI (Loi 65-99)' | 'CDD' | 'ANAPEC / Stage';
  linkedScenarioId?: string;
  rawDescription: string;
  mustHaveCriteria: JobCriterion[];
  niceToHaveCriteria: JobCriterion[];
  complianceGuardrails: {
    law6599Checked: boolean;
    cndp0908ConsentRequired: boolean;
    blockedDiscriminatoryTerms: string[];
    trialPeriodMonths: number;
    noticePeriodDays: number;
  };
  createdAt: string;
}

export interface CriterionMatchScore {
  criterionId: string;
  criterionLabel: string;
  isMustHave: boolean;
  met: boolean;
  score: number; // 0-100
  cvCitation: string;
  justification: string;
}

export type CandidateFunnelStage =
  | 'cv_screened'
  | 'rejected_cv'
  | 'tests_passed'
  | 'rejected_tests'
  | 'video_completed'
  | 'finalist'
  | 'scheduled';

export interface CandidateApplication {
  id: string;
  jobPostingId: string;
  organizationId: string;
  anonymizedCode: string; // e.g. CAND-2026-014
  candidateRealName: string;
  email: string;
  phone: string;
  linkedinUrl?: string;
  cndpConsentAccepted: boolean;
  cndpConsentTimestamp: string;
  rawCvText: string;
  anonymizedCvText: string;
  maskedFields: string[];
  stage: CandidateFunnelStage;
  cvMatchResult: {
    overallScore: number; // 0-100
    passedMustHaves: boolean;
    criterionScores: CriterionMatchScore[];
    cvGreyZones: string[]; // Zones d'ombre pour questions dynamiques vidéo
    rejectionAuditReason?: string;
  };
  osintVerification: {
    status: 'VERIFIED_CONSISTENT' | 'MINOR_DISCREPANCY' | 'NOT_PROVIDED' | 'CNDP_PENDING';
    checkedSources: string[];
    findings: string[];
    discrepancyFlags: string[];
  };
  psychometricResult?: {
    logicScore: number;
    languageScore: number;
    domainMathScore: number;
    totalDeterministicScore: number;
    timeSpentSeconds: number;
    tabSwitchViolations: number;
    completedAt: string;
  };
  simulationSessionId?: string;
  simulationScore?: number;
  videoInterviewResult?: {
    durationSeconds: number;
    faceFramingIntegrityPct: number;
    tabSwitchCount: number;
    dynamicQuestionsAsked: string[];
    transcript: string;
    linguisticFluencyScore: number;
    jobRelevanceScore: number;
    aiDecisionAidSummary: string;
    timestampedHighlights: { timestamp: string; topic: string; quote: string }[];
    humanRecruiterScore?: number;
    humanRecruiterNotes?: string;
    completedAt: string;
  };
  finalInterviewSlot?: string;
  politeRejectionDraft?: string;
  createdAt: string;
}
