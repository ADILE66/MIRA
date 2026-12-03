'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Briefcase,
  Database,
  Filter,
  Video,
  Award,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  JobPostingRequirement,
  CandidateApplication,
  ScenarioDefinition,
} from '@/lib/types';
import Step1JobAndObjectives from './recruitment/Step1JobAndObjectives';
import Step2CvPoolAndUpload from './recruitment/Step2CvPoolAndUpload';
import Step3FirstScreening from './recruitment/Step3FirstScreening';
import Step4AiInterview from './recruitment/Step4AiInterview';
import Step5ClientAndActions from './recruitment/Step5ClientAndActions';

interface RecruitmentPipelineViewProps {
  organizationId: string;
  scenarios: ScenarioDefinition[];
  onStartSimulation: (scenario: ScenarioDefinition) => void;
}

type RecruitmentStep =
  | 'step1_job'
  | 'step2_cv'
  | 'step3_screen'
  | 'step4_interview'
  | 'step5_client';

export default function RecruitmentPipelineView({
  organizationId,
  scenarios,
  onStartSimulation,
}: RecruitmentPipelineViewProps) {
  const [activeStep, setActiveStep] = useState<RecruitmentStep>('step1_job');
  const [jobs, setJobs] = useState<JobPostingRequirement[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [candidates, setCandidates] = useState<CandidateApplication[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const notify = (type: 'success' | 'error', msg: string) => {
    setBanner({ type, msg });
  };

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      setIsLoading(true);
      try {
        const [jobsRes, candRes] = await Promise.all([
          fetch(`/api/recruitment/jobs?organizationId=${encodeURIComponent(organizationId)}`),
          fetch(`/api/recruitment/candidates?organizationId=${encodeURIComponent(organizationId)}`),
        ]);
        const jobsData = await jobsRes.json();
        const candData = await candRes.json();
        if (!active) return;

        if (jobsRes.ok && Array.isArray(jobsData.jobs)) {
          setJobs(jobsData.jobs);
          setSelectedJobId((prev) =>
            prev && jobsData.jobs.some((j: JobPostingRequirement) => j.id === prev)
              ? prev
              : jobsData.jobs[0]?.id || ''
          );
        }
        if (candRes.ok && Array.isArray(candData.candidates)) {
          setCandidates(candData.candidates);
        }
      } catch {
        if (active) setBanner({ type: 'error', msg: 'Impossible de charger les données Recrutement.' });
      } finally {
        if (active) setIsLoading(false);
      }
    };
    loadData();
    return () => {
      active = false;
    };
  }, [organizationId]);

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || jobs[0] || null,
    [jobs, selectedJobId]
  );

  const jobCandidates = useMemo(
    () => (activeJob ? candidates.filter((c) => c.jobPostingId === activeJob.id) : []),
    [candidates, activeJob]
  );

  const nonArchivedJobCandidates = useMemo(
    () => jobCandidates.filter((c) => !c.workflowMeta?.isArchived && c.stage !== 'archived'),
    [jobCandidates]
  );

  const retainedCount = useMemo(
    () =>
      nonArchivedJobCandidates.filter(
        (c) => c.stage !== 'rejected_cv' && c.stage !== 'rejected_tests'
      ).length,
    [nonArchivedJobCandidates]
  );

  const qualifiedCount = useMemo(
    () =>
      nonArchivedJobCandidates.filter((c) =>
        ['finalist', 'proposed_client', 'scheduled'].includes(c.stage)
      ).length,
    [nonArchivedJobCandidates]
  );

  const handleJobCreated = (job: JobPostingRequirement) => {
    setJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
    setSelectedJobId(job.id);
  };

  const handleJobUpdated = (updated: JobPostingRequirement) => {
    setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
  };

  const handleCandidateAdded = (cand: CandidateApplication) => {
    setCandidates((prev) => [cand, ...prev.filter((c) => c.id !== cand.id)]);
    setSelectedCandidateId(cand.id);
  };

  const handleCandidateUpdated = (updated: CandidateApplication) => {
    setCandidates((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const steps = [
    {
      id: 'step1_job' as RecruitmentStep,
      num: 1,
      title: 'Poste & Objectifs',
      sub: activeJob?.objectivesValidated ? 'Objectifs validés' : `${jobs.length} poste(s)`,
      icon: Briefcase,
    },
    {
      id: 'step2_cv' as RecruitmentStep,
      num: 2,
      title: 'Base CV & Import',
      sub: `${nonArchivedJobCandidates.length} CV sur le poste`,
      icon: Database,
    },
    {
      id: 'step3_screen' as RecruitmentStep,
      num: 3,
      title: '1er Tri',
      sub: `${retainedCount} retenu(s)`,
      icon: Filter,
    },
    {
      id: 'step4_interview' as RecruitmentStep,
      num: 4,
      title: 'Entretien IA',
      sub: `${qualifiedCount} qualifié(s)`,
      icon: Video,
    },
    {
      id: 'step5_client' as RecruitmentStep,
      num: 5,
      title: 'Client, RDV & Suivi',
      sub: 'Rapport · Réponses · Archive',
      icon: Award,
    },
  ];

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Clean Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-light-outline-variant">
        <div>
          <h1 className="text-2xl font-bold font-headline text-light-on-surface tracking-tight">
            Recrutement Guidé
          </h1>
          <p className="text-xs text-light-on-surface-variant">
            Parcours en 5 étapes : Poste &amp; objectifs → Base CV → 1er tri → Entretien IA → Client, RDV &amp; suivi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeJob && (
            <div className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-xs">
              <span className="text-light-on-surface-variant">Poste : </span>
              <strong className="text-light-on-surface">{activeJob.title}</strong>
            </div>
          )}
          <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Loi 65-99 &amp; CNDP 09-08</span>
          </span>
        </div>
      </div>

      {/* Simple Notification Banner */}
      {banner && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{banner.msg}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="font-bold hover:underline cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Fluid 5-Step Progress Navigation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {steps.map((s) => {
          const Icon = s.icon;
          const isActive = activeStep === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveStep(s.id)}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                isActive
                  ? 'bg-light-primary text-white border-light-primary shadow-sm'
                  : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-primary/50'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                  isActive ? 'bg-white/20 text-white' : 'bg-light-secondary-container text-light-primary'
                }`}
              >
                {s.num}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold truncate flex items-center gap-1.5">
                  <span>{s.title}</span>
                </div>
                <div
                  className={`text-[11px] truncate ${
                    isActive ? 'text-white/80' : 'text-light-on-surface-variant'
                  }`}
                >
                  {s.sub}
                </div>
              </div>
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white/90' : 'text-light-primary/60'}`} />
            </button>
          );
        })}
      </div>

      {/* Loading State */}
      {isLoading ? (
        <div className="p-12 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center gap-3 text-xs font-semibold text-light-on-surface-variant">
          <Loader2 className="w-5 h-5 animate-spin text-light-primary" />
          <span>Chargement de votre espace Recrutement...</span>
        </div>
      ) : (
        <>
          {!activeJob && activeStep !== 'step1_job' && (
            <div className="p-10 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant text-center space-y-3">
              <div className="text-sm font-bold text-light-on-surface">
                Aucune fiche de poste active
              </div>
              <p className="text-xs text-light-on-surface-variant">
                Commencez par importer ou créer une fiche de poste à l&apos;Étape 1 pour lancer le pipeline.
              </p>
              <button
                type="button"
                onClick={() => setActiveStep('step1_job')}
                className="px-4 py-2 text-xs font-semibold text-white bg-light-primary rounded-lg cursor-pointer"
              >
                Aller à l&apos;Étape 1 : Poste &amp; Objectifs
              </button>
            </div>
          )}

          {activeStep === 'step1_job' && (
            <Step1JobAndObjectives
              organizationId={organizationId}
              jobs={jobs}
              activeJob={activeJob}
              scenarios={scenarios}
              onSelectJob={setSelectedJobId}
              onJobCreated={handleJobCreated}
              onJobUpdated={handleJobUpdated}
              onProceedToStep2={() => setActiveStep('step2_cv')}
              onNotify={notify}
            />
          )}

          {activeStep === 'step2_cv' && activeJob && (
            <Step2CvPoolAndUpload
              organizationId={organizationId}
              activeJob={activeJob}
              allCandidates={candidates}
              jobCandidates={nonArchivedJobCandidates}
              onCandidateAdded={handleCandidateAdded}
              onProceedToStep3={() => setActiveStep('step3_screen')}
              onNotify={notify}
            />
          )}

          {activeStep === 'step3_screen' && activeJob && (
            <Step3FirstScreening
              organizationId={organizationId}
              jobTitle={activeJob.title}
              candidates={jobCandidates}
              selectedCandidateId={selectedCandidateId}
              onSelectCandidate={setSelectedCandidateId}
              onCandidateUpdated={handleCandidateUpdated}
              onProceedToStep4={() => setActiveStep('step4_interview')}
              onNotify={notify}
            />
          )}

          {activeStep === 'step4_interview' && activeJob && (
            <Step4AiInterview
              organizationId={organizationId}
              activeJob={activeJob}
              candidates={jobCandidates}
              selectedCandidateId={selectedCandidateId}
              scenarios={scenarios}
              onSelectCandidate={setSelectedCandidateId}
              onCandidateUpdated={handleCandidateUpdated}
              onStartSimulation={onStartSimulation}
              onProceedToStep5={() => setActiveStep('step5_client')}
              onNotify={notify}
            />
          )}

          {activeStep === 'step5_client' && activeJob && (
            <Step5ClientAndActions
              organizationId={organizationId}
              activeJob={activeJob}
              candidates={jobCandidates}
              onCandidateUpdated={handleCandidateUpdated}
              onJobUpdated={handleJobUpdated}
              onNotify={notify}
            />
          )}
        </>
      )}
    </div>
  );
}
