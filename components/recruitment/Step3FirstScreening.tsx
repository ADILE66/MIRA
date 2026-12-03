'use client';

import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  XCircle,
  Archive,
  Download,
  RefreshCw,
  ArrowRight,
  EyeOff,
  Eye,
  Loader2,
  FileText,
} from 'lucide-react';
import { CandidateApplication } from '@/lib/types';

interface Step3Props {
  organizationId: string;
  jobTitle: string;
  candidates: CandidateApplication[];
  selectedCandidateId: string;
  onSelectCandidate: (id: string) => void;
  onCandidateUpdated: (cand: CandidateApplication) => void;
  onProceedToStep4: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

export default function Step3FirstScreening({
  organizationId,
  jobTitle,
  candidates,
  selectedCandidateId,
  onSelectCandidate,
  onCandidateUpdated,
  onProceedToStep4,
  onNotify,
}: Step3Props) {
  const [filterMode, setFilterMode] = useState<'all' | 'retained' | 'rejected'>('all');
  const [blindMode, setBlindMode] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const activeList = useMemo(
    () => candidates.filter((c) => !c.workflowMeta?.isArchived && c.stage !== 'archived'),
    [candidates]
  );

  const retainedCount = useMemo(
    () => activeList.filter((c) => c.stage !== 'rejected_cv' && c.stage !== 'rejected_tests').length,
    [activeList]
  );

  const rejectedCount = useMemo(
    () => activeList.filter((c) => c.stage === 'rejected_cv' || c.stage === 'rejected_tests').length,
    [activeList]
  );

  const filteredList = useMemo(() => {
    return activeList.filter((c) => {
      const isRej = c.stage === 'rejected_cv' || c.stage === 'rejected_tests';
      if (filterMode === 'retained') return !isRej;
      if (filterMode === 'rejected') return isRej;
      return true;
    });
  }, [activeList, filterMode]);

  const activeCandidate =
    filteredList.find((c) => c.id === selectedCandidateId) || filteredList[0] || null;

  const patchCandidate = async (candidateId: string, body: Record<string, unknown>, toast: string) => {
    setUpdatingId(candidateId);
    try {
      const res = await fetch('/api/recruitment/candidates', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidateId, organizationId, ...body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur mise à jour.');
      onCandidateUpdated(data.candidate);
      onNotify('success', toast);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDownloadCv = (cand: CandidateApplication) => {
    if (cand.cvFileBase64 && cand.cvFileName) {
      const byteChars = atob(cand.cvFileBase64);
      const byteNumbers = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
      const blob = new Blob([new Uint8Array(byteNumbers)], {
        type: cand.cvFileMimeType || 'application/octet-stream',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = cand.cvFileName;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const blob = new Blob([`${cand.candidateRealName}\n\n${cand.rawCvText}`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cv-${cand.anonymizedCode.toLowerCase()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Strip & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-lowest p-4 rounded-xl border border-light-outline-variant">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              filterMode === 'all'
                ? 'bg-light-primary text-white'
                : 'bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container'
            }`}
          >
            Tous ({activeList.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('retained')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              filterMode === 'retained'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
            }`}
          >
            Retenus 1er tri ({retainedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('rejected')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              filterMode === 'rejected'
                ? 'bg-red-600 text-white'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}
          >
            Écartés ({rejectedCount})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setBlindMode(!blindMode)}
          className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-xs font-semibold text-light-on-surface flex items-center gap-1.5 cursor-pointer"
        >
          {blindMode ? <Eye className="w-3.5 h-3.5 text-light-primary" /> : <EyeOff className="w-3.5 h-3.5 text-light-primary" />}
          <span>{blindMode ? 'Afficher Noms' : 'Mode Aveugle (Anti-biais)'}</span>
        </button>
      </div>

      {/* Master-Detail Grid */}
      {filteredList.length === 0 ? (
        <div className="p-10 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant text-center text-xs text-light-on-surface-variant">
          Aucun profil dans cette vue pour « {jobTitle} ». Importez ou sélectionnez des CV à l&apos;Étape 2.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Compact List */}
          <div className="lg:col-span-4 space-y-2.5">
            {filteredList.map((cand) => {
              const isSelected = activeCandidate?.id === cand.id;
              const isRejected = cand.stage === 'rejected_cv' || cand.stage === 'rejected_tests';
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => onSelectCandidate(cand.id)}
                  className={`w-full p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-light-surface-container-lowest border-light-primary ring-2 ring-light-primary/20 shadow-sm'
                      : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-light-on-surface truncate">
                        {blindMode ? cand.anonymizedCode : cand.candidateRealName}
                      </div>
                      <div className="text-[11px] text-light-on-surface-variant truncate">
                        {blindMode ? 'Identité masquée' : cand.email}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        isRejected ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {isRejected ? 'Écarté' : 'Retenu'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-light-surface-container overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          cand.cvMatchResult.overallScore >= 60 ? 'bg-emerald-500' : 'bg-red-400'
                        }`}
                        style={{ width: `${cand.cvMatchResult.overallScore}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs font-bold text-light-on-surface">
                      {cand.cvMatchResult.overallScore}/100
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Decision Card */}
          {activeCandidate && (
            <div className="lg:col-span-8 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-5">
              {/* Candidate Header & Quick Actions */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-light-outline-variant">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-light-on-surface">
                      {blindMode ? activeCandidate.anonymizedCode : activeCandidate.candidateRealName}
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-light-secondary-container text-light-primary font-mono text-xs font-bold">
                      {activeCandidate.cvMatchResult.overallScore}/100
                    </span>
                  </div>
                  <div className="text-xs text-light-on-surface-variant mt-0.5">
                    {blindMode
                      ? 'Données personnelles masquées en Mode Aveugle'
                      : `${activeCandidate.email}${activeCandidate.phone ? ` · ${activeCandidate.phone}` : ''}`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadCv(activeCandidate)}
                    className="px-3 py-1.5 text-xs font-semibold border border-light-outline-variant rounded-lg hover:bg-light-surface-container flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-light-primary" />
                    <span>CV</span>
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === activeCandidate.id}
                    onClick={() =>
                      patchCandidate(
                        activeCandidate.id,
                        { rescreen: true },
                        'Score recalculé selon les objectifs du poste.'
                      )
                    }
                    className="px-3 py-1.5 text-xs font-semibold border border-light-outline-variant rounded-lg hover:bg-light-surface-container flex items-center gap-1.5 cursor-pointer"
                  >
                    {updatingId === activeCandidate.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-light-primary" />
                    )}
                    <span>Recalculer</span>
                  </button>
                </div>
              </div>

              {/* Decision Action Bar */}
              <div className="flex flex-wrap items-center gap-2.5 p-3.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                <span className="text-xs font-bold text-light-on-surface mr-auto">Décision 1er tri :</span>
                <button
                  type="button"
                  disabled={updatingId === activeCandidate.id}
                  onClick={() =>
                    patchCandidate(
                      activeCandidate.id,
                      {
                        stage: 'cv_screened',
                        workflowMeta: { candidateReplyType: 'invite_ai', candidateReplyStatus: 'pending' },
                      },
                      `${activeCandidate.candidateRealName} retenu(e) pour l'Entretien IA.`
                    )
                  }
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Retenir pour Entretien IA</span>
                </button>
                <button
                  type="button"
                  disabled={updatingId === activeCandidate.id}
                  onClick={() =>
                    patchCandidate(
                      activeCandidate.id,
                      {
                        stage: 'rejected_cv',
                        workflowMeta: { candidateReplyType: 'rejection', candidateReplyStatus: 'pending' },
                      },
                      `${activeCandidate.candidateRealName} écarté(e) (courrier prêt à l'Étape 5).`
                    )
                  }
                  className="px-3.5 py-2 text-xs font-semibold text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Écarter</span>
                </button>
                <button
                  type="button"
                  disabled={updatingId === activeCandidate.id}
                  onClick={() =>
                    patchCandidate(
                      activeCandidate.id,
                      {
                        workflowMeta: {
                          isArchived: true,
                          archivedReason: 'Mis en vivier au 1er tri',
                        },
                      },
                      `${activeCandidate.candidateRealName} archivé(e) en vivier.`
                    )
                  }
                  className="px-3.5 py-2 text-xs font-semibold text-light-on-surface bg-white hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archiver</span>
                </button>
              </div>

              {/* Criterion Match List */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-light-on-surface">
                  Détail du matching face aux critères validés
                </div>
                {activeCandidate.cvMatchResult.criterionScores.map((cs, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      cs.met ? 'bg-emerald-50/40 border-emerald-200' : 'bg-red-50/50 border-red-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span className="flex items-center gap-1.5">
                        {cs.met ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-red-600" />
                        )}
                        <span>{cs.criterionLabel}</span>
                      </span>
                      <span className="font-mono text-[11px]">
                        {cs.score}/100 {cs.isMustHave ? '· Indispensable' : ''}
                      </span>
                    </div>
                    <div className="text-[11px] italic text-light-on-surface-variant">
                      Extrait CV : {cs.cvCitation}
                    </div>
                  </div>
                ))}
              </div>

              {activeCandidate.rawCvText && (
                <details className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-xs">
                  <summary className="font-semibold text-light-on-surface cursor-pointer flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-light-primary" />
                    <span>Lire le texte extrait du CV</span>
                  </summary>
                  <pre className="mt-2 whitespace-pre-wrap font-sans text-[11px] text-light-on-surface-variant max-h-48 overflow-y-auto">
                    {blindMode ? activeCandidate.anonymizedCvText : activeCandidate.rawCvText}
                  </pre>
                </details>
              )}
            </div>
          )}
        </div>
      )}

      {/* Footer Next Step */}
      <div className="p-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-light-on-surface">
          <strong>{retainedCount} profil(s) retenu(s)</strong> pour le 2e filtre (Entretien IA à distance).
        </div>
        <button
          type="button"
          disabled={retainedCount === 0}
          onClick={onProceedToStep4}
          className="px-5 py-2.5 text-xs font-bold text-white bg-light-primary hover:bg-light-primary-container disabled:opacity-40 rounded-lg flex items-center gap-2 cursor-pointer shadow-xs"
        >
          <span>Passer les {retainedCount} retenus à l&apos;Entretien IA</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
