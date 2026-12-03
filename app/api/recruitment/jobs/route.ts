import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db-client';
import { resolveAuthContext, enforceTenantIsolation } from '@/lib/auth';
import { parseJobDescriptionStructured } from '@/lib/recruitment-engine';

export async function GET(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const requestedOrgId = req.nextUrl.searchParams.get('organizationId') || auth.organizationId;
    enforceTenantIsolation(auth, requestedOrgId, 'Fiches de poste');

    const jobs = await db.getJobPostings(requestedOrgId);
    return NextResponse.json({ jobs });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur récupération fiches de poste.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const {
      organizationId,
      title,
      department = 'Direction Métier',
      location = 'Casablanca / Hybride',
      contractType = 'CDI (Loi 65-99)',
      rawDescription,
      linkedScenarioId,
      jobFileName,
      jobFileMimeType,
      jobFileBase64,
    } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Fiche de poste');

    if (!title || !rawDescription) {
      return NextResponse.json(
        { error: 'Le titre et la description du poste sont requis.' },
        { status: 400 }
      );
    }

    const parsedJob = await parseJobDescriptionStructured({
      title,
      department,
      location,
      contractType,
      rawDescription,
      organizationId: targetOrgId,
    });

    if (linkedScenarioId) {
      parsedJob.linkedScenarioId = linkedScenarioId;
    }
    if (jobFileName) parsedJob.jobFileName = jobFileName;
    if (jobFileMimeType) parsedJob.jobFileMimeType = jobFileMimeType;
    if (typeof jobFileBase64 === 'string' && jobFileBase64.length <= 2_000_000) {
      parsedJob.jobFileBase64 = jobFileBase64;
    }

    const saved = await db.createJobPosting(parsedJob);
    return NextResponse.json({
      success: true,
      job: saved,
    });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur création fiche de poste.';
    return NextResponse.json({ error: msg }, { status });
  }
}
