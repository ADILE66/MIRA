'use client';

import React, { useState, useEffect } from 'react';
import {
  Trophy,
  TrendingUp,
  Pause,
  Play,
  Zap,
  Plus,
  Loader2,
  BarChart3,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Users,
} from 'lucide-react';
import {
  BusinessGameCohort,
  BusinessGameMacroShock,
  ScenarioDefinition,
  OrganizationTenant,
} from '@/lib/types';

interface BusinessGameArenaViewProps {
  organization: OrganizationTenant;
  scenarios: ScenarioDefinition[];
  onStartSimulation: (scenario: ScenarioDefinition) => void;
}

export default function BusinessGameArenaView({
  organization,
  scenarios,
  onStartSimulation,
}: BusinessGameArenaViewProps) {
  const [cohort, setCohort] = useState<BusinessGameCohort | null>(null);
  const [availableShocks, setAvailableShocks] = useState<BusinessGameMacroShock[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Team Quarterly Decision Inputs
  const [marketingMad, setMarketingMad] = useState<number>(550000);
  const [rdMad, setRdMad] = useState<number>(700000);
  const [priceDeltaPct, setPriceDeltaPct] = useState<number>(2);
  const [expansionNote, setExpansionNote] = useState<string>(
    'Déploiement offre Cloud Souverain & optimisation BFR Loi 69-21'
  );

  // New Team Form
  const [showNewTeam, setShowNewTeam] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamLeader, setNewTeamLeader] = useState('');

  const loadCohort = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/modules/business-game?organizationId=${encodeURIComponent(organization.id)}`
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.cohorts) && data.cohorts.length > 0) {
        setCohort(data.cohorts[0]);
        if (!selectedTeamId && data.cohorts[0].teams.length > 0) {
          setSelectedTeamId(data.cohorts[0].teams[0].id);
        }
      }
      if (Array.isArray(data.availableShocks)) {
        setAvailableShocks(data.availableShocks);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCohort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organization.id]);

  const sortedTeams = cohort
    ? [...cohort.teams].sort((a, b) => b.overallRankScore - a.overallRankScore)
    : [];

  const activeTeam =
    cohort?.teams.find((t) => t.id === selectedTeamId) || sortedTeams[0];

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohort || !activeTeam) return;
    setErrorMsg(null);
    setFeedback(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/modules/business-game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: organization.id,
          cohortId: cohort.id,
          teamId: activeTeam.id,
          marketingBudgetMad: marketingMad,
          rdBudgetMad: rdMad,
          priceDeltaPct,
          expansionDecision: expansionNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur soumission trimestre.');
      setCohort(data.cohort);
      setFeedback(
        `Trimestre Q${data.updatedTeam.currentQuarter} calculé mathématiquement pour ${data.updatedTeam.teamName} ! Nouveau score global : ${data.updatedTeam.overallRankScore}/100.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur décision.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohort || !newTeamName.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/modules/business-game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: organization.id,
          cohortId: cohort.id,
          newTeamName,
          newTeamLeader: newTeamLeader || 'Capitaine Équipe',
        }),
      });
      const data = await res.json();
      if (res.ok && data.cohort) {
        setCohort(data.cohort);
        setSelectedTeamId(data.team.id);
        setNewTeamName('');
        setNewTeamLeader('');
        setShowNewTeam(false);
        setFeedback(`Équipe « ${data.team.teamName} » ajoutée à la cohorte.`);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInstructorControl = async (payload: {
    isPaused?: boolean;
    shockId?: string | null;
    advanceQuarter?: boolean;
  }) => {
    if (!cohort) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/modules/business-game', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: organization.id,
          cohortId: cohort.id,
          ...payload,
        }),
      });
      const data = await res.json();
      if (res.ok && data.cohort) {
        setCohort(data.cohort);
        setFeedback('Paramètres Console Animateur / Professeur mis à jour en temps réel.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatMad = (val: number) => `${(val / 1000000).toFixed(2)} M MAD`;
  const bgScenario =
    scenarios.find((s) => s.moduleType === 'business_game') || scenarios[0];

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-light-outline-variant">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-primary font-mono font-bold">
              MODULE 02 · BUSINESS GAME MULTI-ÉQUIPES
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 font-semibold">
              Campus, Business Schools &amp; Séminaires COMEX
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-headline text-light-on-surface tracking-tight">
            Salle de Marché Concurrentielle, P&amp;L Déterministe &amp; Console Professeur
          </h1>
          <p className="text-xs sm:text-sm text-light-on-surface-variant max-w-3xl">
            Pilotez plusieurs équipes en parallèle sur 4 trimestres avec calcul mathématique du compte de résultat (CA, Marge, EBITDA, BFR, Cash) et injection de chocs macro-économiques en direct.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => setShowNewTeam(!showNewTeam)}
            className="px-3.5 py-2 text-xs font-semibold bg-light-surface-container-lowest hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-light-primary" />
            <span>Ajouter une Équipe</span>
          </button>

          {bgScenario && (
            <button
              onClick={() => onStartSimulation(bgScenario)}
              className="px-4 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-base">flight_takeoff</span>
              <span>Mode Solo Cockpit IA</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="font-bold hover:underline cursor-pointer">
            OK
          </button>
        </div>
      )}

      {showNewTeam && (
        <form
          onSubmit={handleAddTeam}
          className="p-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            required
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
            placeholder="Nom de la nouvelle équipe (ex: Équipe Casa FinTech) *"
            className="flex-1 min-w-[220px] px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
          />
          <input
            type="text"
            value={newTeamLeader}
            onChange={(e) => setNewTeamLeader(e.target.value)}
            placeholder="Leader / Capitaine"
            className="w-52 px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-semibold text-white bg-light-primary rounded-lg cursor-pointer"
          >
            Créer l&apos;Équipe
          </button>
        </form>
      )}

      {isLoading || !cohort ? (
        <div className="p-12 flex items-center justify-center gap-3 text-xs text-light-on-surface-variant">
          <Loader2 className="w-5 h-5 animate-spin text-light-primary" />
          <span>Chargement de la cohorte Business Game...</span>
        </div>
      ) : (
        <div className="space-y-6">
          {/* CONSOLE ANIMATEUR / PROFESSEUR */}
          <div className="p-5 rounded-xl bg-slate-900 text-white border border-slate-700 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-blue-300 font-bold">
                  CONSOLE ANIMATEUR / PROFESSEUR · {cohort.instructorName}
                </div>
                <h2 className="text-base font-bold font-headline mt-0.5">{cohort.title}</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <span className="px-3 py-1 rounded bg-white/10 font-mono text-xs font-bold">
                  Trimestre Actif : Q{cohort.activeQuarter} / Q4
                </span>
                <button
                  onClick={() => handleInstructorControl({ isPaused: !cohort.isPaused })}
                  disabled={isSubmitting}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    cohort.isPaused
                      ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                      : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                  }`}
                >
                  {cohort.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{cohort.isPaused ? 'Reprendre la Cohorte' : 'Mettre en Pause'}</span>
                </button>
              </div>
            </div>

            {/* Macro Shock Selector */}
            <div className="pt-3 border-t border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-amber-300">
                <Zap className="w-4 h-4 shrink-0" />
                <span>
                  Choc Macro-Économique Actif :{' '}
                  <strong className="text-white">
                    {cohort.activeMacroShock ? cohort.activeMacroShock.title : 'Aucun (Marché stable)'}
                  </strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {availableShocks.map((shock) => {
                  const isActive = cohort.activeMacroShock?.id === shock.id;
                  return (
                    <button
                      key={shock.id}
                      onClick={() =>
                        handleInstructorControl({ shockId: isActive ? null : shock.id })
                      }
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer border ${
                        isActive
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                      }`}
                    >
                      {shock.title.slice(0, 28)}...
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* LIVE MULTI-TEAM LEADERBOARD */}
          <div className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-light-on-surface font-headline flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>Classement Live des Équipes ({sortedTeams.length} équipes en compétition)</span>
              </h3>
              <span className="text-[11px] font-mono text-light-on-surface-variant">
                Calcul 100 % mathématique (EBITDA + Cash + Part de marché)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-light-outline-variant text-[11px] font-mono uppercase text-light-on-surface-variant">
                    <th className="py-2.5 px-3">Rang</th>
                    <th className="py-2.5 px-3">Équipe &amp; Stratégie</th>
                    <th className="py-2.5 px-3">Trimestre</th>
                    <th className="py-2.5 px-3">CA Trimestriel</th>
                    <th className="py-2.5 px-3">Marge Brute</th>
                    <th className="py-2.5 px-3">EBITDA</th>
                    <th className="py-2.5 px-3">Trésorerie Nette</th>
                    <th className="py-2.5 px-3">Part Marché</th>
                    <th className="py-2.5 px-3 text-right">Score Global</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/60">
                  {sortedTeams.map((team, idx) => {
                    const latest = team.financials[team.financials.length - 1];
                    const isSelected = activeTeam?.id === team.id;
                    return (
                      <tr
                        key={team.id}
                        onClick={() => setSelectedTeamId(team.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-light-secondary-container/35 font-semibold'
                            : 'hover:bg-light-surface-container-low'
                        }`}
                      >
                        <td className="py-3 px-3 font-mono font-bold text-light-primary">
                          #{idx + 1}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-light-on-surface">{team.teamName}</div>
                          <div className="text-[10px] text-light-on-surface-variant">
                            {team.leaderName} · {team.strategyFocus}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono">Q{team.currentQuarter}</td>
                        <td className="py-3 px-3 font-mono">{formatMad(latest.revenueMad)}</td>
                        <td className="py-3 px-3 font-mono">{latest.grossMarginPct}%</td>
                        <td
                          className={`py-3 px-3 font-mono ${
                            latest.ebitdaMad >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {formatMad(latest.ebitdaMad)}
                        </td>
                        <td className="py-3 px-3 font-mono">{formatMad(latest.netCashMad)}</td>
                        <td className="py-3 px-3 font-mono">{latest.marketSharePct}%</td>
                        <td className="py-3 px-3 text-right font-mono font-extrabold text-light-primary">
                          {team.overallRankScore}/100
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* BOTTOM SPLIT: P&L HISTORY + TEAM DECISION PANEL */}
          {activeTeam && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* P&L Table for Selected Team */}
              <div className="lg:col-span-7 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-light-on-surface font-headline flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-light-primary" />
                    <span>Compte de Résultat (P&amp;L) &amp; BFR — {activeTeam.teamName}</span>
                  </h3>
                  <span className="text-[11px] font-mono text-light-primary font-bold">
                    {activeTeam.financials.length} trimestre(s) clôturé(s)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant text-[10px] font-mono uppercase text-light-on-surface-variant">
                        <th className="py-2 px-2">Poste Financier</th>
                        {activeTeam.financials.map((f) => (
                          <th key={f.quarter} className="py-2 px-2 text-right">
                            Trimestre Q{f.quarter}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant/60 font-mono">
                      <tr>
                        <td className="py-2.5 px-2 font-sans font-semibold">Chiffre d&apos;Affaires</td>
                        {activeTeam.financials.map((f) => (
                          <td key={f.quarter} className="py-2.5 px-2 text-right">
                            {formatMad(f.revenueMad)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-2 font-sans">Marge Brute (%)</td>
                        {activeTeam.financials.map((f) => (
                          <td key={f.quarter} className="py-2.5 px-2 text-right">
                            {formatMad(f.grossMarginMad)} ({f.grossMarginPct}%)
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-2 font-sans font-semibold text-emerald-800">
                          EBITDA Opérationnel
                        </td>
                        {activeTeam.financials.map((f) => (
                          <td key={f.quarter} className="py-2.5 px-2 text-right font-bold text-emerald-700">
                            {formatMad(f.ebitdaMad)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-2 font-sans">BFR (Loi 69-21)</td>
                        {activeTeam.financials.map((f) => (
                          <td key={f.quarter} className="py-2.5 px-2 text-right text-amber-700">
                            {formatMad(f.workingCapitalMad)}
                          </td>
                        ))}
                      </tr>
                      <tr className="bg-light-surface-container-low">
                        <td className="py-2.5 px-2 font-sans font-bold text-light-primary">
                          Trésorerie Nette Finale
                        </td>
                        {activeTeam.financials.map((f) => (
                          <td key={f.quarter} className="py-2.5 px-2 text-right font-extrabold text-light-primary">
                            {formatMad(f.netCashMad)}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Decision Arbitrage Form for Next Quarter */}
              <form
                onSubmit={handleSubmitDecision}
                className="lg:col-span-5 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-light-on-surface font-headline flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-light-primary" />
                    <span>Décisions Q{activeTeam.financials.length + 1} — {activeTeam.teamName}</span>
                  </h3>
                  <Users className="w-4 h-4 text-light-on-surface-variant" />
                </div>

                {activeTeam.financials.length >= 4 ? (
                  <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <strong>Exercice annuel complet (Q1 → Q4 clôturé) !</strong> Consultez le classement final ci-dessus ou ajoutez une nouvelle équipe.
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="font-semibold">Budget Acquisition &amp; Marketing</span>
                        <span className="font-mono font-bold text-light-primary">
                          {marketingMad.toLocaleString()} MAD
                        </span>
                      </div>
                      <input
                        type="range"
                        min={200000}
                        max={1500000}
                        step={50000}
                        value={marketingMad}
                        onChange={(e) => setMarketingMad(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="font-semibold">Investissement R&amp;D / Cloud Souverain</span>
                        <span className="font-mono font-bold text-light-primary">
                          {rdMad.toLocaleString()} MAD
                        </span>
                      </div>
                      <input
                        type="range"
                        min={200000}
                        max={1500000}
                        step={50000}
                        value={rdMad}
                        onChange={(e) => setRdMad(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="font-semibold">Politique Tarifaire (Delta Prix)</span>
                        <span className="font-mono font-bold text-light-primary">
                          {priceDeltaPct > 0 ? `+${priceDeltaPct}%` : `${priceDeltaPct}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-10}
                        max={12}
                        step={1}
                        value={priceDeltaPct}
                        onChange={(e) => setPriceDeltaPct(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <label className="font-semibold block mb-1">Note stratégique du trimestre</label>
                      <input
                        type="text"
                        value={expansionNote}
                        onChange={(e) => setExpansionNote(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || cohort.isPaused}
                      className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <TrendingUp className="w-4 h-4" />}
                      <span>
                        {cohort.isPaused
                          ? 'Cohorte en pause par l’animateur'
                          : `Simuler & Clôturer Q${activeTeam.financials.length + 1}`}
                      </span>
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
