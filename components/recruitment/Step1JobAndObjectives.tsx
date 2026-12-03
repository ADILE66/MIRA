'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  Plus,
  CheckCircle2,
  Trash2,
  Download,
  Scale,
  ArrowRight,
  Loader2,
  Archive,
  Save,
  Sparkles,
  FileText,
  SlidersHorizontal,
} from 'lucide-react';
import { JobPostingRequirement, JobCriterion, ScenarioDefinition } from '@/lib/types';

interface Step1Props {
  organizationId: string;
  jobs: JobPostingRequirement[];
  activeJob: JobPostingRequirement | null;
  scenarios: ScenarioDefinition[];
  onSelectJob: (jobId: string) => void;
  onJobCreated: (job: JobPostingRequirement) => void;
  onJobUpdated: (job: JobPostingRequirement) => void;
  onProceedToStep2: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

export default function Step1JobAndObjectives({
  organizationId,
  jobs,
  activeJob,
  scenarios,
  onSelectJob,
  onJobCreated,
  onJobUpdated,
  onProceedToStep2,
  onNotify,
}: Step1Props) {
  const [showNewForm, setShowNewForm] = useState(false);

  // New Job Form State
  const [newTitle, setNewTitle] = useState('');
  const [newDept, setNewDept] = useState('Direction Commerciale');
  const [newLocation, setNewLocation] = useState('Casablanca / Hybride');
  const [newContract, setNewContract] = useState<'CDI (Loi 65-99)' | 'CDD' | 'ANAPEC / Stage'>('CDI (Loi 65-99)');
  const [newContext, setNewContext] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [jobFileName, setJobFileName] = useState('');
  const [jobFileMimeType, setJobFileMimeType] = useState('');
  const [jobFileBase64, setJobFileBase64] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [batchText, setBatchText] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Active Job Editable Context & Objectives State
  const [editContext, setEditContext] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [mustHaves, setMustHaves] = useState<JobCriterion[]>([]);
  const [niceToHaves, setNiceToHaves] = useState<JobCriterion[]>([]);
  const [enableOptionalTests, setEnableOptionalTests] = useState(false);
  const [linkedScenarioId, setLinkedScenarioId] = useState('');
  const [newCriterionLabel, setNewCriterionLabel] = useState('');
  const [newCriterionMustHave, setNewCriterionMustHave] = useState(true);
  const [newCriterionWeight, setNewCriterionWeight] = useState(8);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (jobs.length === 0) {
      setShowNewForm(true);
    }
  }, [jobs.length]);

  useEffect(() => {
    if (!activeJob) return;
    setEditContext(activeJob.clientContext || '');
    setEditDesc(activeJob.rawDescription || '');
    setMustHaves(activeJob.mustHaveCriteria || []);
    setNiceToHaves(activeJob.niceToHaveCriteria || []);
    setEnableOptionalTests(Boolean(activeJob.enableOptionalTests));
    setLinkedScenarioId(activeJob.linkedScenarioId || '');
  }, [activeJob]);

  const readFileBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx !== -1 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error(`Lecture impossible : ${file.name}`));
      reader.readAsDataURL(file);
    });

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setIsParsingFile(true);
    setBatchText(null);

    try {
      if (files.length === 1) {
        const file = files[0];
        const base64Data = await readFileBase64(file);
        const mimeType = file.type || 'application/pdf';
        setJobFileName(file.name);
        setJobFileMimeType(mimeType);
        setJobFileBase64(base64Data);

        const res = await fetch('/api/recruitment/parse-job', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ base64Data, mimeType, fileName: file.name }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur extraction fiche de poste.');

        if (data.parsed.title) setNewTitle(data.parsed.title);
        if (data.parsed.department) setNewDept(data.parsed.department);
        if (data.parsed.location) setNewLocation(data.parsed.location);
        if (data.parsed.contractType) setNewContract(data.parsed.contractType);
        if (data.parsed.rawDescription) setNewDesc(data.parsed.rawDescription);
        setShowNewForm(true);
        onNotify('success', `Fiche « ${file.name} » extraite par l'IA. Ajoutez le contexte si besoin puis créez le poste.`);
      } else {
        let count = 0;
        let lastCreated: JobPostingRequirement | null = null;
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          setBatchText(`Analyse IA ${i + 1}/${files.length} : ${file.name}`);
          const base64Data = await readFileBase64(file);
          const mimeType = file.type || 'application/pdf';
          const parseRes = await fetch('/api/recruitment/parse-job', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ base64Data, mimeType, fileName: file.name }),
          });
          const parseData = await parseRes.json();
          if (!parseRes.ok || !parseData.parsed) continue;

          const createRes = await fetch('/api/recruitment/jobs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              organizationId,
              title: parseData.parsed.title || file.name.replace(/\.[^.]+$/, ''),
              department: parseData.parsed.department || 'Direction Métier',
              location: parseData.parsed.location || 'Casablanca / Hybride',
              contractType: parseData.parsed.contractType || 'CDI (Loi 65-99)',
              rawDescription: parseData.parsed.rawDescription,
              jobFileName: file.name,
              jobFileMimeType: mimeType,
              jobFileBase64: base64Data,
            }),
          });
          const createData = await createRes.json();
          if (createRes.ok && createData.job) {
            count += 1;
            lastCreated = createData.job;
            onJobCreated(createData.job);
          }
        }
        if (lastCreated) onSelectJob(lastCreated.id);
        setShowNewForm(false);
        onNotify('success', `${count} fiche(s) de poste importée(s) et structurée(s). Validez les objectifs ci-dessous.`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur import fiche.');
    } finally {
      setIsParsingFile(false);
      setBatchText(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const res = await fetch('/api/recruitment/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          title: newTitle,
          department: newDept,
          location: newLocation,
          contractType: newContract,
          clientContext: newContext,
          rawDescription: newDesc,
          jobFileName: jobFileName || undefined,
          jobFileMimeType: jobFileMimeType || undefined,
          jobFileBase64: jobFileBase64 || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur création poste.');
      onJobCreated(data.job);
      onSelectJob(data.job.id);
      setShowNewForm(false);
      setNewTitle('');
      setNewContext('');
      setNewDesc('');
      setJobFileName('');
      setJobFileMimeType('');
      setJobFileBase64('');
      onNotify('success', `Poste « ${data.job.title} » créé. Relisez et validez ses objectifs.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur création.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveObjectives = async (validateAndProceed: boolean) => {
    if (!activeJob) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/recruitment/jobs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: activeJob.id,
          organizationId,
          clientContext: editContext,
          rawDescription: editDesc,
          mustHaveCriteria: mustHaves,
          niceToHaveCriteria: niceToHaves,
          objectivesValidated: validateAndProceed ? true : activeJob.objectivesValidated,
          enableOptionalTests,
          linkedScenarioId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur sauvegarde.');
      onJobUpdated(data.job);
      if (validateAndProceed) {
        onNotify('success', `Objectifs validés pour « ${data.job.title} ». Passage à la Base CV.`);
        onProceedToStep2();
      } else {
        onNotify('success', 'Contexte et objectifs enregistrés.');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur sauvegarde.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCriterion = () => {
    const label = newCriterionLabel.trim();
    if (!label) return;
    const crit: JobCriterion = {
      id: `crit-${Date.now()}`,
      label,
      category: 'skill',
      isMustHave: newCriterionMustHave,
      weight: newCriterionWeight,
    };
    if (newCriterionMustHave) {
      setMustHaves((prev) => [...prev, crit]);
    } else {
      setNiceToHaves((prev) => [...prev, crit]);
    }
    setNewCriterionLabel('');
  };

  const toggleCriterionType = (crit: JobCriterion, fromMustHave: boolean) => {
    if (fromMustHave) {
      setMustHaves((prev) => prev.filter((c) => c.id !== crit.id));
      setNiceToHaves((prev) => [...prev, { ...crit, isMustHave: false }]);
    } else {
      setNiceToHaves((prev) => prev.filter((c) => c.id !== crit.id));
      setMustHaves((prev) => [...prev, { ...crit, isMustHave: true }]);
    }
  };

  const handleArchiveJob = async () => {
    if (!activeJob) return;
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
      onNotify('success', data.job.isArchived ? 'Poste archivé.' : 'Poste réactivé.');
    }
  };

  const handleDownloadOriginalFile = () => {
    if (!activeJob) return;
    if (activeJob.jobFileBase64 && activeJob.jobFileName) {
      const byteChars = atob(activeJob.jobFileBase64);
      const byteNumbers = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
      const blob = new Blob([new Uint8Array(byteNumbers)], {
        type: activeJob.jobFileMimeType || 'application/octet-stream',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = activeJob.jobFileName;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const blob = new Blob([`${activeJob.title}\n\n${activeJob.rawDescription}`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeJob.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-lowest p-4 rounded-xl border border-light-outline-variant">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <div className="text-[11px] font-semibold text-light-on-surface-variant">
              Poste actif ({jobs.filter((j) => !j.isArchived).length} ouvert(s))
            </div>
            <select
              value={activeJob?.id || ''}
              onChange={(e) => onSelectJob(e.target.value)}
              className="mt-0.5 px-3 py-1.5 text-sm font-bold rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.isArchived ? '[Archivé] ' : ''}
                  {j.title} — {j.location}
                </option>
              ))}
            </select>
          </div>
          {activeJob?.objectivesValidated && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Objectifs validés</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowNewForm(true);
              setTimeout(() => fileInputRef.current?.click(), 50);
            }}
            className="px-3.5 py-2 text-xs font-semibold text-light-primary bg-light-secondary-container/70 hover:bg-light-secondary-container rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importer Fiche (PDF/DOCX/Lot)</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNewForm(!showNewForm)}
            className="px-4 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showNewForm ? 'Fermer' : 'Nouvelle Fiche de Poste'}</span>
          </button>
        </div>
      </div>

      {/* Create / Upload New Job Panel */}
      {showNewForm && (
        <form
          onSubmit={handleCreateJob}
          className="p-6 rounded-xl bg-light-surface-container-lowest border-2 border-light-primary/30 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-light-on-surface flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-light-primary" />
              <span>Créer ou importer une fiche de poste</span>
            </h3>
            {jobFileName && (
              <span className="px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-semibold">
                Fichier : {jobFileName}
              </span>
            )}
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesSelected(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="p-5 rounded-xl border-2 border-dashed border-light-outline-variant hover:border-light-primary bg-light-surface-container-low/60 text-center cursor-pointer space-y-1.5"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg"
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="hidden"
            />
            {isParsingFile ? (
              <div className="flex items-center justify-center gap-2 text-light-primary text-xs font-bold py-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{batchText || 'Lecture et structuration IA en cours...'}</span>
              </div>
            ) : (
              <>
                <Upload className="w-5 h-5 mx-auto text-light-primary" />
                <div className="text-xs font-bold text-light-on-surface">
                  Glissez-déposez une ou plusieurs fiches de poste (PDF, DOCX, TXT, Image)
                </div>
                <div className="text-[11px] text-light-on-surface-variant">
                  L&apos;IA extrait automatiquement le titre, la description et prépare les critères à valider.
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Intitulé du poste *"
              className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
            />
            <input
              type="text"
              value={newDept}
              onChange={(e) => setNewDept(e.target.value)}
              placeholder="Département / Client"
              className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
            />
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="Lieu / Hybride"
              className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
            />
            <select
              value={newContract}
              onChange={(e) =>
                setNewContract(e.target.value as 'CDI (Loi 65-99)' | 'CDD' | 'ANAPEC / Stage')
              }
              className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
            >
              <option value="CDI (Loi 65-99)">CDI (Loi 65-99)</option>
              <option value="CDD">CDD</option>
              <option value="ANAPEC / Stage">ANAPEC / Stage</option>
            </select>
          </div>

          <textarea
            rows={2}
            value={newContext}
            onChange={(e) => setNewContext(e.target.value)}
            placeholder="Contexte du besoin (ex: création de poste, client exigeant secteur logistique, prise de poste urgente...)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
          />

          <textarea
            rows={4}
            required
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Contenu détaillé de la fiche de poste (missions, compétences clés, expérience attendue) *"
            className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
          />

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={isCreating}
              className="px-5 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer"
            >
              {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Extraire les critères &amp; Créer le poste</span>
            </button>
          </div>
        </form>
      )}

      {/* Active Job Context + Criteria to Validate */}
      {activeJob && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Context & Job Description */}
          <div className="lg:col-span-5 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-light-on-surface">{activeJob.title}</h2>
                <p className="text-xs text-light-on-surface-variant">
                  {activeJob.department} · {activeJob.location} · {activeJob.contractType}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDownloadOriginalFile}
                  title="Télécharger la fiche de poste"
                  className="p-2 rounded-lg border border-light-outline-variant hover:bg-light-surface-container text-light-primary cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleArchiveJob}
                  title={activeJob.isArchived ? 'Réactiver le poste' : 'Archiver le poste'}
                  className="p-2 rounded-lg border border-light-outline-variant hover:bg-light-surface-container text-light-on-surface-variant cursor-pointer"
                >
                  <Archive className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeJob.complianceGuardrails.blockedDiscriminatoryTerms.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <Scale className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Alerte Loi 65-99 :</span>{' '}
                  {activeJob.complianceGuardrails.blockedDiscriminatoryTerms.join(', ')}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-light-on-surface">
                Contexte client &amp; enjeux du recrutement
              </label>
              <textarea
                rows={3}
                value={editContext}
                onChange={(e) => setEditContext(e.target.value)}
                placeholder="Ex : Remplacement stratégique, client grand compte, reporting DG, démarrage souhaité sous 30 jours..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-light-on-surface flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-light-primary" />
                <span>Descriptif du poste</span>
              </label>
              <textarea
                rows={5}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface leading-relaxed"
              />
            </div>

            {/* Optional complementary tests toggle (per user choice A3) */}
            <div className="p-3.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-light-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableOptionalTests}
                  onChange={(e) => setEnableOptionalTests(e.target.checked)}
                />
                <SlidersHorizontal className="w-3.5 h-3.5 text-light-primary" />
                <span>Option : activer QCM / Simulation Cockpit pour ce poste</span>
              </label>
              {enableOptionalTests && scenarios.length > 0 && (
                <select
                  value={linkedScenarioId}
                  onChange={(e) => setLinkedScenarioId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                >
                  <option value="">-- Scénario Cockpit associé (optionnel) --</option>
                  {scenarios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Right: Objectives & Criteria Validation */}
          <div className="lg:col-span-7 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-bold text-light-on-surface">
                  Objectifs &amp; Critères à valider avant le tri des CV
                </h3>
                <p className="text-xs text-light-on-surface-variant">
                  Ajustez les critères indispensables (éliminatoires) et appréciés (bonus) : le 1er tri s&apos;appuiera exactement sur cette liste.
                </p>
              </div>

              {/* Add Criterion Quick Row */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                <input
                  type="text"
                  value={newCriterionLabel}
                  onChange={(e) => setNewCriterionLabel(e.target.value)}
                  placeholder="Ajouter un objectif ou critère (ex: Maîtrise SQL, 5 ans B2B...)"
                  className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
                <select
                  value={newCriterionMustHave ? 'must' : 'nice'}
                  onChange={(e) => setNewCriterionMustHave(e.target.value === 'must')}
                  className="px-2.5 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                >
                  <option value="must">Indispensable</option>
                  <option value="nice">Apprécié (Bonus)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={newCriterionWeight}
                  onChange={(e) => setNewCriterionWeight(Math.max(1, Math.min(10, Number(e.target.value))))}
                  title="Poids (1 à 10)"
                  className="w-16 px-2 py-1.5 text-xs rounded border border-light-outline-variant bg-white text-center"
                />
                <button
                  type="button"
                  onClick={handleAddCriterion}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-light-primary rounded hover:bg-light-primary-container cursor-pointer flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter</span>
                </button>
              </div>

              {/* Must-Have List */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-red-800 uppercase tracking-wide">
                  Critères Indispensables ({mustHaves.length})
                </div>
                {mustHaves.length === 0 && (
                  <div className="text-xs text-light-on-surface-variant italic">
                    Aucun critère indispensable défini.
                  </div>
                )}
                {mustHaves.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center gap-2 p-2.5 rounded-lg bg-red-50/40 border border-red-200"
                  >
                    <input
                      type="text"
                      value={c.label}
                      onChange={(e) =>
                        setMustHaves((prev) =>
                          prev.map((item) => (item.id === c.id ? { ...item, label: e.target.value } : item))
                        )
                      }
                      className="flex-1 px-2.5 py-1 text-xs rounded border border-red-200 bg-white font-medium"
                    />
                    <span className="text-[11px] font-mono text-red-900">Poids {c.weight}/10</span>
                    <button
                      type="button"
                      onClick={() => toggleCriterionType(c, true)}
                      className="px-2 py-1 text-[10px] font-semibold rounded bg-white border border-light-outline-variant hover:bg-light-surface-container cursor-pointer"
                    >
                      → Bonus
                    </button>
                    <button
                      type="button"
                      onClick={() => setMustHaves((prev) => prev.filter((item) => item.id !== c.id))}
                      className="p-1 text-red-600 hover:bg-red-100 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Nice-to-Have List */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-blue-800 uppercase tracking-wide">
                  Critères Appréciés / Bonus ({niceToHaves.length})
                </div>
                {niceToHaves.length === 0 && (
                  <div className="text-xs text-light-on-surface-variant italic">
                    Aucun critère bonus défini.
                  </div>
                )}
                {niceToHaves.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center gap-2 p-2.5 rounded-lg bg-blue-50/40 border border-blue-200"
                  >
                    <input
                      type="text"
                      value={c.label}
                      onChange={(e) =>
                        setNiceToHaves((prev) =>
                          prev.map((item) => (item.id === c.id ? { ...item, label: e.target.value } : item))
                        )
                      }
                      className="flex-1 px-2.5 py-1 text-xs rounded border border-blue-200 bg-white font-medium"
                    />
                    <span className="text-[11px] font-mono text-blue-900">Poids {c.weight}/10</span>
                    <button
                      type="button"
                      onClick={() => toggleCriterionType(c, false)}
                      className="px-2 py-1 text-[10px] font-semibold rounded bg-white border border-light-outline-variant hover:bg-light-surface-container cursor-pointer"
                    >
                      → Indispensable
                    </button>
                    <button
                      type="button"
                      onClick={() => setNiceToHaves((prev) => prev.filter((item) => item.id !== c.id))}
                      className="p-1 text-red-600 hover:bg-red-100 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer Validation Actions */}
            <div className="pt-4 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveObjectives(false)}
                className="px-4 py-2.5 text-xs font-semibold text-light-on-surface bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Enregistrer brouillon</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveObjectives(true)}
                className="px-5 py-2.5 text-xs font-bold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer shadow-xs"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Valider les objectifs &amp; Passer à la Base CV</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
