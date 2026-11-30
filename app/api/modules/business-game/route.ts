import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db-client';
import { resolveAuthContext, enforceTenantIsolation } from '@/lib/auth';
import { computeBusinessGameQuarter, MACRO_SHOCK_CATALOG } from '@/lib/modules-engine';
import { BusinessGameTeam, BusinessGameDecision } from '@/lib/types';

export async function GET(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const requestedOrgId = req.nextUrl.searchParams.get('organizationId') || auth.organizationId;
    enforceTenantIsolation(auth, requestedOrgId, 'Cohorte Business Game');

    const cohorts = await db.getBusinessGameCohorts(requestedOrgId);
    return NextResponse.json({ cohorts, availableShocks: MACRO_SHOCK_CATALOG });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur chargement Business Game.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const {
      organizationId,
      cohortId,
      teamId,
      marketingBudgetMad = 500000,
      rdBudgetMad = 600000,
      priceDeltaPct = 2,
      expansionDecision = 'Consolidation Grands Comptes',
      newTeamName,
      newTeamLeader,
      strategyFocus = 'Rentabilité & Cash',
    } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Cohorte Business Game');

    const cohorts = await db.getBusinessGameCohorts(targetOrgId);
    const cohort = cohorts.find((c) => c.id === cohortId) || cohorts[0];
    if (!cohort) {
      return NextResponse.json({ error: 'Cohorte introuvable.' }, { status: 404 });
    }

    // Add new competing team
    if (newTeamName) {
      const createdTeam: BusinessGameTeam = {
        id: `team-${Date.now()}`,
        teamName: newTeamName,
        leaderName: newTeamLeader || auth.user.name,
        strategyFocus,
        currentQuarter: cohort.activeQuarter,
        decisionsHistory: [],
        financials: [
          {
            quarter: 1,
            revenueMad: 11500000,
            grossMarginMad: 4715000,
            grossMarginPct: 41,
            ebitdaMad: 1950000,
            workingCapitalMad: 1700000,
            netCashMad: 5100000,
            marketSharePct: 24.0,
          },
        ],
        overallRankScore: 79,
      };
      cohort.teams = [...cohort.teams, createdTeam];
      const saved = await db.saveBusinessGameCohort(cohort);
      return NextResponse.json({ success: true, cohort: saved, team: createdTeam });
    }

    // Submit quarterly decision for existing team
    const teamIndex = cohort.teams.findIndex((t) => t.id === teamId);
    if (teamIndex === -1) {
      return NextResponse.json({ error: 'Équipe introuvable.' }, { status: 404 });
    }

    if (cohort.isPaused) {
      return NextResponse.json(
        { error: "La session est mise en pause par l'animateur / professeur." },
        { status: 423 }
      );
    }

    const team = cohort.teams[teamIndex];
    const nextQuarterNum = team.financials.length + 1;
    const decision: BusinessGameDecision = {
      quarter: nextQuarterNum,
      marketingBudgetMad: Number(marketingBudgetMad),
      rdBudgetMad: Number(rdBudgetMad),
      priceDeltaPct: Number(priceDeltaPct),
      expansionDecision,
      macroShockApplied: cohort.activeMacroShock?.title,
    };

    const { nextFinancials, newRankScore } = computeBusinessGameQuarter({
      team,
      decision,
      macroShock: cohort.activeMacroShock,
    });

    const updatedTeam: BusinessGameTeam = {
      ...team,
      currentQuarter: nextQuarterNum,
      decisionsHistory: [...team.decisionsHistory, decision],
      financials: [...team.financials, nextFinancials],
      overallRankScore: newRankScore,
    };

    cohort.teams[teamIndex] = updatedTeam;
    if (nextQuarterNum > cohort.activeQuarter && nextQuarterNum <= 4) {
      cohort.activeQuarter = nextQuarterNum;
    }

    const saved = await db.saveBusinessGameCohort(cohort);
    return NextResponse.json({ success: true, cohort: saved, updatedTeam });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur calcul trimestre Business Game.';
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = resolveAuthContext(req);
    const body = await req.json();
    const { organizationId, cohortId, isPaused, shockId, advanceQuarter } = body;

    const targetOrgId = organizationId || auth.organizationId;
    enforceTenantIsolation(auth, targetOrgId, 'Console Animateur Business Game');

    const cohorts = await db.getBusinessGameCohorts(targetOrgId);
    const cohort = cohorts.find((c) => c.id === cohortId) || cohorts[0];
    if (!cohort) {
      return NextResponse.json({ error: 'Cohorte introuvable.' }, { status: 404 });
    }

    if (typeof isPaused === 'boolean') {
      cohort.isPaused = isPaused;
    }

    if (shockId !== undefined) {
      cohort.activeMacroShock =
        shockId === null ? null : MACRO_SHOCK_CATALOG.find((s) => s.id === shockId) || null;
    }

    if (advanceQuarter && cohort.activeQuarter < 4) {
      cohort.activeQuarter += 1;
    }

    const saved = await db.saveBusinessGameCohort(cohort);
    return NextResponse.json({ success: true, cohort: saved });
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status || 500;
    const msg = error instanceof Error ? error.message : 'Erreur console animateur.';
    return NextResponse.json({ error: msg }, { status });
  }
}
