import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db-client';
import { resolveAuthContext, enforceTenantIsolation } from '@/lib/auth';
import {
  generateDynamicVideoQuestions,
  evaluateVideoTranscriptSafely,
} from '@/lib/recruitment-engine';

export async function POST(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const {
      candidateId,
      organizationId,
      transcript,
      durationSeconds = 120,
      faceFramingIntegrityPct = 98,
      tabSwitchCount = 0,
      questionsAsked,
    } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Entretien vidéo');

    if (!candidateId || !transcript) {
      return NextResponse.json(
        { error: 'candidateId et transcription de réponse requis.' },
        { status: 400 }
      );
    }

    const candidate = await db.getCandidateApplicationById(candidateId, targetOrgId);
    if (!candidate) {
      return NextResponse.json({ error: 'Candidat introuvable.' }, { status: 404 });
    }

    const job = await db.getJobPostingById(candidate.jobPostingId, targetOrgId);
    if (!job) {
      return NextResponse.json({ error: 'Fiche de poste associée introuvable.' }, { status: 404 });
    }

    const dynamicQuestions =
      Array.isArray(questionsAsked) && questionsAsked.length > 0
        ? questionsAsked
        : generateDynamicVideoQuestions(candidate, job);

    const evaluation = await evaluateVideoTranscriptSafely({
      transcript,
      job,
      questionsAsked: dynamicQuestions,
    });

    const isFinalistCandidate =
      evaluation.jobRelevanceScore >= 75 && evaluation.linguisticFluencyScore >= 70 && tabSwitchCount < 3;

    const updated = await db.updateCandidateApplication(
      candidateId,
      {
        stage: isFinalistCandidate ? 'finalist' : 'video_completed',
        videoInterviewResult: {
          durationSeconds: Number(durationSeconds),
          faceFramingIntegrityPct: Number(faceFramingIntegrityPct),
          tabSwitchCount: Number(tabSwitchCount),
          dynamicQuestionsAsked: dynamicQuestions,
          transcript,
          ...evaluation,
          completedAt: new Date().toISOString(),
        },
      },
      targetOrgId
    );

    return NextResponse.json({
      success: true,
      candidate: updated,
    });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : "Erreur analyse entretien vidéo.";
    return NextResponse.json({ error: msg }, { status });
  }
}
