import {
  INDUSTRY_CATALOGS,
  type AuditLogEntry,
  type ClinicalPriorAuthRecord,
  type FreightShipmentRecord,
  type IndustryId,
  type TreasurySettlementRecord,
} from '../src/shared/industries.ts';

const HS_DUTY_SCHEDULE: Record<string, { description: string; baseRatePct: number; section301Pct: number }> = {
  '8504': { description: 'Electrical transformers, static converters & power supplies', baseRatePct: 2.5, section301Pct: 25.0 },
  '8471': { description: 'Automatic data processing machines & server units', baseRatePct: 0.0, section301Pct: 25.0 },
  '3004': { description: 'Medicaments packaged for therapeutic or prophylactic use', baseRatePct: 0.0, section301Pct: 0.0 },
  '8708': { description: 'Motor vehicle parts, drive axles & gearbox assemblies', baseRatePct: 2.5, section301Pct: 25.0 },
  '9018': { description: 'Medical, surgical & diagnostic imaging instruments', baseRatePct: 0.0, section301Pct: 7.5 },
};

const PORT_CONGESTION_TABLE: Record<string, { portName: string; avgBerthWaitHours: number; standardFreeDays: number; tier1DailyUsd: number; tier2DailyUsd: number }> = {
  CNSHA: { portName: 'Port of Shanghai', avgBerthWaitHours: 19, standardFreeDays: 5, tier1DailyUsd: 165, tier2DailyUsd: 280 },
  USLAX: { portName: 'Port of Los Angeles', avgBerthWaitHours: 34, standardFreeDays: 4, tier1DailyUsd: 185, tier2DailyUsd: 310 },
  USNYC: { portName: 'Port of New York & New Jersey', avgBerthWaitHours: 22, standardFreeDays: 4, tier1DailyUsd: 195, tier2DailyUsd: 325 },
  NLRTM: { portName: 'Port of Rotterdam', avgBerthWaitHours: 14, standardFreeDays: 5, tier1DailyUsd: 150, tier2DailyUsd: 260 },
  DEHAM: { portName: 'Port of Hamburg', avgBerthWaitHours: 16, standardFreeDays: 5, tier1DailyUsd: 155, tier2DailyUsd: 265 },
  SGSIN: { portName: 'PSA Singapore', avgBerthWaitHours: 11, standardFreeDays: 7, tier1DailyUsd: 140, tier2DailyUsd: 240 },
};

const FORMULARY_TABLE: Record<string, { name: string; tier: string; priorAuthRequired: boolean; stepTherapyRequired: boolean; approvedIcd10Prefixes: string[]; estimatedCopayUsd: number }> = {
  J0178: {
    name: 'Aflibercept 2mg Intravitreal Injection',
    tier: 'Tier 4 · Specialty Biologic',
    priorAuthRequired: true,
    stepTherapyRequired: true,
    approvedIcd10Prefixes: ['E11.3', 'H35.3'],
    estimatedCopayUsd: 250,
  },
  '70553': {
    name: 'MRI Brain w/o & w/ Contrast Material',
    tier: 'Tier 2 · High-Tech Imaging',
    priorAuthRequired: true,
    stepTherapyRequired: false,
    approvedIcd10Prefixes: ['G43', 'R51', 'C71', 'M54'],
    estimatedCopayUsd: 120,
  },
  J9271: {
    name: 'Pembrolizumab 200mg IV Oncology Infusion',
    tier: 'Tier 5 · Oncology Medical Benefit',
    priorAuthRequired: true,
    stepTherapyRequired: false,
    approvedIcd10Prefixes: ['C34', 'C43', 'C64'],
    estimatedCopayUsd: 350,
  },
  '99214': {
    name: 'Outpatient Evaluation & Management Level 4',
    tier: 'Tier 1 · Standard Outpatient',
    priorAuthRequired: false,
    stepTherapyRequired: false,
    approvedIcd10Prefixes: ['E11', 'I10', 'J45', 'M54'],
    estimatedCopayUsd: 40,
  },
};

const FX_REFERENCE_RATES: Record<string, number> = {
  'USD/EUR': 0.9214,
  'EUR/USD': 1.0853,
  'USD/GBP': 0.7862,
  'GBP/USD': 1.2719,
  'USD/JPY': 151.42,
  'JPY/USD': 0.006604,
  'EUR/GBP': 0.8533,
  'GBP/EUR': 1.1719,
  'EUR/JPY': 164.34,
  'GBP/JPY': 192.59,
};

const RAIL_CUTOFFS = [
  { rail: 'Fedwire', currency: 'USD', cutoffUtc: '23:00 UTC', feeUsd: 18, settlementFinality: 'Real-time Gross (RTGS)' },
  { rail: 'CHIPS', currency: 'USD', cutoffUtc: '22:00 UTC', feeUsd: 12, settlementFinality: 'End-of-day Netting' },
  { rail: 'TARGET2', currency: 'EUR', cutoffUtc: '17:00 UTC', feeUsd: 15, settlementFinality: 'Real-time Gross (RTGS)' },
  { rail: 'SWIFT gpi', currency: 'Multi', cutoffUtc: '24/7 Rolling', feeUsd: 28, settlementFinality: 'Correspondent Tracked' },
];

const SANCTIONS_WATCHLIST_TERMS = [
  'caspian',
  'syndicate',
  'volga',
  'pyongyang',
  'embargo',
  'shadow fleet',
  'sanctioned',
];

const HIGH_RISK_BIC_COUNTRIES = new Set(['KP', 'IR', 'SY', 'BY', 'RU']);

class IndustryStateStore {
  freightShipments: FreightShipmentRecord[];
  clinicalPriorAuths: ClinicalPriorAuthRecord[];
  treasurySettlements: TreasurySettlementRecord[];
  auditLogs: AuditLogEntry[];

  constructor() {
    this.freightShipments = [
      {
        bolNumber: 'BOL-904182',
        vesselName: 'M/V MAERSK ELBE',
        imoNumber: 'IMO 9842110',
        originPort: 'CNSHA',
        destinationPort: 'USLAX',
        hsCode: '8504.40',
        commodity: 'Industrial Inverter Modules',
        incoterm: 'CIF',
        containers: 4,
        weightKg: 42800,
        declaredValueUsd: 184000,
        freeTimeDays: 4,
        daysAtPort: 7,
        status: 'Hold - Inspection',
        updatedAt: '2026-12-11T03:18:00Z',
      },
      {
        bolNumber: 'BOL-904195',
        vesselName: 'M/V CMA CGM MARCO',
        imoNumber: 'IMO 9454436',
        originPort: 'DEHAM',
        destinationPort: 'USNYC',
        hsCode: '8708.99',
        commodity: 'Hydraulic Transmission Assemblies',
        incoterm: 'FOB',
        containers: 2,
        weightKg: 26400,
        declaredValueUsd: 142500,
        freeTimeDays: 4,
        daysAtPort: 3,
        status: 'Cleared',
        updatedAt: '2026-12-11T02:44:00Z',
      },
      {
        bolNumber: 'BOL-904210',
        vesselName: 'M/V ONE APUS',
        imoNumber: 'IMO 9806079',
        originPort: 'SGSIN',
        destinationPort: 'USLAX',
        hsCode: '8471.30',
        commodity: 'Rackmount Edge Compute Nodes',
        incoterm: 'DDP',
        containers: 6,
        weightKg: 51200,
        declaredValueUsd: 620000,
        freeTimeDays: 5,
        daysAtPort: 4,
        status: 'Pending Entry',
        updatedAt: '2026-12-11T03:50:00Z',
      },
      {
        bolNumber: 'BOL-904228',
        vesselName: 'M/V HAPAG EXPRESS',
        imoNumber: 'IMO 9708851',
        originPort: 'NLRTM',
        destinationPort: 'USNYC',
        hsCode: '3004.90',
        commodity: 'Cold-Chain Biologic Reagents',
        incoterm: 'CIF',
        containers: 1,
        weightKg: 8900,
        declaredValueUsd: 495000,
        freeTimeDays: 4,
        daysAtPort: 0,
        status: 'In Transit',
        updatedAt: '2026-12-11T01:10:00Z',
      },
    ];

    this.clinicalPriorAuths = [
      {
        paId: 'PA-44019',
        patientRef: 'pat-8821',
        ageBand: '60-64',
        icd10Code: 'E11.3211',
        cptOrHcpcs: 'J0178',
        serviceDescription: 'Aflibercept 2mg Intravitreal Injection',
        payerPlan: 'Aetna Commercial PPO',
        urgency: 'Routine',
        stepTherapyCompleted: true,
        estimatedChargeUsd: 2180,
        status: 'Approved',
        updatedAt: '2026-12-11T02:55:00Z',
      },
      {
        paId: 'PA-44024',
        patientRef: 'pat-7410',
        ageBand: '50-54',
        icd10Code: 'M54.50',
        cptOrHcpcs: '70553',
        serviceDescription: 'MRI Brain w/ & w/o Contrast',
        payerPlan: 'BCBS Federal',
        urgency: 'Urgent',
        stepTherapyCompleted: false,
        estimatedChargeUsd: 3450,
        status: 'Pending Clinical Review',
        updatedAt: '2026-12-11T03:35:00Z',
      },
      {
        paId: 'PA-44031',
        patientRef: 'pat-5209',
        ageBand: '65-69',
        icd10Code: 'C34.90',
        cptOrHcpcs: 'J9271',
        serviceDescription: 'Pembrolizumab 200mg IV Infusion',
        payerPlan: 'Medicare Part B',
        urgency: 'Urgent',
        stepTherapyCompleted: true,
        estimatedChargeUsd: 11420,
        status: 'Approved',
        updatedAt: '2026-12-11T01:40:00Z',
      },
      {
        paId: 'PA-44042',
        patientRef: 'pat-3194',
        ageBand: '40-44',
        icd10Code: 'E11.319',
        cptOrHcpcs: 'J0178',
        serviceDescription: 'Aflibercept 2mg Intravitreal Injection',
        payerPlan: 'Aetna Commercial PPO',
        urgency: 'Routine',
        stepTherapyCompleted: false,
        estimatedChargeUsd: 2180,
        status: 'Additional Info Required',
        updatedAt: '2026-12-11T03:12:00Z',
      },
    ];

    this.treasurySettlements = [
      {
        transactionId: 'TXN-77104',
        messageType: 'pacs.008',
        originatorName: 'Pacific Logistics Holdings LLC',
        originatorBic: 'CHASUS33',
        beneficiaryName: 'Hamburg Port Equipment GmbH',
        beneficiaryBic: 'DEUTDEFF',
        currency: 'EUR',
        amount: 642500,
        rail: 'TARGET2',
        sanctionsDisposition: 'Clear',
        status: 'Settled',
        updatedAt: '2026-12-11T02:20:00Z',
      },
      {
        transactionId: 'TXN-77112',
        messageType: 'pacs.008',
        originatorName: 'Apex Energy Trading Corp',
        originatorBic: 'CITIUS33',
        beneficiaryName: 'Caspian Trade Syndicate LLC',
        beneficiaryBic: 'HSBCGB2L',
        currency: 'USD',
        amount: 1480000,
        rail: 'Fedwire',
        sanctionsDisposition: 'Review',
        status: 'Compliance Hold',
        updatedAt: '2026-12-11T03:42:00Z',
      },
      {
        transactionId: 'TXN-77119',
        messageType: 'pacs.009',
        originatorName: 'Meridian Treasury Desk',
        originatorBic: 'BOFAUS3N',
        beneficiaryName: 'Mitsubishi Heavy Clearing',
        beneficiaryBic: 'BOTKJPJT',
        currency: 'JPY',
        amount: 84500000,
        rail: 'SWIFT gpi',
        sanctionsDisposition: 'Clear',
        status: 'Pending Cut-Off',
        updatedAt: '2026-12-11T03:58:00Z',
      },
      {
        transactionId: 'TXN-77125',
        messageType: 'pacs.008',
        originatorName: 'Northstar BioLabs Inc',
        originatorBic: 'CHASUS33',
        beneficiaryName: 'Thames Diagnostic Systems Ltd',
        beneficiaryBic: 'BARCGB22',
        currency: 'GBP',
        amount: 318200,
        rail: 'SWIFT gpi',
        sanctionsDisposition: 'Clear',
        status: 'Settled',
        updatedAt: '2026-12-11T01:52:00Z',
      },
    ];

    this.auditLogs = [];
  }

  recordAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
    const fullEntry: AuditLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.auditLogs.unshift(fullEntry);
    if (this.auditLogs.length > 60) {
      this.auditLogs.length = 60;
    }
    return fullEntry;
  }
}

export const store = new IndustryStateStore();

// Domain computation helpers
export function computeCustomsAndDemurrage(input: {
  hsCode: string;
  declaredValueUsd: number;
  originCountry: string;
  containers: number;
  daysAtPort: number;
  freeTimeDays?: number;
}) {
  const chapter = input.hsCode.replace(/\./g, '').slice(0, 4);
  const tariff = HS_DUTY_SCHEDULE[chapter] ?? {
    description: `General Merchandise (HS Chapter ${chapter})`,
    baseRatePct: 3.2,
    section301Pct: 0.0,
  };
  const applies301 = input.originCountry.toUpperCase() === 'CN' ? tariff.section301Pct : 0;
  const baseDutyUsd = Number(((input.declaredValueUsd * tariff.baseRatePct) / 100).toFixed(2));
  const section301Usd = Number(((input.declaredValueUsd * applies301) / 100).toFixed(2));
  const mpfUsd = Number(Math.min(634.62, Math.max(32.71, input.declaredValueUsd * 0.003464)).toFixed(2));

  const freeTime = input.freeTimeDays ?? 4;
  const billableDays = Math.max(0, input.daysAtPort - freeTime);
  const tier1Days = Math.min(4, billableDays);
  const tier2Days = Math.max(0, billableDays - 4);
  const demurragePerContainerUsd = tier1Days * 185 + tier2Days * 310;
  const totalDemurrageUsd = Number((demurragePerContainerUsd * input.containers).toFixed(2));
  const totalLandedFeesUsd = Number((baseDutyUsd + section301Usd + mpfUsd + totalDemurrageUsd).toFixed(2));

  return {
    hsCode: input.hsCode,
    commodityClassification: tariff.description,
    originCountry: input.originCountry.toUpperCase(),
    declaredValueUsd: input.declaredValueUsd,
    dutyBreakdown: {
      baseRatePct: tariff.baseRatePct,
      baseDutyUsd,
      section301Pct: applies301,
      section301Usd,
      merchandiseProcessingFeeUsd: mpfUsd,
    },
    demurrageBreakdown: {
      containers: input.containers,
      daysAtPort: input.daysAtPort,
      freeTimeDays: freeTime,
      billableDemurrageDays: billableDays,
      totalDemurrageUsd,
    },
    totalEstimatedCustomsAndPortFeesUsd: totalLandedFeesUsd,
  };
}

export function fileCustomsEntry(input: {
  bolNumber: string;
  entryType: string;
  brokerFilerCode: string;
}) {
  const shipment = store.freightShipments.find(
    (s) => s.bolNumber.toUpperCase() === input.bolNumber.trim().toUpperCase(),
  );
  if (!shipment) {
    throw new Error(`Bill of Lading ${input.bolNumber} not found in active freight ledger.`);
  }
  const filer = input.brokerFilerCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{3}$/.test(filer)) {
    throw new Error('Broker filer code must be exactly 3 alphanumeric characters.');
  }

  const requiresIntensiveExam = shipment.declaredValueUsd > 500000 && input.entryType.startsWith('03');
  shipment.status = requiresIntensiveExam ? 'Hold - Inspection' : 'Cleared';
  shipment.updatedAt = new Date().toISOString();

  const quote = computeCustomsAndDemurrage({
    hsCode: shipment.hsCode,
    declaredValueUsd: shipment.declaredValueUsd,
    originCountry: shipment.originPort.slice(0, 2),
    containers: shipment.containers,
    daysAtPort: shipment.daysAtPort,
    freeTimeDays: shipment.freeTimeDays,
  });

  return {
    entryNumber: `${filer}-${Math.floor(1000000 + Math.random() * 8999999)}`,
    bolNumber: shipment.bolNumber,
    entryType: input.entryType,
    disposition: shipment.status,
    estimatedDutiesAndDemurrageUsd: quote.totalEstimatedCustomsAndPortFeesUsd,
    updatedAt: shipment.updatedAt,
  };
}

export function createShipmentManifest(input: {
  vesselName: string;
  originPort: string;
  destinationPort: string;
  hsCode: string;
  commodity: string;
  incoterm: 'CIF' | 'FOB' | 'DDP' | 'EXW';
  containers: number;
  declaredValueUsd: number;
}) {
  const origin = input.originPort.trim().toUpperCase();
  const dest = input.destinationPort.trim().toUpperCase();
  if (!/^[A-Z]{5}$/.test(origin) || !/^[A-Z]{5}$/.test(dest)) {
    throw new Error('Origin and destination ports must be valid 5-letter UN/LOCODE strings (e.g. CNSHA, USLAX).');
  }
  if (!/^\d{4}\.\d{2}$/.test(input.hsCode.trim())) {
    throw new Error('HS code must use XXXX.XX format (e.g. 8471.30).');
  }

  const nextSeq = 904230 + store.freightShipments.length * 7;
  const record: FreightShipmentRecord = {
    bolNumber: `BOL-${nextSeq}`,
    vesselName: input.vesselName.trim().toUpperCase(),
    imoNumber: `IMO ${9810000 + store.freightShipments.length * 131}`,
    originPort: origin,
    destinationPort: dest,
    hsCode: input.hsCode.trim(),
    commodity: input.commodity.trim(),
    incoterm: input.incoterm,
    containers: Math.max(1, Math.round(input.containers)),
    weightKg: Math.max(1000, Math.round(input.containers * 11400)),
    declaredValueUsd: Number(input.declaredValueUsd),
    freeTimeDays: PORT_CONGESTION_TABLE[dest]?.standardFreeDays ?? 4,
    daysAtPort: 0,
    status: 'Pending Entry',
    updatedAt: new Date().toISOString(),
  };
  store.freightShipments.unshift(record);
  return record;
}

export function evaluatePriorAuth(paId: string) {
  const record = store.clinicalPriorAuths.find(
    (p) => p.paId.toUpperCase() === paId.trim().toUpperCase(),
  );
  if (!record) {
    throw new Error(`Prior authorization case ${paId} not found.`);
  }
  const policy = FORMULARY_TABLE[record.cptOrHcpcs];
  const diagnosisMatches = policy
    ? policy.approvedIcd10Prefixes.some((prefix) => record.icd10Code.toUpperCase().startsWith(prefix))
    : true;
  const stepTherapyMet = !policy?.stepTherapyRequired || record.stepTherapyCompleted;

  const criteriaChecks = [
    {
      criterion: 'Active Payer Coverage & Benefit Verification',
      passed: true,
      detail: `${record.payerPlan} eligibility active`,
    },
    {
      criterion: 'ICD-10-CM Medical Necessity Pairing',
      passed: diagnosisMatches,
      detail: diagnosisMatches
        ? `${record.icd10Code} aligns with covered clinical indications for ${record.cptOrHcpcs}`
        : `${record.icd10Code} requires peer-to-peer medical necessity attestation`,
    },
    {
      criterion: 'Step-Therapy / Conservative Management Prerequisite',
      passed: stepTherapyMet,
      detail: stepTherapyMet
        ? 'Prerequisite step therapy satisfied or waived by policy'
        : 'Prior first-line therapy documentation missing',
    },
  ];

  const recommendedStatus: ClinicalPriorAuthRecord['status'] =
    diagnosisMatches && stepTherapyMet
      ? 'Approved'
      : !stepTherapyMet
        ? 'Additional Info Required'
        : 'Pending Clinical Review';

  return {
    paId: record.paId,
    patientRef: record.patientRef,
    payerPlan: record.payerPlan,
    code: record.cptOrHcpcs,
    icd10Code: record.icd10Code,
    currentStatus: record.status,
    recommendedDetermination: recommendedStatus,
    criteriaChecks,
  };
}

export function validateFhirResource(input: {
  resourceType: string;
  patientReference: string;
  icd10Code: string;
  cptOrHcpcs: string;
}) {
  const issues: Array<{ severity: 'error' | 'warning'; field: string; message: string }> = [];
  if (!['Claim', 'CoverageEligibilityRequest', 'PriorAuthorization'].includes(input.resourceType)) {
    issues.push({ severity: 'error', field: 'resourceType', message: 'Unsupported FHIR R4 financial resourceType.' });
  }
  if (!/^Patient\/[A-Za-z0-9-]+$/.test(input.patientReference.trim())) {
    issues.push({ severity: 'error', field: 'patient.reference', message: 'Must match Patient/<id> format.' });
  }
  if (!/^[A-TV-Z][0-9][0-9AB](\.[0-9A-TV-Z]{1,4})?$/.test(input.icd10Code.trim().toUpperCase())) {
    issues.push({ severity: 'error', field: 'diagnosis.diagnosisCodeableConcept', message: 'Invalid ICD-10-CM syntax.' });
  }
  if (!/^[A-Z0-9]{5}$/.test(input.cptOrHcpcs.trim().toUpperCase())) {
    issues.push({ severity: 'error', field: 'item.productOrService', message: 'CPT/HCPCS code must be 5 alphanumeric characters.' });
  }

  return {
    fhirVersion: '4.0.1',
    valid: issues.length === 0,
    issueCount: issues.length,
    issues,
    canonicalCodingSystems: {
      diagnosis: 'http://hl7.org/fhir/sid/icd-10-cm',
      procedure: 'http://www.ama-assn.org/go/cpt',
    },
  };
}

export function lookupFormulary(code: string, payerPlan: string) {
  const cleanCode = code.trim().toUpperCase();
  const entry = FORMULARY_TABLE[cleanCode];
  if (!entry) {
    return {
      code: cleanCode,
      payerPlan,
      found: false,
      tier: 'Unlisted · Manual Benefit Check',
      priorAuthRequired: true,
      stepTherapyRequired: false,
      estimatedCopayUsd: 150,
    };
  }
  const copayMultiplier = payerPlan === 'Medicare Part B' ? 0.8 : payerPlan === 'BCBS Federal' ? 0.9 : 1.0;
  return {
    code: cleanCode,
    payerPlan,
    found: true,
    ...entry,
    estimatedCopayUsd: Math.round(entry.estimatedCopayUsd * copayMultiplier),
  };
}

export function submitPriorAuth(input: {
  patientRef: string;
  icd10Code: string;
  cptOrHcpcs: string;
  serviceDescription: string;
  payerPlan: string;
  urgency: 'Routine' | 'Urgent';
  stepTherapyCompleted: boolean;
}) {
  const cleanIcd = input.icd10Code.trim().toUpperCase();
  const cleanCpt = input.cptOrHcpcs.trim().toUpperCase();
  const policy = FORMULARY_TABLE[cleanCpt];
  const diagnosisMatches = policy
    ? policy.approvedIcd10Prefixes.some((p) => cleanIcd.startsWith(p))
    : true;
  const stepMet = !policy?.stepTherapyRequired || input.stepTherapyCompleted;

  const status: ClinicalPriorAuthRecord['status'] =
    diagnosisMatches && stepMet
      ? 'Approved'
      : !stepMet
        ? 'Additional Info Required'
        : 'Pending Clinical Review';

  const nextId = `PA-${44050 + store.clinicalPriorAuths.length * 6}`;
  const record: ClinicalPriorAuthRecord = {
    paId: nextId,
    patientRef: input.patientRef.trim(),
    ageBand: '45-49',
    icd10Code: cleanIcd,
    cptOrHcpcs: cleanCpt,
    serviceDescription: input.serviceDescription.trim(),
    payerPlan: input.payerPlan,
    urgency: input.urgency,
    stepTherapyCompleted: input.stepTherapyCompleted,
    estimatedChargeUsd: cleanCpt === 'J9271' ? 11420 : cleanCpt === '70553' ? 3450 : 2180,
    status,
    updatedAt: new Date().toISOString(),
  };
  store.clinicalPriorAuths.unshift(record);
  return record;
}

export function screenSanctions(entityName: string, bicCode: string) {
  const normalizedName = entityName.trim().toLowerCase();
  const cleanBic = bicCode.trim().toUpperCase();
  if (!/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(cleanBic)) {
    throw new Error('BIC must follow ISO 9362 8- or 11-character format (e.g. DEUTDEFF).');
  }
  const countryCode = cleanBic.slice(4, 6);
  const matchedTerms = SANCTIONS_WATCHLIST_TERMS.filter((term) => normalizedName.includes(term));
  const highRiskCountry = HIGH_RISK_BIC_COUNTRIES.has(countryCode);

  let disposition: 'Clear' | 'Review' | 'Blocked' = 'Clear';
  let riskScore = 4;
  if (highRiskCountry) {
    disposition = 'Blocked';
    riskScore = 96;
  } else if (matchedTerms.length > 0) {
    disposition = 'Review';
    riskScore = 72;
  }

  return {
    entityName: entityName.trim(),
    bicCode: cleanBic,
    jurisdictionIso: countryCode,
    disposition,
    matchScore: riskScore,
    matchedWatchlistIndicators: matchedTerms,
    highRiskJurisdiction: highRiskCountry,
    screenedAt: new Date().toISOString(),
  };
}

export function validatePacs008(input: {
  originatorBic: string;
  beneficiaryBic: string;
  currency: string;
  amount: number;
}) {
  const bicRegex = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/;
  const errors: string[] = [];
  if (!bicRegex.test(input.originatorBic.trim().toUpperCase())) {
    errors.push('Invalid debtor agent BIC (ISO 9362).');
  }
  if (!bicRegex.test(input.beneficiaryBic.trim().toUpperCase())) {
    errors.push('Invalid creditor agent BIC (ISO 9362).');
  }
  if (!['USD', 'EUR', 'GBP', 'JPY'].includes(input.currency.toUpperCase())) {
    errors.push('Currency must be one of supported clearing currencies: USD, EUR, GBP, JPY.');
  }
  if (!(input.amount > 0)) {
    errors.push('Interbank settlement amount must be greater than zero.');
  }
  return {
    schema: 'pacs.008.001.08',
    valid: errors.length === 0,
    errors,
    uetrSample: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
  };
}

export function computeFxSettlementQuote(baseCurrency: string, quoteCurrency: string, amount: number) {
  const base = baseCurrency.toUpperCase();
  const quote = quoteCurrency.toUpperCase();
  const pair = `${base}/${quote}`;
  const midRate = base === quote ? 1.0 : FX_REFERENCE_RATES[pair] ?? 1.045;
  const spreadBps = base === quote ? 0 : 12;
  const effectiveRate = Number((midRate * (1 - spreadBps / 10000)).toFixed(6));
  const convertedAmount = Number((amount * effectiveRate).toFixed(2));
  const railInfo = RAIL_CUTOFFS.find((r) => r.currency === quote) ?? RAIL_CUTOFFS[3];

  return {
    pair,
    notionalAmount: amount,
    midMarketRate: midRate,
    institutionalSpreadBps: spreadBps,
    effectiveExecutionRate: effectiveRate,
    settlementProceeds: convertedAmount,
    recommendedRail: railInfo.rail,
    cutoffUtc: railInfo.cutoffUtc,
    wireFeeUsd: railInfo.feeUsd,
  };
}

export function initiateWireSettlement(input: {
  originatorName: string;
  originatorBic: string;
  beneficiaryName: string;
  beneficiaryBic: string;
  currency: 'USD' | 'EUR' | 'GBP' | 'JPY';
  amount: number;
  rail: 'Fedwire' | 'CHIPS' | 'TARGET2' | 'SWIFT gpi';
}) {
  const origCheck = screenSanctions(input.originatorName, input.originatorBic);
  const beneCheck = screenSanctions(input.beneficiaryName, input.beneficiaryBic);

  const worstDisposition: TreasurySettlementRecord['sanctionsDisposition'] =
    origCheck.disposition === 'Blocked' || beneCheck.disposition === 'Blocked'
      ? 'Blocked'
      : origCheck.disposition === 'Review' || beneCheck.disposition === 'Review'
        ? 'Review'
        : 'Clear';

  const status: TreasurySettlementRecord['status'] =
    worstDisposition === 'Blocked'
      ? 'Returned'
      : worstDisposition === 'Review'
        ? 'Compliance Hold'
        : 'Settled';

  const nextId = `TXN-${77130 + store.treasurySettlements.length * 9}`;
  const record: TreasurySettlementRecord = {
    transactionId: nextId,
    messageType: 'pacs.008',
    originatorName: input.originatorName.trim(),
    originatorBic: origCheck.bicCode,
    beneficiaryName: input.beneficiaryName.trim(),
    beneficiaryBic: beneCheck.bicCode,
    currency: input.currency,
    amount: Number(input.amount),
    rail: input.rail,
    sanctionsDisposition: worstDisposition,
    status,
    updatedAt: new Date().toISOString(),
  };
  store.treasurySettlements.unshift(record);
  return {
    settlement: record,
    screening: { originator: origCheck, beneficiary: beneCheck },
  };
}

// Execute an MCP tool by industry + name
export function executeMcpTool(
  industry: IndustryId,
  toolName: string,
  args: Record<string, unknown>,
): { isError: boolean; data: unknown } {
  try {
    if (industry === 'freight') {
      switch (toolName) {
        case 'lookup_bill_of_lading': {
          const bol = String(args.bol_number ?? '');
          const found = store.freightShipments.find(
            (s) => s.bolNumber.toUpperCase() === bol.trim().toUpperCase(),
          );
          if (!found) {
            return { isError: true, data: { error: `Bill of Lading ${bol} not found.` } };
          }
          const portPolicy = PORT_CONGESTION_TABLE[found.destinationPort] ?? null;
          return { isError: false, data: { shipment: found, destinationTerminalPolicy: portPolicy } };
        }
        case 'calculate_customs_and_demurrage': {
          const res = computeCustomsAndDemurrage({
            hsCode: String(args.hs_code ?? '8504.40'),
            declaredValueUsd: Number(args.declared_value_usd ?? 0),
            originCountry: String(args.origin_country ?? 'CN'),
            containers: Number(args.containers ?? 1),
            daysAtPort: Number(args.days_at_port ?? 0),
            freeTimeDays: args.free_time_days !== undefined ? Number(args.free_time_days) : 4,
          });
          return { isError: false, data: res };
        }
        case 'file_customs_entry': {
          const res = fileCustomsEntry({
            bolNumber: String(args.bol_number ?? ''),
            entryType: String(args.entry_type ?? '01 - Consumption'),
            brokerFilerCode: String(args.broker_filer_code ?? 'KST'),
          });
          return { isError: false, data: res };
        }
        case 'create_shipment_manifest': {
          const res = createShipmentManifest({
            vesselName: String(args.vessel_name ?? ''),
            originPort: String(args.origin_port ?? ''),
            destinationPort: String(args.destination_port ?? ''),
            hsCode: String(args.hs_code ?? ''),
            commodity: String(args.commodity ?? ''),
            incoterm: (String(args.incoterm ?? 'CIF') as 'CIF' | 'FOB' | 'DDP' | 'EXW'),
            containers: Number(args.containers ?? 1),
            declaredValueUsd: Number(args.declared_value_usd ?? 0),
          });
          return { isError: false, data: res };
        }
      }
    }

    if (industry === 'clinical') {
      switch (toolName) {
        case 'evaluate_prior_authorization': {
          return { isError: false, data: evaluatePriorAuth(String(args.pa_id ?? '')) };
        }
        case 'validate_fhir_bundle': {
          return {
            isError: false,
            data: validateFhirResource({
              resourceType: String(args.resource_type ?? 'Claim'),
              patientReference: String(args.patient_reference ?? ''),
              icd10Code: String(args.icd10_code ?? ''),
              cptOrHcpcs: String(args.cpt_or_hcpcs ?? ''),
            }),
          };
        }
        case 'lookup_formulary_coverage': {
          return {
            isError: false,
            data: lookupFormulary(String(args.code ?? ''), String(args.payer_plan ?? 'Aetna Commercial PPO')),
          };
        }
        case 'submit_prior_auth_request': {
          const res = submitPriorAuth({
            patientRef: String(args.patient_ref ?? ''),
            icd10Code: String(args.icd10_code ?? ''),
            cptOrHcpcs: String(args.cpt_or_hcpcs ?? ''),
            serviceDescription: String(args.service_description ?? ''),
            payerPlan: String(args.payer_plan ?? 'Aetna Commercial PPO'),
            urgency: (String(args.urgency ?? 'Routine') as 'Routine' | 'Urgent'),
            stepTherapyCompleted: Boolean(args.step_therapy_completed),
          });
          return { isError: false, data: res };
        }
      }
    }

    if (industry === 'treasury') {
      switch (toolName) {
        case 'screen_counterparty_sanctions': {
          return {
            isError: false,
            data: screenSanctions(String(args.entity_name ?? ''), String(args.bic_code ?? '')),
          };
        }
        case 'validate_iso20022_pacs008': {
          return {
            isError: false,
            data: validatePacs008({
              originatorBic: String(args.originator_bic ?? ''),
              beneficiaryBic: String(args.beneficiary_bic ?? ''),
              currency: String(args.currency ?? 'USD'),
              amount: Number(args.amount ?? 0),
            }),
          };
        }
        case 'calculate_fx_settlement_quote': {
          return {
            isError: false,
            data: computeFxSettlementQuote(
              String(args.base_currency ?? 'USD'),
              String(args.quote_currency ?? 'EUR'),
              Number(args.amount ?? 0),
            ),
          };
        }
        case 'initiate_wire_settlement': {
          const res = initiateWireSettlement({
            originatorName: String(args.originator_name ?? ''),
            originatorBic: String(args.originator_bic ?? ''),
            beneficiaryName: String(args.beneficiary_name ?? ''),
            beneficiaryBic: String(args.beneficiary_bic ?? ''),
            currency: (String(args.currency ?? 'USD') as 'USD' | 'EUR' | 'GBP' | 'JPY'),
            amount: Number(args.amount ?? 0),
            rail: (String(args.rail ?? 'Fedwire') as 'Fedwire' | 'CHIPS' | 'TARGET2' | 'SWIFT gpi'),
          });
          return { isError: false, data: res };
        }
      }
    }

    return { isError: true, data: { error: `Unknown tool '${toolName}' for vertical '${industry}'.` } };
  } catch (err) {
    return {
      isError: true,
      data: { error: err instanceof Error ? err.message : 'Tool execution error' },
    };
  }
}

export function readMcpResource(industry: IndustryId, uri: string): { mimeType: string; text: string } | null {
  if (industry === 'freight') {
    if (uri === 'freight://shipments/active') {
      return { mimeType: 'application/json', text: JSON.stringify(store.freightShipments, null, 2) };
    }
    if (uri === 'freight://tariffs/hs-schedule') {
      return { mimeType: 'application/json', text: JSON.stringify(HS_DUTY_SCHEDULE, null, 2) };
    }
    if (uri === 'freight://ports/congestion') {
      return { mimeType: 'application/json', text: JSON.stringify(PORT_CONGESTION_TABLE, null, 2) };
    }
  }
  if (industry === 'clinical') {
    if (uri === 'clinical://prior-auth/queue') {
      return { mimeType: 'application/json', text: JSON.stringify(store.clinicalPriorAuths, null, 2) };
    }
    if (uri === 'clinical://formulary/specialty-drugs') {
      return { mimeType: 'application/json', text: JSON.stringify(FORMULARY_TABLE, null, 2) };
    }
  }
  if (industry === 'treasury') {
    if (uri === 'treasury://settlements/ledger') {
      return { mimeType: 'application/json', text: JSON.stringify(store.treasurySettlements, null, 2) };
    }
    if (uri === 'treasury://rails/cutoff-windows') {
      return { mimeType: 'application/json', text: JSON.stringify(RAIL_CUTOFFS, null, 2) };
    }
  }
  return null;
}

export function getMcpPrompt(industry: IndustryId, name: string, args: Record<string, string>) {
  if (industry === 'freight' && name === 'customs_clearance_audit') {
    const bol = args.bol_number || 'BOL-904182';
    const shipment = store.freightShipments.find((s) => s.bolNumber.toUpperCase() === bol.toUpperCase());
    return {
      description: `Customs clearance audit brief for ${bol}`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Perform a licensed customs broker audit for Bill of Lading ${bol}. ${
              shipment
                ? `Current manifest: ${shipment.commodity} (HS ${shipment.hsCode}, ${shipment.originPort} -> ${shipment.destinationPort}, declared value $${shipment.declaredValueUsd.toLocaleString()}, status ${shipment.status}, ${shipment.daysAtPort} days at port vs ${shipment.freeTimeDays} free days).`
                : 'Look up the manifest first using lookup_bill_of_lading.'
            } Calculate exact Section 301 duty and demurrage exposure, verify Incoterm ${shipment?.incoterm ?? 'CIF'} responsibilities, and recommend immediate entry filing actions.`,
          },
        },
      ],
    };
  }
  if (industry === 'clinical' && name === 'peer_to_peer_appeal_letter') {
    const paId = args.pa_id || 'PA-44024';
    const caseItem = store.clinicalPriorAuths.find((p) => p.paId.toUpperCase() === paId.toUpperCase());
    return {
      description: `Medical necessity appeal brief for ${paId}`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Draft a structured payer peer-to-peer appeal memorandum for Prior Authorization ${paId}. ${
              caseItem
                ? `Patient ${caseItem.patientRef}, Payer: ${caseItem.payerPlan}, Diagnosis ICD-10: ${caseItem.icd10Code}, Requested CPT/HCPCS: ${caseItem.cptOrHcpcs} (${caseItem.serviceDescription}), Step Therapy Documented: ${caseItem.stepTherapyCompleted}.`
                : 'Evaluate case criteria first with evaluate_prior_authorization.'
            } Cite clinical guidelines and request expedited determination.`,
          },
        },
      ],
    };
  }
  if (industry === 'treasury' && name === 'compliance_escalation_memo') {
    const txnId = args.transaction_id || 'TXN-77112';
    const txn = store.treasurySettlements.find((t) => t.transactionId.toUpperCase() === txnId.toUpperCase());
    return {
      description: `AML/OFAC escalation memorandum for ${txnId}`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Prepare a Bank Secrecy Act / OFAC compliance escalation memo for transaction ${txnId}. ${
              txn
                ? `Originator: ${txn.originatorName} (${txn.originatorBic}), Beneficiary: ${txn.beneficiaryName} (${txn.beneficiaryBic}), Amount: ${txn.currency} ${txn.amount.toLocaleString()}, Rail: ${txn.rail}, Disposition: ${txn.sanctionsDisposition}.`
                : 'Inspect the settlement ledger resource first.'
            } Document required beneficial ownership verification and release/block recommendation.`,
          },
        },
      ],
    };
  }
  return null;
}

export function handleMcpJsonRpc(
  industry: IndustryId,
  body: { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> },
) {
  const started = performance.now();
  const id = body?.id ?? null;
  const method = body?.method ?? '';
  const params = body?.params ?? {};
  const catalog = INDUSTRY_CATALOGS[industry];

  const makeResult = (result: unknown, auditSummary: string, isError = false) => {
    const durationMs = Math.max(1, Math.round(performance.now() - started));
    store.recordAudit({
      industry,
      protocol: 'MCP',
      operation: method,
      status: isError ? 'error' : 'ok',
      durationMs,
      summary: auditSummary,
    });
    return { jsonrpc: '2.0', id, result };
  };

  const makeError = (code: number, message: string) => {
    const durationMs = Math.max(1, Math.round(performance.now() - started));
    store.recordAudit({
      industry,
      protocol: 'MCP',
      operation: method || 'unknown',
      status: 'error',
      durationMs,
      summary: message,
    });
    return { jsonrpc: '2.0', id, error: { code, message } };
  };

  switch (method) {
    case 'initialize':
      return makeResult(
        {
          protocolVersion: '2025-03-26',
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
          },
          serverInfo: {
            name: `strata-${industry}-mcp`,
            version: '1.0.0',
          },
          instructions: `${catalog.name} MCP Server (${catalog.standard}). Use tools to query or mutate live industry records.`,
        },
        `Initialized MCP session for ${catalog.shortName}`,
      );

    case 'notifications/initialized':
      return { jsonrpc: '2.0', id, result: {} };

    case 'ping':
      return makeResult({}, 'Ping acknowledged');

    case 'tools/list':
      return makeResult(
        {
          tools: catalog.tools.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          })),
        },
        `Listed ${catalog.tools.length} MCP tools`,
      );

    case 'tools/call': {
      const toolName = String(params.name ?? '');
      const toolArgs = (params.arguments as Record<string, unknown>) ?? {};
      const exec = executeMcpTool(industry, toolName, toolArgs);
      return makeResult(
        {
          content: [
            {
              type: 'text',
              text: JSON.stringify(exec.data, null, 2),
            },
          ],
          isError: exec.isError,
        },
        `Called tool ${toolName}`,
        exec.isError,
      );
    }

    case 'resources/list':
      return makeResult(
        {
          resources: catalog.resources,
        },
        `Listed ${catalog.resources.length} MCP resources`,
      );

    case 'resources/read': {
      const uri = String(params.uri ?? '');
      const res = readMcpResource(industry, uri);
      if (!res) {
        return makeError(-32602, `Resource URI not found: ${uri}`);
      }
      return makeResult(
        {
          contents: [
            {
              uri,
              mimeType: res.mimeType,
              text: res.text,
            },
          ],
        },
        `Read resource ${uri}`,
      );
    }

    case 'prompts/list':
      return makeResult(
        {
          prompts: catalog.prompts,
        },
        `Listed ${catalog.prompts.length} MCP prompts`,
      );

    case 'prompts/get': {
      const promptName = String(params.name ?? '');
      const promptArgs = (params.arguments as Record<string, string>) ?? {};
      const promptRes = getMcpPrompt(industry, promptName, promptArgs);
      if (!promptRes) {
        return makeError(-32602, `Prompt not found: ${promptName}`);
      }
      return makeResult(promptRes, `Rendered prompt ${promptName}`);
    }

    default:
      return makeError(-32601, `Method not found: ${method}`);
  }
}

export function buildOpenApiSpec(industry: IndustryId, serverOrigin: string) {
  const catalog = INDUSTRY_CATALOGS[industry];
  const paths: Record<string, unknown> = {};

  for (const ep of catalog.restEndpoints) {
    const methodKey = ep.method.toLowerCase();
    paths[ep.path] = {
      [methodKey]: {
        operationId: ep.id,
        summary: ep.summary,
        description: ep.description,
        ...(ep.sampleBody
          ? {
              requestBody: {
                required: true,
                content: {
                  'application/json': {
                    schema: { type: 'object' },
                    example: ep.sampleBody,
                  },
                },
              },
            }
          : {}),
        responses: {
          '200': {
            description: 'Successful operation',
            content: {
              'application/json': {
                schema: { type: 'object' },
              },
            },
          },
        },
      },
    };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: `Strata Protocol — ${catalog.name} API`,
      version: '1.0.0',
      description: `${catalog.summary} (${catalog.standard})`,
    },
    servers: [{ url: serverOrigin }],
    paths,
  };
}
