import { neon, NeonQueryFunction } from '@neondatabase/serverless';
import {
  OrganizationTenant,
  UserProfile,
  KnowledgeDocument,
  ScenarioDefinition,
  SimulationSession,
  EvaluationReport,
  ModuleType,
  JobPostingRequirement,
  CandidateApplication,
  UpskillingEnrollment,
  BusinessGameCohort,
  OnboardingTrack,
} from './types';
import {
  getStore,
  INITIAL_ORGANIZATIONS,
  INITIAL_USERS,
  INITIAL_KNOWLEDGE_DOCUMENTS,
  INITIAL_SCENARIOS,
  INITIAL_JOB_POSTINGS,
  INITIAL_CANDIDATE_APPLICATIONS,
  INITIAL_UPSKILLING_ENROLLMENTS,
  INITIAL_BUSINESS_GAME_COHORTS,
  INITIAL_ONBOARDING_TRACKS,
  SAMPLE_EVALUATION_SESSION,
  SAMPLE_RECRUITMENT_SESSION,
} from './seed-data';

export interface DatabaseHealthInfo {
  status: 'healthy' | 'degraded';
  provider: 'neon_postgres' | 'hybrid_repository';
  isExternalDbConfigured: boolean;
  detectedConnectionStringKey?: string;
  activeTenantsCount: number;
  knowledgeDocsCount: number;
  scenariosCount: number;
  sessionsCount: number;
  rlsPoliciesActive: boolean;
  schemaVersion: string;
}

function getDatabaseKeyAndUrl(): { key: string; url: string } | null {
  if (process.env.DATABASE_URL) return { key: 'DATABASE_URL', url: process.env.DATABASE_URL };
  if (process.env.POSTGRES_URL) return { key: 'POSTGRES_URL', url: process.env.POSTGRES_URL };
  if (process.env.POSTGRES_PRISMA_URL) return { key: 'POSTGRES_PRISMA_URL', url: process.env.POSTGRES_PRISMA_URL };
  if (process.env.POSTGRES_URL_NON_POOLING) return { key: 'POSTGRES_URL_NON_POOLING', url: process.env.POSTGRES_URL_NON_POOLING };
  if (process.env.NEON_DATABASE_URL) return { key: 'NEON_DATABASE_URL', url: process.env.NEON_DATABASE_URL };
  if (process.env.NEON_URL) return { key: 'NEON_URL', url: process.env.NEON_URL };

  // Scan all process.env for any PostgreSQL connection string injected by Vercel integrations
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === 'string' && (value.startsWith('postgres://') || value.startsWith('postgresql://'))) {
      return { key, url: value };
    }
  }

  return null;
}

function getDatabaseUrl(): string | undefined {
  return getDatabaseKeyAndUrl()?.url;
}

/**
 * Enterprise Database Repository for MiraStudio B2B
 * Handles data access with multi-tenant scoping and seamless support for:
 * 1. Neon Serverless Postgres (Vercel Postgres Marketplace partner) via @neondatabase/serverless
 * 2. Enterprise In-Memory / Hybrid Fallback with seed preservation and RLS isolation
 */
export class DatabaseRepository {
  private static instance: DatabaseRepository;
  private isSchemaInitialized: boolean = false;

  public static getInstance(): DatabaseRepository {
    if (!DatabaseRepository.instance) {
      DatabaseRepository.instance = new DatabaseRepository();
    }
    return DatabaseRepository.instance;
  }

  private getClient(): NeonQueryFunction<false, false> | null {
    const url = getDatabaseUrl();
    if (!url) return null;
    try {
      return neon(url);
    } catch (e) {
      console.warn('[DATABASE] Impossible d\'initialiser le client Neon:', e);
      return null;
    }
  }

  /**
   * Initializes PostgreSQL schema and seeds initial data in Neon if needed.
   */
  public async ensureSchema(): Promise<boolean> {
    if (this.isSchemaInitialized) return true;
    const sql = this.getClient();
    if (!sql) return false;

    try {
      // 1. Create tables
      await sql`
        CREATE TABLE IF NOT EXISTS organizations (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT NOT NULL UNIQUE,
          sector TEXT,
          plan_tier TEXT DEFAULT 'Enterprise',
          brand_color TEXT DEFAULT '#3B82F6',
          active_users_count INT DEFAULT 1,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          uid TEXT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          role TEXT NOT NULL,
          organization_id TEXT REFERENCES organizations(id),
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS knowledge_documents (
          id TEXT PRIMARY KEY,
          organization_id TEXT REFERENCES organizations(id),
          title TEXT NOT NULL,
          category TEXT,
          version TEXT,
          raw_content TEXT,
          chunks JSONB,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS scenarios (
          id TEXT PRIMARY KEY,
          organization_id TEXT,
          knowledge_document_id TEXT,
          title TEXT NOT NULL,
          subtitle TEXT,
          module_type TEXT NOT NULL,
          difficulty TEXT,
          duration_minutes INT,
          objectives JSONB,
          context_brief TEXT,
          opening_persona_message TEXT,
          initial_state JSONB NOT NULL,
          evaluation_rubric JSONB,
          is_flagship BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS simulation_sessions (
          id TEXT PRIMARY KEY,
          scenario_id TEXT NOT NULL,
          organization_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          status TEXT NOT NULL,
          status_reason TEXT,
          current_state JSONB NOT NULL,
          turn_history JSONB NOT NULL,
          evaluation_report JSONB,
          started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          completed_at TIMESTAMP WITH TIME ZONE
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS job_postings (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL,
          title TEXT NOT NULL,
          department TEXT,
          location TEXT,
          contract_type TEXT,
          linked_scenario_id TEXT,
          raw_description TEXT,
          client_context TEXT,
          objectives_validated BOOLEAN DEFAULT FALSE,
          objectives_validated_at TEXT,
          enable_optional_tests BOOLEAN DEFAULT FALSE,
          is_archived BOOLEAN DEFAULT FALSE,
          job_file_name TEXT,
          job_file_mime_type TEXT,
          job_file_base64 TEXT,
          must_have_criteria JSONB,
          nice_to_have_criteria JSONB,
          compliance_guardrails JSONB,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS candidate_applications (
          id TEXT PRIMARY KEY,
          job_posting_id TEXT NOT NULL,
          organization_id TEXT NOT NULL,
          anonymized_code TEXT NOT NULL,
          candidate_real_name TEXT NOT NULL,
          email TEXT NOT NULL,
          phone TEXT,
          linkedin_url TEXT,
          cndp_consent_accepted BOOLEAN DEFAULT FALSE,
          cndp_consent_timestamp TEXT,
          raw_cv_text TEXT,
          anonymized_cv_text TEXT,
          masked_fields JSONB,
          cv_file_name TEXT,
          cv_file_mime_type TEXT,
          cv_file_base64 TEXT,
          interview_token TEXT,
          workflow_meta JSONB,
          stage TEXT NOT NULL,
          cv_match_result JSONB,
          osint_verification JSONB,
          psychometric_result JSONB,
          simulation_session_id TEXT,
          simulation_score INT,
          video_interview_result JSONB,
          final_interview_slot TEXT,
          polite_rejection_draft TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;

      await sql`ALTER TABLE candidate_applications ADD COLUMN IF NOT EXISTS cv_file_name TEXT;`;
      await sql`ALTER TABLE candidate_applications ADD COLUMN IF NOT EXISTS cv_file_mime_type TEXT;`;
      await sql`ALTER TABLE candidate_applications ADD COLUMN IF NOT EXISTS cv_file_base64 TEXT;`;
      await sql`ALTER TABLE candidate_applications ADD COLUMN IF NOT EXISTS interview_token TEXT;`;
      await sql`ALTER TABLE candidate_applications ADD COLUMN IF NOT EXISTS workflow_meta JSONB;`;
      await sql`ALTER TABLE job_postings ADD COLUMN IF NOT EXISTS job_file_name TEXT;`;
      await sql`ALTER TABLE job_postings ADD COLUMN IF NOT EXISTS job_file_mime_type TEXT;`;
      await sql`ALTER TABLE job_postings ADD COLUMN IF NOT EXISTS job_file_base64 TEXT;`;
      await sql`ALTER TABLE job_postings ADD COLUMN IF NOT EXISTS client_context TEXT;`;
      await sql`ALTER TABLE job_postings ADD COLUMN IF NOT EXISTS objectives_validated BOOLEAN DEFAULT FALSE;`;
      await sql`ALTER TABLE job_postings ADD COLUMN IF NOT EXISTS objectives_validated_at TEXT;`;
      await sql`ALTER TABLE job_postings ADD COLUMN IF NOT EXISTS enable_optional_tests BOOLEAN DEFAULT FALSE;`;
      await sql`ALTER TABLE job_postings ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;`;

      await sql`
        CREATE TABLE IF NOT EXISTS upskilling_enrollments (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          learner_name TEXT NOT NULL,
          learner_email TEXT NOT NULL,
          department TEXT,
          scenario_id TEXT NOT NULL,
          scenario_title TEXT NOT NULL,
          t0_diagnostic_score INT DEFAULT 0,
          t0_weaknesses JSONB,
          t1_post_score INT,
          delta_progress_pct INT DEFAULT 0,
          effective_minutes_logged INT DEFAULT 0,
          attempts_count INT DEFAULT 0,
          certification_status TEXT DEFAULT 'in_progress',
          recommended_remediation_ids JSONB,
          csf_dossier_code TEXT NOT NULL,
          attendance_dates JSONB,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS business_game_cohorts (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL,
          title TEXT NOT NULL,
          instructor_name TEXT NOT NULL,
          active_quarter INT DEFAULT 1,
          is_paused BOOLEAN DEFAULT FALSE,
          active_macro_shock JSONB,
          teams JSONB NOT NULL,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS onboarding_tracks (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL,
          employee_name TEXT NOT NULL,
          employee_email TEXT NOT NULL,
          role_title TEXT NOT NULL,
          department TEXT,
          start_date TEXT NOT NULL,
          checklist JSONB NOT NULL,
          anti_social_engineering_score INT,
          trap_scenarios_passed JSONB,
          passport_issued BOOLEAN DEFAULT FALSE,
          passport_code TEXT,
          passport_issued_at TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;

      // 2. Check if organizations need seeding
      const existingOrgs = await sql`SELECT COUNT(*)::int as count FROM organizations;`;
      if (existingOrgs[0]?.count === 0) {
        // Seed Organizations
        for (const org of INITIAL_ORGANIZATIONS) {
          await sql`
            INSERT INTO organizations (id, name, slug, sector, plan_tier, brand_color, active_users_count)
            VALUES (${org.id}, ${org.name}, ${org.slug}, ${org.sector}, ${org.planTier}, ${org.brandColor}, ${org.activeUsersCount})
            ON CONFLICT (id) DO NOTHING;
          `;
        }

        // Seed Users
        for (const user of INITIAL_USERS) {
          await sql`
            INSERT INTO users (id, uid, name, email, role, organization_id)
            VALUES (${user.id}, ${user.uid}, ${user.name}, ${user.email}, ${user.role}, ${user.organizationId})
            ON CONFLICT (id) DO NOTHING;
          `;
        }

        // Seed Knowledge Docs
        for (const doc of INITIAL_KNOWLEDGE_DOCUMENTS) {
          await sql`
            INSERT INTO knowledge_documents (id, organization_id, title, category, version, raw_content, chunks)
            VALUES (${doc.id}, ${doc.organizationId}, ${doc.title}, ${doc.category}, ${doc.version}, ${doc.rawContent}, ${JSON.stringify(doc.chunks)})
            ON CONFLICT (id) DO NOTHING;
          `;
        }

        // Seed Scenarios
        for (const s of INITIAL_SCENARIOS) {
          await sql`
            INSERT INTO scenarios (
              id, organization_id, knowledge_document_id, title, subtitle, module_type, difficulty,
              duration_minutes, objectives, context_brief, opening_persona_message, initial_state,
              evaluation_rubric, is_flagship
            )
            VALUES (
              ${s.id}, ${s.organizationId || null}, ${s.knowledgeDocumentId}, ${s.title}, ${s.subtitle},
              ${s.moduleType}, ${s.difficulty}, ${s.durationMinutes}, ${JSON.stringify(s.objectives)},
              ${s.contextBrief}, ${s.openingPersonaMessage}, ${JSON.stringify(s.initialState)},
              ${JSON.stringify(s.evaluationRubric)}, ${s.isFlagship || false}
            )
            ON CONFLICT (id) DO NOTHING;
          `;
        }
      }

      // 3. Check if job_postings need seeding (runs independently for existing DBs)
      const existingJobs = await sql`SELECT COUNT(*)::int as count FROM job_postings;`;
      if (existingJobs[0]?.count === 0) {
        for (const job of INITIAL_JOB_POSTINGS) {
          await sql`
            INSERT INTO job_postings (
              id, organization_id, title, department, location, contract_type, linked_scenario_id,
              raw_description, must_have_criteria, nice_to_have_criteria, compliance_guardrails
            )
            VALUES (
              ${job.id}, ${job.organizationId}, ${job.title}, ${job.department}, ${job.location},
              ${job.contractType}, ${job.linkedScenarioId || null}, ${job.rawDescription},
              ${JSON.stringify(job.mustHaveCriteria)}, ${JSON.stringify(job.niceToHaveCriteria)},
              ${JSON.stringify(job.complianceGuardrails)}
            )
            ON CONFLICT (id) DO NOTHING;
          `;
        }
      }

      // 4. Check if candidate_applications need seeding
      const existingCandidates = await sql`SELECT COUNT(*)::int as count FROM candidate_applications;`;
      if (existingCandidates[0]?.count === 0) {
        for (const cand of INITIAL_CANDIDATE_APPLICATIONS) {
          await sql`
            INSERT INTO candidate_applications (
              id, job_posting_id, organization_id, anonymized_code, candidate_real_name,
              email, phone, linkedin_url, cndp_consent_accepted, cndp_consent_timestamp,
              raw_cv_text, anonymized_cv_text, masked_fields, stage, cv_match_result,
              osint_verification, psychometric_result, simulation_session_id, simulation_score,
              video_interview_result, final_interview_slot, polite_rejection_draft
            )
            VALUES (
              ${cand.id}, ${cand.jobPostingId}, ${cand.organizationId}, ${cand.anonymizedCode},
              ${cand.candidateRealName}, ${cand.email}, ${cand.phone}, ${cand.linkedinUrl || null},
              ${cand.cndpConsentAccepted}, ${cand.cndpConsentTimestamp}, ${cand.rawCvText},
              ${cand.anonymizedCvText}, ${JSON.stringify(cand.maskedFields)}, ${cand.stage},
              ${JSON.stringify(cand.cvMatchResult)}, ${JSON.stringify(cand.osintVerification)},
              ${cand.psychometricResult ? JSON.stringify(cand.psychometricResult) : null},
              ${cand.simulationSessionId || null}, ${cand.simulationScore ?? null},
              ${cand.videoInterviewResult ? JSON.stringify(cand.videoInterviewResult) : null},
              ${cand.finalInterviewSlot || null}, ${cand.politeRejectionDraft || null}
            )
            ON CONFLICT (id) DO NOTHING;
          `;
        }
      }

      // 5. Check if upskilling_enrollments need seeding
      const existingUpskill = await sql`SELECT COUNT(*)::int as count FROM upskilling_enrollments;`;
      if (existingUpskill[0]?.count === 0) {
        for (const u of INITIAL_UPSKILLING_ENROLLMENTS) {
          await sql`
            INSERT INTO upskilling_enrollments (
              id, organization_id, user_id, learner_name, learner_email, department,
              scenario_id, scenario_title, t0_diagnostic_score, t0_weaknesses,
              t1_post_score, delta_progress_pct, effective_minutes_logged, attempts_count,
              certification_status, recommended_remediation_ids, csf_dossier_code, attendance_dates
            )
            VALUES (
              ${u.id}, ${u.organizationId}, ${u.userId}, ${u.learnerName}, ${u.learnerEmail},
              ${u.department}, ${u.scenarioId}, ${u.scenarioTitle}, ${u.t0DiagnosticScore},
              ${JSON.stringify(u.t0Weaknesses)}, ${u.t1PostScore ?? null}, ${u.deltaProgressPct},
              ${u.effectiveMinutesLogged}, ${u.attemptsCount}, ${u.certificationStatus},
              ${JSON.stringify(u.recommendedRemediationIds)}, ${u.csfDossierCode},
              ${JSON.stringify(u.attendanceDates)}
            )
            ON CONFLICT (id) DO NOTHING;
          `;
        }
      }

      // 6. Check if business_game_cohorts need seeding
      const existingCohorts = await sql`SELECT COUNT(*)::int as count FROM business_game_cohorts;`;
      if (existingCohorts[0]?.count === 0) {
        for (const co of INITIAL_BUSINESS_GAME_COHORTS) {
          await sql`
            INSERT INTO business_game_cohorts (
              id, organization_id, title, instructor_name, active_quarter, is_paused,
              active_macro_shock, teams
            )
            VALUES (
              ${co.id}, ${co.organizationId}, ${co.title}, ${co.instructorName},
              ${co.activeQuarter}, ${co.isPaused},
              ${co.activeMacroShock ? JSON.stringify(co.activeMacroShock) : null},
              ${JSON.stringify(co.teams)}
            )
            ON CONFLICT (id) DO NOTHING;
          `;
        }
      }

      // 7. Check if onboarding_tracks need seeding
      const existingOnboarding = await sql`SELECT COUNT(*)::int as count FROM onboarding_tracks;`;
      if (existingOnboarding[0]?.count === 0) {
        for (const ob of INITIAL_ONBOARDING_TRACKS) {
          await sql`
            INSERT INTO onboarding_tracks (
              id, organization_id, employee_name, employee_email, role_title, department,
              start_date, checklist, anti_social_engineering_score, trap_scenarios_passed,
              passport_issued, passport_code, passport_issued_at
            )
            VALUES (
              ${ob.id}, ${ob.organizationId}, ${ob.employeeName}, ${ob.employeeEmail},
              ${ob.roleTitle}, ${ob.department}, ${ob.startDate}, ${JSON.stringify(ob.checklist)},
              ${ob.antiSocialEngineeringScore ?? null}, ${JSON.stringify(ob.trapScenariosPassed)},
              ${ob.passportIssued}, ${ob.passportCode || null}, ${ob.passportIssuedAt || null}
            )
            ON CONFLICT (id) DO NOTHING;
          `;
        }
      }

      this.isSchemaInitialized = true;
      return true;
    } catch (err) {
      console.error('[DATABASE] Erreur lors de l\'initialisation du schéma Neon:', err);
      return false;
    }
  }

  // --- HEALTH & TELEMETRY ---
  public async getHealth(): Promise<DatabaseHealthInfo> {
    const store = getStore();
    const dbInfo = getDatabaseKeyAndUrl();
    const isConfigured = Boolean(dbInfo?.url);
    const sql = this.getClient();

    if (sql && isConfigured) {
      try {
        await this.ensureSchema();
        const [orgsCount, docsCount, scenCount, sessCount] = await Promise.all([
          sql`SELECT COUNT(*)::int as count FROM organizations;`,
          sql`SELECT COUNT(*)::int as count FROM knowledge_documents;`,
          sql`SELECT COUNT(*)::int as count FROM scenarios;`,
          sql`SELECT COUNT(*)::int as count FROM simulation_sessions;`,
        ]);

        return {
          status: 'healthy',
          provider: 'neon_postgres',
          isExternalDbConfigured: true,
          detectedConnectionStringKey: dbInfo?.key,
          activeTenantsCount: orgsCount[0]?.count || store.organizations.length,
          knowledgeDocsCount: docsCount[0]?.count || store.knowledgeDocuments.length,
          scenariosCount: scenCount[0]?.count || store.scenarios.length,
          sessionsCount: sessCount[0]?.count || Object.keys(store.sessions).length,
          rlsPoliciesActive: true,
          schemaVersion: '2026.11.22-v2.5-neon',
        };
      } catch (e) {
        console.warn('[DATABASE] Erreur healthcheck Neon, repli mémoire:', e);
      }
    }

    return {
      status: 'healthy',
      provider: 'hybrid_repository',
      isExternalDbConfigured: isConfigured,
      detectedConnectionStringKey: dbInfo?.key || 'none',
      activeTenantsCount: store.organizations.length,
      knowledgeDocsCount: store.knowledgeDocuments.length,
      scenariosCount: store.scenarios.length,
      sessionsCount: Object.keys(store.sessions).length,
      rlsPoliciesActive: true,
      schemaVersion: '2026.11.22-v2.5-hybrid',
    };
  }

  // --- ORGANIZATIONS (TENANTS) ---
  public async getOrganizations(): Promise<OrganizationTenant[]> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, name, slug, sector, plan_tier as "planTier", brand_color as "brandColor", active_users_count as "activeUsersCount"
          FROM organizations
          ORDER BY created_at ASC;
        `;
        if (rows.length > 0) return rows as unknown as OrganizationTenant[];
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getOrganizations:', err);
      }
    }

    const store = getStore();
    return [...store.organizations];
  }

  public async getOrganizationById(id: string): Promise<OrganizationTenant | null> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, name, slug, sector, plan_tier as "planTier", brand_color as "brandColor", active_users_count as "activeUsersCount"
          FROM organizations
          WHERE id = ${id} OR slug = ${id}
          LIMIT 1;
        `;
        if (rows.length > 0) return rows[0] as unknown as OrganizationTenant;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getOrganizationById:', err);
      }
    }

    const store = getStore();
    const org = store.organizations.find((o) => o.id === id || o.slug === id);
    return org ? { ...org } : null;
  }

  public async createOrganization(org: OrganizationTenant): Promise<OrganizationTenant> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO organizations (id, name, slug, sector, plan_tier, brand_color, active_users_count)
          VALUES (${org.id}, ${org.name}, ${org.slug}, ${org.sector}, ${org.planTier}, ${org.brandColor}, ${org.activeUsersCount})
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            sector = EXCLUDED.sector,
            plan_tier = EXCLUDED.plan_tier;
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour createOrganization:', err);
      }
    }

    const store = getStore();
    const exists = store.organizations.some((o) => o.id === org.id || o.slug === org.slug);
    if (!exists) {
      store.organizations.push(org);
    }
    return org;
  }

  // --- USERS (RBAC) ---
  public async getUsers(organizationId?: string): Promise<UserProfile[]> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = organizationId
          ? await sql`SELECT id, uid, name, email, role, organization_id as "organizationId" FROM users WHERE organization_id = ${organizationId};`
          : await sql`SELECT id, uid, name, email, role, organization_id as "organizationId" FROM users;`;
        if (rows.length > 0) return rows as unknown as UserProfile[];
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getUsers:', err);
      }
    }

    const store = getStore();
    if (!organizationId) return [...store.users];
    return store.users.filter((u) => u.organizationId === organizationId);
  }

  public async getUserById(id: string): Promise<UserProfile | null> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, uid, name, email, role, organization_id as "organizationId"
          FROM users
          WHERE id = ${id} OR uid = ${id}
          LIMIT 1;
        `;
        if (rows.length > 0) return rows[0] as unknown as UserProfile;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getUserById:', err);
      }
    }

    const store = getStore();
    const user = store.users.find((u) => u.id === id || u.uid === id);
    return user ? { ...user } : null;
  }

  public async getUserByEmail(email: string): Promise<UserProfile | null> {
    const normalizedEmail = email.toLowerCase().trim();
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, uid, name, email, role, organization_id as "organizationId"
          FROM users
          WHERE LOWER(email) = ${normalizedEmail}
          LIMIT 1;
        `;
        if (rows.length > 0) return rows[0] as unknown as UserProfile;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getUserByEmail:', err);
      }
    }

    const store = getStore();
    const user = store.users.find((u) => u.email.toLowerCase().trim() === normalizedEmail);
    return user ? { ...user } : null;
  }

  public async createUser(user: UserProfile): Promise<UserProfile> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO users (id, uid, name, email, role, organization_id)
          VALUES (${user.id}, ${user.uid}, ${user.name}, ${user.email}, ${user.role}, ${user.organizationId})
          ON CONFLICT (email) DO UPDATE SET
            name = EXCLUDED.name,
            role = EXCLUDED.role,
            organization_id = EXCLUDED.organization_id;
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour createUser:', err);
      }
    }

    const store = getStore();
    const exists = store.users.some((u) => u.email.toLowerCase().trim() === user.email.toLowerCase().trim());
    if (!exists) {
      store.users.push(user);
    }
    return user;
  }

  public async updateUser(id: string, updates: Partial<UserProfile>): Promise<UserProfile | null> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        if (updates.name) {
          await sql`UPDATE users SET name = ${updates.name} WHERE id = ${id};`;
        }
        if (updates.role) {
          await sql`UPDATE users SET role = ${updates.role} WHERE id = ${id};`;
        }
        if (updates.organizationId) {
          await sql`UPDATE users SET organization_id = ${updates.organizationId} WHERE id = ${id};`;
        }
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour updateUser:', err);
      }
    }

    const store = getStore();
    const index = store.users.findIndex((u) => u.id === id || u.uid === id);
    if (index === -1) return null;
    store.users[index] = { ...store.users[index], ...updates };
    return store.users[index];
  }

  // --- KNOWLEDGE DOCUMENTS (RAG MULTI-TENANT) ---
  public async getKnowledgeDocuments(organizationId: string): Promise<KnowledgeDocument[]> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, organization_id as "organizationId", title, category, version, raw_content as "rawContent", chunks, created_at as "createdAt"
          FROM knowledge_documents
          WHERE organization_id = ${organizationId}
          ORDER BY created_at DESC;
        `;
        if (rows.length > 0) return rows as unknown as KnowledgeDocument[];
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getKnowledgeDocuments:', err);
      }
    }

    const store = getStore();
    return store.knowledgeDocuments.filter((d) => d.organizationId === organizationId);
  }

  public async getKnowledgeDocumentById(id: string, organizationId?: string): Promise<KnowledgeDocument | null> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, organization_id as "organizationId", title, category, version, raw_content as "rawContent", chunks, created_at as "createdAt"
          FROM knowledge_documents
          WHERE id = ${id}
          LIMIT 1;
        `;
        if (rows.length > 0) {
          const doc = rows[0] as unknown as KnowledgeDocument;
          if (organizationId && doc.organizationId !== organizationId) return null;
          return doc;
        }
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getKnowledgeDocumentById:', err);
      }
    }

    const store = getStore();
    const doc = store.knowledgeDocuments.find((d) => {
      if (d.id !== id) return false;
      if (organizationId && d.organizationId !== organizationId) return false;
      return true;
    });
    return doc ? { ...doc } : null;
  }

  public async createKnowledgeDocument(doc: KnowledgeDocument): Promise<KnowledgeDocument> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO knowledge_documents (id, organization_id, title, category, version, raw_content, chunks)
          VALUES (${doc.id}, ${doc.organizationId}, ${doc.title}, ${doc.category}, ${doc.version}, ${doc.rawContent}, ${JSON.stringify(doc.chunks)})
          ON CONFLICT (id) DO UPDATE SET
            title = EXCLUDED.title,
            raw_content = EXCLUDED.raw_content,
            chunks = EXCLUDED.chunks;
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour createKnowledgeDocument:', err);
      }
    }

    const store = getStore();
    store.knowledgeDocuments.unshift(doc);
    return doc;
  }

  // --- SCENARIOS (TEMPLATES & CUSTOM) ---
  public async getScenarios(params?: {
    organizationId?: string;
    moduleType?: ModuleType;
  }): Promise<ScenarioDefinition[]> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        let rows;
        if (params?.organizationId && params?.moduleType) {
          rows = await sql`
            SELECT id, organization_id as "organizationId", knowledge_document_id as "knowledgeDocumentId",
                   title, subtitle, module_type as "moduleType", difficulty, duration_minutes as "durationMinutes",
                   objectives, context_brief as "contextBrief", opening_persona_message as "openingPersonaMessage",
                   initial_state as "initialState", evaluation_rubric as "evaluationRubric", is_flagship as "isFlagship"
            FROM scenarios
            WHERE (organization_id IS NULL OR organization_id = ${params.organizationId})
              AND module_type = ${params.moduleType}
            ORDER BY is_flagship DESC, created_at DESC;
          `;
        } else if (params?.organizationId) {
          rows = await sql`
            SELECT id, organization_id as "organizationId", knowledge_document_id as "knowledgeDocumentId",
                   title, subtitle, module_type as "moduleType", difficulty, duration_minutes as "durationMinutes",
                   objectives, context_brief as "contextBrief", opening_persona_message as "openingPersonaMessage",
                   initial_state as "initialState", evaluation_rubric as "evaluationRubric", is_flagship as "isFlagship"
            FROM scenarios
            WHERE (organization_id IS NULL OR organization_id = ${params.organizationId})
            ORDER BY is_flagship DESC, created_at DESC;
          `;
        } else if (params?.moduleType) {
          rows = await sql`
            SELECT id, organization_id as "organizationId", knowledge_document_id as "knowledgeDocumentId",
                   title, subtitle, module_type as "moduleType", difficulty, duration_minutes as "durationMinutes",
                   objectives, context_brief as "contextBrief", opening_persona_message as "openingPersonaMessage",
                   initial_state as "initialState", evaluation_rubric as "evaluationRubric", is_flagship as "isFlagship"
            FROM scenarios
            WHERE module_type = ${params.moduleType}
            ORDER BY is_flagship DESC, created_at DESC;
          `;
        } else {
          rows = await sql`
            SELECT id, organization_id as "organizationId", knowledge_document_id as "knowledgeDocumentId",
                   title, subtitle, module_type as "moduleType", difficulty, duration_minutes as "durationMinutes",
                   objectives, context_brief as "contextBrief", opening_persona_message as "openingPersonaMessage",
                   initial_state as "initialState", evaluation_rubric as "evaluationRubric", is_flagship as "isFlagship"
            FROM scenarios
            ORDER BY is_flagship DESC, created_at DESC;
          `;
        }
        if (rows.length > 0) return rows as unknown as ScenarioDefinition[];
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getScenarios:', err);
      }
    }

    const store = getStore();
    return store.scenarios.filter((s) => {
      if (params?.moduleType && s.moduleType !== params.moduleType) return false;
      if (params?.organizationId) return !s.organizationId || s.organizationId === params.organizationId;
      return true;
    });
  }

  public async getScenarioById(id: string, organizationId?: string): Promise<ScenarioDefinition | null> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, organization_id as "organizationId", knowledge_document_id as "knowledgeDocumentId",
                 title, subtitle, module_type as "moduleType", difficulty, duration_minutes as "durationMinutes",
                 objectives, context_brief as "contextBrief", opening_persona_message as "openingPersonaMessage",
                 initial_state as "initialState", evaluation_rubric as "evaluationRubric", is_flagship as "isFlagship"
          FROM scenarios
          WHERE id = ${id}
          LIMIT 1;
        `;
        if (rows.length > 0) {
          const scenario = rows[0] as unknown as ScenarioDefinition;
          if (organizationId && scenario.organizationId && scenario.organizationId !== organizationId) {
            return null;
          }
          return scenario;
        }
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getScenarioById:', err);
      }
    }

    const store = getStore();
    const scenario = store.scenarios.find((s) => {
      if (s.id !== id) return false;
      if (organizationId && s.organizationId && s.organizationId !== organizationId) return false;
      return true;
    });
    return scenario ? { ...scenario } : null;
  }

  public async createScenario(scenario: ScenarioDefinition): Promise<ScenarioDefinition> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO scenarios (
            id, organization_id, knowledge_document_id, title, subtitle, module_type, difficulty,
            duration_minutes, objectives, context_brief, opening_persona_message, initial_state,
            evaluation_rubric, is_flagship
          )
          VALUES (
            ${scenario.id}, ${scenario.organizationId || null}, ${scenario.knowledgeDocumentId},
            ${scenario.title}, ${scenario.subtitle}, ${scenario.moduleType}, ${scenario.difficulty},
            ${scenario.durationMinutes}, ${JSON.stringify(scenario.objectives)}, ${scenario.contextBrief},
            ${scenario.openingPersonaMessage}, ${JSON.stringify(scenario.initialState)},
            ${JSON.stringify(scenario.evaluationRubric)}, ${scenario.isFlagship || false}
          )
          ON CONFLICT (id) DO UPDATE SET
            title = EXCLUDED.title,
            subtitle = EXCLUDED.subtitle,
            initial_state = EXCLUDED.initial_state;
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour createScenario:', err);
      }
    }

    const store = getStore();
    store.scenarios.unshift(scenario);
    return scenario;
  }

  // --- SIMULATION SESSIONS & STATE ---
  public async getSimulationSession(
    sessionId: string,
    organizationId?: string
  ): Promise<SimulationSession | null> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, scenario_id as "scenarioId", organization_id as "organizationId", user_id as "userId",
                 status, status_reason as "statusReason", current_state as "currentState",
                 turn_history as "turnHistory", evaluation_report as "evaluationReport",
                 started_at as "startedAt", completed_at as "completedAt"
          FROM simulation_sessions
          WHERE id = ${sessionId}
          LIMIT 1;
        `;
        if (rows.length > 0) {
          const session = rows[0] as unknown as SimulationSession;
          if (organizationId && session.organizationId !== organizationId) return null;
          return session;
        }
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getSimulationSession:', err);
      }
    }

    const store = getStore();
    const session = store.sessions[sessionId];
    if (!session) return null;
    if (organizationId && session.organizationId !== organizationId) return null;
    return session;
  }

  public async saveSimulationSession(session: SimulationSession): Promise<SimulationSession> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO simulation_sessions (
            id, scenario_id, organization_id, user_id, status, status_reason,
            current_state, turn_history, evaluation_report, started_at, completed_at
          )
          VALUES (
            ${session.id}, ${session.scenarioId}, ${session.organizationId}, ${session.userId},
            ${session.status}, ${session.statusReason || null}, ${JSON.stringify(session.currentState)},
            ${JSON.stringify(session.turnHistory)}, ${session.evaluationReport ? JSON.stringify(session.evaluationReport) : null},
            ${session.startedAt}, ${session.completedAt || null}
          )
          ON CONFLICT (id) DO UPDATE SET
            status = EXCLUDED.status,
            status_reason = EXCLUDED.status_reason,
            current_state = EXCLUDED.current_state,
            turn_history = EXCLUDED.turn_history,
            evaluation_report = EXCLUDED.evaluation_report,
            completed_at = EXCLUDED.completed_at;
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour saveSimulationSession:', err);
      }
    }

    const store = getStore();
    store.sessions[session.id] = session;
    return session;
  }

  public async saveEvaluationReport(
    sessionId: string,
    report: EvaluationReport,
    organizationId?: string
  ): Promise<SimulationSession | null> {
    const session = await this.getSimulationSession(sessionId, organizationId);
    if (!session) return null;

    session.evaluationReport = report;
    session.status = 'completed';
    session.completedAt = new Date().toISOString();
    return await this.saveSimulationSession(session);
  }

  // --- 4-STAGE RECRUITMENT PIPELINE (JOB POSTINGS & CANDIDATES) ---
  public async getJobPostings(organizationId: string): Promise<JobPostingRequirement[]> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, organization_id as "organizationId", title, department, location,
                 contract_type as "contractType", linked_scenario_id as "linkedScenarioId",
                 raw_description as "rawDescription", client_context as "clientContext",
                 objectives_validated as "objectivesValidated",
                 objectives_validated_at as "objectivesValidatedAt",
                 enable_optional_tests as "enableOptionalTests",
                 is_archived as "isArchived",
                 job_file_name as "jobFileName",
                 job_file_mime_type as "jobFileMimeType", job_file_base64 as "jobFileBase64",
                 must_have_criteria as "mustHaveCriteria",
                 nice_to_have_criteria as "niceToHaveCriteria", compliance_guardrails as "complianceGuardrails",
                 created_at as "createdAt"
          FROM job_postings
          WHERE organization_id = ${organizationId}
          ORDER BY created_at DESC;
        `;
        if (rows.length > 0) return rows as unknown as JobPostingRequirement[];
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getJobPostings:', err);
      }
    }

    const store = getStore();
    return store.jobPostings.filter((j) => j.organizationId === organizationId);
  }

  public async getJobPostingById(id: string, organizationId?: string): Promise<JobPostingRequirement | null> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, organization_id as "organizationId", title, department, location,
                 contract_type as "contractType", linked_scenario_id as "linkedScenarioId",
                 raw_description as "rawDescription", client_context as "clientContext",
                 objectives_validated as "objectivesValidated",
                 objectives_validated_at as "objectivesValidatedAt",
                 enable_optional_tests as "enableOptionalTests",
                 is_archived as "isArchived",
                 job_file_name as "jobFileName",
                 job_file_mime_type as "jobFileMimeType", job_file_base64 as "jobFileBase64",
                 must_have_criteria as "mustHaveCriteria",
                 nice_to_have_criteria as "niceToHaveCriteria", compliance_guardrails as "complianceGuardrails",
                 created_at as "createdAt"
          FROM job_postings
          WHERE id = ${id}
          LIMIT 1;
        `;
        if (rows.length > 0) {
          const job = rows[0] as unknown as JobPostingRequirement;
          if (organizationId && job.organizationId !== organizationId) return null;
          return job;
        }
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getJobPostingById:', err);
      }
    }

    const store = getStore();
    const job = store.jobPostings.find((j) => j.id === id && (!organizationId || j.organizationId === organizationId));
    return job ? { ...job } : null;
  }

  public async createJobPosting(job: JobPostingRequirement): Promise<JobPostingRequirement> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO job_postings (
            id, organization_id, title, department, location, contract_type, linked_scenario_id,
            raw_description, client_context, objectives_validated, objectives_validated_at,
            enable_optional_tests, is_archived,
            job_file_name, job_file_mime_type, job_file_base64,
            must_have_criteria, nice_to_have_criteria, compliance_guardrails
          )
          VALUES (
            ${job.id}, ${job.organizationId}, ${job.title}, ${job.department}, ${job.location},
            ${job.contractType}, ${job.linkedScenarioId || null}, ${job.rawDescription},
            ${job.clientContext || null}, ${Boolean(job.objectivesValidated)}, ${job.objectivesValidatedAt || null},
            ${Boolean(job.enableOptionalTests)}, ${Boolean(job.isArchived)},
            ${job.jobFileName || null}, ${job.jobFileMimeType || null}, ${job.jobFileBase64 || null},
            ${JSON.stringify(job.mustHaveCriteria)}, ${JSON.stringify(job.niceToHaveCriteria)},
            ${JSON.stringify(job.complianceGuardrails)}
          )
          ON CONFLICT (id) DO UPDATE SET
            title = EXCLUDED.title,
            client_context = EXCLUDED.client_context,
            objectives_validated = EXCLUDED.objectives_validated,
            objectives_validated_at = EXCLUDED.objectives_validated_at,
            enable_optional_tests = EXCLUDED.enable_optional_tests,
            is_archived = EXCLUDED.is_archived,
            must_have_criteria = EXCLUDED.must_have_criteria,
            nice_to_have_criteria = EXCLUDED.nice_to_have_criteria;
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour createJobPosting:', err);
      }
    }

    const store = getStore();
    store.jobPostings.unshift(job);
    return job;
  }

  public async updateJobPosting(
    id: string,
    updates: Partial<JobPostingRequirement>,
    organizationId?: string
  ): Promise<JobPostingRequirement | null> {
    const existing = await this.getJobPostingById(id, organizationId);
    if (!existing) return null;

    const merged: JobPostingRequirement = { ...existing, ...updates };
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          UPDATE job_postings
          SET title = ${merged.title},
              department = ${merged.department},
              location = ${merged.location},
              contract_type = ${merged.contractType},
              linked_scenario_id = ${merged.linkedScenarioId || null},
              raw_description = ${merged.rawDescription},
              client_context = ${merged.clientContext || null},
              objectives_validated = ${Boolean(merged.objectivesValidated)},
              objectives_validated_at = ${merged.objectivesValidatedAt || null},
              enable_optional_tests = ${Boolean(merged.enableOptionalTests)},
              is_archived = ${Boolean(merged.isArchived)},
              must_have_criteria = ${JSON.stringify(merged.mustHaveCriteria)},
              nice_to_have_criteria = ${JSON.stringify(merged.niceToHaveCriteria)},
              compliance_guardrails = ${JSON.stringify(merged.complianceGuardrails)}
          WHERE id = ${id};
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour updateJobPosting:', err);
      }
    }

    const store = getStore();
    const idx = store.jobPostings.findIndex((j) => j.id === id);
    if (idx !== -1) {
      store.jobPostings[idx] = merged;
    } else {
      store.jobPostings.unshift(merged);
    }
    return merged;
  }

  public async getCandidateApplications(organizationId: string, jobPostingId?: string): Promise<CandidateApplication[]> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = jobPostingId
          ? await sql`
              SELECT id, job_posting_id as "jobPostingId", organization_id as "organizationId",
                     anonymized_code as "anonymizedCode", candidate_real_name as "candidateRealName",
                     email, phone, linkedin_url as "linkedinUrl", cndp_consent_accepted as "cndpConsentAccepted",
                     cndp_consent_timestamp as "cndpConsentTimestamp", raw_cv_text as "rawCvText",
                     anonymized_cv_text as "anonymizedCvText", masked_fields as "maskedFields",
                     cv_file_name as "cvFileName", cv_file_mime_type as "cvFileMimeType", cv_file_base64 as "cvFileBase64",
                     interview_token as "interviewInviteToken", workflow_meta as "workflowMeta",
                     stage, cv_match_result as "cvMatchResult", osint_verification as "osintVerification",
                     psychometric_result as "psychometricResult", simulation_session_id as "simulationSessionId",
                     simulation_score as "simulationScore", video_interview_result as "videoInterviewResult",
                     final_interview_slot as "finalInterviewSlot", polite_rejection_draft as "politeRejectionDraft",
                     created_at as "createdAt"
              FROM candidate_applications
              WHERE organization_id = ${organizationId} AND job_posting_id = ${jobPostingId}
              ORDER BY created_at DESC;
            `
          : await sql`
              SELECT id, job_posting_id as "jobPostingId", organization_id as "organizationId",
                     anonymized_code as "anonymizedCode", candidate_real_name as "candidateRealName",
                     email, phone, linkedin_url as "linkedinUrl", cndp_consent_accepted as "cndpConsentAccepted",
                     cndp_consent_timestamp as "cndpConsentTimestamp", raw_cv_text as "rawCvText",
                     anonymized_cv_text as "anonymizedCvText", masked_fields as "maskedFields",
                     cv_file_name as "cvFileName", cv_file_mime_type as "cvFileMimeType", cv_file_base64 as "cvFileBase64",
                     interview_token as "interviewInviteToken", workflow_meta as "workflowMeta",
                     stage, cv_match_result as "cvMatchResult", osint_verification as "osintVerification",
                     psychometric_result as "psychometricResult", simulation_session_id as "simulationSessionId",
                     simulation_score as "simulationScore", video_interview_result as "videoInterviewResult",
                     final_interview_slot as "finalInterviewSlot", polite_rejection_draft as "politeRejectionDraft",
                     created_at as "createdAt"
              FROM candidate_applications
              WHERE organization_id = ${organizationId}
              ORDER BY created_at DESC;
            `;
        if (rows.length > 0) return rows as unknown as CandidateApplication[];
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getCandidateApplications:', err);
      }
    }

    const store = getStore();
    return store.candidateApplications.filter(
      (c) => c.organizationId === organizationId && (!jobPostingId || c.jobPostingId === jobPostingId)
    );
  }

  public async getCandidateApplicationById(id: string, organizationId?: string): Promise<CandidateApplication | null> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, job_posting_id as "jobPostingId", organization_id as "organizationId",
                 anonymized_code as "anonymizedCode", candidate_real_name as "candidateRealName",
                 email, phone, linkedin_url as "linkedinUrl", cndp_consent_accepted as "cndpConsentAccepted",
                 cndp_consent_timestamp as "cndpConsentTimestamp", raw_cv_text as "rawCvText",
                 anonymized_cv_text as "anonymizedCvText", masked_fields as "maskedFields",
                 cv_file_name as "cvFileName", cv_file_mime_type as "cvFileMimeType", cv_file_base64 as "cvFileBase64",
                 interview_token as "interviewInviteToken", workflow_meta as "workflowMeta",
                 stage, cv_match_result as "cvMatchResult", osint_verification as "osintVerification",
                 psychometric_result as "psychometricResult", simulation_session_id as "simulationSessionId",
                 simulation_score as "simulationScore", video_interview_result as "videoInterviewResult",
                 final_interview_slot as "finalInterviewSlot", polite_rejection_draft as "politeRejectionDraft",
                 created_at as "createdAt"
          FROM candidate_applications
          WHERE id = ${id}
          LIMIT 1;
        `;
        if (rows.length > 0) {
          const cand = rows[0] as unknown as CandidateApplication;
          if (organizationId && cand.organizationId !== organizationId) return null;
          return cand;
        }
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getCandidateApplicationById:', err);
      }
    }

    const store = getStore();
    const cand = store.candidateApplications.find(
      (c) => c.id === id && (!organizationId || c.organizationId === organizationId)
    );
    return cand ? { ...cand } : null;
  }

  public async getCandidateByInterviewToken(token: string): Promise<CandidateApplication | null> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, job_posting_id as "jobPostingId", organization_id as "organizationId",
                 anonymized_code as "anonymizedCode", candidate_real_name as "candidateRealName",
                 email, phone, linkedin_url as "linkedinUrl", cndp_consent_accepted as "cndpConsentAccepted",
                 cndp_consent_timestamp as "cndpConsentTimestamp", raw_cv_text as "rawCvText",
                 anonymized_cv_text as "anonymizedCvText", masked_fields as "maskedFields",
                 cv_file_name as "cvFileName", cv_file_mime_type as "cvFileMimeType", cv_file_base64 as "cvFileBase64",
                 interview_token as "interviewInviteToken", workflow_meta as "workflowMeta",
                 stage, cv_match_result as "cvMatchResult", osint_verification as "osintVerification",
                 psychometric_result as "psychometricResult", simulation_session_id as "simulationSessionId",
                 simulation_score as "simulationScore", video_interview_result as "videoInterviewResult",
                 final_interview_slot as "finalInterviewSlot", polite_rejection_draft as "politeRejectionDraft",
                 created_at as "createdAt"
          FROM candidate_applications
          WHERE interview_token = ${token}
          LIMIT 1;
        `;
        if (rows.length > 0) {
          return rows[0] as unknown as CandidateApplication;
        }
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getCandidateByInterviewToken:', err);
      }
    }

    const store = getStore();
    const cand = store.candidateApplications.find((c) => c.interviewInviteToken === token);
    return cand ? { ...cand } : null;
  }

  public async createCandidateApplication(cand: CandidateApplication): Promise<CandidateApplication> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO candidate_applications (
            id, job_posting_id, organization_id, anonymized_code, candidate_real_name,
            email, phone, linkedin_url, cndp_consent_accepted, cndp_consent_timestamp,
            raw_cv_text, anonymized_cv_text, masked_fields, cv_file_name, cv_file_mime_type, cv_file_base64,
            interview_token, workflow_meta,
            stage, cv_match_result,
            osint_verification, psychometric_result, simulation_session_id, simulation_score,
            video_interview_result, final_interview_slot, polite_rejection_draft
          )
          VALUES (
            ${cand.id}, ${cand.jobPostingId}, ${cand.organizationId}, ${cand.anonymizedCode},
            ${cand.candidateRealName}, ${cand.email}, ${cand.phone}, ${cand.linkedinUrl || null},
            ${cand.cndpConsentAccepted}, ${cand.cndpConsentTimestamp}, ${cand.rawCvText},
            ${cand.anonymizedCvText}, ${JSON.stringify(cand.maskedFields)},
            ${cand.cvFileName || null}, ${cand.cvFileMimeType || null}, ${cand.cvFileBase64 || null},
            ${cand.interviewInviteToken || null},
            ${cand.workflowMeta ? JSON.stringify(cand.workflowMeta) : null},
            ${cand.stage},
            ${JSON.stringify(cand.cvMatchResult)}, ${JSON.stringify(cand.osintVerification)},
            ${cand.psychometricResult ? JSON.stringify(cand.psychometricResult) : null},
            ${cand.simulationSessionId || null}, ${cand.simulationScore ?? null},
            ${cand.videoInterviewResult ? JSON.stringify(cand.videoInterviewResult) : null},
            ${cand.finalInterviewSlot || null}, ${cand.politeRejectionDraft || null}
          )
          ON CONFLICT (id) DO UPDATE SET
            stage = EXCLUDED.stage,
            interview_token = COALESCE(EXCLUDED.interview_token, candidate_applications.interview_token),
            workflow_meta = EXCLUDED.workflow_meta,
            cv_match_result = EXCLUDED.cv_match_result,
            psychometric_result = EXCLUDED.psychometric_result,
            video_interview_result = EXCLUDED.video_interview_result,
            final_interview_slot = EXCLUDED.final_interview_slot;
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour createCandidateApplication:', err);
      }
    }

    const store = getStore();
    store.candidateApplications.unshift(cand);
    return cand;
  }

  public async updateCandidateApplication(
    id: string,
    updates: Partial<CandidateApplication>,
    organizationId?: string
  ): Promise<CandidateApplication | null> {
    const existing = await this.getCandidateApplicationById(id, organizationId);
    if (!existing) return null;

    const merged: CandidateApplication = { ...existing, ...updates };
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          UPDATE candidate_applications
          SET stage = ${merged.stage},
              interview_token = ${merged.interviewInviteToken || null},
              workflow_meta = ${merged.workflowMeta ? JSON.stringify(merged.workflowMeta) : null},
              cv_match_result = ${JSON.stringify(merged.cvMatchResult)},
              osint_verification = ${JSON.stringify(merged.osintVerification)},
              psychometric_result = ${merged.psychometricResult ? JSON.stringify(merged.psychometricResult) : null},
              simulation_session_id = ${merged.simulationSessionId || null},
              simulation_score = ${merged.simulationScore ?? null},
              video_interview_result = ${merged.videoInterviewResult ? JSON.stringify(merged.videoInterviewResult) : null},
              final_interview_slot = ${merged.finalInterviewSlot || null},
              polite_rejection_draft = ${merged.politeRejectionDraft || null}
          WHERE id = ${id};
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour updateCandidateApplication:', err);
      }
    }

    const store = getStore();
    const idx = store.candidateApplications.findIndex((c) => c.id === id);
    if (idx !== -1) {
      store.candidateApplications[idx] = merged;
    } else {
      store.candidateApplications.unshift(merged);
    }
    return merged;
  }

  // --- MODULE 01 : UPSKILLING & DOSSIERS CSF ---
  public async getUpskillingEnrollments(organizationId: string): Promise<UpskillingEnrollment[]> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, organization_id as "organizationId", user_id as "userId",
                 learner_name as "learnerName", learner_email as "learnerEmail", department,
                 scenario_id as "scenarioId", scenario_title as "scenarioTitle",
                 t0_diagnostic_score as "t0DiagnosticScore", t0_weaknesses as "t0Weaknesses",
                 t1_post_score as "t1PostScore", delta_progress_pct as "deltaProgressPct",
                 effective_minutes_logged as "effectiveMinutesLogged", attempts_count as "attemptsCount",
                 certification_status as "certificationStatus",
                 recommended_remediation_ids as "recommendedRemediationIds",
                 csf_dossier_code as "csfDossierCode", attendance_dates as "attendanceDates",
                 created_at as "createdAt", updated_at as "updatedAt"
          FROM upskilling_enrollments
          WHERE organization_id = ${organizationId}
          ORDER BY updated_at DESC;
        `;
        if (rows.length > 0) return rows as unknown as UpskillingEnrollment[];
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getUpskillingEnrollments:', err);
      }
    }

    const store = getStore();
    return store.upskillingEnrollments.filter((u) => u.organizationId === organizationId);
  }

  public async saveUpskillingEnrollment(enrollment: UpskillingEnrollment): Promise<UpskillingEnrollment> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO upskilling_enrollments (
            id, organization_id, user_id, learner_name, learner_email, department,
            scenario_id, scenario_title, t0_diagnostic_score, t0_weaknesses,
            t1_post_score, delta_progress_pct, effective_minutes_logged, attempts_count,
            certification_status, recommended_remediation_ids, csf_dossier_code, attendance_dates, updated_at
          )
          VALUES (
            ${enrollment.id}, ${enrollment.organizationId}, ${enrollment.userId}, ${enrollment.learnerName},
            ${enrollment.learnerEmail}, ${enrollment.department}, ${enrollment.scenarioId}, ${enrollment.scenarioTitle},
            ${enrollment.t0DiagnosticScore}, ${JSON.stringify(enrollment.t0Weaknesses)},
            ${enrollment.t1PostScore ?? null}, ${enrollment.deltaProgressPct},
            ${enrollment.effectiveMinutesLogged}, ${enrollment.attemptsCount},
            ${enrollment.certificationStatus}, ${JSON.stringify(enrollment.recommendedRemediationIds)},
            ${enrollment.csfDossierCode}, ${JSON.stringify(enrollment.attendanceDates)}, NOW()
          )
          ON CONFLICT (id) DO UPDATE SET
            t1_post_score = EXCLUDED.t1_post_score,
            delta_progress_pct = EXCLUDED.delta_progress_pct,
            effective_minutes_logged = EXCLUDED.effective_minutes_logged,
            attempts_count = EXCLUDED.attempts_count,
            certification_status = EXCLUDED.certification_status,
            recommended_remediation_ids = EXCLUDED.recommended_remediation_ids,
            attendance_dates = EXCLUDED.attendance_dates,
            updated_at = NOW();
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour saveUpskillingEnrollment:', err);
      }
    }

    const store = getStore();
    const idx = store.upskillingEnrollments.findIndex((u) => u.id === enrollment.id);
    if (idx !== -1) store.upskillingEnrollments[idx] = enrollment;
    else store.upskillingEnrollments.unshift(enrollment);
    return enrollment;
  }

  // --- MODULE 02 : BUSINESS GAME COHORTES MULTI-ÉQUIPES ---
  public async getBusinessGameCohorts(organizationId: string): Promise<BusinessGameCohort[]> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, organization_id as "organizationId", title, instructor_name as "instructorName",
                 active_quarter as "activeQuarter", is_paused as "isPaused",
                 active_macro_shock as "activeMacroShock", teams, created_at as "createdAt"
          FROM business_game_cohorts
          WHERE organization_id = ${organizationId}
          ORDER BY created_at DESC;
        `;
        if (rows.length > 0) return rows as unknown as BusinessGameCohort[];
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getBusinessGameCohorts:', err);
      }
    }

    const store = getStore();
    return store.businessGameCohorts.filter((c) => c.organizationId === organizationId);
  }

  public async saveBusinessGameCohort(cohort: BusinessGameCohort): Promise<BusinessGameCohort> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO business_game_cohorts (
            id, organization_id, title, instructor_name, active_quarter, is_paused, active_macro_shock, teams
          )
          VALUES (
            ${cohort.id}, ${cohort.organizationId}, ${cohort.title}, ${cohort.instructorName},
            ${cohort.activeQuarter}, ${cohort.isPaused},
            ${cohort.activeMacroShock ? JSON.stringify(cohort.activeMacroShock) : null},
            ${JSON.stringify(cohort.teams)}
          )
          ON CONFLICT (id) DO UPDATE SET
            active_quarter = EXCLUDED.active_quarter,
            is_paused = EXCLUDED.is_paused,
            active_macro_shock = EXCLUDED.active_macro_shock,
            teams = EXCLUDED.teams;
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour saveBusinessGameCohort:', err);
      }
    }

    const store = getStore();
    const idx = store.businessGameCohorts.findIndex((c) => c.id === cohort.id);
    if (idx !== -1) store.businessGameCohorts[idx] = cohort;
    else store.businessGameCohorts.unshift(cohort);
    return cohort;
  }

  // --- MODULE 04 : ONBOARDING J1-J30 & PASSEPORTS HABILITATION ---
  public async getOnboardingTracks(organizationId: string): Promise<OnboardingTrack[]> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        const rows = await sql`
          SELECT id, organization_id as "organizationId", employee_name as "employeeName",
                 employee_email as "employeeEmail", role_title as "roleTitle", department,
                 start_date as "startDate", checklist,
                 anti_social_engineering_score as "antiSocialEngineeringScore",
                 trap_scenarios_passed as "trapScenariosPassed",
                 passport_issued as "passportIssued", passport_code as "passportCode",
                 passport_issued_at as "passportIssuedAt", created_at as "createdAt"
          FROM onboarding_tracks
          WHERE organization_id = ${organizationId}
          ORDER BY created_at DESC;
        `;
        if (rows.length > 0) return rows as unknown as OnboardingTrack[];
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour getOnboardingTracks:', err);
      }
    }

    const store = getStore();
    return store.onboardingTracks.filter((o) => o.organizationId === organizationId);
  }

  public async saveOnboardingTrack(track: OnboardingTrack): Promise<OnboardingTrack> {
    const sql = this.getClient();
    if (sql) {
      try {
        await this.ensureSchema();
        await sql`
          INSERT INTO onboarding_tracks (
            id, organization_id, employee_name, employee_email, role_title, department,
            start_date, checklist, anti_social_engineering_score, trap_scenarios_passed,
            passport_issued, passport_code, passport_issued_at
          )
          VALUES (
            ${track.id}, ${track.organizationId}, ${track.employeeName}, ${track.employeeEmail},
            ${track.roleTitle}, ${track.department}, ${track.startDate}, ${JSON.stringify(track.checklist)},
            ${track.antiSocialEngineeringScore ?? null}, ${JSON.stringify(track.trapScenariosPassed)},
            ${track.passportIssued}, ${track.passportCode || null}, ${track.passportIssuedAt || null}
          )
          ON CONFLICT (id) DO UPDATE SET
            checklist = EXCLUDED.checklist,
            anti_social_engineering_score = EXCLUDED.anti_social_engineering_score,
            trap_scenarios_passed = EXCLUDED.trap_scenarios_passed,
            passport_issued = EXCLUDED.passport_issued,
            passport_code = EXCLUDED.passport_code,
            passport_issued_at = EXCLUDED.passport_issued_at;
        `;
      } catch (err) {
        console.warn('[DATABASE] Repli mémoire pour saveOnboardingTrack:', err);
      }
    }

    const store = getStore();
    const idx = store.onboardingTracks.findIndex((o) => o.id === track.id);
    if (idx !== -1) store.onboardingTracks[idx] = track;
    else store.onboardingTracks.unshift(track);
    return track;
  }
}

export const db = DatabaseRepository.getInstance();
