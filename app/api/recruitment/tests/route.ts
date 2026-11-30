import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db-client';
import { resolveAuthContext, enforceTenantIsolation } from '@/lib/auth';
import { gradeDeterministicQcm } from '@/lib/recruitment-engine';

export async function POST(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const {
      candidateId,
      organizationId,
      answers = {},
      timeSpentSeconds = 180,
      tabSwitchViolations = 0,
    } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Tests psychotechniques');

    if (!candidateId) {
      return NextResponse.json({ error: 'candidateId requis.' }, { status: 400 });
    }

    const existing = await db.getCandidateApplicationById(candidateId, targetOrgId);
    if (!existing) {
      return NextResponse.json({ error: 'Candidat introuvable.' }, { status: 404 });
    }

    const graded = gradeDeterministicQcm(answers);
    const passed = graded.totalDeterministicScore >= 60 && tabSwitchViolations < 3;

    const updated = await db.updateCandidateApplication(
      candidateId,
      {
        stage: passed ? 'tests_passed' : 'rejected_tests',
        psychometricResult: {
          ...graded,
          timeSpentSeconds: Number(timeSpentSeconds),
          tabSwitchViolations: Number(tabSwitchViolations),
          completedAt: new Date().toISOString(),
        },
        politeRejectionDraft: !passed
          ? `Bonjour,\n\nNous vous remercions pour le temps consacré aux épreuves de logique et langues.\n\nVotre score global aux tests chronométrés (${graded.totalDeterministicScore}/100${
              tabSwitchViolations >= 3 ? ` — ${tabSwitchViolations} alertes de changement d'onglet détectées` : ''
            }) n'atteint pas le seuil minimal requis de 60/100 pour cette campagne.\n\nBien cordialement,\nL'équipe Talent Acquisition`
          : existing.politeRejectionDraft,
      },
      targetOrgId
    );

    return NextResponse.json({
      success: true,
      passed,
      result: updated?.psychometricResult,
      candidate: updated,
    });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur notation tests déterministes.';
    return NextResponse.json({ error: msg }, { status });
  }
}
