import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db-client';
import { resolveAuthContext, enforceTenantIsolation } from '@/lib/auth';
import { parseJobDescriptionStructured, scanLaw6599Compliance } from '@/lib/recruitment-engine';
import { JobPostingRequirement } from '@/lib/types';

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
      clientContext = '',
      objectivesValidated = false,
      enableOptionalTests = false,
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

    if (clientContext) parsedJob.clientContext = String(clientContext);
    parsedJob.objectivesValidated = Boolean(objectivesValidated);
    if (objectivesValidated) parsedJob.objectivesValidatedAt = new Date().toISOString();
    parsedJob.enableOptionalTests = Boolean(enableOptionalTests);
    parsedJob.isArchived = false;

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

export async function PATCH(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const {
      jobId,
      organizationId,
      title,
      department,
      location,
      contractType,
      rawDescription,
      clientContext,
      mustHaveCriteria,
      niceToHaveCriteria,
      objectivesValidated,
      enableOptionalTests,
      isArchived,
      linkedScenarioId,
    } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Fiche de poste');

    if (!jobId) {
      return NextResponse.json({ error: 'jobId requis.' }, { status: 400 });
    }

    const existing = await db.getJobPostingById(jobId, targetOrgId);
    if (!existing) {
      return NextResponse.json({ error: 'Fiche de poste introuvable.' }, { status: 404 });
    }

    const updates: Partial<JobPostingRequirement> = {};
    if (typeof title === 'string' && title.trim()) updates.title = title.trim();
    if (typeof department === 'string') updates.department = department;
    if (typeof location === 'string') updates.location = location;
    if (contractType) updates.contractType = contractType;
    if (typeof clientContext === 'string') updates.clientContext = clientContext;
    if (typeof linkedScenarioId === 'string') updates.linkedScenarioId = linkedScenarioId || undefined;
    if (typeof enableOptionalTests === 'boolean') updates.enableOptionalTests = enableOptionalTests;
    if (typeof isArchived === 'boolean') updates.isArchived = isArchived;

    if (typeof rawDescription === 'string') {
      updates.rawDescription = rawDescription;
      const compliance = scanLaw6599Compliance(rawDescription);
      updates.complianceGuardrails = {
        ...existing.complianceGuardrails,
        law6599Checked: true,
        blockedDiscriminatoryTerms: compliance.blockedDiscriminatoryTerms,
      };
    }

    if (Array.isArray(mustHaveCriteria)) updates.mustHaveCriteria = mustHaveCriteria;
    if (Array.isArray(niceToHaveCriteria)) updates.niceToHaveCriteria = niceToHaveCriteria;
    if (typeof objectivesValidated === 'boolean') {
      updates.objectivesValidated = objectivesValidated;
      updates.objectivesValidatedAt = objectivesValidated ? new Date().toISOString() : undefined;
    }

    const updated = await db.updateJobPosting(jobId, updates, targetOrgId);
    return NextResponse.json({ success: true, job: updated });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur mise à jour fiche de poste.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const jobId = req.nextUrl.searchParams.get('jobId');
    const targetOrgId = req.nextUrl.searchParams.get('organizationId') || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Fiche de poste');

    if (!jobId) {
      return NextResponse.json({ error: 'jobId requis.' }, { status: 400 });
    }

    const deleted = await db.deleteJobPosting(jobId, targetOrgId);
    if (!deleted) {
      return NextResponse.json({ error: 'Fiche de poste introuvable.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, deletedId: jobId });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur suppression fiche de poste.';
    return NextResponse.json({ error: msg }, { status });
  }
}
