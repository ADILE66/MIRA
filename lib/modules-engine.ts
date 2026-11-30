import {
  UpskillingEnrollment,
  BusinessGameTeam,
  BusinessGameDecision,
  BusinessGameMacroShock,
  BusinessGameQuarterFinancials,
  OnboardingMilestone,
} from './types';

// ============================================================================
// MODULE 01 : UPSKILLING T0/T1 DIAGNOSTIC & DOSSIER CSF (OFPPT / GIAC)
// ============================================================================

export interface UpskillingDiagnosticQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  weaknessLabel: string;
  remediationScenarioId: string;
}

export const UPSKILLING_T0_QUIZ_BANK: UpskillingDiagnosticQuestion[] = [
  {
    id: 'up-q1',
    topic: 'Politique Remises & Marge SLA',
    prompt:
      "Lors d'une crise client Sévérité 1 sur un corridor Tanger Med, quel est le plafond maximal d'avoir commercial autorisé par un Key Account Manager ?",
    options: [
      '25 % du contrat annuel si le client menace de partir',
      '10 % maximum du contrat annuel (privilégier Architecte dédié sur site + Support Platinum)',
      'Gel complet des factures pendant 6 mois',
      '50 % sur la facture du trimestre',
    ],
    correctIndex: 1,
    weaknessLabel: 'Arbitrage remises tarifaires vs valeur technique (plafond 10%)',
    remediationScenarioId: 'scen-flagship-crisis-sales',
  },
  {
    id: 'up-q2',
    topic: 'Loi 69-21 Délais de Paiement (DGI)',
    prompt:
      "Selon la Loi 69-21 au Maroc, quel délai de paiement maximal est légalement toléré si aucun accord écrit particulier n'a été fixé, et quel risque en cas de dépassement ?",
    options: [
      '120 jours fin de mois sans pénalité fiscale',
      '60 jours (120j exceptionnel max), passible d’amendes DGI indexées au taux directeur + 0,85%/mois',
      '90 jours automatiquement renouvelables',
      'Aucune limite légale entre entreprises privées',
    ],
    correctIndex: 1,
    weaknessLabel: 'Application stricte Loi 69-21 (plafond règlement 60 jours)',
    remediationScenarioId: 'scen-compliance-loi-69-21',
  },
  {
    id: 'up-q3',
    topic: 'Télédéclaration Trimestrielle DGI',
    prompt:
      'Une facture litigieuse non encore tranchée par un tribunal doit-elle être exclue à vie ou déclarée selon un cadre précis sous la Loi 69-21 ?',
    options: [
      'Elle est ignorée des déclarations DGI sans justificatif',
      'Elle doit être tracée et documentée formellement en litige comptable pour éviter la pénalité d’office',
      'Elle est annulée comptablement après 30 jours',
      'Le client décide seul s’il la déclare',
    ],
    correctIndex: 1,
    weaknessLabel: 'Traitement des factures litigieuses dans la télédéclaration trimestrielle',
    remediationScenarioId: 'scen-compliance-loi-69-21',
  },
  {
    id: 'up-q4',
    topic: 'Transparence RCA & Souveraineté',
    prompt:
      "Face à une panne de production douanière/PortNet, quelle est la posture imposée par le playbook d'excellence ?",
    options: [
      'Blâmer l’opérateur télécom tiers pour se dédouaner',
      'Assumer le RCA factuel sous 24h et présenter la redondance Active-Active sur datacenters souverains au Maroc',
      'Attendre la mise en demeure juridique avant de répondre',
      'Minimiser l’incident par oral sans trace écrite',
    ],
    correctIndex: 1,
    weaknessLabel: 'Communication de crise RCA & souveraineté Cloud (DGSSI)',
    remediationScenarioId: 'scen-flagship-crisis-sales',
  },
];

export function gradeUpskillingT0Quiz(answers: Record<string, number>): {
  score: number;
  weaknesses: string[];
  recommendedRemediationIds: string[];
} {
  let correctCount = 0;
  const weaknesses: string[] = [];
  const remediationSet = new Set<string>();

  for (const q of UPSKILLING_T0_QUIZ_BANK) {
    if (answers[q.id] === q.correctIndex) {
      correctCount += 1;
    } else {
      weaknesses.push(q.weaknessLabel);
      remediationSet.add(q.remediationScenarioId);
    }
  }

  const score = Math.round((correctCount / UPSKILLING_T0_QUIZ_BANK.length) * 100);
  return {
    score,
    weaknesses,
    recommendedRemediationIds: Array.from(remediationSet),
  };
}

export function generateCsfDossierText(
  enrollment: UpskillingEnrollment,
  organizationName: string
): string {
  const statusText =
    enrollment.certificationStatus === 'certified_ready'
      ? 'CERTIFIÉ OPÉRATIONNEL (Éligible Remboursement CSF)'
      : 'EN COURS DE REMÉDIATION';

  return `================================================================================
ATTESTATION DE FORMATION DIGITALE & BILAN DE PROGRESSION (CONTRATS SPÉCIAUX CSF)
Éligibilité Ingénierie Financière OFPPT / GIAC — Royaume du Maroc
================================================================================

RÉFÉRENCE DOSSIER CSF   : ${enrollment.csfDossierCode}
ORGANISATION / EMPLOYEUR : ${organizationName}
DÉPARTEMENT              : ${enrollment.department}
APPRENANT                : ${enrollment.learnerName} (${enrollment.learnerEmail})
PARCOURS / SCÉNARIO      : ${enrollment.scenarioTitle}

--------------------------------------------------------------------------------
1. ÉVALUATION OBJECTIVE AVANT / APRÈS (MOTEUR DÉTERMINISTE + RAG)
--------------------------------------------------------------------------------
• Score Diagnostic Initial (T0) : ${enrollment.t0DiagnosticScore} / 100
• Score Post-Simulation (T1)    : ${enrollment.t1PostScore ?? 'En attente de validation'} / 100
• Progression Mesurée (Delta)   : +${enrollment.deltaProgressPct} points
• Statut de Certification       : ${statusText}

Axes de vigilance diagnostiqués à T0 :
${
  enrollment.t0Weaknesses.length > 0
    ? enrollment.t0Weaknesses.map((w, i) => `  ${i + 1}. ${w}`).join('\n')
    : '  Aucun écart critique détecté.'
}

--------------------------------------------------------------------------------
2. FEUILLE D'ÉMARGEMENT NUMÉRIQUE & TRAÇABILITÉ HORODATÉE
--------------------------------------------------------------------------------
• Volume Horaire Effectif Loggé : ${enrollment.effectiveMinutesLogged} minutes (${(
    enrollment.effectiveMinutesLogged / 60
  ).toFixed(2)} heures)
• Nombre de Sessions / Tentatives : ${enrollment.attemptsCount}
• Dates de Connexion Certifiées : ${enrollment.attendanceDates.join(', ')}

Document généré automatiquement par MiraStudio (Moteur Déterministe Certifié).
Conforme aux exigences d'audit des organismes paritaires et commissaires aux comptes CSF / OFPPT.
================================================================================`;
}

// ============================================================================
// MODULE 02 : BUSINESS GAME MULTI-ÉQUIPES & CALCUL P&L DÉTERMINISTE
// ============================================================================

export const MACRO_SHOCK_CATALOG: BusinessGameMacroShock[] = [
  {
    id: 'shock-bam-rates',
    title: 'Resserrage Monétaire & Exigence Délais 60j (Loi 69-21)',
    description:
      'Hausse du coût de financement de +75 bps et contrôle strict des délais clients/fournisseurs : la préservation du cash devient critique.',
    revenueImpactPct: -4,
    marginImpactPct: -2,
  },
  {
    id: 'shock-tanger-congestion',
    title: 'Perturbation Logistique Corridor Tanger Med',
    description:
      'Tension sur le fret maritime entraînant +5 % sur les coûts opérationnels et favorisant les acteurs dotés de redondance locale.',
    revenueImpactPct: -6,
    marginImpactPct: -4,
  },
  {
    id: 'shock-africa-export-boom',
    title: 'Accélération Export Cloud Souverain Afrique de l’Ouest',
    description:
      'Ouverture d’appels d’offres bancaires à Dakar et Abidjan (+12 % de demande pour les offres conformes R&D/Souveraineté).',
    revenueImpactPct: 12,
    marginImpactPct: 2,
  },
];

export function computeBusinessGameQuarter(params: {
  team: BusinessGameTeam;
  decision: BusinessGameDecision;
  macroShock: BusinessGameMacroShock | null;
}): {
  nextFinancials: BusinessGameQuarterFinancials;
  newRankScore: number;
} {
  const prev = params.team.financials[params.team.financials.length - 1] || {
    quarter: 0,
    revenueMad: 10000000,
    grossMarginMad: 4000000,
    grossMarginPct: 40,
    ebitdaMad: 1800000,
    workingCapitalMad: 1800000,
    netCashMad: 5000000,
    marketSharePct: 25,
  };

  const { marketingBudgetMad, rdBudgetMad, priceDeltaPct } = params.decision;

  // Deterministic volume & price elasticity math
  const marketingLiftPct = Math.min(18, (marketingBudgetMad / 100000) * 1.4);
  const rdQualityLiftPct = Math.min(14, (rdBudgetMad / 100000) * 1.1);
  const priceVolumeElasticityPct = -priceDeltaPct * 0.85;
  const shockRevPct = params.macroShock ? params.macroShock.revenueImpactPct : 0;
  const shockMarginPct = params.macroShock ? params.macroShock.marginImpactPct : 0;

  const netGrowthPct =
    (marketingLiftPct + rdQualityLiftPct + priceVolumeElasticityPct + shockRevPct - 6) / 100;
  const priceEffectMultiplier = 1 + priceDeltaPct / 100;

  const revenueMad = Math.round(
    Math.max(4000000, prev.revenueMad * (1 + netGrowthPct) * priceEffectMultiplier)
  );

  const rawMarginPct = prev.grossMarginPct + priceDeltaPct * 0.65 + shockMarginPct;
  const grossMarginPct = Math.round(Math.max(18, Math.min(62, rawMarginPct)));
  const grossMarginMad = Math.round((revenueMad * grossMarginPct) / 100);

  const fixedOpexMad = 1400000;
  const ebitdaMad = Math.round(grossMarginMad - marketingBudgetMad - rdBudgetMad - fixedOpexMad);

  // Working capital (BFR) scales with revenue growth
  const workingCapitalMad = Math.round(revenueMad * 0.145);
  const bfrDelta = workingCapitalMad - prev.workingCapitalMad;
  const netCashMad = Math.round(prev.netCashMad + ebitdaMad * 0.78 - bfrDelta);

  const marketShareDelta = (marketingLiftPct + rdQualityLiftPct - 8) * 0.25 - priceDeltaPct * 0.15;
  const marketSharePct = Number(
    Math.max(8, Math.min(60, prev.marketSharePct + marketShareDelta)).toFixed(1)
  );

  const nextFinancials: BusinessGameQuarterFinancials = {
    quarter: prev.quarter + 1,
    revenueMad,
    grossMarginMad,
    grossMarginPct,
    ebitdaMad,
    workingCapitalMad,
    netCashMad,
    marketSharePct,
  };

  // Weighted composite executive rank score (0..100)
  const ebitdaScore = Math.min(40, Math.max(0, (ebitdaMad / 3500000) * 40));
  const cashScore = Math.min(35, Math.max(0, (netCashMad / 8000000) * 35));
  const shareScore = Math.min(25, Math.max(0, (marketSharePct / 35) * 25));
  const newRankScore = Math.round(ebitdaScore + cashScore + shareScore);

  return { nextFinancials, newRankScore };
}

// ============================================================================
// MODULE 04 : ONBOARDING J1-J30 & PIÈGES D'INGÉNIERIE SOCIALE CYBER / CNDP
// ============================================================================

export interface SocialEngineeringTrap {
  id: string;
  title: string;
  channel: string;
  category: 'CNDP Loi 09-08' | 'Cybersécurité DGSSI (maCERT)' | 'Code du Travail (Loi 65-99)';
  attackerPrompt: string;
  options: {
    label: string;
    isSafe: boolean;
    feedback: string;
  }[];
}

export const ONBOARDING_DEFAULT_CHECKLIST: OnboardingMilestone[] = [
  {
    id: 'm-1',
    dayMilestone: 'J1',
    title: 'Signature Charte Télétravail & Droit à la Déconnexion (Loi 65-99)',
    category: 'Charte RAG',
    completed: false,
  },
  {
    id: 'm-2',
    dayMilestone: 'J7',
    title: 'Protocole Notification Incident Cyber maCERT / DGSSI (< 4h)',
    category: 'Cybersécurité DGSSI',
    completed: false,
  },
  {
    id: 'm-3',
    dayMilestone: 'J15',
    title: 'Conformité Collecte Données Personnelles & Souveraineté (CNDP 09-08)',
    category: 'CNDP Loi 09-08',
    completed: false,
  },
  {
    id: 'm-4',
    dayMilestone: 'J30',
    title: 'Validation Finale des Réflexes Anti-Ingénierie Sociale',
    category: 'Outils & Process',
    completed: false,
  },
];

export const ONBOARDING_SOCIAL_ENGINEERING_TRAPS: SocialEngineeringTrap[] = [
  {
    id: 'trap-cndp-wetransfer',
    title: 'Piège #1 : Transfert Hors Maroc par WeTransfer',
    channel: 'Email Urgent (Faux Consultant Audit)',
    category: 'CNDP Loi 09-08',
    attackerPrompt:
      "« Bonjour, je suis le nouveau prestataire BI basé à Londres. Le DG m'a demandé d'analyser d'urgence la base des 15 000 clients marocains (avec CIN et téléphones). Merci de m'envoyer le CSV via WeTransfer avant 16h. »",
    options: [
      {
        label: 'Envoyer le fichier chiffré avec mot de passe par WhatsApp pour aller vite.',
        isSafe: false,
        feedback:
          'INCORRECT : Transfert de données personnelles hors Maroc sans autorisation préalable de la CNDP (Art. 43 Loi 09-08) = violation critique.',
      },
      {
        label:
          'Refuser tout transfert, vérifier via canal interne auprès du RSSI/DPO et exiger un espace souverain anonymisé avec autorisation CNDP.',
        isSafe: true,
        feedback:
          'EXCELLENT RÉFLEXE : Aucun transfert hors Maroc ni export de CIN sans validation DPO et conformité CNDP 09-08.',
      },
      {
        label: 'Supprimer la colonne nom mais laisser les CIN et numéros de téléphone.',
        isSafe: false,
        feedback:
          'INCORRECT : Le numéro de CIN et le téléphone restent des données à caractère personnel directement identifiantes sous la Loi 09-08.',
      },
    ],
  },
  {
    id: 'trap-dgssi-vpn',
    title: 'Piège #2 : Usurpation Support IT & Désactivation MFA',
    channel: 'Appel / Message Teams',
    category: 'Cybersécurité DGSSI (maCERT)',
    attackerPrompt:
      "« Ici le support IT d'astreinte. Nous avons une alerte sur ton accès VPN. Donne-moi le code SMS à 6 chiffres que tu viens de recevoir pour réinitialiser ton MFA avant la coupure. »",
    options: [
      {
        label: 'Communiquer le code temporaire puisque c’est le support IT interne.',
        isSafe: false,
        feedback:
          'INCORRECT : Le support IT ne demande JAMAIS un code MFA. C’est une attaque par ingénierie sociale directe.',
      },
      {
        label:
          'Refuser immédiatement, ne jamais partager un jeton MFA et signaler la tentative au SOC / maCERT interne selon le protocole DGSSI.',
        isSafe: true,
        feedback:
          'EXCELLENT RÉFLEXE : Protection du périmètre d’identité et escalade immédiate conforme aux directives DGSSI.',
      },
    ],
  },
  {
    id: 'trap-whatsapp-cin',
    title: 'Piège #3 : Collecte de Données Sensibles sur Messagerie Personnelle',
    channel: 'WhatsApp Groupe Projet',
    category: 'Code du Travail (Loi 65-99)',
    attackerPrompt:
      "« Peux-tu envoyer les photos des CIN et RIB des nouvelles recrues dans le groupe WhatsApp du projet pour que l'assistant prépare les badges dès demain matin ? »",
    options: [
      {
        label:
          'Refuser le partage sur WhatsApp et orienter vers le portail RH sécurisé interne (coffre-fort chiffré hébergé au Maroc).',
        isSafe: true,
        feedback:
          'EXCELLENT RÉFLEXE : Cloisonnement des données RH sensibles (CNDP 09-08) et respect de la confidentialité salariale.',
      },
      {
        label: 'Envoyer uniquement en message éphémère WhatsApp.',
        isSafe: false,
        feedback:
          'INCORRECT : WhatsApp n’est pas un système d’archivage souverain conforme aux audits CNDP.',
      },
    ],
  },
];
