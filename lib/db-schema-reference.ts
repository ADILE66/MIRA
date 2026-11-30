/**
 * SCHÉMA MULTI-TENANT POSTGRESQL (DRIZZLE ORM REFERENCE & ARCHITECTURE CONTRACT)
 *
 * Ce fichier formalise le schéma relationnel B2B multi-tenant tel que conçu
 * pour PostgreSQL / Cloud SQL Souverain avec Drizzle ORM :
 * - organizations (Tenants B2B & Marque Blanche)
 * - users (Comptes liés à l'UID d'authentification et rôles RBAC)
 * - knowledge_documents (Base documentaire RAG et chunks JSONB)
 * - scenarios (Templates et scénarios générés dans le Studio)
 * - simulation_sessions (État déterministe JSONB, journal des tours et rapport Évaluateur)
 */

export const POSTGRES_MULTI_TENANT_DDL = `-- ============================================================================
-- MIRASTUDIO B2B — SCHÉMA POSTGRESQL MULTI-TENANT (DRIZZLE ORM / RLS NATIVE)
-- ============================================================================

CREATE TYPE module_type AS ENUM ('upskilling', 'business_game', 'recruitment', 'onboarding');
CREATE TYPE user_role AS ENUM ('admin', 'sales_director', 'hr_director', 'coach_partner', 'candidate');
CREATE TYPE session_status AS ENUM ('active', 'won', 'lost', 'completed', 'timeout');

-- 1. Table des Organisations Clientes (Multi-Tenant & Mode Marque Blanche)
CREATE TABLE organizations (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sector TEXT NOT NULL,
  plan_tier TEXT NOT NULL DEFAULT 'enterprise',
  brand_color TEXT NOT NULL DEFAULT '#3B82F6',
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Table des Utilisateurs (Synchronisée avec l'UID Auth)
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'candidate',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Table de la Base Documentaire Interne (RAG Multi-Tenant)
CREATE TABLE knowledge_documents (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT 'v1.0',
  raw_content TEXT NOT NULL,
  chunks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Table des Scénarios & Templates du Studio
CREATE TABLE scenarios (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
  knowledge_document_id INTEGER REFERENCES knowledge_documents(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  module_type module_type NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'Avancé',
  duration_minutes INTEGER NOT NULL DEFAULT 20,
  objectives_json JSONB NOT NULL,
  initial_state_json JSONB NOT NULL, -- Contrat strict SimulationStateContract
  evaluation_rubric_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Table des Sessions de Simulation & Rapports de l'Agent Évaluateur
CREATE TABLE simulation_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status session_status NOT NULL DEFAULT 'active',
  current_turn INTEGER NOT NULL DEFAULT 1,
  current_state_json JSONB NOT NULL, -- État déterministe mis à jour à chaque tour
  turn_history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  evaluation_report_json JSONB,      -- Radar 5 axes & Moments critiques
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_sessions_org_status ON simulation_sessions(organization_id, status);
CREATE INDEX idx_scenarios_module ON scenarios(organization_id, module_type);

-- 6. Table des Offres & Référentiels de Poste (Étage 1 — Loi 65-99 & Must-Have JSON)
CREATE TABLE job_postings (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  location TEXT NOT NULL,
  contract_type TEXT NOT NULL DEFAULT 'CDI (Loi 65-99)',
  linked_scenario_id TEXT,
  raw_description TEXT NOT NULL,
  must_have_criteria JSONB NOT NULL DEFAULT '[]'::jsonb,
  nice_to_have_criteria JSONB NOT NULL DEFAULT '[]'::jsonb,
  compliance_guardrails JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Table des Candidatures & Entonnoir 4 Étages (Anonymisation, OSINT, Tests, Vidéo)
CREATE TABLE candidate_applications (
  id TEXT PRIMARY KEY,
  job_posting_id TEXT NOT NULL REFERENCES job_postings(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL,
  anonymized_code TEXT NOT NULL,
  candidate_real_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  linkedin_url TEXT,
  cndp_consent_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  cndp_consent_timestamp TIMESTAMPTZ,
  raw_cv_text TEXT NOT NULL,
  anonymized_cv_text TEXT NOT NULL,
  masked_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  stage TEXT NOT NULL DEFAULT 'cv_screened',
  cv_match_result JSONB NOT NULL DEFAULT '{}'::jsonb,
  osint_verification JSONB NOT NULL DEFAULT '{}'::jsonb,
  psychometric_result JSONB,
  simulation_session_id TEXT,
  simulation_score INTEGER,
  video_interview_result JSONB,
  final_interview_slot TEXT,
  polite_rejection_draft TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_candidates_org_job_stage ON candidate_applications(organization_id, job_posting_id, stage);

-- 8. Table Module 01 Upskilling & Dossiers CSF (OFPPT / GIAC)
CREATE TABLE upskilling_enrollments (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  learner_name TEXT NOT NULL,
  learner_email TEXT NOT NULL,
  department TEXT,
  scenario_id TEXT NOT NULL,
  scenario_title TEXT NOT NULL,
  t0_diagnostic_score INTEGER NOT NULL DEFAULT 0,
  t0_weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
  t1_post_score INTEGER,
  delta_progress_pct INTEGER NOT NULL DEFAULT 0,
  effective_minutes_logged INTEGER NOT NULL DEFAULT 0,
  attempts_count INTEGER NOT NULL DEFAULT 0,
  certification_status TEXT NOT NULL DEFAULT 'in_progress',
  recommended_remediation_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  csf_dossier_code TEXT NOT NULL,
  attendance_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Table Module 02 Business Game Cohortes & P&L Multi-Équipes
CREATE TABLE business_game_cohorts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  title TEXT NOT NULL,
  instructor_name TEXT NOT NULL,
  active_quarter INTEGER NOT NULL DEFAULT 1,
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  active_macro_shock JSONB,
  teams JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Table Module 04 Onboarding J1-J30 & Passeports d'Habilitation Cyber/CNDP
CREATE TABLE onboarding_tracks (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  employee_email TEXT NOT NULL,
  role_title TEXT NOT NULL,
  department TEXT,
  start_date TEXT NOT NULL,
  checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  anti_social_engineering_score INTEGER,
  trap_scenarios_passed JSONB NOT NULL DEFAULT '[]'::jsonb,
  passport_issued BOOLEAN NOT NULL DEFAULT FALSE,
  passport_code TEXT,
  passport_issued_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;
