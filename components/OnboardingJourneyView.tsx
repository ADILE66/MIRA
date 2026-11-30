'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Plus,
  Loader2,
  Award,
  AlertTriangle,
  Download,
  Lock,
  Calendar,
  Sparkles,
} from 'lucide-react';
import {
  OnboardingTrack,
  ScenarioDefinition,
  OrganizationTenant,
} from '@/lib/types';
import {
  ONBOARDING_SOCIAL_ENGINEERING_TRAPS,
  SocialEngineeringTrap,
} from '@/lib/modules-engine';

interface OnboardingJourneyViewProps {
  organization: OrganizationTenant;
  scenarios: ScenarioDefinition[];
  onStartSimulation: (scenario: ScenarioDefinition) => void;
}

export default function OnboardingJourneyView({
  organization,
  scenarios,
  onStartSimulation,
}: OnboardingJourneyViewProps) {
  const [tracks, setTracks] = useState<OnboardingTrack[]>([]);
  const [traps, setTraps] = useState<SocialEngineeringTrap[]>(
    ONBOARDING_SOCIAL_ENGINEERING_TRAPS
  );
  const [selectedId, setSelectedId] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showNewForm, setShowNewForm] = useState<boolean>(false);
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empRole, setEmpRole] = useState('Ingénieur / Chargé Opérations');
  const [trapAnswers, setTrapAnswers] = useState<Record<string, number>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadTracks = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/modules/onboarding?organizationId=${encodeURIComponent(organization.id)}`
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.tracks)) {
        setTracks(data.tracks);
        if (!selectedId && data.tracks.length > 0) {
          setSelectedId(data.tracks[0].id);
        }
      }
      if (Array.isArray(data.traps)) {
        setTraps(data.traps);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTracks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organization.id]);

  const activeTrack = tracks.find((t) => t.id === selectedId) || tracks[0];

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/modules/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: organization.id,
          employeeName: empName,
          employeeEmail: empEmail,
          roleTitle: empRole,
        }),
      });
      const data = await res.json();
      if (res.ok && data.track) {
        setTracks((prev) => [data.track, ...prev]);
        setSelectedId(data.track.id);
        setShowNewForm(false);
        setEmpName('');
        setEmpEmail('');
        setFeedback(`Parcours J1-J30 ouvert pour ${data.track.employeeName}.`);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleMilestone = async (milestoneId: string) => {
    if (!activeTrack) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/modules/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: organization.id,
          trackId: activeTrack.id,
          milestoneId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.track) {
        setTracks((prev) =>
          prev.map((t) => (t.id === data.track.id ? data.track : t))
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitTraps = async () => {
    if (!activeTrack) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/modules/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: organization.id,
          trackId: activeTrack.id,
          trapAnswers,
        }),
      });
      const data = await res.json();
      if (res.ok && data.track) {
        setTracks((prev) =>
          prev.map((t) => (t.id === data.track.id ? data.track : t))
        );
        setFeedback(
          data.track.passportIssued
            ? `Félicitations ! Score Anti-Ingénierie Sociale : ${data.track.antiSocialEngineeringScore}/100 — Passeport d'Habilitation ${data.track.passportCode} délivré !`
            : `Test pièges noté : ${data.track.antiSocialEngineeringScore}/100. Complétez les étapes J1-J30 pour délivrer le Passeport d'Habilitation.`
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadPassport = () => {
    if (!activeTrack || !activeTrack.passportIssued) return;
    const text = `================================================================================
PASSEPORT D'HABILITATION SÉCURITÉ & CONFORMITÉ RÉGLEMENTAIRE (DGSSI / CNDP)
================================================================================

NUMÉRO DE PASSEPORT    : ${activeTrack.passportCode}
ORGANISATION           : ${organization.name}
COLLABORATEUR HABILITÉ : ${activeTrack.employeeName} (${activeTrack.employeeEmail})
POSTE & DÉPARTEMENT    : ${activeTrack.roleTitle} — ${activeTrack.department}
DATE D'ENTRÉE          : ${activeTrack.startDate}
DATE DE CERTIFICATION  : ${activeTrack.passportIssuedAt}

SCORE ANTI-INGÉNIERIE SOCIALE : ${activeTrack.antiSocialEngineeringScore ?? 100} / 100

ÉTAPES VALIDÉES (J1 → J30) :
${activeTrack.checklist
  .map((m) => `  [x] ${m.dayMilestone} — ${m.title} (${m.category})`)
  .join('\n')}

Attestation horodatée générée par MiraStudio pour audit DGSSI (maCERT) & CNDP Loi 09-08.
================================================================================`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTrack.passportCode}-${activeTrack.employeeName.replace(/\s+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onboardingScenarios = scenarios.filter((s) => s.moduleType === 'onboarding');

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-light-outline-variant">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-primary font-mono font-bold">
              MODULE 04 · ONBOARDING J1 → J30 &amp; CONFORMITÉ
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Habilitation Cyber DGSSI (maCERT) &amp; CNDP 09-08</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-headline text-light-on-surface tracking-tight">
            Parcours J1–J30, Simulateur de Pièges Cyber &amp; Passeport d&apos;Habilitation
          </h1>
          <p className="text-xs sm:text-sm text-light-on-surface-variant max-w-3xl">
            Accélérez la prise de poste (Time-to-Productivity), testez les réflexes des nouveaux arrivants face à des pièges d&apos;ingénierie sociale et délivrez leur Passeport d&apos;Habilitation opposable en audit.
          </p>
        </div>

        <button
          onClick={() => setShowNewForm(!showNewForm)}
          className="px-4 py-2.5 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{showNewForm ? 'Fermer' : 'Inscrire une Nouvelle Recrue (J1)'}</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{feedback}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="font-bold hover:underline cursor-pointer">
            OK
          </button>
        </div>
      )}

      {showNewForm && (
        <form
          onSubmit={handleCreateEmployee}
          className="p-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            required
            value={empName}
            onChange={(e) => setEmpName(e.target.value)}
            placeholder="Nom complet de la nouvelle recrue *"
            className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
          />
          <input
            type="email"
            required
            value={empEmail}
            onChange={(e) => setEmpEmail(e.target.value)}
            placeholder="Email professionnel *"
            className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
          />
          <input
            type="text"
            value={empRole}
            onChange={(e) => setEmpRole(e.target.value)}
            placeholder="Poste"
            className="w-56 px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-semibold text-white bg-light-primary rounded-lg cursor-pointer"
          >
            Créer Parcours J1–J30
          </button>
        </form>
      )}

      {isLoading ? (
        <div className="p-12 flex items-center justify-center gap-3 text-xs text-light-on-surface-variant">
          <Loader2 className="w-5 h-5 animate-spin text-light-primary" />
          <span>Chargement des parcours Onboarding...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Cohort Time-to-Productivity List */}
          <div className="lg:col-span-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-light-on-surface-variant">
              Nouveaux Arrivants ({tracks.length})
            </div>
            <div className="space-y-2.5">
              {tracks.map((tr) => {
                const doneCount = tr.checklist.filter((m) => m.completed).length;
                const pct = Math.round((doneCount / tr.checklist.length) * 100);
                const isSelected = activeTrack?.id === tr.id;
                return (
                  <button
                    key={tr.id}
                    onClick={() => setSelectedId(tr.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-light-secondary-container/30 border-light-primary shadow-sm'
                        : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-light-on-surface">{tr.employeeName}</div>
                        <div className="text-[10px] text-light-on-surface-variant">{tr.roleTitle}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                          tr.passportIssued
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        {tr.passportIssued ? 'Habilité' : `${pct}% J1-J30`}
                      </span>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
                      <div
                        className="h-full bg-light-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Checklist J1-J30 + Social Engineering Simulator + Passport */}
          {activeTrack && (
            <div className="lg:col-span-8 space-y-6">
              {/* Passport Banner if Issued */}
              {activeTrack.passportIssued && (
                <div className="p-5 rounded-xl bg-emerald-50 border-2 border-emerald-300 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Award className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-mono font-bold text-emerald-800">
                        PASSEPORT D&apos;HABILITATION DÉLIVRÉ · {activeTrack.passportCode}
                      </div>
                      <div className="text-sm font-bold text-emerald-950">
                        {activeTrack.employeeName} est certifié(e) conforme DGSSI &amp; CNDP 09-08
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={handleDownloadPassport}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Télécharger Passeport Audit</span>
                  </button>
                </div>
              )}

              {/* Checklist J1-J30 */}
              <div className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-light-on-surface font-headline flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-light-primary" />
                    <span>Feuille de Route J1 → J30 — {activeTrack.employeeName}</span>
                  </h2>
                  <span className="text-[11px] font-mono text-light-on-surface-variant">
                    Entrée : {activeTrack.startDate}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {activeTrack.checklist.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => handleToggleMilestone(m.id)}
                      className={`w-full text-left p-3.5 rounded-lg border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        m.completed
                          ? 'bg-emerald-50/60 border-emerald-200'
                          : 'bg-light-surface-container-low border-light-outline-variant hover:border-light-primary/50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="px-2 py-0.5 rounded bg-white border border-light-outline-variant font-mono text-[10px] font-bold text-light-primary">
                          {m.dayMilestone}
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-light-on-surface">{m.title}</div>
                          <div className="text-[10px] text-light-on-surface-variant">{m.category}</div>
                        </div>
                      </div>
                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 ${
                          m.completed ? 'text-emerald-600' : 'text-light-outline-variant'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Anti-Social Engineering Trap Simulator */}
              <div className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-light-on-surface font-headline flex items-center gap-2">
                      <Lock className="w-4 h-4 text-red-600" />
                      <span>Simulateur de Pièges Cyber &amp; Conformité (Anti-Ingénierie Sociale)</span>
                    </h3>
                    <p className="text-xs text-light-on-surface-variant">
                      Score requis ≥ 80 % pour obtenir automatiquement le Passeport d&apos;Habilitation.
                    </p>
                  </div>
                  {activeTrack.antiSocialEngineeringScore !== undefined && (
                    <span className="px-3 py-1 rounded bg-light-secondary-container text-light-primary font-mono text-xs font-bold">
                      Score Pièges : {activeTrack.antiSocialEngineeringScore}/100
                    </span>
                  )}
                </div>

                <div className="space-y-4">
                  {traps.map((trap) => {
                    const selectedOpt = trapAnswers[trap.id];
                    return (
                      <div
                        key={trap.id}
                        className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-light-on-surface">{trap.title}</span>
                          <span className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-800 font-mono text-[10px] font-semibold">
                            {trap.category}
                          </span>
                        </div>
                        <div className="p-2.5 rounded bg-white border border-light-outline-variant text-xs italic text-light-on-surface flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>{trap.attackerPrompt}</span>
                        </div>
                        <div className="space-y-1.5">
                          {trap.options.map((opt, idx) => {
                            const chosen = selectedOpt === idx;
                            return (
                              <div key={idx} className="space-y-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setTrapAnswers((prev) => ({ ...prev, [trap.id]: idx }))
                                  }
                                  className={`w-full p-2.5 rounded border text-left text-xs cursor-pointer transition-all ${
                                    chosen
                                      ? 'bg-light-primary text-white border-light-primary font-semibold'
                                      : 'bg-white text-light-on-surface border-light-outline-variant hover:border-light-primary/60'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                                {chosen && (
                                  <div
                                    className={`text-[11px] px-2.5 py-1.5 rounded ${
                                      opt.isSafe
                                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : 'bg-red-50 text-red-800 border border-red-200'
                                    }`}
                                  >
                                    {opt.feedback}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex flex-wrap gap-2">
                    {onboardingScenarios.map((scen) => (
                      <button
                        key={scen.id}
                        type="button"
                        onClick={() => onStartSimulation(scen)}
                        className="px-3 py-2 text-xs font-semibold bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-light-primary" />
                        <span>Cockpit Live : {scen.title.slice(0, 32)}...</span>
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={handleSubmitTraps}
                    disabled={isSubmitting}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>Valider Réflexes &amp; Délivrer Passeport</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
