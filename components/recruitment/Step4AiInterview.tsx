'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Video,
  Copy,
  ExternalLink,
  Mail,
  Sparkles,
  CheckCircle2,
  XCircle,
  Archive,
  Send,
  Loader2,
  ArrowRight,
  SlidersHorizontal,
  Clock,
  Play,
} from 'lucide-react';
import {
  JobPostingRequirement,
  CandidateApplication,
  ScenarioDefinition,
} from '@/lib/types';
import {
  DETERMINISTIC_QCM_BANK,
  generateDynamicVideoQuestions,
} from '@/lib/recruitment-engine';

interface Step4Props {
  organizationId: string;
  activeJob: JobPostingRequirement;
  candidates: CandidateApplication[];
  selectedCandidateId: string;
  scenarios: ScenarioDefinition[];
  onSelectCandidate: (id: string) => void;
  onCandidateUpdated: (cand: CandidateApplication) => void;
  onStartSimulation: (scenario: ScenarioDefinition) => void;
  onProceedToStep5: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

export default function Step4AiInterview({
  organizationId,
  activeJob,
  candidates,
  selectedCandidateId,
  scenarios,
  onSelectCandidate,
  onCandidateUpdated,
  onStartSimulation,
  onProceedToStep5,
  onNotify,
}: Step4Props) {
  const retainedCandidates = useMemo(
    () =>
      candidates.filter(
        (c) =>
          !c.workflowMeta?.isArchived &&
          c.stage !== 'archived' &&
          c.stage !== 'rejected_cv'
      ),
    [candidates]
  );

  const activeCandidate =
    retainedCandidates.find((c) => c.id === selectedCandidateId) || retainedCandidates[0] || null;

  const qualifiedCount = useMemo(
    () =>
      retainedCandidates.filter((c) =>
        ['finalist', 'proposed_client', 'scheduled'].includes(c.stage)
      ).length,
    [retainedCandidates]
  );

  // Embedded simulator state
  const [showSimulator, setShowSimulator] = useState(false);
  const [simAnswers, setSimAnswers] = useState<string[]>([]);
  const [isSubmittingSim, setIsSubmittingSim] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  // Optional QCM / Cockpit drawer
  const [showOptionalTests, setShowOptionalTests] = useState(Boolean(activeJob.enableOptionalTests));
  const [isTestRunning, setIsTestRunning] = useState(false);
  const [testAnswers, setTestAnswers] = useState<Record<string, number>>({});
  const [isSubmittingTest, setIsSubmittingTest] = useState(false);

  const questions = useMemo(() => {
    if (!activeCandidate) return [];
    const base = generateDynamicVideoQuestions(activeCandidate, activeJob);
    const topObj = activeJob.mustHaveCriteria.slice(0, 2).map((c) => c.label).join(' et ');
    const extra = activeJob.clientContext
      ? `Contexte client : « ${activeJob.clientContext} ». Comment abordez-vous les 30 premiers jours ?`
      : `Sur les objectifs du poste (${topObj || activeJob.title}), quel résultat concret avez-vous déjà obtenu ?`;
    return [...base.slice(0, 2), extra, base[base.length - 1]].slice(0, 4);
  }, [activeCandidate, activeJob]);

  useEffect(() => {
    setSimAnswers(new Array(questions.length).fill(''));
  }, [activeCandidate?.id, questions.length]);

  const ensureInviteLink = async (cand: CandidateApplication): Promise<string | null> => {
    if (cand.interviewInviteToken) {
      return `${window.location.origin}/entretien/${cand.interviewInviteToken}`;
    }
    const res = await fetch('/api/recruitment/ai-interview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'ensure_token',
        candidateId: cand.id,
        organizationId,
      }),
    });
    const data = await res.json();
    if (res.ok && data.token) {
      if (data.candidate) onCandidateUpdated(data.candidate);
      return `${window.location.origin}/entretien/${data.token}`;
    }
    return null;
  };

  const handleCopyInviteLink = async () => {
    if (!activeCandidate) return;
    const url = await ensureInviteLink(activeCandidate);
    if (!url) {
      onNotify('error', "Impossible de générer le lien d'entretien.");
      return;
    }
    await navigator.clipboard.writeText(url);
    onNotify('success', `Lien d'entretien IA copié pour ${activeCandidate.candidateRealName}.`);
  };

  const handleOpenInviteTab = async () => {
    if (!activeCandidate) return;
    const url = await ensureInviteLink(activeCandidate);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleEmailInvite = async () => {
    if (!activeCandidate) return;
    const url = await ensureInviteLink(activeCandidate);
    if (!url) return;
    const subject = encodeURIComponent(`Invitation entretien à distance — ${activeJob.title}`);
    const body = encodeURIComponent(
      `Bonjour ${activeCandidate.candidateRealName},\n\nSuite à l'étude de votre candidature pour le poste « ${activeJob.title} », nous avons le plaisir de vous inviter à passer un court entretien structuré en ligne (5 à 10 min) via le lien suivant :\n\n${url}\n\nBien cordialement,\nL'équipe Recrutement`
    );
    window.location.href = `mailto:${activeCandidate.email}?subject=${subject}&body=${body}`;
  };

  const handleRunInlineSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCandidate) return;
    setIsSubmittingSim(true);
    try {
      const res = await fetch('/api/recruitment/ai-interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_interview',
          candidateId: activeCandidate.id,
          organizationId,
          answers: questions.map((q, idx) => ({ question: q, answer: simAnswers[idx] || '' })),
          durationSeconds: 210,
          faceFramingIntegrityPct: 98,
          tabSwitchCount: 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur évaluation.');
      onCandidateUpdated(data.candidate);
      setShowSimulator(false);
      onNotify(
        'success',
        data.qualified
          ? `${activeCandidate.candidateRealName} est qualifié(e) suite à l'entretien IA !`
          : 'Entretien IA analysé. Consultez la synthèse ci-dessous pour décider.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur simulation.');
    } finally {
      setIsSubmittingSim(false);
    }
  };

  const handleDecision = async (
    updates: Record<string, unknown>,
    toast: string
  ) => {
    if (!activeCandidate) return;
    setIsUpdating(true);
    try {
      const res = await fetch('/api/recruitment/candidates', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId: activeCandidate.id,
          organizationId,
          ...updates,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur mise à jour.');
      onCandidateUpdated(data.candidate);
      onNotify('success', toast);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSubmitQcm = async () => {
    if (!activeCandidate) return;
    setIsSubmittingTest(true);
    try {
      const res = await fetch('/api/recruitment/tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId: activeCandidate.id,
          organizationId,
          answers: testAnswers,
          timeSpentSeconds: 240,
          tabSwitchViolations: 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur notation QCM.');
      onCandidateUpdated(data.candidate);
      setIsTestRunning(false);
      onNotify('success', `QCM noté : ${data.result?.totalDeterministicScore}/100.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur QCM.');
    } finally {
      setIsSubmittingTest(false);
    }
  };

  if (retainedCandidates.length === 0) {
    return (
      <div className="p-10 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant text-center space-y-2">
        <div className="text-sm font-bold text-light-on-surface">Aucun candidat retenu au 1er tri</div>
        <p className="text-xs text-light-on-surface-variant">
          Retenez au moins un candidat à l&apos;Étape 3 pour lui envoyer ou simuler l&apos;entretien IA à distance.
        </p>
      </div>
    );
  }

  const interviewUrl = activeCandidate?.interviewInviteToken
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/entretien/${activeCandidate.interviewInviteToken}`
    : null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Shortlist from 1st Screening */}
        <div className="lg:col-span-4 space-y-2.5">
          <div className="text-xs font-bold text-light-on-surface-variant uppercase tracking-wide px-1">
            Retenus au 1er tri ({retainedCandidates.length})
          </div>
          {retainedCandidates.map((cand) => {
            const isSelected = activeCandidate?.id === cand.id;
            const hasVideo = Boolean(cand.videoInterviewResult);
            const isFinalist = ['finalist', 'proposed_client', 'scheduled'].includes(cand.stage);
            return (
              <button
                key={cand.id}
                type="button"
                onClick={() => onSelectCandidate(cand.id)}
                className={`w-full p-4 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                  isSelected
                    ? 'bg-light-surface-container-lowest border-light-primary ring-2 ring-light-primary/20 shadow-sm'
                    : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-light-on-surface truncate">
                    {cand.candidateRealName}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      isFinalist
                        ? 'bg-emerald-100 text-emerald-800'
                        : hasVideo
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isFinalist ? 'Qualifié Client' : hasVideo ? 'Entretien fait' : 'À interviewer'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant">
                  <span>1er tri : {cand.cvMatchResult.overallScore}/100</span>
                  {cand.videoInterviewResult && (
                    <span className="font-bold text-light-primary">
                      IA : {cand.videoInterviewResult.jobRelevanceScore}/100
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Remote AI Interview Card */}
        {activeCandidate && (
          <div className="lg:col-span-8 space-y-5">
            <div className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-light-outline-variant">
                <div>
                  <h2 className="text-base font-bold text-light-on-surface flex items-center gap-2">
                    <Video className="w-4 h-4 text-light-primary" />
                    <span>Entretien IA à distance — {activeCandidate.candidateRealName}</span>
                  </h2>
                  <p className="text-xs text-light-on-surface-variant">
                    Envoyez le lien autonome au candidat ou lancez un aperçu/simulation en direct.
                  </p>
                </div>
              </div>

              {/* A. Invite Link Box */}
              <div className="p-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant space-y-3">
                <div className="text-xs font-bold text-light-on-surface">
                  1. Lien d&apos;entretien autonome pour le candidat
                </div>
                {interviewUrl && (
                  <div className="px-3 py-2 rounded-lg bg-white border border-light-outline-variant font-mono text-[11px] text-light-on-surface-variant truncate">
                    {interviewUrl}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copier le lien candidat</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleEmailInvite}
                    className="px-3.5 py-2 text-xs font-semibold text-light-on-surface bg-white hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5 text-light-primary" />
                    <span>Envoyer par Email</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenInviteTab}
                    className="px-3.5 py-2 text-xs font-semibold text-light-primary bg-light-secondary-container/60 hover:bg-light-secondary-container rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Aperçu page candidat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSimulator(!showSimulator)}
                    className="px-3.5 py-2 text-xs font-semibold text-light-on-surface bg-white hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-light-primary" />
                    <span>{showSimulator ? 'Fermer simulateur' : 'Passer / Simuler ici'}</span>
                  </button>
                </div>
              </div>

              {/* B. Direct Inline Simulator */}
              {showSimulator && (
                <form
                  onSubmit={handleRunInlineSimulation}
                  className="p-5 rounded-xl bg-blue-50/40 border border-blue-200 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-blue-950">
                      Simulation directe des 4 questions d&apos;entretien IA
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSimAnswers([
                          `Sur mon dernier poste, j'ai piloté des projets alignés sur ${activeJob.title} avec un dépassement d'objectif de +28% sur 12 mois.`,
                          "J'ai structuré une méthodologie claire avec mes équipes pour lever les blocages opérationnels et fiabiliser les délais.",
                          "Dès les 30 premiers jours, je réalise un diagnostic des priorités client et mets en place des indicateurs hebdomadaires.",
                          "In English: When facing a tight client escalation, I listen first, quantify the operational impact, and commit to a clear corrective action plan within 24 hours.",
                        ])
                      }
                      className="text-[11px] font-semibold text-light-primary hover:underline cursor-pointer"
                    >
                      + Remplir réponses exemple
                    </button>
                  </div>
                  {questions.map((q, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <label className="text-xs font-semibold text-light-on-surface block">
                        Q{idx + 1}. {q}
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={simAnswers[idx] || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSimAnswers((prev) => {
                            const next = [...prev];
                            next[idx] = val;
                            return next;
                          });
                        }}
                        placeholder="Réponse du candidat..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-white"
                      />
                    </div>
                  ))}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isSubmittingSim}
                      className="px-5 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      {isSubmittingSim ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span>Analyser &amp; Noter par l&apos;IA</span>
                    </button>
                  </div>
                </form>
              )}

              {/* C. AI Evaluation Summary + 2nd Filter Decision */}
              {activeCandidate.videoInterviewResult ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
                      <div className="text-[11px] text-emerald-900 font-semibold">Pertinence Métier (IA)</div>
                      <div className="text-2xl font-extrabold font-mono text-emerald-700">
                        {activeCandidate.videoInterviewResult.jobRelevanceScore}/100
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200">
                      <div className="text-[11px] text-blue-900 font-semibold">Clarté &amp; Langues</div>
                      <div className="text-2xl font-extrabold font-mono text-blue-700">
                        {activeCandidate.videoInterviewResult.linguisticFluencyScore}/100
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface leading-relaxed">
                    <div className="font-bold mb-1">Synthèse IA de l&apos;entretien</div>
                    {activeCandidate.videoInterviewResult.aiDecisionAidSummary}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <span className="text-xs font-bold text-light-on-surface mr-auto">
                      Décision 2e filtre :
                    </span>
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() =>
                        handleDecision(
                          {
                            stage: 'finalist',
                            workflowMeta: {
                              candidateReplyType: 'invite_client_rdv',
                              candidateReplyStatus: 'pending',
                            },
                          },
                          `${activeCandidate.candidateRealName} qualifié(e) pour proposition au client !`
                        )
                      }
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Qualifier pour le Client</span>
                    </button>
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() =>
                        handleDecision(
                          {
                            stage: 'rejected_tests',
                            workflowMeta: {
                              candidateReplyType: 'rejection',
                              candidateReplyStatus: 'pending',
                            },
                          },
                          `${activeCandidate.candidateRealName} non retenu(e) à l'issue de l'entretien IA.`
                        )
                      }
                      className="px-3.5 py-2 text-xs font-semibold text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Non retenu</span>
                    </button>
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() =>
                        handleDecision(
                          {
                            workflowMeta: {
                              isArchived: true,
                              archivedReason: 'Archivé après entretien IA',
                            },
                          },
                          `${activeCandidate.candidateRealName} archivé(e) en vivier.`
                        )
                      }
                      className="px-3.5 py-2 text-xs font-semibold text-light-on-surface bg-white border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archiver</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface-variant text-center">
                  En attente de l&apos;entretien IA du candidat. Copiez le lien ci-dessus ou cliquez sur <strong>« Passer / Simuler ici »</strong>.
                </div>
              )}
            </div>

            {/* D. Optional Complementary Tests (QCM + Cockpit) — Unobtrusive Accordion */}
            <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={() => setShowOptionalTests(!showOptionalTests)}
                className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-light-primary" />
                  <span>Option complémentaire : Tests QCM chronométrés &amp; Simulation Cockpit</span>
                </span>
                <span className="text-[11px] text-light-primary">
                  {showOptionalTests ? 'Masquer' : 'Afficher si besoin'}
                </span>
              </button>

              {showOptionalTests && (
                <div className="p-5 border-t border-light-outline-variant space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-light-on-surface-variant">
                      Complément facultatif selon la technicité du poste.
                      {activeCandidate.psychometricResult && (
                        <strong className="ml-2 text-light-primary">
                          Score QCM : {activeCandidate.psychometricResult.totalDeterministicScore}/100
                        </strong>
                      )}
                      {activeCandidate.simulationScore !== undefined && (
                        <strong className="ml-2 text-emerald-700">
                          · Cockpit : {activeCandidate.simulationScore}/100
                        </strong>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setIsTestRunning(!isTestRunning)}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-light-outline-variant hover:bg-light-surface-container flex items-center gap-1.5 cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5 text-light-primary" />
                        <span>{isTestRunning ? 'Fermer QCM' : 'Lancer QCM rapide'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const targetScenario =
                            scenarios.find((s) => s.id === activeJob.linkedScenarioId) ||
                            scenarios.find((s) => s.moduleType === 'recruitment') ||
                            scenarios[0];
                          if (targetScenario) onStartSimulation(targetScenario);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-light-secondary-container text-light-primary flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Ouvrir Simulation Cockpit</span>
                      </button>
                    </div>
                  </div>

                  {isTestRunning && (
                    <div className="space-y-3 pt-2">
                      {DETERMINISTIC_QCM_BANK.map((q, idx) => (
                        <div key={q.id} className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant space-y-2">
                          <div className="text-xs font-semibold">
                            Q{idx + 1}. {q.prompt}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {q.options.map((opt, optIdx) => (
                              <button
                                key={optIdx}
                                type="button"
                                onClick={() => setTestAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                                className={`p-2 rounded text-left text-[11px] border cursor-pointer ${
                                  testAnswers[q.id] === optIdx
                                    ? 'bg-light-primary text-white border-light-primary font-semibold'
                                    : 'bg-white border-light-outline-variant'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={isSubmittingTest}
                          onClick={handleSubmitQcm}
                          className="px-4 py-2 text-xs font-semibold text-white bg-light-primary rounded-lg cursor-pointer"
                        >
                          {isSubmittingTest ? 'Notation...' : 'Valider le QCM'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Next Step */}
      <div className="p-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-light-on-surface">
          <strong>{qualifiedCount} candidat(s) qualifié(s)</strong> prêt(s) à être présentés au client.
        </div>
        <button
          type="button"
          onClick={onProceedToStep5}
          className="px-5 py-2.5 text-xs font-bold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer shadow-xs"
        >
          <span>Passer à la Proposition Client, RDV &amp; Suivi</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
