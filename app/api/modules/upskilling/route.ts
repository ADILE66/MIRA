import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db-client';
import { resolveAuthContext, enforceTenantIsolation } from '@/lib/auth';
import { gradeUpskillingT0Quiz } from '@/lib/modules-engine';
import { UpskillingEnrollment } from '@/lib/types';

export async function GET(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const requestedOrgId = req.nextUrl.searchParams.get('organizationId') || auth.organizationId;
    enforceTenantIsolation(auth, requestedOrgId, 'Parcours Upskilling CSF');

    const enrollments = await db.getUpskillingEnrollments(requestedOrgId);
    return NextResponse.json({ enrollments });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur chargement dossiers Upskilling.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const {
      organizationId,
      learnerName,
      learnerEmail,
      department = 'Direction Commerciale & Opérations',
      scenarioId = 'scen-flagship-crisis-sales',
      scenarioTitle = 'Crise Grands Comptes : Menace de Résiliation Maghreb Fret & Logistique',
      answers = {},
    } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Parcours Upskilling CSF');

    const diagnostic = gradeUpskillingT0Quiz(answers);
    const randomCode = Math.floor(1000 + Math.random() * 8999);
    const today = new Date().toISOString().split('T')[0];

    const enrollment: UpskillingEnrollment = {
      id: `upskill-${Date.now()}`,
      organizationId: targetOrgId,
      userId: auth.user.id,
      learnerName: learnerName || auth.user.name,
      learnerEmail: learnerEmail || auth.user.email,
      department,
      scenarioId,
      scenarioTitle,
      t0DiagnosticScore: diagnostic.score,
      t0Weaknesses: diagnostic.weaknesses,
      deltaProgressPct: 0,
      effectiveMinutesLogged: 25,
      attemptsCount: 1,
      certificationStatus: diagnostic.score >= 75 ? 'in_progress' : 'remediation_needed',
      recommendedRemediationIds: diagnostic.recommendedRemediationIds,
      csfDossierCode: `CSF-OFPPT-2026-${randomCode}`,
      attendanceDates: [today],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const saved = await db.saveUpskillingEnrollment(enrollment);
    return NextResponse.json({ success: true, enrollment: saved, diagnostic });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur enregistrement diagnostic T0.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const { organizationId, enrollmentId, t1PostScore, additionalMinutes = 35 } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Dossier Upskilling CSF');

    const all = await db.getUpskillingEnrollments(targetOrgId);
    const existing = all.find((e) => e.id === enrollmentId);
    if (!existing) {
      return NextResponse.json({ error: 'Dossier apprenant introuvable.' }, { status: 404 });
    }

    const newT1 = typeof t1PostScore === 'number' ? t1PostScore : existing.t1PostScore ?? 85;
    const delta = Math.max(0, newT1 - existing.t0DiagnosticScore);
    const today = new Date().toISOString().split('T')[0];
    const dates = existing.attendanceDates.includes(today)
      ? existing.attendanceDates
      : [...existing.attendanceDates, today];

    const updated: UpskillingEnrollment = {
      ...existing,
      t1PostScore: newT1,
      deltaProgressPct: delta,
      effectiveMinutesLogged: existing.effectiveMinutesLogged + Number(additionalMinutes),
      attemptsCount: existing.attemptsCount + 1,
      certificationStatus: newT1 >= 75 ? 'certified_ready' : 'remediation_needed',
      recommendedRemediationIds: newT1 >= 75 ? [] : existing.recommendedRemediationIds,
      attendanceDates: dates,
      updatedAt: new Date().toISOString(),
    };

    const saved = await db.saveUpskillingEnrollment(updated);
    return NextResponse.json({ success: true, enrollment: saved });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur mise à jour progression T1.';
    return NextResponse.json({ error: msg }, { status });
  }
}
