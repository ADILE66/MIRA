import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db-client';
import { resolveAuthContext, enforceTenantIsolation } from '@/lib/auth';
import {
  generateDynamicVideoQuestions,
  evaluateVideoTranscriptSafely,
} from '@/lib/recruitment-engine';

function buildQuestionsForCandidate(
  candidate: NonNullable<Awaited<ReturnType<typeof db.getCandidateApplicationById>>>,
  job: NonNullable<Awaited<ReturnType<typeof db.getJobPostingById>>>
): string[] {
  const base = generateDynamicVideoQuestions(candidate, job);
  const topObjectives = job.mustHaveCriteria.slice(0, 2).map((c) => c.label).join(' et ');
  const contextNote = job.clientContext
    ? `Contexte client : « ${job.clientContext} ». Comment adapteriez-vous votre approche dès les 30 premiers jours ?`
    : `Parmi les objectifs prioritaires du poste (${topObjectives || job.title}), lequel maîtrisez-vous le mieux et avec quel résultat concret ?`;

  return [...base.slice(0, 2), contextNote, base[base.length - 1]].slice(0, 4);
}

export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('token')?.trim();
    if (!token) {
      return NextResponse.json({ error: 'Jeton d’entretien manquant.' }, { status: 400 });
    }

    const candidate = await db.getCandidateByInterviewToken(token);
    if (!candidate) {
      return NextResponse.json({ error: 'Lien d’entretien invalide ou expiré.' }, { status: 404 });
    }

    const job = await db.getJobPostingById(candidate.jobPostingId, candidate.organizationId);
    if (!job) {
      return NextResponse.json({ error: 'Fiche de poste associée introuvable.' }, { status: 404 });
    }

    const questions = buildQuestionsForCandidate(candidate, job);
    const firstName = (candidate.candidateRealName || 'Candidat').split(' ')[0];

    return NextResponse.json({
      session: {
        token,
        candidateFirstName: firstName,
        anonymizedCode: candidate.anonymizedCode,
        completed: Boolean(candidate.videoInterviewResult),
        completedAt: candidate.videoInterviewResult?.completedAt,
        questions,
        job: {
          title: job.title,
          department: job.department,
          location: job.location,
          contractType: job.contractType,
          clientContext: job.clientContext || '',
        },
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Erreur chargement session entretien IA.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      action = 'submit_interview',
      token,
      candidateId,
      organizationId,
      answers,
      transcript: rawTranscript,
      durationSeconds = 180,
      faceFramingIntegrityPct = 98,
      tabSwitchCount = 0,
    } = body;

    if (action === 'ensure_token') {
      const auth = resolveAuthContext(req);
      const targetOrgId = organizationId || auth.organizationId;
      enforceTenantIsolation(auth, targetOrgId, 'Entretien IA');

      if (!candidateId) {
        return NextResponse.json({ error: 'candidateId requis.' }, { status: 400 });
      }
      const existing = await db.getCandidateApplicationById(candidateId, targetOrgId);
      if (!existing) {
        return NextResponse.json({ error: 'Candidat introuvable.' }, { status: 404 });
      }
      if (existing.interviewInviteToken) {
        return NextResponse.json({ success: true, token: existing.interviewInviteToken, candidate: existing });
      }
      const newToken = `ent-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const updated = await db.updateCandidateApplication(
        candidateId,
        { interviewInviteToken: newToken },
        targetOrgId
      );
      return NextResponse.json({ success: true, token: newToken, candidate: updated });
    }

    // Submit remote AI interview (either public token or authenticated recruiter preview)
    let candidate = null;
    if (typeof token === 'string' && token.trim()) {
      candidate = await db.getCandidateByInterviewToken(token.trim());
      if (!candidate) {
        return NextResponse.json({ error: 'Lien d’entretien invalide.' }, { status: 404 });
      }
    } else if (typeof candidateId === 'string' && candidateId.trim()) {
      const auth = resolveAuthContext(req);
      const targetOrgId = organizationId || auth.organizationId;
      enforceTenantIsolation(auth, targetOrgId, 'Entretien IA');
      candidate = await db.getCandidateApplicationById(candidateId.trim(), targetOrgId);
    }

    if (!candidate) {
      return NextResponse.json({ error: 'Candidat introuvable.' }, { status: 404 });
    }

    const job = await db.getJobPostingById(candidate.jobPostingId, candidate.organizationId);
    if (!job) {
      return NextResponse.json({ error: 'Fiche de poste introuvable.' }, { status: 404 });
    }

    const questions = buildQuestionsForCandidate(candidate, job);
    const formattedAnswers = Array.isArray(answers)
      ? answers
          .map(
            (a: { question?: string; answer?: string }, i: number) =>
              `Question ${i + 1}: ${a.question || questions[i] || ''}\nRéponse: ${a.answer || ''}`
          )
          .join('\n\n')
      : String(rawTranscript || '');

    if (formattedAnswers.trim().length < 15) {
      return NextResponse.json(
        { error: 'Veuillez répondre aux questions avant de soumettre votre entretien.' },
        { status: 400 }
      );
    }

    const evaluation = await evaluateVideoTranscriptSafely({
      transcript: formattedAnswers,
      job,
      questionsAsked: questions,
    });

    const isQualified =
      evaluation.jobRelevanceScore >= 70 &&
      evaluation.linguisticFluencyScore >= 65 &&
      Number(tabSwitchCount) < 3;

    const updated = await db.updateCandidateApplication(
      candidate.id,
      {
        stage: isQualified ? 'finalist' : 'video_completed',
        workflowMeta: {
          ...(candidate.workflowMeta || {}),
          candidateReplyStatus: candidate.workflowMeta?.candidateReplyStatus || 'pending',
          candidateReplyType: isQualified ? 'invite_client_rdv' : 'rejection',
        },
        videoInterviewResult: {
          durationSeconds: Number(durationSeconds),
          faceFramingIntegrityPct: Number(faceFramingIntegrityPct),
          tabSwitchCount: Number(tabSwitchCount),
          dynamicQuestionsAsked: questions,
          transcript: formattedAnswers,
          ...evaluation,
          completedAt: new Date().toISOString(),
        },
      },
      candidate.organizationId
    );

    return NextResponse.json({
      success: true,
      qualified: isQualified,
      evaluation: updated?.videoInterviewResult,
      candidate: updated,
    });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur soumission entretien IA.';
    return NextResponse.json({ error: msg }, { status });
  }
}
