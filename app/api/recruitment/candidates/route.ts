import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db-client';
import { resolveAuthContext, enforceTenantIsolation } from '@/lib/auth';
import { anonymizeCandidateCv, matchAnonymizedCv } from '@/lib/recruitment-engine';
import { CandidateApplication } from '@/lib/types';

export async function GET(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const requestedOrgId = req.nextUrl.searchParams.get('organizationId') || auth.organizationId;
    const jobPostingId = req.nextUrl.searchParams.get('jobPostingId') || undefined;
    enforceTenantIsolation(auth, requestedOrgId, 'Candidatures');

    const candidates = await db.getCandidateApplications(requestedOrgId, jobPostingId);
    return NextResponse.json({ candidates });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur récupération candidatures.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const {
      organizationId,
      jobPostingId,
      candidateRealName,
      email,
      phone = '',
      linkedinUrl = '',
      rawCvText,
      cndpConsentAccepted,
      cvFileName,
      cvFileMimeType,
      cvFileBase64,
    } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Candidature');

    if (!cndpConsentAccepted) {
      return NextResponse.json(
        {
          error:
            'Conformité CNDP Loi 09-08 : le consentement explicite du candidat est obligatoire avant tout traitement ou vérification OSINT.',
        },
        { status: 400 }
      );
    }

    if (!jobPostingId || !candidateRealName || !email || !rawCvText) {
      return NextResponse.json(
        { error: 'Fiche de poste, nom, email et contenu du CV sont obligatoires.' },
        { status: 400 }
      );
    }

    const job = await db.getJobPostingById(jobPostingId, targetOrgId);
    if (!job) {
      return NextResponse.json({ error: 'Fiche de poste introuvable.' }, { status: 404 });
    }

    // 1. Blind Anonymization BEFORE LLM scoring (Anti-biais)
    const { anonymizedCvText, maskedFields } = anonymizeCandidateCv({
      rawCvText,
      candidateRealName,
      email,
      phone,
    });

    // 2. Semantic Matching with strict CV citations + CNDP-compliant OSINT check
    const { cvMatchResult, osintVerification, politeRejectionDraft } = await matchAnonymizedCv({
      anonymizedCvText,
      job,
      linkedinUrl,
      cndpConsentAccepted: Boolean(cndpConsentAccepted),
    });

    const randomNum = Math.floor(100 + Math.random() * 899);
    const newApplication: CandidateApplication = {
      id: `cand-${Date.now()}`,
      jobPostingId: job.id,
      organizationId: targetOrgId,
      anonymizedCode: `CAND-2026-${randomNum}`,
      candidateRealName,
      email,
      phone,
      linkedinUrl: linkedinUrl || undefined,
      cndpConsentAccepted: Boolean(cndpConsentAccepted),
      cndpConsentTimestamp: new Date().toISOString(),
      rawCvText,
      anonymizedCvText,
      maskedFields,
      cvFileName: cvFileName || undefined,
      cvFileMimeType: cvFileMimeType || undefined,
      cvFileBase64:
        typeof cvFileBase64 === 'string' && cvFileBase64.length <= 2_000_000
          ? cvFileBase64
          : undefined,
      stage: cvMatchResult.passedMustHaves && cvMatchResult.overallScore >= 60 ? 'cv_screened' : 'rejected_cv',
      cvMatchResult,
      osintVerification,
      politeRejectionDraft,
      createdAt: new Date().toISOString(),
    };

    const saved = await db.createCandidateApplication(newApplication);
    return NextResponse.json({
      success: true,
      candidate: saved,
    });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur traitement CV.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const {
      candidateId,
      organizationId,
      stage,
      finalInterviewSlot,
      humanRecruiterScore,
      humanRecruiterNotes,
      simulationSessionId,
      simulationScore,
    } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Candidature');

    if (!candidateId) {
      return NextResponse.json({ error: 'candidateId requis.' }, { status: 400 });
    }

    const existing = await db.getCandidateApplicationById(candidateId, targetOrgId);
    if (!existing) {
      return NextResponse.json({ error: 'Candidat introuvable.' }, { status: 404 });
    }

    const updates: Partial<CandidateApplication> = {};
    if (stage) updates.stage = stage;
    if (finalInterviewSlot) {
      updates.finalInterviewSlot = finalInterviewSlot;
      updates.stage = 'scheduled';
    }
    if (simulationSessionId) updates.simulationSessionId = simulationSessionId;
    if (typeof simulationScore === 'number') updates.simulationScore = simulationScore;

    if (existing.videoInterviewResult && (humanRecruiterScore !== undefined || humanRecruiterNotes !== undefined)) {
      updates.videoInterviewResult = {
        ...existing.videoInterviewResult,
        humanRecruiterScore: humanRecruiterScore ?? existing.videoInterviewResult.humanRecruiterScore,
        humanRecruiterNotes: humanRecruiterNotes ?? existing.videoInterviewResult.humanRecruiterNotes,
      };
      if (!updates.stage && (humanRecruiterScore ?? 0) >= 75) {
        updates.stage = 'finalist';
      }
    }

    const updated = await db.updateCandidateApplication(candidateId, updates, targetOrgId);
    return NextResponse.json({ success: true, candidate: updated });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur mise à jour candidature.';
    return NextResponse.json({ error: msg }, { status });
  }
}
