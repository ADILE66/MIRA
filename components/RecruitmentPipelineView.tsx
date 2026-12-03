'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  FileSearch,
  UserCheck,
  Video,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  EyeOff,
  Scale,
  Clock,
  Calendar,
  Play,
  Loader2,
  Sparkles,
  Plus,
  Send,
  Camera,
  CameraOff,
  Globe,
  FileText,
  Award,
  Lock,
  Mail,
  Upload,
  Download,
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

interface RecruitmentPipelineViewProps {
  organizationId: string;
  scenarios: ScenarioDefinition[];
  onStartSimulation: (scenario: ScenarioDefinition) => void;
}

type FunnelStageTab = 'stage1_jobs' | 'stage2_cv' | 'stage3_tests' | 'stage4_video';

export default function RecruitmentPipelineView({
  organizationId,
  scenarios,
  onStartSimulation,
}: RecruitmentPipelineViewProps) {
  const [activeTab, setActiveTab] = useState<FunnelStageTab>('stage2_cv');
  const [jobs, setJobs] = useState<JobPostingRequirement[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [candidates, setCandidates] = useState<CandidateApplication[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Stage 1: New Job Form & File Upload State
  const [showNewJobForm, setShowNewJobForm] = useState(false);
  const [newJobTitle, setNewJobTitle] = useState('');
  const [newJobDept, setNewJobDept] = useState('Direction Commerciale');
  const [newJobLocation, setNewJobLocation] = useState('Casablanca (CFC) / Hybride');
  const [newJobContract, setNewJobContract] = useState<'CDI (Loi 65-99)' | 'CDD' | 'ANAPEC / Stage'>('CDI (Loi 65-99)');
  const [newJobDesc, setNewJobDesc] = useState('');
  const [jobFileName, setJobFileName] = useState<string>('');
  const [jobFileMimeType, setJobFileMimeType] = useState<string>('');
  const [jobFileBase64, setJobFileBase64] = useState<string>('');
  const [isCreatingJob, setIsCreatingJob] = useState(false);
  const [isParsingJobFile, setIsParsingJobFile] = useState(false);
  const [jobBatchProgressText, setJobBatchProgressText] = useState<string | null>(null);
  const jobFileInputRef = useRef<HTMLInputElement | null>(null);

  // Stage 2: Submit CV Form & File Upload State
  const [showSubmitCvForm, setShowSubmitCvForm] = useState(false);
  const [cvName, setCvName] = useState('');
  const [cvEmail, setCvEmail] = useState('');
  const [cvPhone, setCvPhone] = useState('');
  const [cvLinkedin, setCvLinkedin] = useState('');
  const [cvText, setCvText] = useState('');
  const [cvFileName, setCvFileName] = useState<string>('');
  const [cvFileMimeType, setCvFileMimeType] = useState<string>('');
  const [cvFileBase64, setCvFileBase64] = useState<string>('');
  const [cndpConsent, setCndpConsent] = useState(true);
  const [isScreeningCv, setIsScreeningCv] = useState(false);
  const [isParsingCvFile, setIsParsingCvFile] = useState(false);
  const [batchProgressText, setBatchProgressText] = useState<string | null>(null);
  const cvFileInputRef = useRef<HTMLInputElement | null>(null);

  // Stage 3: Deterministic Test Runner State
  const [testAnswers, setTestAnswers] = useState<Record<string, number>>({});
  const [testTimeLeft, setTestTimeLeft] = useState<number>(600); // 10 minutes
  const [isTestRunning, setIsTestRunning] = useState<boolean>(false);
  const [tabSwitchCount, setTabSwitchCount] = useState<number>(0);
  const [isSubmittingTest, setIsSubmittingTest] = useState<boolean>(false);

  // Stage 4: WebRTC Video & Transcript State
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [faceFramingScore, setFaceFramingScore] = useState<number>(98);
  const [videoTranscript, setVideoTranscript] = useState<string>('');
  const [isSubmittingVideo, setIsSubmittingVideo] = useState<boolean>(false);
  const [humanScoreInput, setHumanScoreInput] = useState<number>(88);
  const [humanNotesInput, setHumanNotesInput] = useState<string>('');
  const [slotInput, setSlotInput] = useState<string>('2026-12-03T10:30');
  const [isSavingReview, setIsSavingReview] = useState<boolean>(false);

  // Fetch Jobs & Candidates for current Tenant
  const loadPipelineData = async () => {
    setIsLoading(true);
    try {
      const [jobsRes, candRes] = await Promise.all([
        fetch(`/api/recruitment/jobs?organizationId=${encodeURIComponent(organizationId)}`),
        fetch(`/api/recruitment/candidates?organizationId=${encodeURIComponent(organizationId)}`),
      ]);
      const jobsData = await jobsRes.json();
      const candData = await candRes.json();

      if (jobsRes.ok && Array.isArray(jobsData.jobs)) {
        setJobs(jobsData.jobs);
        if (!selectedJobId && jobsData.jobs.length > 0) {
          setSelectedJobId(jobsData.jobs[0].id);
        }
      }
      if (candRes.ok && Array.isArray(candData.candidates)) {
        setCandidates(candData.candidates);
        if (!selectedCandidateId && candData.candidates.length > 0) {
          setSelectedCandidateId(candData.candidates[0].id);
        }
      }
    } catch {
      setErrorBanner('Impossible de charger le pipeline de recrutement.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPipelineData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  // Anti-cheat Tab Switch Monitor (for Stage 3 Tests & Stage 4 Video)
  useEffect(() => {
    if (!isTestRunning && !isCameraActive) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setTabSwitchCount((prev) => prev + 1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isTestRunning, isCameraActive]);

  // Countdown timer during Stage 3 test
  useEffect(() => {
    if (!isTestRunning) return;
    const timer = setInterval(() => {
      setTestTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isTestRunning]);

  // Cleanup WebRTC stream on unmount or tab change
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const activeJob = jobs.find((j) => j.id === selectedJobId) || jobs[0];
  const jobCandidates = activeJob
    ? candidates.filter((c) => c.jobPostingId === activeJob.id)
    : candidates;
  const activeCandidate =
    candidates.find((c) => c.id === selectedCandidateId) || jobCandidates[0] || candidates[0];

  // Funnel Counts
  const totalCount = candidates.length;
  const screenedPassedCount = candidates.filter((c) => c.stage !== 'rejected_cv').length;
  const testsPassedCount = candidates.filter((c) =>
    ['tests_passed', 'video_completed', 'finalist', 'scheduled'].includes(c.stage)
  ).length;
  const finalistsCount = candidates.filter((c) =>
    ['finalist', 'scheduled'].includes(c.stage)
  ).length;

  // Stage 1: Create Job Handler
  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setSuccessBanner(null);
    setIsCreatingJob(true);

    try {
      const res = await fetch('/api/recruitment/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          title: newJobTitle,
          department: newJobDept,
          location: newJobLocation,
          contractType: newJobContract,
          rawDescription: newJobDesc,
          linkedScenarioId: scenarios[2]?.id || scenarios[0]?.id,
          jobFileName: jobFileName || undefined,
          jobFileMimeType: jobFileMimeType || undefined,
          jobFileBase64: jobFileBase64 || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur création fiche de poste.');

      setJobs((prev) => [data.job, ...prev]);
      setSelectedJobId(data.job.id);
      setShowNewJobForm(false);
      setNewJobTitle('');
      setNewJobDesc('');
      setJobFileName('');
      setJobFileMimeType('');
      setJobFileBase64('');
      setSuccessBanner(
        data.job.complianceGuardrails.blockedDiscriminatoryTerms.length > 0
          ? `Fiche créée. Garde-fou Loi 65-99 : ${data.job.complianceGuardrails.blockedDiscriminatoryTerms.length} mention(s) discriminatoire(s) bloquée(s) automatiquement.`
          : 'Fiche de poste structurée en JSON (Must-Have vs Nice-to-Have) et vérifiée sous Loi 65-99.'
      );
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Erreur création fiche de poste.');
    } finally {
      setIsCreatingJob(false);
    }
  };

  // Stage 1: Single or Batch Job Posting File Upload + AI Extraction + Law 65-99 Audit
  const handleJobFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setErrorBanner(null);
    setSuccessBanner(null);

    if (files.length === 1) {
      const file = files[0];
      setIsParsingJobFile(true);
      setShowNewJobForm(true);
      try {
        const base64Data = await readFileAsBase64(file);
        const res = await fetch('/api/recruitment/parse-job', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            base64Data,
            mimeType: file.type || 'application/pdf',
            fileName: file.name,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Échec extraction de ${file.name}`);

        setNewJobTitle(data.parsed.title || '');
        setNewJobDept(data.parsed.department || 'Direction Métier');
        setNewJobLocation(data.parsed.location || 'Casablanca / Hybride');
        setNewJobContract(data.parsed.contractType || 'CDI (Loi 65-99)');
        setNewJobDesc(data.parsed.rawDescription || '');
        setJobFileName(file.name);
        setJobFileMimeType(file.type || 'application/pdf');
        setJobFileBase64(base64Data.length <= 1_800_000 ? base64Data : '');
        setSuccessBanner(
          `Fiche « ${file.name} » extraite par l'IA ! Vérifiez les champs puis cliquez sur « Extraire JSON & Auditer ».`
        );
      } catch (err: unknown) {
        setErrorBanner(err instanceof Error ? err.message : 'Erreur lecture fiche de poste.');
      } finally {
        setIsParsingJobFile(false);
        if (jobFileInputRef.current) jobFileInputRef.current.value = '';
      }
      return;
    }

    // Batch mode (2+ Job Posting files)
    setIsParsingJobFile(true);
    setShowNewJobForm(true);
    let processedCount = 0;
    const newJobs: JobPostingRequirement[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setJobBatchProgressText(
          `Extraction IA & Audit Loi 65-99 (${i + 1}/${files.length}) : ${file.name}...`
        );
        const base64Data = await readFileAsBase64(file);

        const parseRes = await fetch('/api/recruitment/parse-job', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            base64Data,
            mimeType: file.type || 'application/pdf',
            fileName: file.name,
          }),
        });
        const parseData = await parseRes.json();
        if (!parseRes.ok) continue;

        const createRes = await fetch('/api/recruitment/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationId,
            title: parseData.parsed.title || file.name,
            department: parseData.parsed.department || 'Direction Métier',
            location: parseData.parsed.location || 'Casablanca / Hybride',
            contractType: parseData.parsed.contractType || 'CDI (Loi 65-99)',
            rawDescription: parseData.parsed.rawDescription || '',
            linkedScenarioId: scenarios[2]?.id || scenarios[0]?.id,
            jobFileName: file.name,
            jobFileMimeType: file.type || 'application/pdf',
            jobFileBase64: base64Data.length <= 1_800_000 ? base64Data : undefined,
          }),
        });
        const createData = await createRes.json();
        if (createRes.ok && createData.job) {
          newJobs.push(createData.job);
          processedCount += 1;
        }
      }

      if (newJobs.length > 0) {
        setJobs((prev) => [...newJobs, ...prev]);
        setSelectedJobId(newJobs[0].id);
        setShowNewJobForm(false);
        setSuccessBanner(
          `Lot terminé : ${processedCount}/${files.length} fiche(s) de poste structurée(s) en JSON et auditée(s) Loi 65-99.`
        );
      } else {
        setErrorBanner("Aucune fiche de poste du lot n'a pu être extraite.");
      }
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Erreur traitement lot fiches.');
    } finally {
      setIsParsingJobFile(false);
      setJobBatchProgressText(null);
      if (jobFileInputRef.current) jobFileInputRef.current.value = '';
    }
  };

  // Download Original Job Posting (PDF/DOCX binary if stored, or raw text fallback)
  const handleDownloadOriginalJob = (job: JobPostingRequirement) => {
    if (job.jobFileBase64 && job.jobFileMimeType) {
      const byteChars = atob(job.jobFileBase64);
      const byteNumbers = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteNumbers[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([new Uint8Array(byteNumbers)], { type: job.jobFileMimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = job.jobFileName || `${job.title.replace(/\s+/g, '_')}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const content = `${job.title}\n${job.department} · ${job.location} · ${job.contractType}\n\n${job.rawDescription}`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${job.id}_${job.title.replace(/\s+/g, '_').slice(0, 40)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Download Structured JSON & Law 65-99 Audit Report for a Job Posting
  const handleDownloadJobAuditJson = (job: JobPostingRequirement) => {
    const cleanPayload = {
      id: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      contractType: job.contractType,
      complianceGuardrails: job.complianceGuardrails,
      mustHaveCriteria: job.mustHaveCriteria,
      niceToHaveCriteria: job.niceToHaveCriteria,
      createdAt: job.createdAt,
    };
    const blob = new Blob([JSON.stringify(cleanPayload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Referentiel_Loi6599_${job.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export All Job Postings as JSON
  const handleExportAllJobsJson = () => {
    const exportList = jobs.map(({ jobFileBase64: _b64, ...rest }) => rest);
    const blob = new Blob([JSON.stringify(exportList, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MiraStudio_Referentiels_Postes_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Stage 2: Submit & Screen CV Handler
  const handleScreenCv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJob) return;
    setErrorBanner(null);
    setSuccessBanner(null);
    setIsScreeningCv(true);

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
          cndpConsentAccepted: cndpConsent,
          cvFileName: cvFileName || undefined,
          cvFileMimeType: cvFileMimeType || undefined,
          cvFileBase64: cvFileBase64 || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors du screening CV.');

      setCandidates((prev) => [data.candidate, ...prev]);
      setSelectedCandidateId(data.candidate.id);
      setShowSubmitCvForm(false);
      setCvFileName('');
      setCvFileMimeType('');
      setCvFileBase64('');
      setSuccessBanner(
        `CV anonymisé (${data.candidate.anonymizedCode}) et audité : score ${data.candidate.cvMatchResult.overallScore}/100 (${
          data.candidate.stage === 'rejected_cv' ? 'Rejet auditable généré' : 'Retenu pour Étage 3'
        }).`
      );
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Erreur lors du screening CV.');
    } finally {
      setIsScreeningCv(false);
    }
  };

  // Helper: Convert uploaded File to Base64 payload
  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error(`Impossible de lire ${file.name}`));
      reader.readAsDataURL(file);
    });

  // Handler: Single or Batch CV File Upload + AI Extraction + Screening
  const handleCvFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !activeJob) return;
    const files = Array.from(fileList);
    setErrorBanner(null);
    setSuccessBanner(null);

    if (files.length === 1) {
      // Single File -> Parse via Gemini AI & prefill form
      const file = files[0];
      setIsParsingCvFile(true);
      setShowSubmitCvForm(true);
      try {
        const base64Data = await readFileAsBase64(file);
        const res = await fetch('/api/recruitment/parse-cv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            base64Data,
            mimeType: file.type || 'application/pdf',
            fileName: file.name,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Échec extraction de ${file.name}`);

        setCvName(data.parsed.candidateRealName || '');
        setCvEmail(data.parsed.email || '');
        setCvPhone(data.parsed.phone || '');
        setCvLinkedin(data.parsed.linkedinUrl || '');
        setCvText(data.parsed.rawCvText || '');
        setCvFileName(file.name);
        setCvFileMimeType(file.type || 'application/pdf');
        setCvFileBase64(base64Data.length <= 1_800_000 ? base64Data : '');
        setSuccessBanner(
          `Fichier « ${file.name} » analysé par l'IA ! Vérifiez les champs puis cliquez sur « Anonymiser, Scorer & Auditer ».`
        );
      } catch (err: unknown) {
        setErrorBanner(err instanceof Error ? err.message : 'Erreur lecture du CV.');
      } finally {
        setIsParsingCvFile(false);
        if (cvFileInputRef.current) cvFileInputRef.current.value = '';
      }
      return;
    }

    // Multiple Files (Batch Mode) -> Parse + Anonymize + Score every CV automatically
    if (!cndpConsent) {
      setErrorBanner(
        'Conformité CNDP Loi 09-08 : cochez le consentement CNDP avant de lancer une analyse en lot.'
      );
      return;
    }

    setIsParsingCvFile(true);
    setShowSubmitCvForm(true);
    let processedCount = 0;
    let retainedCount = 0;
    const newCandidates: CandidateApplication[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setBatchProgressText(
          `Analyse IA & Anonymisation (${i + 1}/${files.length}) : ${file.name}...`
        );
        const base64Data = await readFileAsBase64(file);

        const parseRes = await fetch('/api/recruitment/parse-cv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            base64Data,
            mimeType: file.type || 'application/pdf',
            fileName: file.name,
          }),
        });
        const parseData = await parseRes.json();
        if (!parseRes.ok) continue;

        const screenRes = await fetch('/api/recruitment/candidates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationId,
            jobPostingId: activeJob.id,
            candidateRealName: parseData.parsed.candidateRealName || file.name,
            email: parseData.parsed.email || `candidat.${i + 1}@domaine.ma`,
            phone: parseData.parsed.phone || '',
            linkedinUrl: parseData.parsed.linkedinUrl || '',
            rawCvText: parseData.parsed.rawCvText || '',
            cndpConsentAccepted: cndpConsent,
            cvFileName: file.name,
            cvFileMimeType: file.type || 'application/pdf',
            cvFileBase64: base64Data.length <= 1_800_000 ? base64Data : undefined,
          }),
        });
        const screenData = await screenRes.json();
        if (screenRes.ok && screenData.candidate) {
          newCandidates.push(screenData.candidate);
          processedCount += 1;
          if (screenData.candidate.stage !== 'rejected_cv') retainedCount += 1;
        }
      }

      if (newCandidates.length > 0) {
        setCandidates((prev) => [...newCandidates, ...prev]);
        setSelectedCandidateId(newCandidates[0].id);
        setShowSubmitCvForm(false);
        setSuccessBanner(
          `Lot terminé : ${processedCount}/${files.length} CV(s) analysé(s) par IA (${retainedCount} retenu(s), ${
            processedCount - retainedCount
          } rejet(s) auditable(s)).`
        );
      } else {
        setErrorBanner("Aucun CV du lot n'a pu être traité.");
      }
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Erreur traitement lot CV.');
    } finally {
      setIsParsingCvFile(false);
      setBatchProgressText(null);
      if (cvFileInputRef.current) cvFileInputRef.current.value = '';
    }
  };

  // Download Original CV (binary PDF/DOCX if stored, or raw text fallback)
  const handleDownloadOriginalCv = (cand: CandidateApplication) => {
    if (cand.cvFileBase64 && cand.cvFileMimeType) {
      const byteChars = atob(cand.cvFileBase64);
      const byteNumbers = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteNumbers[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([new Uint8Array(byteNumbers)], { type: cand.cvFileMimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = cand.cvFileName || `${cand.anonymizedCode}_CV.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const blob = new Blob([cand.rawCvText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cand.anonymizedCode}_${cand.candidateRealName.replace(/\s+/g, '_')}_CV.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Download Blind CV + Full Explainable Audit Report
  const handleDownloadAuditDossier = (cand: CandidateApplication) => {
    const content = `================================================================================
DOSSIER DE PRÉSÉLECTION & AUDITABILITÉ IA — MIRASTUDIO RECRUTEMENT
Conformité Code du Travail (Loi 65-99) & CNDP (Loi 09-08)
================================================================================

CODE ANONYME             : ${cand.anonymizedCode}
CANDIDAT                 : ${cand.candidateRealName} (${cand.email})
STATUT PIPELINE          : ${stageLabel(cand.stage)}
SCORE MATCHING BLIND     : ${cand.cvMatchResult.overallScore} / 100
CONSENTEMENT CNDP 09-08  : ${cand.cndpConsentAccepted ? `Accepté le ${cand.cndpConsentTimestamp}` : 'Non fourni'}

--------------------------------------------------------------------------------
1. CV ANONYMISÉ SOUMIS À L'IA (CHAMPS MASQUÉS : ${cand.maskedFields.join(', ')})
--------------------------------------------------------------------------------
${cand.anonymizedCvText}

--------------------------------------------------------------------------------
2. TRAÇABILITÉ CRITÈRE PAR CRITÈRE (PREUVES & CITATIONS DU CV)
--------------------------------------------------------------------------------
${cand.cvMatchResult.criterionScores
  .map(
    (c, idx) =>
      `${idx + 1}. ${c.criterionLabel} [${c.met ? 'VALIDÉ' : 'NON ATTEINT'} — ${c.score}/100${
        c.isMustHave ? ' · ÉLIMINATOIRE' : ''
      }]
   • Citation CV : ${c.cvCitation}
   • Analyse     : ${c.justification}`
  )
  .join('\n\n')}

${
  cand.cvMatchResult.rejectionAuditReason
    ? `--------------------------------------------------------------------------------
MOTIF LÉGAL D'AUDITABILITÉ DU REJET
--------------------------------------------------------------------------------
${cand.cvMatchResult.rejectionAuditReason}\n`
    : ''
}
--------------------------------------------------------------------------------
3. VÉRIFICATION COHÉRENCE PUBLIQUE (OSINT) : ${cand.osintVerification.status}
--------------------------------------------------------------------------------
${cand.osintVerification.findings.map((f) => `• ${f}`).join('\n') || 'Aucune mention externe.'}
================================================================================`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Audit_${cand.anonymizedCode}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export Entire Pipeline Table as CSV (Excel / ATS compatible)
  const handleExportPipelineCsv = () => {
    const headers = [
      'Code Anonyme',
      'Nom Complet',
      'Email',
      'Statut',
      'Score Blind CV',
      'Must-Have OK',
      'OSINT',
      'Score Tests',
      'Score Video RAG',
      'RDV Final',
      'Motif Rejet Audit',
    ];
    const escapeCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = candidates.map((c) => [
      c.anonymizedCode,
      c.candidateRealName,
      c.email,
      stageLabel(c.stage),
      c.cvMatchResult.overallScore,
      c.cvMatchResult.passedMustHaves ? 'OUI' : 'NON',
      c.osintVerification.status,
      c.psychometricResult?.totalDeterministicScore ?? '',
      c.videoInterviewResult?.jobRelevanceScore ?? '',
      c.finalInterviewSlot ?? '',
      c.cvMatchResult.rejectionAuditReason ?? '',
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsv).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MiraStudio_Pipeline_Recrutement_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Preset CV Helper for instant testing
  const fillSampleCv = (variant: 'good' | 'bad') => {
    if (variant === 'good') {
      setCvName('Kenza Berrada');
      setCvEmail('kenza.berrada@talent-ma.com');
      setCvPhone('+212 6 61 98 45 12');
      setCvLinkedin('https://linkedin.com/in/kenza-berrada-pro');
      setCvText(
        "Kenza Berrada, 30 ans, célibataire, Casablanca. Master Finance & Commerce ENCG. 6 ans d'expérience en vente B2B Grands Comptes dans les solutions Cloud Souverain et corridor logistique Tanger Med / PortNet. Maîtrise bilingue Français C2 et Anglais C1. Permis B valide et déplacements réguliers Casa-Tanger. Négociation conforme Loi 69-21."
      );
    } else {
      setCvName('Karim Ouali');
      setCvEmail('karim.ouali@mail.ma');
      setCvPhone('+212 6 55 12 33 44');
      setCvLinkedin('');
      setCvText(
        "Karim Ouali, 22 ans, Fès. Bac+2 Commerce. 8 mois d'expérience en vente boutique B2C téléphonie. Français moyen, Anglais débutant A1. Pas de permis de conduire."
      );
    }
    setCndpConsent(true);
  };

  // Stage 3: Submit Deterministic Test
  const handleSubmitDeterministicTest = async () => {
    if (!activeCandidate) return;
    setErrorBanner(null);
    setSuccessBanner(null);
    setIsSubmittingTest(true);

    try {
      const res = await fetch('/api/recruitment/tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          candidateId: activeCandidate.id,
          answers: testAnswers,
          timeSpentSeconds: 600 - testTimeLeft,
          tabSwitchViolations: tabSwitchCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la notation.');

      setCandidates((prev) =>
        prev.map((c) => (c.id === data.candidate.id ? data.candidate : c))
      );
      setIsTestRunning(false);
      setSuccessBanner(
        `Épreuve déterministe notée (0 % IA) : ${data.result.totalDeterministicScore}/100 — ${
          data.passed ? 'Candidat qualifié pour Étage 4 Vidéo' : 'Seuil non atteint (rejet auditable)'
        }.`
      );
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Erreur notation.');
    } finally {
      setIsSubmittingTest(false);
    }
  };

  // Stage 4: WebRTC Camera Start/Stop
  const handleToggleCamera = async () => {
    setCameraError(null);
    if (isCameraActive) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setIsCameraActive(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 640, height: 360 },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraActive(true);
      setFaceFramingScore(99);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch {
      setCameraError(
        "Caméra physique non détectée ou permission refusée : mode simulateur WebRTC activé pour démonstration."
      );
      setIsCameraActive(true);
      setFaceFramingScore(96);
    }
  };

  // Stage 4: Submit Video Transcript for Linguistic & RAG Evaluation
  const handleSubmitVideoInterview = async () => {
    if (!activeCandidate || !activeJob) return;
    if (!videoTranscript.trim()) {
      setErrorBanner('Veuillez saisir ou dicter une réponse pour lancer l’analyse linguistique et métier.');
      return;
    }

    setErrorBanner(null);
    setSuccessBanner(null);
    setIsSubmittingVideo(true);

    try {
      const questionsAsked = generateDynamicVideoQuestions(activeCandidate, activeJob);
      const res = await fetch('/api/recruitment/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          candidateId: activeCandidate.id,
          transcript: videoTranscript,
          durationSeconds: 310,
          faceFramingIntegrityPct: faceFramingScore,
          tabSwitchCount,
          questionsAsked,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur analyse vidéo.');

      setCandidates((prev) =>
        prev.map((c) => (c.id === data.candidate.id ? data.candidate : c))
      );
      if (isCameraActive) await handleToggleCamera();
      setSuccessBanner(
        `Entretien vidéo analysé (pertinence RAG : ${data.candidate.videoInterviewResult.jobRelevanceScore}/100, fluidité : ${data.candidate.videoInterviewResult.linguisticFluencyScore}/100).`
      );
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Erreur analyse vidéo.');
    } finally {
      setIsSubmittingVideo(false);
    }
  };

  // Stage 4: Save Human Recruiter Score & Schedule Final Interview (ATS Loop)
  const handleSaveHumanDecision = async (scheduleInterview: boolean) => {
    if (!activeCandidate) return;
    setIsSavingReview(true);
    setErrorBanner(null);

    try {
      const res = await fetch('/api/recruitment/candidates', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          candidateId: activeCandidate.id,
          humanRecruiterScore: humanScoreInput,
          humanRecruiterNotes: humanNotesInput || 'Validation humaine confirmée pour entretien final.',
          finalInterviewSlot: scheduleInterview ? slotInput : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur sauvegarde.');

      setCandidates((prev) =>
        prev.map((c) => (c.id === data.candidate.id ? data.candidate : c))
      );
      setSuccessBanner(
        scheduleInterview
          ? `Créneau d'entretien final confirmé pour ${data.candidate.candidateRealName} (${slotInput}). Notification calendrier générée.`
          : 'Évaluation comportementale humaine enregistrée.'
      );
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Erreur sauvegarde.');
    } finally {
      setIsSavingReview(false);
    }
  };

  const stageBadge = (stage: CandidateApplication['stage']) => {
    switch (stage) {
      case 'finalist':
      case 'scheduled':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'tests_passed':
      case 'video_completed':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'cv_screened':
        return 'bg-indigo-100 text-indigo-800 border-indigo-300';
      case 'rejected_cv':
      case 'rejected_tests':
        return 'bg-red-100 text-red-800 border-red-300';
    }
  };

  const stageLabel = (stage: CandidateApplication['stage']) => {
    switch (stage) {
      case 'cv_screened':
        return 'Retenu CV (Étage 2)';
      case 'rejected_cv':
        return 'Rejeté CV (Auditable)';
      case 'tests_passed':
        return 'Tests Validés (Étage 3)';
      case 'rejected_tests':
        return 'Rejeté Tests';
      case 'video_completed':
        return 'Vidéo Analysée (Étage 4)';
      case 'finalist':
        return 'Top Finaliste';
      case 'scheduled':
        return 'RDV Final Planifié';
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* HEADER + REGULATORY BADGES */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-light-outline-variant">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-primary font-mono font-bold">
              SUITE RECRUTEMENT IA BOUT-EN-BOUT
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-1">
              <Scale className="w-3.5 h-3.5" />
              <span>Code du Travail (Loi 65-99)</span>
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Conformité CNDP (Loi 09-08) &amp; AI Act</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-headline text-light-on-surface tracking-tight">
            Pipeline de Présélection &amp; Évaluation Décisionnelle (4 Étages)
          </h1>
          <p className="text-xs sm:text-sm text-light-on-surface-variant max-w-3xl">
            Chaîne intégrée : Référentiel RAG juridique → Tri CV anonymisé &amp; contrôle OSINT → Tests déterministes + Mini-Simulation MiraStudio → Vidéo WebRTC cadrée &amp; Boucle Finalistes.
          </p>
        </div>

        {/* Active Job Selector */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <div className="flex flex-col">
            <label className="text-[10px] font-mono uppercase text-light-on-surface-variant font-bold mb-1">
              Campagne de recrutement active
            </label>
            <select
              value={activeJob?.id || ''}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface max-w-xs"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ALERTS */}
      {errorBanner && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} className="text-xs font-bold hover:underline cursor-pointer">
            Fermer
          </button>
        </div>
      )}

      {successBanner && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button onClick={() => setSuccessBanner(null)} className="text-xs font-bold hover:underline cursor-pointer">
            OK
          </button>
        </div>
      )}

      {/* 4-STAGE FUNNEL STEPPER */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            id: 'stage1_jobs',
            step: 'ÉTAGE 1',
            title: 'RAG Conformité & Fiche de Poste',
            metric: `${jobs.length} poste(s) actif(s)`,
            desc: 'Loi 65-99 + Must-Have JSON',
            icon: Scale,
          },
          {
            id: 'stage2_cv',
            step: 'ÉTAGE 2',
            title: 'Tri Aveugle CV & OSINT',
            metric: `${screenedPassedCount}/${totalCount} retenus`,
            desc: 'Anonymisation & audit des rejets',
            icon: FileSearch,
          },
          {
            id: 'stage3_tests',
            step: 'ÉTAGE 3',
            title: 'Tests Logique & Mini-Sim',
            metric: `${testsPassedCount} qualifié(s)`,
            desc: 'QCM 100% math + Cockpit',
            icon: Clock,
          },
          {
            id: 'stage4_video',
            step: 'ÉTAGE 4',
            title: 'Vidéo WebRTC & Finalistes',
            metric: `${finalistsCount} finaliste(s)`,
            desc: 'Cadrage & RDV Recruteur',
            icon: Video,
          },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as FunnelStageTab)}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                isActive
                  ? 'bg-light-primary text-white border-light-primary shadow-md'
                  : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-primary/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                    isActive ? 'bg-white/20 text-white' : 'bg-light-secondary-container text-light-primary'
                  }`}
                >
                  {item.step}
                </span>
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-light-primary'}`} />
              </div>
              <div className="mt-2.5">
                <div className="text-xs font-bold font-headline">{item.title}</div>
                <div className={`text-[11px] mt-0.5 ${isActive ? 'text-white/80' : 'text-light-on-surface-variant'}`}>
                  {item.desc}
                </div>
              </div>
              <div
                className={`mt-3 pt-2 border-t text-[11px] font-mono font-semibold ${
                  isActive ? 'border-white/20 text-white' : 'border-light-outline-variant text-light-primary'
                }`}
              >
                {item.metric}
              </div>
            </button>
          );
        })}
      </div>

      {/* LOADING STATE */}
      {isLoading && (
        <div className="p-12 flex items-center justify-center gap-3 text-xs text-light-on-surface-variant">
          <Loader2 className="w-5 h-5 animate-spin text-light-primary" />
          <span>Synchronisation du pipeline PostgreSQL Neon...</span>
        </div>
      )}

      {/* =========================================================================
          ÉTAGE 1 : BASE DOCUMENTAIRE RAG & FICHE DE POSTE JSON + LOI 65-99
         ========================================================================= */}
      {!isLoading && activeTab === 'stage1_jobs' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold font-headline text-light-on-surface">
                Étage 1 — Référentiels de Poste (JSON) &amp; Filtre Code du Travail (Loi n° 65-99)
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Importez une ou plusieurs fiches de poste (PDF, DOCX, TXT) pour extraction JSON (Must-Have vs Nice-to-Have) et blocage automatique des critères discriminatoires.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportAllJobsJson}
                className="px-3.5 py-2 text-xs font-semibold text-light-on-surface bg-light-surface-container-lowest hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5 text-light-primary" />
                <span>Exporter Référentiels (JSON)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowNewJobForm(true);
                  setTimeout(() => jobFileInputRef.current?.click(), 50);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-light-primary bg-light-secondary-container/60 hover:bg-light-secondary-container border border-light-primary/20 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importer Fiche (PDF / Lot)</span>
              </button>

              <button
                onClick={() => setShowNewJobForm(!showNewJobForm)}
                className="px-4 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{showNewJobForm ? 'Fermer le formulaire' : 'Analyser une Fiche de Poste'}</span>
              </button>
            </div>
          </div>

          {/* New Job Parsing Form */}
          {showNewJobForm && (
            <form
              onSubmit={handleCreateJob}
              className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-light-on-surface font-headline">
                  Import &amp; Extraction Structurée IA + Audit Conformité Loi 65-99
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setNewJobTitle('Directeur Régional Tanger Med (Test Filtre Loi 65-99)');
                    setNewJobDesc(
                      "Recherchons un profil âgé de moins de 35 ans, homme uniquement et célibataire pour diriger nos opérations logistiques à Tanger Med. Exigé : Bac+5, 6 ans d'expérience en fret international, français et anglais C1, permis B. CDI avec période d'essai de 3 mois."
                    );
                  }}
                  className="text-[11px] font-semibold text-light-primary hover:underline cursor-pointer"
                >
                  Charger exemple avec mentions discriminatoires à bloquer
                </button>
              </div>

              {/* Drag & Drop / Multi-File Upload Zone for Job Postings */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleJobFilesSelected(e.dataTransfer.files);
                }}
                onClick={() => jobFileInputRef.current?.click()}
                className="p-5 rounded-xl border-2 border-dashed border-light-outline-variant hover:border-light-primary bg-light-surface-container-low/60 hover:bg-light-secondary-container/20 transition-all cursor-pointer text-center space-y-1.5"
              >
                <input
                  ref={jobFileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg"
                  onChange={(e) => handleJobFilesSelected(e.target.files)}
                  className="hidden"
                />
                {isParsingJobFile ? (
                  <div className="flex flex-col items-center gap-2 text-light-primary py-1">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span className="text-xs font-bold">
                      {jobBatchProgressText || 'Extraction de la fiche de poste par Gemini IA...'}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="w-9 h-9 rounded-full bg-light-secondary-container text-light-primary flex items-center justify-center mx-auto">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-light-on-surface">
                      Glissez-déposez une ou plusieurs fiches de poste ici, ou cliquez pour parcourir
                    </div>
                    <div className="text-[11px] text-light-on-surface-variant">
                      Formats supportés : <strong>PDF, DOCX, TXT, MD, PNG/JPG</strong> · 1 fichier = pré-remplissage IA · Plusieurs fichiers = <strong>extraction &amp; audit Loi 65-99 en lot</strong>
                    </div>
                    {jobFileName && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold mt-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Fichier chargé : {jobFileName}</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={newJobTitle}
                  onChange={(e) => setNewJobTitle(e.target.value)}
                  placeholder="Intitulé du poste *"
                  className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                />
                <input
                  type="text"
                  value={newJobDept}
                  onChange={(e) => setNewJobDept(e.target.value)}
                  placeholder="Département"
                  className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                />
                <input
                  type="text"
                  value={newJobLocation}
                  onChange={(e) => setNewJobLocation(e.target.value)}
                  placeholder="Localisation"
                  className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                />
                <select
                  value={newJobContract}
                  onChange={(e) =>
                    setNewJobContract(e.target.value as 'CDI (Loi 65-99)' | 'CDD' | 'ANAPEC / Stage')
                  }
                  className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                >
                  <option value="CDI (Loi 65-99)">CDI (Loi 65-99)</option>
                  <option value="CDD">CDD</option>
                  <option value="ANAPEC / Stage">ANAPEC / Stage</option>
                </select>
              </div>

              <textarea
                required
                rows={4}
                value={newJobDesc}
                onChange={(e) => setNewJobDesc(e.target.value)}
                placeholder="Collez le texte brut de votre fiche de poste (missions, diplôme, années d'expérience, langues, permis)..."
                className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
              />

              <div className="flex items-center justify-between">
                <span className="text-[11px] text-light-on-surface-variant">
                  Les mentions d’âge, de genre ou de situation familiale seront automatiquement neutralisées (Art. 9 Loi 65-99).
                </span>
                <button
                  type="submit"
                  disabled={isCreatingJob}
                  className="px-5 py-2 text-xs font-semibold text-white bg-light-primary rounded-lg hover:bg-light-primary-container flex items-center gap-2 cursor-pointer"
                >
                  {isCreatingJob ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Extraire JSON &amp; Auditer</span>
                </button>
              </div>
            </form>
          )}

          {/* Active Job Criteria Breakdown */}
          {activeJob && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-light-outline-variant">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-light-primary uppercase">
                      {activeJob.department} · {activeJob.location}
                    </span>
                    <h3 className="text-lg font-bold text-light-on-surface font-headline mt-1">
                      {activeJob.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownloadOriginalJob(activeJob)}
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer"
                      title="Télécharger la fiche de poste originale"
                    >
                      <Download className="w-3.5 h-3.5 text-light-primary" />
                      <span>{activeJob.jobFileName ? 'Télécharger PDF/Fiche' : 'Télécharger Fiche'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadJobAuditJson(activeJob)}
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                      title="Télécharger le référentiel JSON Must-Have/Nice-to-Have & Audit Loi 65-99"
                    >
                      <FileText className="w-3.5 h-3.5 text-emerald-700" />
                      <span>JSON &amp; Audit 65-99</span>
                    </button>
                    <span className="px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                      {activeJob.contractType}
                    </span>
                  </div>
                </div>

                {/* Blocked Discriminatory Terms Alert */}
                {activeJob.complianceGuardrails.blockedDiscriminatoryTerms.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>Blocage Automatique Loi n° 65-99 (Art. 9 Anti-Discrimination)</span>
                    </div>
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                      {activeJob.complianceGuardrails.blockedDiscriminatoryTerms.map((term, i) => (
                        <li key={i}>{term}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Must-Have Criteria */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-red-700 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Critères Éliminatoires (Must-Have)</span>
                  </h4>
                  <div className="space-y-2">
                    {activeJob.mustHaveCriteria.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-lg bg-red-50/50 border border-red-200/80 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-light-on-surface">{c.label}</div>
                          {c.mandatoryRule && (
                            <div className="text-[11px] text-light-on-surface-variant">{c.mandatoryRule}</div>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded bg-white border border-red-200 font-mono text-[10px] font-bold text-red-700 shrink-0">
                          Poids {c.weight}/10
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Nice-to-Have Criteria */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-light-primary flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Critères Pondérés (Nice-to-Have)</span>
                  </h4>
                  <div className="space-y-2">
                    {activeJob.niceToHaveCriteria.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="font-medium text-light-on-surface">{c.label}</div>
                        <span className="px-2 py-0.5 rounded bg-white border border-light-outline-variant font-mono text-[10px] font-semibold text-light-primary shrink-0">
                          Bonus {c.weight}/10
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Law 65-99 Legal Guardrails Card */}
              <div className="lg:col-span-5 space-y-4">
                <div className="p-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4">
                  <h4 className="text-sm font-bold text-light-on-surface font-headline flex items-center gap-2">
                    <Scale className="w-4 h-4 text-light-primary" />
                    <span>Garde-Fous Juridiques Indexés (RAG Maroc)</span>
                  </h4>
                  <div className="space-y-2.5 text-xs">
                    <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                      <span>Code du travail (Loi n° 65-99 — Art. 9)</span>
                      <span className="font-mono font-bold text-emerald-700">ACTIF</span>
                    </div>
                    <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between">
                      <span>Période d&apos;essai légale cadre</span>
                      <span className="font-mono font-bold">
                        {activeJob.complianceGuardrails.trialPeriodMonths} mois (renouv. 1×)
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between">
                      <span>Préavis contractuel minimum</span>
                      <span className="font-mono font-bold">
                        {activeJob.complianceGuardrails.noticePeriodDays} jours
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 flex items-center justify-between">
                      <span>Consentement CNDP Loi 09-08</span>
                      <span className="font-mono font-bold text-blue-800">OBLIGATOIRE</span>
                    </div>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-light-surface-container-low border border-light-outline-variant space-y-2">
                  <div className="text-xs font-bold text-light-on-surface">Texte Source Brut de l&apos;Offre</div>
                  <p className="text-[11px] text-light-on-surface-variant leading-relaxed">
                    {activeJob.rawDescription}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          ÉTAGE 2 : TRI AVEUGLE (BLIND CV), MATCHING RAG & AUDIT OSINT
         ========================================================================= */}
      {!isLoading && activeTab === 'stage2_cv' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold font-headline text-light-on-surface">
                Étage 2 — Tri Aveugle (Blind CV), Matching Sémantique &amp; Audit OSINT (Loi 09-08)
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Importez un ou plusieurs CV (PDF, DOCX, TXT) pour extraction IA, anonymisation aveugle et audit complet des rejets.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportPipelineCsv}
                className="px-3.5 py-2 text-xs font-semibold text-light-on-surface bg-light-surface-container-lowest hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5 text-light-primary" />
                <span>Exporter Pipeline (CSV)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowSubmitCvForm(true);
                  setTimeout(() => cvFileInputRef.current?.click(), 50);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-light-primary bg-light-secondary-container/60 hover:bg-light-secondary-container border border-light-primary/20 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importer CV (PDF / Lot)</span>
              </button>

              <button
                onClick={() => setShowSubmitCvForm(!showSubmitCvForm)}
                className="px-4 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{showSubmitCvForm ? 'Fermer' : 'Soumettre / Tester un CV'}</span>
              </button>
            </div>
          </div>

          {/* Submit CV Form */}
          {showSubmitCvForm && (
            <form
              onSubmit={handleScreenCv}
              className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-light-on-surface font-headline flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-light-primary" />
                  <span>Import &amp; Ingestion CV par IA avec Anonymisation Automatique</span>
                </h3>
                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => fillSampleCv('good')}
                    className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    + Tester Profil Conforme
                  </button>
                  <button
                    type="button"
                    onClick={() => fillSampleCv('bad')}
                    className="font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    + Tester Profil Éliminatoire (Audit Rejet)
                  </button>
                </div>
              </div>

              {/* Drag & Drop / Multi-File Upload Zone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleCvFilesSelected(e.dataTransfer.files);
                }}
                onClick={() => cvFileInputRef.current?.click()}
                className="p-5 rounded-xl border-2 border-dashed border-light-outline-variant hover:border-light-primary bg-light-surface-container-low/60 hover:bg-light-secondary-container/20 transition-all cursor-pointer text-center space-y-1.5"
              >
                <input
                  ref={cvFileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg"
                  onChange={(e) => handleCvFilesSelected(e.target.files)}
                  className="hidden"
                />
                {isParsingCvFile ? (
                  <div className="flex flex-col items-center gap-2 text-light-primary py-1">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span className="text-xs font-bold">
                      {batchProgressText || 'Extraction du CV par Gemini IA en cours...'}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="w-9 h-9 rounded-full bg-light-secondary-container text-light-primary flex items-center justify-center mx-auto">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-light-on-surface">
                      Glissez-déposez un ou plusieurs CV ici, ou cliquez pour parcourir
                    </div>
                    <div className="text-[11px] text-light-on-surface-variant">
                      Formats supportés : <strong>PDF, DOCX, TXT, MD, PNG/JPG</strong> · 1 fichier = pré-remplissage IA · Plusieurs fichiers = <strong>analyse &amp; tri en lot automatique</strong>
                    </div>
                    {cvFileName && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold mt-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Fichier chargé : {cvFileName}</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={cvName}
                  onChange={(e) => setCvName(e.target.value)}
                  placeholder="Nom complet (sera masqué avant IA) *"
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
                <input
                  type="text"
                  value={cvPhone}
                  onChange={(e) => setCvPhone(e.target.value)}
                  placeholder="Téléphone"
                  className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                />
                <input
                  type="text"
                  value={cvLinkedin}
                  onChange={(e) => setCvLinkedin(e.target.value)}
                  placeholder="Lien LinkedIn public (optionnel OSINT)"
                  className="px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                />
              </div>

              <textarea
                required
                rows={4}
                value={cvText}
                onChange={(e) => setCvText(e.target.value)}
                placeholder="Contenu du CV (incluez exprès âge, ville ou situation familiale pour voir l'anonymiseur automatique agir)..."
                className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
              />

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-50/70 border border-blue-200 text-xs text-blue-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cndpConsent}
                  onChange={(e) => setCndpConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong>Consentement CNDP (Loi 09-08) :</strong> Le candidat a été informé du traitement automatisé avec anonymisation préalable et autorise la vérification de cohérence sur ses liens publics déclarés (aucun scraping massif non autorisé).
                </span>
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isScreeningCv}
                  className="px-5 py-2 text-xs font-semibold text-white bg-light-primary rounded-lg hover:bg-light-primary-container flex items-center gap-2 cursor-pointer"
                >
                  {isScreeningCv ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSearch className="w-4 h-4" />}
                  <span>Anonymiser, Scorer &amp; Auditer</span>
                </button>
              </div>
            </form>
          )}

          {/* Candidates Table + Selected Candidate Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Candidate List */}
            <div className="lg:col-span-5 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-light-on-surface-variant">
                Candidatures traitées ({candidates.length})
              </div>
              <div className="space-y-2.5">
                {candidates.map((cand) => {
                  const isSelected = activeCandidate?.id === cand.id;
                  return (
                    <button
                      key={cand.id}
                      onClick={() => setSelectedCandidateId(cand.id)}
                      className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer space-y-2 ${
                        isSelected
                          ? 'bg-light-secondary-container/30 border-light-primary shadow-sm'
                          : 'bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded bg-light-surface-container font-mono text-[10px] font-bold text-light-primary shrink-0">
                            {cand.anonymizedCode}
                          </span>
                          <span className="text-xs font-bold text-light-on-surface truncate">
                            {cand.candidateRealName}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${stageBadge(
                            cand.stage
                          )}`}
                        >
                          {stageLabel(cand.stage)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant">
                        <span>
                          Match CV : <strong className="text-light-on-surface">{cand.cvMatchResult.overallScore}/100</strong>
                        </span>
                        {cand.psychometricResult && (
                          <span>
                            Tests : <strong className="text-light-on-surface">{cand.psychometricResult.totalDeterministicScore}/100</strong>
                          </span>
                        )}
                        {cand.videoInterviewResult && (
                          <span>
                            Vidéo : <strong className="text-emerald-700">{cand.videoInterviewResult.jobRelevanceScore}/100</strong>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Detailed Audit Inspector */}
            {activeCandidate && (
              <div className="lg:col-span-7 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-light-outline-variant">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-light-primary">
                        {activeCandidate.anonymizedCode}
                      </span>
                      <span className="text-xs text-light-on-surface-variant">
                        ({activeCandidate.candidateRealName} · {activeCandidate.email})
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-light-on-surface font-headline mt-1">
                      Dossier d&apos;Auditabililité, Anonymisation &amp; OSINT
                    </h3>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex flex-col sm:flex-row gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDownloadOriginalCv(activeCandidate)}
                        className="px-2.5 py-1.5 text-[11px] font-semibold bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant rounded-lg flex items-center gap-1.5 cursor-pointer"
                        title="Télécharger le CV du candidat"
                      >
                        <Download className="w-3.5 h-3.5 text-light-primary" />
                        <span>{activeCandidate.cvFileName ? 'Télécharger PDF/CV' : 'Télécharger CV'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadAuditDossier(activeCandidate)}
                        className="px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                        title="Télécharger le CV anonymisé et le rapport d'audit complet"
                      >
                        <FileText className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Rapport Audit</span>
                      </button>
                    </div>

                    <div className="text-right pl-2 border-l border-light-outline-variant">
                      <div className="text-2xl font-extrabold font-mono text-light-primary">
                        {activeCandidate.cvMatchResult.overallScore}/100
                      </div>
                      <div className="text-[10px] text-light-on-surface-variant">Score Blind</div>
                    </div>
                  </div>
                </div>

                {/* Blind Anonymization Proof */}
                <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-light-on-surface flex items-center gap-1.5">
                      <EyeOff className="w-4 h-4 text-light-primary" />
                      <span>CV Anonymisé transmis au moteur IA (Anti-biais)</span>
                    </span>
                    <span className="text-[10px] font-mono text-emerald-700 font-semibold">
                      {activeCandidate.maskedFields.length} champ(s) masqué(s)
                    </span>
                  </div>
                  <p className="text-[11px] text-light-on-surface-variant font-mono bg-white p-2.5 rounded border border-light-outline-variant leading-relaxed">
                    {activeCandidate.anonymizedCvText}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeCandidate.maskedFields.map((field, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-white border border-light-outline-variant text-[10px] text-light-on-surface-variant"
                      >
                        Masqué : {field}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Criterion-by-criterion Explainability */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-light-on-surface">
                    Traçabilité Critère par Critère (Zéro Boîte Noire)
                  </div>
                  <div className="space-y-2">
                    {activeCandidate.cvMatchResult.criterionScores.map((cs, i) => (
                      <div
                        key={i}
                        className={`p-3 rounded-lg border text-xs space-y-1 ${
                          cs.met
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-red-50/60 border-red-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-bold flex items-center gap-1.5">
                            {cs.met ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            )}
                            <span>{cs.criterionLabel}</span>
                          </div>
                          <span className="font-mono text-[11px] font-bold">
                            {cs.score}/100 {cs.isMustHave ? '· ÉLIMINATOIRE' : ''}
                          </span>
                        </div>
                        <div className="text-[11px] text-light-on-surface italic">
                          Citation CV : {cs.cvCitation}
                        </div>
                        <div className="text-[11px] text-light-on-surface-variant">{cs.justification}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Audit Rejection Reason + Polite Draft */}
                {activeCandidate.cvMatchResult.rejectionAuditReason && (
                  <div className="p-4 rounded-lg bg-red-50 border border-red-200 space-y-2">
                    <div className="text-xs font-bold text-red-900 flex items-center gap-1.5">
                      <Scale className="w-4 h-4 text-red-700" />
                      <span>Motif Légal d&apos;Auditabilité du Rejet (Inspection du Travail / CNDP)</span>
                    </div>
                    <p className="text-xs text-red-800">{activeCandidate.cvMatchResult.rejectionAuditReason}</p>
                    {activeCandidate.politeRejectionDraft && (
                      <details className="pt-1">
                        <summary className="text-[11px] font-semibold text-red-900 cursor-pointer hover:underline flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5" />
                          <span>Voir le courrier de rejet poli automatisé prêt à l&apos;envoi</span>
                        </summary>
                        <pre className="mt-2 p-3 rounded bg-white border border-red-200 text-[11px] text-light-on-surface whitespace-pre-wrap font-sans">
                          {activeCandidate.politeRejectionDraft}
                        </pre>
                      </details>
                    )}
                  </div>
                )}

                {/* OSINT Verification Box */}
                <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-light-on-surface flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-light-primary" />
                      <span>Vérification Cohérence Publique (OSINT sous consentement CNDP)</span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-light-outline-variant font-mono text-[10px] font-bold">
                      {activeCandidate.osintVerification.status}
                    </span>
                  </div>
                  <ul className="list-disc pl-5 text-[11px] text-light-on-surface-variant space-y-0.5">
                    {activeCandidate.osintVerification.findings.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                    {activeCandidate.osintVerification.checkedSources.length === 0 && (
                      <li>Aucun contrôle web sans lien public ou consentement.</li>
                    )}
                  </ul>
                </div>

                {/* Next Step CTA */}
                {activeCandidate.stage !== 'rejected_cv' && (
                  <div className="flex justify-end pt-2">
                    <button
                      onClick={() => setActiveTab('stage3_tests')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      <span>Passer à l&apos;Étage 3 (Tests &amp; Mini-Simulation)</span>
                      <Play className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          ÉTAGE 3 : TESTS DÉTERMINISTES (100% MATH) + MINI-SIMULATION MIRASTUDIO
         ========================================================================= */}
      {!isLoading && activeTab === 'stage3_tests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Deterministic Timed QCM */}
          <div className="lg:col-span-7 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-light-outline-variant">
              <div>
                <h2 className="text-base font-bold font-headline text-light-on-surface">
                  Étage 3A — Tests Psychotechniques, Logique &amp; Langues (Notation 100 % Mathématique)
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Candidat actif : <strong>{activeCandidate?.anonymizedCode}</strong> ({activeCandidate?.candidateRealName})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded bg-light-surface-container font-mono text-xs font-bold text-light-primary flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {Math.floor(testTimeLeft / 60)}:{String(testTimeLeft % 60).padStart(2, '0')}
                  </span>
                </span>
                {tabSwitchCount > 0 && (
                  <span className="px-2.5 py-1 rounded bg-red-100 text-red-800 font-mono text-[11px] font-bold">
                    {tabSwitchCount} sortie(s) d&apos;onglet
                  </span>
                )}
              </div>
            </div>

            {!isTestRunning && !activeCandidate?.psychometricResult && (
              <div className="p-6 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-center space-y-3">
                <p className="text-xs text-light-on-surface-variant max-w-lg mx-auto">
                  Ce test chronométré comporte {DETERMINISTIC_QCM_BANK.length} questions calibrées (logique, calcul commercial Loi 69-21, anglais B2/C1, droit du travail 65-99). Le changement d&apos;onglet est surveillé.
                </p>
                <button
                  onClick={() => {
                    setTestAnswers({});
                    setTestTimeLeft(600);
                    setTabSwitchCount(0);
                    setIsTestRunning(true);
                  }}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-light-primary rounded-lg hover:bg-light-primary-container inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Démarrer le Test Chronométré (0 % IA)</span>
                </button>
              </div>
            )}

            {(isTestRunning || activeCandidate?.psychometricResult) && (
              <div className="space-y-4">
                {activeCandidate?.psychometricResult && !isTestRunning && (
                  <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-blue-950">
                        Résultat Déterministe Enregistré : {activeCandidate.psychometricResult.totalDeterministicScore}/100
                      </div>
                      <div className="text-[11px] text-blue-800 font-mono">
                        Logique : {activeCandidate.psychometricResult.logicScore}% · Langues :{' '}
                        {activeCandidate.psychometricResult.languageScore}% · Calcul/Métier :{' '}
                        {activeCandidate.psychometricResult.domainMathScore}%
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setTestAnswers({});
                        setTestTimeLeft(600);
                        setTabSwitchCount(0);
                        setIsTestRunning(true);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-white border border-blue-300 text-blue-900 rounded-lg cursor-pointer"
                    >
                      Repasser l&apos;épreuve
                    </button>
                  </div>
                )}

                {isTestRunning && (
                  <div className="space-y-4">
                    {DETERMINISTIC_QCM_BANK.map((q, idx) => (
                      <div
                        key={q.id}
                        className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono font-bold text-light-primary uppercase">
                            Q{idx + 1} · {q.categoryLabel}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-light-on-surface">{q.prompt}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, optIdx) => {
                            const selected = testAnswers[q.id] === optIdx;
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                onClick={() => setTestAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                                className={`p-2.5 rounded-lg border text-left text-xs transition-all cursor-pointer ${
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

                    <div className="flex justify-end">
                      <button
                        onClick={handleSubmitDeterministicTest}
                        disabled={isSubmittingTest}
                        className="px-5 py-2.5 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer"
                      >
                        {isSubmittingTest ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        <span>Valider &amp; Noter Mathématiquement</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Bridge to MiraStudio Interactive Mini-Simulation */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-6 rounded-xl bg-light-surface-container-lowest border-2 border-light-primary/40 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-primary font-mono text-[10px] font-bold">
                  ÉTAGE 3B · CŒUR MIRASTUDIO
                </span>
                <Sparkles className="w-5 h-5 text-light-primary" />
              </div>
              <h3 className="text-base font-bold text-light-on-surface font-headline">
                Mini-Simulation Tactique MiraStudio (5 à 10 min)
              </h3>
              <p className="text-xs text-light-on-surface-variant leading-relaxed">
                Complétez les tests théoriques par une mise en situation réelle face à un persona adaptatif (négociation client sous tension, arbitrage d’incident technique ou conformité Loi 65-99) avec KPIs déterministes sans hallucination.
              </p>

              {activeCandidate?.simulationScore !== undefined && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-900">Score Simulation Cockpit :</span>
                  <span className="font-mono font-bold text-emerald-800">
                    {activeCandidate.simulationScore}/100
                  </span>
                </div>
              )}

              <button
                onClick={() => {
                  const targetScenario =
                    scenarios.find((s) => s.id === activeJob?.linkedScenarioId) ||
                    scenarios.find((s) => s.moduleType === 'recruitment') ||
                    scenarios[0];
                  if (targetScenario) onStartSimulation(targetScenario);
                }}
                className="w-full py-3 px-4 text-xs font-bold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-base">flight_takeoff</span>
                <span>Lancer la Simulation Métier dans le Cockpit</span>
              </button>

              <button
                onClick={() => setActiveTab('stage4_video')}
                className="w-full py-2.5 px-4 text-xs font-semibold text-light-primary bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant rounded-lg cursor-pointer"
              >
                Continuer vers l&apos;Étage 4 (Entretien Vidéo WebRTC) →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ÉTAGE 4 : ENTRETIEN VIDÉO ASYNCHRONE WEBRTC + BOUCLE FINALISTES
         ========================================================================= */}
      {!isLoading && activeTab === 'stage4_video' && activeCandidate && activeJob && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: WebRTC Video Recorder + Dynamic Questions */}
          <div className="lg:col-span-7 p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-light-outline-variant">
              <div>
                <h2 className="text-base font-bold font-headline text-light-on-surface">
                  Étage 4 — Entretien Vidéo Cadré (10 min) &amp; Analyse Linguistique/RAG
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Questions générées dynamiquement selon les zones d&apos;ombre du CV de{' '}
                  <strong>{activeCandidate.anonymizedCode}</strong>.
                </p>
              </div>
              <button
                onClick={handleToggleCamera}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg flex items-center gap-2 cursor-pointer ${
                  isCameraActive
                    ? 'bg-red-100 text-red-800 border border-red-300'
                    : 'bg-light-primary text-white hover:bg-light-primary-container'
                }`}
              >
                {isCameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                <span>{isCameraActive ? 'Arrêter Caméra WebRTC' : 'Activer Caméra WebRTC'}</span>
              </button>
            </div>

            {/* AI Act / CNDP Ethical Guardrail Banner */}
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>Garde-fou Éthique AI Act &amp; CNDP :</strong> Le cadrage caméra vérifie uniquement l&apos;intégrité anti-triche (présence dans le cadre, 0 changement d&apos;onglet). <strong>Aucune IA ne note les émotions ou la posture faciale</strong> : la note comportementale reste réservée au recruteur humain.
              </span>
            </div>

            {cameraError && (
              <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-[11px]">
                {cameraError}
              </div>
            )}

            {/* WebRTC Video Viewport with Face-Framing Guide */}
            <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video flex items-center justify-center border border-slate-700">
              {isCameraActive && streamRef.current ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <div className="text-center text-slate-300 space-y-2 p-6">
                  <Video className="w-10 h-10 mx-auto text-blue-400 opacity-80" />
                  <div className="text-xs font-semibold">
                    {isCameraActive
                      ? 'Flux WebRTC Simulé Actif — Cadrage Visage Détecté (96%)'
                      : 'Cliquez sur « Activer Caméra WebRTC » pour démarrer le cadrage'}
                  </div>
                </div>
              )}

              {/* Oval Face Framing Overlay */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div
                  className={`w-44 h-56 rounded-full border-2 border-dashed transition-colors ${
                    isCameraActive ? 'border-emerald-400/90' : 'border-slate-500/50'
                  }`}
                />
              </div>

              {/* Telemetry Overlay Badges */}
              <div className="absolute top-3 left-3 flex flex-wrap gap-2">
                <span className="px-2.5 py-1 rounded bg-black/65 text-white font-mono text-[10px] font-semibold backdrop-blur-xs">
                  Cadrage Visage : {isCameraActive ? `${faceFramingScore}% OK` : 'En attente'}
                </span>
                <span
                  className={`px-2.5 py-1 rounded font-mono text-[10px] font-semibold backdrop-blur-xs ${
                    tabSwitchCount > 0 ? 'bg-red-600 text-white' : 'bg-black/65 text-emerald-300'
                  }`}
                >
                  Anti-triche Onglets : {tabSwitchCount} alerte(s)
                </span>
              </div>
            </div>

            {/* Dynamic Questions based on CV Grey Zones */}
            <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant space-y-2">
              <div className="text-xs font-bold text-light-on-surface flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-light-primary" />
                <span>Questions Dynamiques Générées (Ciblées sur les Zones d&apos;Ombre du CV)</span>
              </div>
              <ol className="list-decimal pl-5 text-xs text-light-on-surface-variant space-y-1.5">
                {generateDynamicVideoQuestions(activeCandidate, activeJob).map((q, idx) => (
                  <li key={idx}>{q}</li>
                ))}
              </ol>
            </div>

            {/* Transcript Response Input */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-light-on-surface">
                  Transcription Audio (Whisper / Gemini Live) — Réponse du candidat
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setVideoTranscript(
                      "Sur mon dernier poste, j'ai piloté la renégociation de 4 contrats grands comptes sur l'axe Tanger Med pour un volume de 11M MAD, tout en veillant au strict respect des délais légaux de 60 jours imposés par la Loi 69-21. In English: Whenever a client escalates an SLA issue, I immediately propose an on-site Senior Architect audit within 24 hours rather than eroding net margin."
                    )
                  }
                  className="text-[11px] font-semibold text-light-primary hover:underline cursor-pointer"
                >
                  Insérer un exemple de réponse bilingue FR/EN
                </button>
              </div>
              <textarea
                rows={4}
                value={videoTranscript}
                onChange={(e) => setVideoTranscript(e.target.value)}
                placeholder="Saisissez ou collez la réponse orale transcrite du candidat..."
                className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
              />
              <div className="flex justify-end">
                <button
                  onClick={handleSubmitVideoInterview}
                  disabled={isSubmittingVideo}
                  className="px-5 py-2 text-xs font-semibold text-white bg-light-primary hover:bg-light-primary-container rounded-lg flex items-center gap-2 cursor-pointer"
                >
                  {isSubmittingVideo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Analyser Maîtrise Linguistique &amp; Pertinence RAG</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: AI Decision Aid + Human Recruiter Validation + Top 5 Scheduler */}
          <div className="lg:col-span-5 space-y-4">
            {activeCandidate.videoInterviewResult ? (
              <div className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-light-on-surface font-headline flex items-center gap-2">
                    <FileText className="w-4 h-4 text-light-primary" />
                    <span>Synthèse IA d&apos;Aide à la Décision</span>
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold">
                    Cadrage {activeCandidate.videoInterviewResult.faceFramingIntegrityPct}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                    <div className="text-[10px] text-light-on-surface-variant">Maîtrise Linguistique</div>
                    <div className="text-xl font-extrabold font-mono text-light-primary">
                      {activeCandidate.videoInterviewResult.linguisticFluencyScore}/100
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                    <div className="text-[10px] text-light-on-surface-variant">Pertinence Métier (RAG)</div>
                    <div className="text-xl font-extrabold font-mono text-emerald-700">
                      {activeCandidate.videoInterviewResult.jobRelevanceScore}/100
                    </div>
                  </div>
                </div>

                <p className="text-xs text-light-on-surface leading-relaxed bg-blue-50/50 p-3 rounded-lg border border-blue-200">
                  {activeCandidate.videoInterviewResult.aiDecisionAidSummary}
                </p>

                {/* Timestamped Highlights */}
                {activeCandidate.videoInterviewResult.timestampedHighlights.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-light-on-surface">
                      Extraits Vidéo Horodatés
                    </div>
                    {activeCandidate.videoInterviewResult.timestampedHighlights.map((hl, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-[11px]"
                      >
                        <div className="font-mono font-bold text-light-primary">
                          [{hl.timestamp}] {hl.topic}
                        </div>
                        <div className="italic text-light-on-surface-variant mt-0.5">{hl.quote}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface-variant">
                Soumettez la réponse vidéo à gauche pour obtenir l&apos;analyse linguistique et les extraits horodatés.
              </div>
            )}

            {/* Human Recruiter Behavioral Grade + Calendar Handoff (ATS Loop) */}
            <div className="p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant space-y-4">
              <h3 className="text-sm font-bold text-light-on-surface font-headline flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-light-primary" />
                <span>Note Humaine Finale &amp; Planification (Boucle ATS)</span>
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-light-on-surface block mb-1">
                    Appréciation comportementale Recruteur ({humanScoreInput}/100)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={humanScoreInput}
                    onChange={(e) => setHumanScoreInput(Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <textarea
                  rows={2}
                  value={humanNotesInput}
                  onChange={(e) => setHumanNotesInput(e.target.value)}
                  placeholder="Observations du recruteur humain (aisance relationnelle, fit équipe)..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface"
                />

                <div className="pt-2 border-t border-light-outline-variant space-y-2">
                  <label className="font-semibold text-light-on-surface flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-light-primary" />
                    <span>Créneau Entretien Final Humain (Top 5 Finalistes)</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={slotInput}
                    onChange={(e) => setSlotInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-light-outline-variant bg-light-surface font-mono"
                  />
                </div>

                {activeCandidate.finalInterviewSlot && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono text-[11px] flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>RDV confirmé : {activeCandidate.finalInterviewSlot}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => handleSaveHumanDecision(false)}
                    disabled={isSavingReview}
                    className="py-2 px-3 text-xs font-semibold text-light-on-surface bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant rounded-lg cursor-pointer"
                  >
                    Enregistrer Note
                  </button>
                  <button
                    onClick={() => handleSaveHumanDecision(true)}
                    disabled={isSavingReview}
                    className="py-2 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isSavingReview ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calendar className="w-3.5 h-3.5" />}
                    <span>Planifier RDV Final</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
