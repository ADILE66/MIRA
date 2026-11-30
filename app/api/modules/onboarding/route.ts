import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db-client';
import { resolveAuthContext, enforceTenantIsolation } from '@/lib/auth';
import {
  ONBOARDING_DEFAULT_CHECKLIST,
  ONBOARDING_SOCIAL_ENGINEERING_TRAPS,
} from '@/lib/modules-engine';
import { OnboardingTrack } from '@/lib/types';

export async function GET(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const requestedOrgId = req.nextUrl.searchParams.get('organizationId') || auth.organizationId;
    enforceTenantIsolation(auth, requestedOrgId, 'Parcours Onboarding');

    const tracks = await db.getOnboardingTracks(requestedOrgId);
    return NextResponse.json({ tracks, traps: ONBOARDING_SOCIAL_ENGINEERING_TRAPS });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur chargement parcours Onboarding.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const {
      organizationId,
      employeeName,
      employeeEmail,
      roleTitle = 'Nouveau Collaborateur',
      department = 'Opérations & Conformité',
    } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Création Onboarding');

    if (!employeeName || !employeeEmail) {
      return NextResponse.json({ error: 'Nom et email du collaborateur requis.' }, { status: 400 });
    }

    const track: OnboardingTrack = {
      id: `onb-${Date.now()}`,
      organizationId: targetOrgId,
      employeeName,
      employeeEmail,
      roleTitle,
      department,
      startDate: new Date().toISOString().split('T')[0],
      checklist: ONBOARDING_DEFAULT_CHECKLIST.map((m) => ({ ...m })),
      trapScenariosPassed: [],
      passportIssued: false,
      createdAt: new Date().toISOString(),
    };

    const saved = await db.saveOnboardingTrack(track);
    return NextResponse.json({ success: true, track: saved });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur création parcours Onboarding.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const { organizationId, trackId, milestoneId, trapAnswers } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Mise à jour Onboarding');

    const tracks = await db.getOnboardingTracks(targetOrgId);
    const track = tracks.find((t) => t.id === trackId);
    if (!track) {
      return NextResponse.json({ error: 'Parcours Onboarding introuvable.' }, { status: 404 });
    }

    let updatedChecklist = track.checklist;
    if (milestoneId) {
      updatedChecklist = track.checklist.map((m) =>
        m.id === milestoneId
          ? {
              ...m,
              completed: !m.completed,
              completedAt: !m.completed ? new Date().toISOString() : undefined,
            }
          : m
      );
    }

    let trapScore = track.antiSocialEngineeringScore;
    let passedTraps = track.trapScenariosPassed;

    if (trapAnswers && typeof trapAnswers === 'object') {
      const newlyPassed: string[] = [];
      for (const trap of ONBOARDING_SOCIAL_ENGINEERING_TRAPS) {
        const chosenIdx = trapAnswers[trap.id];
        if (typeof chosenIdx === 'number' && trap.options[chosenIdx]?.isSafe) {
          newlyPassed.push(trap.id);
        }
      }
      passedTraps = newlyPassed;
      trapScore = Math.round(
        (newlyPassed.length / ONBOARDING_SOCIAL_ENGINEERING_TRAPS.length) * 100
      );

      // Auto-complete J30 milestone if all traps passed
      if (trapScore >= 80) {
        updatedChecklist = updatedChecklist.map((m) =>
          m.dayMilestone === 'J30'
            ? { ...m, completed: true, completedAt: new Date().toISOString() }
            : m
        );
      }
    }

    const allMilestonesDone = updatedChecklist.every((m) => m.completed);
    const shouldIssuePassport = allMilestonesDone && (trapScore ?? 0) >= 80;
    const randomHabCode = Math.floor(100 + Math.random() * 899);

    const updatedTrack: OnboardingTrack = {
      ...track,
      checklist: updatedChecklist,
      antiSocialEngineeringScore: trapScore,
      trapScenariosPassed: passedTraps,
      passportIssued: shouldIssuePassport || track.passportIssued,
      passportCode:
        shouldIssuePassport && !track.passportCode
          ? `HAB-DGSSI-CNDP-2026-${randomHabCode}`
          : track.passportCode,
      passportIssuedAt:
        shouldIssuePassport && !track.passportIssuedAt
          ? new Date().toISOString()
          : track.passportIssuedAt,
    };

    const saved = await db.saveOnboardingTrack(updatedTrack);
    return NextResponse.json({ success: true, track: saved });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur mise à jour Onboarding.';
    return NextResponse.json({ error: msg }, { status });
  }
}
