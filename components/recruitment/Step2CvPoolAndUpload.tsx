'use client';

import React, { useState, useRef, useMemo } from 'react';
import {
  Upload,
  Database,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Search,
  UserPlus,
  Sparkles,
  FileText,
} from 'lucide-react';
import { JobPostingRequirement, CandidateApplication } from '@/lib/types';

interface Step2Props {
  organizationId: string;
  activeJob: JobPostingRequirement;
  allCandidates: CandidateApplication[];
  jobCandidates: CandidateApplication[];
  onCandidateAdded: (cand: CandidateApplication) => void;
  onProceedToStep3: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

export default function Step2CvPoolAndUpload({
  organizationId,
  activeJob,
  allCandidates,
  jobCandidates,
  onCandidateAdded,
  onProceedToStep3,
  onNotify,
}: Step2Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Upload & AI extraction state
  const [isParsing, setIsParsing] = useState(false);
  const [batchStatus, setBatchStatus] = useState<string | null>(null);
  const [showManualForm, setShowManualForm] = useState(false);
  const [cvName, setCvName] = useState('');
  const [cvEmail, setCvEmail] = useState('');
  const [cvPhone, setCvPhone] = useState('');
  const [cvLinkedin, setCvLinkedin] = useState('');
  const [cvText, setCvText] = useState('');
  const [cvFileName, setCvFileName] = useState('');
  const [cvFileMimeType, setCvFileMimeType] = useState('');
  const [cvFileBase64, setCvFileBase64] = useState('');
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);

  // Base CV Pool Selection State
  const [poolSearch, setPoolSearch] = useState('');
  const [selectedPoolIds, setSelectedPoolIds] = useState<string[]>([]);
  const [isAssigningPool, setIsAssigningPool] = useState(false);

  // Unique Base CV profiles across organization
  const baseCvProfiles = useMemo(() => {
    const seen = new Map<string, CandidateApplication>();
    for (const c of allCandidates) {
      const key = (c.email || c.candidateRealName).toLowerCase();
      if (!seen.has(key)) seen.set(key, c);
    }
    return Array.from(seen.values());
  }, [allCandidates]);

  const alreadyOnJobEmails = useMemo(
    () => new Set(jobCandidates.map((c) => (c.email || c.candidateRealName).toLowerCase())),
    [jobCandidates]
  );

  const filteredPool = useMemo(() => {
    const q = poolSearch.trim().toLowerCase();
    return baseCvProfiles.filter(
      (c) =>
        !q ||
        c.candidateRealName.toLowerCase().includes(q) ||
        c.rawCvText.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [baseCvProfiles, poolSearch]);

  const readFileBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx !== -1 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error(`Impossible de lire ${file.name}`));
      reader.readAsDataURL(file);
    });

  const handleCvFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setIsParsing(true);
    setBatchStatus(null);

    try {
      if (files.length === 1) {
        const file = files[0];
        const base64Data = await readFileBase64(file);
        const mimeType = file.type || 'application/pdf';
        setCvFileName(file.name);
        setCvFileMimeType(mimeType);
        setCvFileBase64(base64Data);

        const parseRes = await fetch('/api/recruitment/parse-cv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ base64Data, mimeType, fileName: file.name }),
        });
        const parseData = await parseRes.json();
        if (!parseRes.ok) throw new Error(parseData.error || 'Erreur lecture CV.');

        // Auto-submit directly if we got enough data, or open manual preview
        const candidateName = parseData.parsed.candidateRealName || file.name.replace(/\.[^.]+$/, '');
        const email =
          parseData.parsed.email ||
          `${candidateName.toLowerCase().replace(/[^a-z0-9]/g, '.')}@candidat.ma`;

        if (parseData.parsed.rawCvText && parseData.parsed.rawCvText.length > 30) {
          const screenRes = await fetch('/api/recruitment/candidates', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              organizationId,
              jobPostingId: activeJob.id,
              candidateRealName: candidateName,
              email,
              phone: parseData.parsed.phone || '',
              linkedinUrl: parseData.parsed.linkedinUrl || '',
              rawCvText: parseData.parsed.rawCvText,
              cndpConsentAccepted: true,
              cvFileName: file.name,
              cvFileMimeType: mimeType,
              cvFileBase64: base64Data,
            }),
          });
          const screenData = await screenRes.json();
          if (!screenRes.ok) throw new Error(screenData.error || 'Erreur évaluation CV.');
          onCandidateAdded(screenData.candidate);
          onNotify('success', `CV « ${file.name} » analysé et ajouté au 1er tri (${screenData.candidate.cvMatchResult.overallScore}/100).`);
        } else {
          setCvName(candidateName);
          setCvEmail(email);
          setCvPhone(parseData.parsed.phone || '');
          setCvLinkedin(parseData.parsed.linkedinUrl || '');
          setCvText(parseData.parsed.rawCvText || '');
          setShowManualForm(true);
        }
      } else {
        let added = 0;
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          setBatchStatus(`Analyse & tri ${i + 1}/${files.length} : ${file.name}`);
          const base64Data = await readFileBase64(file);
          const mimeType = file.type || 'application/pdf';
          const parseRes = await fetch('/api/recruitment/parse-cv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ base64Data, mimeType, fileName: file.name }),
          });
          const parseData = await parseRes.json();
          if (!parseRes.ok || !parseData.parsed?.rawCvText) continue;

          const cName = parseData.parsed.candidateRealName || file.name.replace(/\.[^.]+$/, '');
          const cEmail =
            parseData.parsed.email || `${cName.toLowerCase().replace(/[^a-z0-9]/g, '.')}@candidat.ma`;

          const screenRes = await fetch('/api/recruitment/candidates', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              organizationId,
              jobPostingId: activeJob.id,
              candidateRealName: cName,
              email: cEmail,
              phone: parseData.parsed.phone || '',
              linkedinUrl: parseData.parsed.linkedinUrl || '',
              rawCvText: parseData.parsed.rawCvText,
              cndpConsentAccepted: true,
              cvFileName: file.name,
              cvFileMimeType: mimeType,
              cvFileBase64: base64Data,
            }),
          });
          const screenData = await screenRes.json();
          if (screenRes.ok && screenData.candidate) {
            added += 1;
            onCandidateAdded(screenData.candidate);
          }
        }
        onNotify('success', `${added} CV importé(s) et pré-trié(s) sur les objectifs du poste.`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur import CV.');
    } finally {
      setIsParsing(false);
      setBatchStatus(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingManual(true);
    try {
      const res = await fetch('/api/recruitment/candidates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          jobPostingId: activeJob.id,
          candidateRealName: cvName,
          email: cvEmail,
          phone: cvPhone,
          linkedinUrl: cvLinkedin,
          rawCvText: cvText,
          cndpConsentAccepted: true,
          cvFileName: cvFileName || undefined,
          cvFileMimeType: cvFileMimeType || undefined,
          cvFileBase64: cvFileBase64 || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur ajout CV.');
      onCandidateAdded(data.candidate);
      setCvName('');
      setCvEmail('');
      setCvPhone('');
      setCvLinkedin('');
      setCvText('');
      setShowManualForm(false);
      onNotify('success', `Profil ajouté et évalué (${data.candidate.cvMatchResult.overallScore}/100).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur ajout.');
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const handleAssignFromPool = async () => {
    if (selectedPoolIds.length === 0) return;
    setIsAssigningPool(true);
    let count = 0;
    try {
      for (const sourceId of selectedPoolIds) {
        const res = await fetch('/api/recruitment/candidates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationId,
            jobPostingId: activeJob.id,
            sourceCandidateId: sourceId,
          }),
        });
        const data = await res.json();
        if (res.ok && data.candidate) {
          count += 1;
          onCandidateAdded(data.candidate);
        }
      }
      setSelectedPoolIds([]);
      onNotify('success', `${count} profil(s) de la Base CV évalué(s) sur « ${activeJob.title} ».`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur évaluation vivier.');
    } finally {
      setIsAssigningPool(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Upload New CVs */}
        <div className="lg:col-span-6 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-light-on-surface flex items-center gap-2">
                <Upload className="w-4 h-4 text-light-primary" />
                <span>Télécharger de nouveaux CV</span>
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                1 fichier ou un lot complet : extraction IA et matching automatique.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowManualForm(!showManualForm)}
              className="text-xs font-semibold text-light-primary hover:underline cursor-pointer flex items-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{showManualForm ? 'Masquer saisie' : 'Saisie rapide'}</span>
            </button>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleCvFilesSelected(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="p-8 rounded-xl border-2 border-dashed border-light-outline-variant hover:border-light-primary bg-light-surface-container-low/60 hover:bg-light-secondary-container/20 transition-all cursor-pointer text-center space-y-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg"
              onChange={(e) => handleCvFilesSelected(e.target.files)}
              className="hidden"
            />
            {isParsing ? (
              <div className="flex flex-col items-center gap-2 text-light-primary py-2">
                <Loader2 className="w-7 h-7 animate-spin" />
                <span className="text-xs font-bold">{batchStatus || 'Analyse IA du CV en cours...'}</span>
              </div>
            ) : (
              <>
                <div className="w-11 h-11 rounded-full bg-light-secondary-container text-light-primary flex items-center justify-center mx-auto">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="text-sm font-bold text-light-on-surface">
                  Glissez-déposez vos CV ici ou cliquez pour choisir
                </div>
                <div className="text-xs text-light-on-surface-variant">
                  PDF, DOCX, TXT, Images — import unitaire ou par lot
                </div>
              </>
            )}
          </div>

          {showManualForm && (
            <form onSubmit={handleManualSubmit} className="space-y-3 pt-2 border-t border-light-outline-variant">
              <div className="flex justify-between items-center text-[11px]">
                <span className="font-semibold text-light-on-surface-variant">Saisie manuelle ou démo :</span>
                <button
                  type="button"
                  onClick={() => {
                    setCvName('Salma El Fassi');
                    setCvEmail('salma.elfassi@exemple.ma');
                    setCvPhone('+212 6 61 23 45 67');
                    setCvText(
                      `Master Management / École d'Ingénieur. 6 ans d'expérience confirmée sur des enjeux similaires au poste ${activeJob.title}. Anglais courant (C1), français natif. Réalisations chiffrées (+35% de performance commerciale, gestion grands comptes).`
                    );
                  }}
                  className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  + Remplir profil exemple
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={cvName}
                  onChange={(e) => setCvName(e.target.value)}
                  placeholder="Nom complet *"
                  className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                />
                <input
                  type="email"
                  required
                  value={cvEmail}
                  onChange={(e) => setCvEmail(e.target.value)}
                  placeholder="Email *"
                  className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                />
              </div>
              <textarea
                rows={4}
                required
                value={cvText}
                onChange={(e) => setCvText(e.target.value)}
                placeholder="Collez le contenu du CV *"
                className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmittingManual}
                  className="px-4 py-2 text-xs font-semibold text-white bg-light-primary rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmittingManual ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Ajouter &amp; Pré-trier</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right: Existing Base CV Pool */}
        <div className="lg:col-span-6 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-light-on-surface flex items-center gap-2">
                  <Database className="w-4 h-4 text-light-primary" />
                  <span>Base CV existante ({baseCvProfiles.length} profils)</span>
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Réutilisez vos profils déjà en vivier pour ce poste en 1 clic.
                </p>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-2.5" />
              <input
                type="text"
                value={poolSearch}
                onChange={(e) => setPoolSearch(e.target.value)}
                placeholder="Rechercher par nom, compétence ou mot-clé..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
              />
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {filteredPool.length === 0 && (
                <div className="p-4 text-center text-xs text-light-on-surface-variant">
                  Aucun profil trouvé dans la Base CV.
                </div>
              )}
              {filteredPool.map((cand) => {
                const emailKey = (cand.email || cand.candidateRealName).toLowerCase();
                const isAlreadyOnJob = alreadyOnJobEmails.has(emailKey);
                const checked = selectedPoolIds.includes(cand.id);

                return (
                  <label
                    key={cand.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-lg border text-xs transition-all ${
                      isAlreadyOnJob
                        ? 'bg-emerald-50/50 border-emerald-200 opacity-85'
                        : checked
                        ? 'bg-light-secondary-container/40 border-light-primary cursor-pointer'
                        : 'bg-light-surface-container-low/50 border-light-outline-variant hover:border-light-primary/50 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        disabled={isAlreadyOnJob}
                        checked={checked || isAlreadyOnJob}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedPoolIds((prev) => [...prev, cand.id]);
                          } else {
                            setSelectedPoolIds((prev) => prev.filter((id) => id !== cand.id));
                          }
                        }}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-light-on-surface truncate flex items-center gap-1.5">
                          <span>{cand.candidateRealName}</span>
                          {cand.cvFileName && <FileText className="w-3 h-3 text-light-primary shrink-0" />}
                        </div>
                        <div className="text-[11px] text-light-on-surface-variant truncate">
                          {cand.email}
                        </div>
                      </div>
                    </div>

                    {isAlreadyOnJob ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                        Déjà sur ce poste
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-light-on-surface-variant shrink-0">
                        Vivier
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-light-outline-variant flex items-center justify-between gap-3">
            <span className="text-xs text-light-on-surface-variant">
              {selectedPoolIds.length} profil(s) sélectionné(s)
            </span>
            <button
              type="button"
              disabled={selectedPoolIds.length === 0 || isAssigningPool}
              onClick={handleAssignFromPool}
              className="px-4 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container disabled:opacity-40 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              {isAssigningPool ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>Évaluer la sélection sur ce poste</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Step Progression Bar */}
      <div className="p-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-light-on-surface">
          <strong>{jobCandidates.length} candidature(s)</strong> rattachée(s) au poste « {activeJob.title} »
        </div>
        <button
          type="button"
          onClick={onProceedToStep3}
          className="px-5 py-2.5 text-xs font-bold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer shadow-xs"
        >
          <span>Lancer le 1er Tri ({jobCandidates.length} profils)</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
