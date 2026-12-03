'use client';

import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Calendar,
  Mail,
  Archive,
  CheckCircle2,
  Copy,
  Send,
  RotateCcw,
  Award,
  Loader2,
  Printer,
  Share2,
} from 'lucide-react';
import { JobPostingRequirement, CandidateApplication } from '@/lib/types';

interface Step5Props {
  organizationId: string;
  activeJob: JobPostingRequirement;
  candidates: CandidateApplication[];
  onCandidateUpdated: (cand: CandidateApplication) => void;
  onJobUpdated: (job: JobPostingRequirement) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

type Step5SubTab = 'client_report' | 'appointments' | 'replies' | 'archive';

export default function Step5ClientAndActions({
  organizationId,
  activeJob,
  candidates,
  onCandidateUpdated,
  onJobUpdated,
  onNotify,
}: Step5Props) {
  const [subTab, setSubTab] = useState<Step5SubTab>('client_report');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Local editable drafts for RDV & replies keyed by candidate ID
  const [slotDrafts, setSlotDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, number>>({});
  const [replySubjects, setReplySubjects] = useState<Record<string, string>>({});
  const [replyBodies, setReplyBodies] = useState<Record<string, string>>({});

  const activeCandidates = useMemo(
    () => candidates.filter((c) => !c.workflowMeta?.isArchived && c.stage !== 'archived'),
    [candidates]
  );

  const archivedCandidates = useMemo(
    () => candidates.filter((c) => Boolean(c.workflowMeta?.isArchived) || c.stage === 'archived'),
    [candidates]
  );

  const qualifiedCandidates = useMemo(
    () =>
      activeCandidates.filter(
        (c) =>
          ['finalist', 'proposed_client', 'scheduled'].includes(c.stage) ||
          Boolean(c.videoInterviewResult)
      ),
    [activeCandidates]
  );

  const patchCandidate = async (candidateId: string, body: Record<string, unknown>, toast?: string) => {
    setBusyId(candidateId);
    try {
      const res = await fetch('/api/recruitment/candidates', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidateId, organizationId, ...body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur mise à jour.');
      onCandidateUpdated(data.candidate);
      if (toast) onNotify('success', toast);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setBusyId(null);
    }
  };

  const getDefaultReply = (cand: CandidateApplication) => {
    const slot = slotDrafts[cand.id] || cand.finalInterviewSlot || '';
    if (cand.stage === 'rejected_cv' || cand.stage === 'rejected_tests') {
      return {
        subject: `Suivi de votre candidature — ${activeJob.title}`,
        body:
          cand.workflowMeta?.candidateReplyMessage ||
          cand.politeRejectionDraft ||
          `Bonjour ${cand.candidateRealName},\n\nNous vous remercions pour l'intérêt porté au poste « ${activeJob.title} ».\n\nMalgré la qualité de votre parcours, nous avons retenu des profils dont l'expérience correspond plus étroitement aux critères prioritaires définis pour ce besoin. Avec votre accord, nous conservons votre CV dans notre vivier pour de futures opportunités.\n\nBien cordialement,\nL'équipe Recrutement`,
      };
    }
    if (['finalist', 'proposed_client', 'scheduled'].includes(cand.stage)) {
      return {
        subject: `Invitation entretien client — ${activeJob.title}`,
        body:
          cand.workflowMeta?.candidateReplyMessage ||
          `Bonjour ${cand.candidateRealName},\n\nBonne nouvelle ! Votre profil a été retenu suite à nos échanges pour le poste « ${activeJob.title} ».\n\nNous souhaitons organiser un entretien final avec notre client${
            slot ? ` le ${slot.replace('T', ' à ')}` : ' très prochainement'
          }. Merci de nous confirmer votre disponibilité.\n\nBien cordialement,\nL'équipe Recrutement`,
      };
    }
    const url = cand.interviewInviteToken
      ? `${typeof window !== 'undefined' ? window.location.origin : ''}/entretien/${cand.interviewInviteToken}`
      : '';
    return {
      subject: `Invitation entretien à distance — ${activeJob.title}`,
      body:
        cand.workflowMeta?.candidateReplyMessage ||
        `Bonjour ${cand.candidateRealName},\n\nVotre candidature pour le poste « ${activeJob.title} » a retenu notre attention lors du 1er tri.\n\nNous vous invitons à réaliser un court entretien structuré en ligne (5 à 10 minutes) via ce lien :\n${url}\n\nBien cordialement,\nL'équipe Recrutement`,
    };
  };

  const handleDownloadClientReport = () => {
    const selectedForClient = qualifiedCandidates.filter((c) => c.workflowMeta?.proposedToClient);
    const list = selectedForClient.length > 0 ? selectedForClient : qualifiedCandidates;

    const rowsHtml = list
      .map((c) => {
        const cvScore = c.cvMatchResult.overallScore;
        const aiScore = c.videoInterviewResult?.jobRelevanceScore ?? '-';
        const langScore = c.videoInterviewResult?.linguisticFluencyScore ?? '-';
        const humanScore = c.videoInterviewResult?.humanRecruiterScore ?? '-';
        const summary = c.videoInterviewResult?.aiDecisionAidSummary || 'Présélectionné sur critères objectifs du poste.';
        const highlights = (c.videoInterviewResult?.timestampedHighlights || [])
          .map((h) => `<li><strong>[${h.timestamp}] ${h.topic}</strong> : ${h.quote}</li>`)
          .join('');
        return `
          <div style="border:1px solid #cbd5e1;border-radius:12px;padding:18px;margin-bottom:16px;page-break-inside:avoid;">
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px;">
              <div>
                <h2 style="margin:0;font-size:18px;color:#0f172a;">${c.candidateRealName}</h2>
                <div style="font-size:12px;color:#64748b;">Réf. ${c.anonymizedCode} · ${c.email}${c.finalInterviewSlot ? ` · RDV prévu : ${c.finalInterviewSlot.replace('T', ' à ')}` : ''}</div>
              </div>
              <div style="text-align:right;font-weight:bold;color:#1d4ed8;font-size:14px;">
                CV : ${cvScore}/100 · Entretien IA : ${aiScore}/100
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px;font-size:12px;">
              <div style="background:#f8fafc;padding:8px;border-radius:8px;"><strong>1er Tri CV</strong><br/>${cvScore}/100</div>
              <div style="background:#f8fafc;padding:8px;border-radius:8px;"><strong>Pertinence IA</strong><br/>${aiScore}/100</div>
              <div style="background:#f8fafc;padding:8px;border-radius:8px;"><strong>Maîtrise Langues</strong><br/>${langScore}/100</div>
              <div style="background:#f8fafc;padding:8px;border-radius:8px;"><strong>Note Recruteur</strong><br/>${humanScore}/100</div>
            </div>
            <p style="font-size:13px;color:#334155;margin:8px 0;"><strong>Synthèse :</strong> ${summary}</p>
            ${c.videoInterviewResult?.humanRecruiterNotes ? `<p style="font-size:13px;color:#0f172a;margin:6px 0;"><strong>Observation consultant :</strong> ${c.videoInterviewResult.humanRecruiterNotes}</p>` : ''}
            ${highlights ? `<ul style="font-size:12px;color:#475569;margin:8px 0 0 18px;">${highlights}</ul>` : ''}
          </div>`;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><title>Dossier Client — ${activeJob.title}</title></head>
<body style="font-family:Inter,system-ui,sans-serif;max-width:920px;margin:32px auto;padding:0 20px;color:#0f172a;">
  <div style="border-bottom:3px solid #1d4ed8;padding-bottom:16px;margin-bottom:24px;">
    <div style="font-size:11px;font-weight:bold;color:#1d4ed8;text-transform:uppercase;">MiraStudio · Dossier de Présentation Client</div>
    <h1 style="margin:6px 0 4px;font-size:24px;">${activeJob.title}</h1>
    <div style="font-size:13px;color:#475569;">${activeJob.department} · ${activeJob.location} · ${activeJob.contractType} · Édité le ${new Date().toLocaleDateString('fr-FR')}</div>
    ${activeJob.clientContext ? `<p style="font-size:13px;margin-top:10px;background:#eff6ff;padding:10px 14px;border-radius:8px;"><strong>Contexte retenu :</strong> ${activeJob.clientContext}</p>` : ''}
  </div>
  <h3 style="font-size:15px;margin-bottom:12px;">Shortlist des profils qualifiés (${list.length})</h3>
  ${rowsHtml || '<p>Aucun candidat qualifié sélectionné pour le moment.</p>'}
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rapport-client-${activeJob.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.html`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', 'Rapport Client téléchargé (ouvrable et imprimable en PDF depuis le navigateur).');
  };

  const handleBulkArchiveRejected = async () => {
    const targets = activeCandidates.filter(
      (c) => c.stage === 'rejected_cv' || c.stage === 'rejected_tests'
    );
    if (targets.length === 0) {
      onNotify('error', 'Aucun profil non retenu à archiver.');
      return;
    }
    for (const cand of targets) {
      await patchCandidate(cand.id, {
        workflowMeta: { isArchived: true, archivedReason: 'Clôture / Profil non retenu' },
      });
    }
    onNotify('success', `${targets.length} profil(s) non retenu(s) archivé(s) dans le vivier.`);
  };

  const handleToggleArchiveJob = async () => {
    const res = await fetch('/api/recruitment/jobs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobId: activeJob.id,
        organizationId,
        isArchived: !activeJob.isArchived,
      }),
    });
    const data = await res.json();
    if (res.ok && data.job) {
      onJobUpdated(data.job);
      onNotify('success', data.job.isArchived ? 'Campagne archivée.' : 'Campagne réouverte.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-lowest p-3 rounded-xl border border-light-outline-variant">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'client_report', label: `Proposition Client & Rapport (${qualifiedCandidates.length})`, icon: FileSpreadsheet },
            { id: 'appointments', label: 'Gestion des RDV', icon: Calendar },
            { id: 'replies', label: `Réponses Candidats (${activeCandidates.length})`, icon: Mail },
            { id: 'archive', label: `Archivage (${archivedCandidates.length})`, icon: Archive },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as Step5SubTab)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                  active
                    ? 'bg-light-primary text-white shadow-xs'
                    : 'bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleDownloadClientReport}
          className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Télécharger Rapport Client</span>
        </button>
      </div>

      {/* TAB 1: CLIENT PROPOSAL & DATA REPORT */}
      {subTab === 'client_report' && (
        <div className="space-y-4">
          {qualifiedCandidates.length === 0 ? (
            <div className="p-8 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant text-center text-xs text-light-on-surface-variant">
              Aucun profil qualifié pour l&apos;instant. Qualifiez des candidats à l&apos;Étape 4 (Entretien IA).
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {qualifiedCandidates.map((cand) => {
                const proposed = Boolean(cand.workflowMeta?.proposedToClient);
                return (
                  <div
                    key={cand.id}
                    className={`p-5 rounded-xl bg-light-surface-container-lowest border transition-all space-y-4 ${
                      proposed ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-light-outline-variant'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-light-on-surface">
                            {cand.candidateRealName}
                          </h3>
                          {proposed && (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Proposé au client
                            </span>
                          )}
                          {cand.finalInterviewSlot && (
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                              RDV : {cand.finalInterviewSlot.replace('T', ' à ')}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-light-on-surface-variant mt-0.5">
                          {cand.email} · Réf. {cand.anonymizedCode}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === cand.id}
                          onClick={() =>
                            patchCandidate(
                              cand.id,
                              {
                                stage: !proposed ? 'proposed_client' : 'finalist',
                                workflowMeta: { proposedToClient: !proposed },
                              },
                              !proposed
                                ? `${cand.candidateRealName} marqué(e) comme proposé(e) au client.`
                                : 'Retiré de la proposition client.'
                            )
                          }
                          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                            proposed
                              ? 'bg-emerald-600 text-white'
                              : 'bg-light-secondary-container text-light-primary hover:bg-light-primary hover:text-white'
                          }`}
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>{proposed ? 'Proposé au client ✓' : 'Sélectionner pour le Client'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Comparative Metrics Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                        <div className="text-[11px] text-light-on-surface-variant">1er Tri CV</div>
                        <div className="text-lg font-extrabold font-mono text-light-on-surface">
                          {cand.cvMatchResult.overallScore}/100
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                        <div className="text-[11px] text-light-on-surface-variant">Entretien IA (Métier)</div>
                        <div className="text-lg font-extrabold font-mono text-light-primary">
                          {cand.videoInterviewResult?.jobRelevanceScore ?? '-'}/100
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                        <div className="text-[11px] text-light-on-surface-variant">Langues &amp; Clarté</div>
                        <div className="text-lg font-extrabold font-mono text-blue-700">
                          {cand.videoInterviewResult?.linguisticFluencyScore ?? '-'}/100
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                        <div className="text-[11px] text-light-on-surface-variant">Note Recruteur</div>
                        <div className="text-lg font-extrabold font-mono text-emerald-700">
                          {cand.videoInterviewResult?.humanRecruiterScore ?? '-'}/100
                        </div>
                      </div>
                    </div>

                    {cand.videoInterviewResult?.aiDecisionAidSummary && (
                      <p className="text-xs text-light-on-surface-variant bg-light-surface-container-low/70 p-3 rounded-lg border border-light-outline-variant leading-relaxed">
                        <strong className="text-light-on-surface">Synthèse dossier :</strong>{' '}
                        {cand.videoInterviewResult.aiDecisionAidSummary}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: APPOINTMENTS (RDV) */}
      {subTab === 'appointments' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {qualifiedCandidates.map((cand) => {
            const currentSlot = slotDrafts[cand.id] ?? cand.finalInterviewSlot ?? '';
            const currentScore =
              scoreDrafts[cand.id] ?? cand.videoInterviewResult?.humanRecruiterScore ?? 85;
            const currentNotes =
              noteDrafts[cand.id] ?? cand.videoInterviewResult?.humanRecruiterNotes ?? '';

            return (
              <div
                key={cand.id}
                className="p-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-light-on-surface">{cand.candidateRealName}</div>
                    <div className="text-xs text-light-on-surface-variant">{cand.email}</div>
                  </div>
                  {cand.finalInterviewSlot && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center gap-1">
                      <Award className="w-3.5 h-3.5" />
                      <span>RDV Confirmé</span>
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-light-on-surface block">
                    Date et heure du RDV Client
                  </label>
                  <input
                    type="datetime-local"
                    value={currentSlot}
                    onChange={(e) => setSlotDrafts((p) => ({ ...p, [cand.id]: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-light-on-surface block">
                    Note humaine recruteur ({currentScore}/100)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={currentScore}
                    onChange={(e) =>
                      setScoreDrafts((p) => ({ ...p, [cand.id]: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>

                <textarea
                  rows={2}
                  value={currentNotes}
                  onChange={(e) => setNoteDrafts((p) => ({ ...p, [cand.id]: e.target.value }))}
                  placeholder="Compte-rendu ou précision pour le client (dispo, prétentions...)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!currentSlot || busyId === cand.id}
                    onClick={() =>
                      patchCandidate(
                        cand.id,
                        {
                          finalInterviewSlot: currentSlot,
                          stage: 'scheduled',
                          humanRecruiterScore: currentScore,
                          humanRecruiterNotes: currentNotes,
                          workflowMeta: {
                            proposedToClient: true,
                            candidateReplyType: 'invite_client_rdv',
                          },
                        },
                        `RDV confirmé pour ${cand.candidateRealName}.`
                      )
                    }
                    className="flex-1 py-2 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {busyId === cand.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calendar className="w-3.5 h-3.5" />}
                    <span>Confirmer le RDV</span>
                  </button>
                  {cand.finalInterviewSlot && (
                    <button
                      type="button"
                      onClick={() =>
                        patchCandidate(
                          cand.id,
                          { clearInterviewSlot: true, stage: 'proposed_client' },
                          'RDV annulé.'
                        )
                      }
                      className="py-2 px-3 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg cursor-pointer"
                    >
                      Annuler
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: CANDIDATE REPLIES */}
      {subTab === 'replies' && (
        <div className="space-y-4">
          {activeCandidates.map((cand) => {
            const defaults = getDefaultReply(cand);
            const subject = replySubjects[cand.id] ?? cand.workflowMeta?.candidateReplySubject ?? defaults.subject;
            const message = replyBodies[cand.id] ?? defaults.body;
            const status = cand.workflowMeta?.candidateReplyStatus || 'pending';

            return (
              <div
                key={cand.id}
                className="p-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-light-on-surface">
                        {cand.candidateRealName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          status === 'sent'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {status === 'sent' ? 'Réponse envoyée ✓' : 'À envoyer'}
                      </span>
                    </div>
                    <div className="text-xs text-light-on-surface-variant">{cand.email}</div>
                  </div>
                </div>

                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setReplySubjects((p) => ({ ...p, [cand.id]: e.target.value }))}
                  className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-light-outline-variant bg-light-surface"
                />

                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setReplyBodies((p) => ({ ...p, [cand.id]: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface leading-relaxed"
                />

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(`${subject}\n\n${message}`);
                      onNotify('success', `Message copié pour ${cand.candidateRealName}.`);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold border border-light-outline-variant rounded-lg hover:bg-light-surface-container flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      window.location.href = `mailto:${cand.email}?subject=${encodeURIComponent(
                        subject
                      )}&body=${encodeURIComponent(message)}`;
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Ouvrir dans Email</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchCandidate(
                        cand.id,
                        {
                          workflowMeta: {
                            candidateReplyStatus: status === 'sent' ? 'pending' : 'sent',
                            candidateReplySubject: subject,
                            candidateReplyMessage: message,
                            candidateReplyUpdatedAt: new Date().toISOString(),
                          },
                        },
                        status === 'sent'
                          ? 'Statut repassé à À envoyer.'
                          : `Réponse marquée comme envoyée à ${cand.candidateRealName}.`
                      )
                    }
                    className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{status === 'sent' ? 'Envoyé ✓' : 'Marquer Envoyé'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: ARCHIVING */}
      {subTab === 'archive' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-light-on-surface">
              Gérez l&apos;archivage des profils clos et de cette campagne de recrutement.
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleBulkArchiveRejected}
                className="px-3.5 py-2 text-xs font-semibold bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-light-primary" />
                <span>Archiver les profils non retenus</span>
              </button>
              <button
                type="button"
                onClick={handleToggleArchiveJob}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer ${
                  activeJob.isArchived
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-white hover:bg-slate-900'
                }`}
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{activeJob.isArchived ? 'Réactiver cette fiche de poste' : 'Clôturer & Archiver ce poste'}</span>
              </button>
            </div>
          </div>

          {archivedCandidates.length === 0 ? (
            <div className="p-8 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant text-center text-xs text-light-on-surface-variant">
              Aucun candidat archivé sur cette campagne.
            </div>
          ) : (
            <div className="space-y-2.5">
              {archivedCandidates.map((cand) => (
                <div
                  key={cand.id}
                  className="p-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-light-on-surface">{cand.candidateRealName}</div>
                    <div className="text-xs text-light-on-surface-variant">
                      {cand.email} · {cand.workflowMeta?.archivedReason || 'Archivé en vivier'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      patchCandidate(
                        cand.id,
                        { workflowMeta: { isArchived: false } },
                        `${cand.candidateRealName} restauré(e) dans le pipeline.`
                      )
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-light-primary bg-light-secondary-container/60 hover:bg-light-secondary-container rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurer</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
