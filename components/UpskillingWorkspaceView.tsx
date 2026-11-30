'use client';

import React, { useState, useEffect } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  Loader2,
  Play,
  Plus,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  BookOpen,
} from 'lucide-react';
import {
  UpskillingEnrollment,
  ScenarioDefinition,
  OrganizationTenant,
} from '@/lib/types';
import {
  UPSKILLING_T0_QUIZ_BANK,
  generateCsfDossierText,
} from '@/lib/modules-engine';

interface UpskillingWorkspaceViewProps {
  organization: OrganizationTenant;
  scenarios: ScenarioDefinition[];
  onStartSimulation: (scenario: ScenarioDefinition) => void;
}

export default function UpskillingWorkspaceView({
  organization,
  scenarios,
  onStartSimulation,
}: UpskillingWorkspaceViewProps) {
  const [enrollments, setEnrollments] = useState<UpskillingEnrollment[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showT0Modal, setShowT0Modal] = useState<boolean>(false);
  const [learnerName, setLearnerName] = useState('');
  const [learnerEmail, setLearnerEmail] = useState('');
  const [department, setDepartment] = useState('Direction Commerciale Grands Comptes');
  const [t0Answers, setT0Answers] = useState<Record<string, number>>({});
  const [isSubmittingT0, setIsSubmittingT0] = useState(false);
  const [isUpdatingT1, setIsUpdatingT1] = useState(false);
  const [t1ScoreInput, setT1ScoreInput] = useState<number>(88);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const loadEnrollments = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/modules/upskilling?organizationId=${encodeURIComponent(organization.id)}`
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.enrollments)) {
        setEnrollments(data.enrollments);
        if (!selectedId && data.enrollments.length > 0) {
          setSelectedId(data.enrollments[0].id);
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadEnrollments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organization.id]);

  const activeEnrollment =
    enrollments.find((e) => e.id === selectedId) || enrollments[0];

  const handleCreateT0 = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingT0(true);
    try {
      const res = await fetch('/api/modules/upskilling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: organization.id,
          learnerName,
          learnerEmail,
          department,
          answers: t0Answers,
        }),
      });
      const data = await res.json();
      if (res.ok && data.enrollment) {
        setEnrollments((prev) => [data.enrollment, ...prev]);
        setSelectedId(data.enrollment.id);
        setShowT0Modal(false);
        setLearnerName('');
        setLearnerEmail('');
        setT0Answers({});
        setFeedbackBanner(
          `Diagnostic T0 enregistré (${data.enrollment.t0DiagnosticScore}/100) · Dossier ${data.enrollment.csfDossierCode} initialisé.`
        );
      }
    } finally {
      setIsSubmittingT0(false);
    }
  };

  const handleRecordT1 = async () => {
    if (!activeEnrollment) return;
    setIsUpdatingT1(true);
    try {
      const res = await fetch('/api/modules/upskilling', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: organization.id,
          enrollmentId: activeEnrollment.id,
          t1PostScore: t1ScoreInput,
          additionalMinutes: 40,
        }),
      });
      const data = await res.json();
      if (res.ok && data.enrollment) {
        setEnrollments((prev) =>
          prev.map((item) => (item.id === data.enrollment.id ? data.enrollment : item))
        );
        setFeedbackBanner(
          `Progression T1 mise à jour : ${data.enrollment.t0DiagnosticScore}% → ${data.enrollment.t1PostScore}% (+${data.enrollment.deltaProgressPct} pts).`
        );
      }
    } finally {
      setIsUpdatingT1(false);
    }
  };

  const handleDownloadCsf = () => {
    if (!activeEnrollment) return;
    const content = generateCsfDossierText(activeEnrollment, organization.name);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeEnrollment.csfDossierCode}-${activeEnrollment.learnerName.replace(/\s+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const upskillingScenarios = scenarios.filter((s) => s.moduleType === 'upskilling');

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-light-outline-variant">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-primary font-mono font-bold">
              MODULE 01 · FORMATION &amp; UPSKILLING
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-1">
              <FileCheck className="w-3.5 h-3.5" />
              <span>Éligible Remboursement CSF (OFPPT / GIAC jusqu&apos;à 80 %)</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-headline text-light-on-surface tracking-tight">
            Diagnostic T0/T1, Remédiation Adaptative &amp; Générateur CSF
          </h1>
          <p className="text-xs sm:text-sm text-light-on-surface-variant max-w-3xl">
            Mesurez le niveau initial (T0), prescrivez les simulations correctives ciblées sur vos playbooks RAG et éditez automatiquement la feuille d&apos;émargement et le bilan Avant/Après exigés par l&apos;OFPPT et les GIAC.
          </p>
        </div>

        <button
          onClick={() => setShowT0Modal(!showT0Modal)}
          className="px-4 py-2.5 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{showT0Modal ? 'Fermer Diagnostic T0' : 'Nouveau Diagnostic T0 Apprenant'}</span>
        </button>
      </div>

      {feedbackBanner && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{feedbackBanner}</span>
          </div>
          <button onClick={() => setFeedbackBanner(null)} className="font-bold hover:underline cursor-pointer">
            OK
          </button>
        </div>
      )}

      {/* T0 DIAGNOSTIC FORM */}
      {showT0Modal && (
        <form
          onSubmit={handleCreateT0}
          className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-light-on-surface font-headline">
              Évaluation Initiale T0 (Pré-Formation) &amp; Prescription de Parcours
            </h3>
            <span className="text-[11px] font-mono text-light-primary font-semibold">
              {UPSKILLING_T0_QUIZ_BANK.length} questions calibrées
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={learnerName}
              onChange={(e) => setLearnerName(e.target.value)}
              placeholder="Nom complet de l'apprenant *"
              className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
            />
            <input
              type="email"
              required
              value={learnerEmail}
              onChange={(e) => setLearnerEmail(e.target.value)}
              placeholder="Email professionnel *"
              className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
            />
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Département"
              className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {UPSKILLING_T0_QUIZ_BANK.map((q, idx) => (
              <div
                key={q.id}
                className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant space-y-2.5"
              >
                <div className="text-[10px] font-mono font-bold text-light-primary uppercase">
                  Q{idx + 1} · {q.topic}
                </div>
                <p className="text-xs font-semibold text-light-on-surface">{q.prompt}</p>
                <div className="space-y-1.5">
                  {q.options.map((opt, optIdx) => {
                    const selected = t0Answers[q.id] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setT0Answers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className={`w-full p-2 rounded border text-left text-[11px] cursor-pointer transition-all ${
                          selected
                            ? 'bg-light-primary text-white border-light-primary font-semibold'
                            : 'bg-white text-light-on-surface border-light-outline-variant hover:border-light-primary/60'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmittingT0}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer"
            >
              {isSubmittingT0 ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Calculer Score T0 &amp; Générer Dossier CSF</span>
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="p-12 flex items-center justify-center gap-3 text-xs text-light-on-surface-variant">
          <Loader2 className="w-5 h-5 animate-spin text-light-primary" />
          <span>Chargement des parcours Upskilling depuis Neon Postgres...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Learner Cohorts List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-light-on-surface-variant">
              Dossiers Apprenants &amp; CSF ({enrollments.length})
            </div>
            <div className="space-y-2.5">
              {enrollments.map((item) => {
                const isSelected = activeEnrollment?.id === item.id;
                const badgeClass =
                  item.certificationStatus === 'certified_ready'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : item.certificationStatus === 'remediation_needed'
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : 'bg-blue-100 text-blue-800 border-blue-300';
                return (
                  <button
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-light-secondary-container/30 border-light-primary shadow-sm'
                        : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-light-on-surface">{item.learnerName}</div>
                        <div className="text-[10px] font-mono text-light-on-surface-variant">
                          {item.csfDossierCode} · {item.department}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${badgeClass}`}>
                        {item.certificationStatus === 'certified_ready'
                          ? 'Certifié CSF'
                          : 'Remédiation requise'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-light-outline-variant/60">
                      <span>
                        T0 : <strong>{item.t0DiagnosticScore}%</strong> → T1 :{' '}
                        <strong className="text-light-primary">{item.t1PostScore ?? '—'}%</strong>
                      </span>
                      <span className="font-mono font-bold text-emerald-700">
                        +{item.deltaProgressPct} pts · {item.effectiveMinutesLogged} min
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Selected Learner Detail & CSF Generator */}
          {activeEnrollment && (
            <div className="lg:col-span-7 space-y-5">
              <div className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-light-outline-variant">
                  <div>
                    <span className="font-mono text-[11px] font-bold text-light-primary">
                      {activeEnrollment.csfDossierCode}
                    </span>
                    <h2 className="text-lg font-bold text-light-on-surface font-headline">
                      {activeEnrollment.learnerName} — Bilan Avant / Après (T0 → T1)
                    </h2>
                    <p className="text-xs text-light-on-surface-variant">{activeEnrollment.scenarioTitle}</p>
                  </div>
                  <button
                    onClick={handleDownloadCsf}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Download className="w-4 h-4" />
                    <span>Exporter Dossier CSF (OFPPT/GIAC)</span>
                  </button>
                </div>

                {/* Progress Comparison Cards */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                    <div className="text-[11px] text-light-on-surface-variant">Diagnostic Initial (T0)</div>
                    <div className="text-2xl font-extrabold font-mono text-light-on-surface mt-1">
                      {activeEnrollment.t0DiagnosticScore}/100
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                    <div className="text-[11px] text-light-on-surface-variant">Post-Simulation (T1)</div>
                    <div className="text-2xl font-extrabold font-mono text-light-primary mt-1">
                      {activeEnrollment.t1PostScore ?? '—'}/100
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="text-[11px] text-emerald-800 flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Gain Mesuré</span>
                    </div>
                    <div className="text-2xl font-extrabold font-mono text-emerald-700 mt-1">
                      +{activeEnrollment.deltaProgressPct} pts
                    </div>
                  </div>
                </div>

                {/* Weaknesses & Adaptive Remediation */}
                <div className="p-4 rounded-lg bg-amber-50/70 border border-amber-200 space-y-2.5">
                  <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    <span>Points de vigilance diagnostiqués &amp; Remédiation Ciblée</span>
                  </div>
                  {activeEnrollment.t0Weaknesses.length > 0 ? (
                    <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1">
                      {activeEnrollment.t0Weaknesses.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-emerald-800">Aucun écart critique détecté.</p>
                  )}

                  <div className="pt-2 flex flex-wrap gap-2">
                    {(upskillingScenarios.length > 0 ? upskillingScenarios : scenarios.slice(0, 2)).map(
                      (scen) => (
                        <button
                          key={scen.id}
                          onClick={() => onStartSimulation(scen)}
                          className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-light-surface-container border border-amber-300 text-light-on-surface rounded-lg flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 text-light-primary" />
                          <span>Rejouer : {scen.title.slice(0, 42)}...</span>
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Simulate / Record Post-Training T1 Score */}
                <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-light-on-surface flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-light-primary" />
                      <span>Validation Session T1 (Mise à jour attestation CSF)</span>
                    </span>
                    <span className="font-mono text-light-on-surface-variant flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{activeEnrollment.effectiveMinutesLogged} min loggées</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex-1 min-w-[180px]">
                      <label className="text-[11px] text-light-on-surface-variant block mb-1">
                        Score obtenu en simulation T1 : <strong>{t1ScoreInput}/100</strong>
                      </label>
                      <input
                        type="range"
                        min={40}
                        max={100}
                        value={t1ScoreInput}
                        onChange={(e) => setT1ScoreInput(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                    <button
                      onClick={handleRecordT1}
                      disabled={isUpdatingT1}
                      className="px-4 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      {isUpdatingT1 ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5" />}
                      <span>Valider Score T1 &amp; Émarger (+40 min)</span>
                    </button>
                  </div>
                </div>

                {/* Attendance Log */}
                <div className="text-[11px] text-light-on-surface-variant flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant">
                  <span>
                    Dates d&apos;émargement certifiées :{' '}
                    <strong className="font-mono">{activeEnrollment.attendanceDates.join(', ')}</strong>
                  </span>
                  <span>Tentatives : {activeEnrollment.attemptsCount}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
