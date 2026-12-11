export type IndustryId = 'freight' | 'clinical' | 'treasury';

export interface ToolParamSchema {
  type: 'string' | 'number' | 'boolean' | 'object';
  description: string;
  enum?: string[];
  default?: string | number | boolean;
  example?: string | number | boolean;
}

export interface McpToolDefinition {
  name: string;
  title: string;
  description: string;
  mode: 'read' | 'write';
  inputSchema: {
    type: 'object';
    properties: Record<string, ToolParamSchema>;
    required: string[];
  };
}

export interface McpResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface McpPromptDefinition {
  name: string;
  description: string;
  arguments: Array<{
    name: string;
    description: string;
    required: boolean;
  }>;
}

export interface RestEndpointDefinition {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  summary: string;
  description: string;
  sampleQuery?: string;
  sampleBody?: Record<string, unknown>;
}

export interface IndustryCatalog {
  id: IndustryId;
  name: string;
  shortName: string;
  standard: string;
  summary: string;
  mcpPath: string;
  restBasePath: string;
  openApiPath: string;
  tools: McpToolDefinition[];
  resources: McpResourceDefinition[];
  prompts: McpPromptDefinition[];
  restEndpoints: RestEndpointDefinition[];
}

export interface FreightShipmentRecord {
  bolNumber: string;
  vesselName: string;
  imoNumber: string;
  originPort: string;
  destinationPort: string;
  hsCode: string;
  commodity: string;
  incoterm: 'CIF' | 'FOB' | 'DDP' | 'EXW';
  containers: number;
  weightKg: number;
  declaredValueUsd: number;
  freeTimeDays: number;
  daysAtPort: number;
  status: 'Cleared' | 'Hold - Inspection' | 'In Transit' | 'Pending Entry';
  updatedAt: string;
}

export interface ClinicalPriorAuthRecord {
  paId: string;
  patientRef: string;
  ageBand: string;
  icd10Code: string;
  cptOrHcpcs: string;
  serviceDescription: string;
  payerPlan: string;
  urgency: 'Routine' | 'Urgent';
  stepTherapyCompleted: boolean;
  estimatedChargeUsd: number;
  status: 'Approved' | 'Pending Clinical Review' | 'Additional Info Required' | 'Denied';
  updatedAt: string;
}

export interface TreasurySettlementRecord {
  transactionId: string;
  messageType: 'pacs.008' | 'pacs.009' | 'camt.053';
  originatorName: string;
  originatorBic: string;
  beneficiaryName: string;
  beneficiaryBic: string;
  currency: 'USD' | 'EUR' | 'GBP' | 'JPY';
  amount: number;
  rail: 'Fedwire' | 'CHIPS' | 'TARGET2' | 'SWIFT gpi';
  sanctionsDisposition: 'Clear' | 'Review' | 'Blocked';
  status: 'Settled' | 'Compliance Hold' | 'Pending Cut-Off' | 'Returned';
  updatedAt: string;
}

export type IndustryRecord =
  | FreightShipmentRecord
  | ClinicalPriorAuthRecord
  | TreasurySettlementRecord;

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  industry: IndustryId;
  protocol: 'MCP' | 'REST';
  operation: string;
  status: 'ok' | 'error';
  durationMs: number;
  summary: string;
}

export const INDUSTRY_CATALOGS: Record<IndustryId, IndustryCatalog> = {
  freight: {
    id: 'freight',
    name: 'Maritime Freight & Customs',
    shortName: 'Freight & Customs',
    standard: 'UN/LOCODE · HS 2026 · Incoterms 2020',
    summary:
      'Ocean Bills of Lading, Harmonized Tariff duty calculation, container port demurrage, and automated customs entry filing.',
    mcpPath: '/mcp/freight',
    restBasePath: '/api/v1/freight',
    openApiPath: '/api/v1/freight/openapi.json',
    tools: [
      {
        name: 'lookup_bill_of_lading',
        title: 'Lookup Bill of Lading',
        description:
          'Retrieves full ocean shipment manifest, UN/LOCODE routing, customs clearance state, and port free-time exposure.',
        mode: 'read',
        inputSchema: {
          type: 'object',
          properties: {
            bol_number: {
              type: 'string',
              description: 'Ocean Bill of Lading identifier (e.g. BOL-904182).',
              example: 'BOL-904182',
            },
          },
          required: ['bol_number'],
        },
      },
      {
        name: 'calculate_customs_and_demurrage',
        title: 'Calculate Customs Duty & Demurrage',
        description:
          'Computes estimated import duty from Harmonized System (HS) chapter rate, Section 301 surcharge, and tiered container demurrage fees.',
        mode: 'read',
        inputSchema: {
          type: 'object',
          properties: {
            hs_code: {
              type: 'string',
              description: '6-digit HS classification code in XXXX.XX format.',
              example: '8504.40',
            },
            declared_value_usd: {
              type: 'number',
              description: 'Commercial invoice customs value in USD.',
              example: 184000,
            },
            origin_country: {
              type: 'string',
              description: '2-letter ISO country of origin (e.g. CN, DE, SG, JP).',
              example: 'CN',
            },
            containers: {
              type: 'number',
              description: 'Number of 40ft/20ft TEU containers.',
              example: 4,
            },
            days_at_port: {
              type: 'number',
              description: 'Total calendar days elapsed at discharge terminal.',
              example: 7,
            },
            free_time_days: {
              type: 'number',
              description: 'Contracted terminal free-time allowance in days.',
              example: 4,
            },
          },
          required: ['hs_code', 'declared_value_usd', 'origin_country', 'containers', 'days_at_port'],
        },
      },
      {
        name: 'file_customs_entry',
        title: 'File Customs Entry',
        description:
          'Submits a customs clearance declaration for an existing Bill of Lading and updates live terminal release status.',
        mode: 'write',
        inputSchema: {
          type: 'object',
          properties: {
            bol_number: {
              type: 'string',
              description: 'Existing Bill of Lading number in the freight ledger.',
              example: 'BOL-904210',
            },
            entry_type: {
              type: 'string',
              description: 'Customs entry filing classification.',
              enum: ['01 - Consumption', '03 - Antidumping/CVD', '21 - Warehouse'],
              example: '01 - Consumption',
            },
            broker_filer_code: {
              type: 'string',
              description: '3-character CBP/Customs filer code.',
              example: 'KST',
            },
          },
          required: ['bol_number', 'entry_type', 'broker_filer_code'],
        },
      },
      {
        name: 'create_shipment_manifest',
        title: 'Create Shipment Manifest',
        description:
          'Registers a new Ocean Bill of Lading in the live freight ledger with UN/LOCODE port validation.',
        mode: 'write',
        inputSchema: {
          type: 'object',
          properties: {
            vessel_name: {
              type: 'string',
              description: 'Carrying vessel name.',
              example: 'M/V PACIFIC MERIDIAN',
            },
            origin_port: {
              type: 'string',
              description: '5-character UN/LOCODE origin port.',
              example: 'CNSHA',
            },
            destination_port: {
              type: 'string',
              description: '5-character UN/LOCODE discharge port.',
              example: 'USLAX',
            },
            hs_code: {
              type: 'string',
              description: 'Primary HS code (XXXX.XX).',
              example: '8471.30',
            },
            commodity: {
              type: 'string',
              description: 'Commercial cargo description.',
              example: 'Industrial Rack Servers',
            },
            incoterm: {
              type: 'string',
              description: 'Incoterms 2020 rule.',
              enum: ['CIF', 'FOB', 'DDP', 'EXW'],
              example: 'CIF',
            },
            containers: {
              type: 'number',
              description: 'Container count.',
              example: 2,
            },
            declared_value_usd: {
              type: 'number',
              description: 'Declared commercial value in USD.',
              example: 245000,
            },
          },
          required: [
            'vessel_name',
            'origin_port',
            'destination_port',
            'hs_code',
            'commodity',
            'incoterm',
            'containers',
            'declared_value_usd',
          ],
        },
      },
    ],
    resources: [
      {
        uri: 'freight://shipments/active',
        name: 'Active Container Manifests',
        description: 'Live JSON collection of ocean Bills of Lading and terminal release states.',
        mimeType: 'application/json',
      },
      {
        uri: 'freight://tariffs/hs-schedule',
        name: 'HS Tariff Duty Schedule',
        description: 'Reference duty rates by HS Chapter and country-specific Section 301 surcharges.',
        mimeType: 'application/json',
      },
      {
        uri: 'freight://ports/congestion',
        name: 'Port Berth & Demurrage Policy',
        description: 'Current average anchorage wait hours and terminal free-time rules by UN/LOCODE.',
        mimeType: 'application/json',
      },
    ],
    prompts: [
      {
        name: 'customs_clearance_audit',
        description:
          'Prepares a structured customs broker compliance brief and demurrage mitigation plan for a specific Bill of Lading.',
        arguments: [
          {
            name: 'bol_number',
            description: 'Target Bill of Lading number (e.g. BOL-904195).',
            required: true,
          },
        ],
      },
    ],
    restEndpoints: [
      {
        id: 'freight-list',
        method: 'GET',
        path: '/api/v1/freight/shipments',
        summary: 'List Ocean Shipments',
        description: 'Returns all Bills of Lading with optional status or search filtering.',
        sampleQuery: '?status=Hold%20-%20Inspection',
      },
      {
        id: 'freight-create',
        method: 'POST',
        path: '/api/v1/freight/shipments',
        summary: 'Register Bill of Lading',
        description: 'Creates a new live shipment manifest with UN/LOCODE validation.',
        sampleBody: {
          vesselName: 'M/V NORDIC HORIZON',
          originPort: 'DEHAM',
          destinationPort: 'USNYC',
          hsCode: '8708.99',
          commodity: 'Precision Gearbox Assemblies',
          incoterm: 'FOB',
          containers: 3,
          declaredValueUsd: 312000,
        },
      },
      {
        id: 'freight-quote',
        method: 'POST',
        path: '/api/v1/freight/duty-quote',
        summary: 'Calculate Duty & Demurrage',
        description: 'Computes HS chapter duty, surcharges, and terminal demurrage exposure.',
        sampleBody: {
          hsCode: '8504.40',
          declaredValueUsd: 184000,
          originCountry: 'CN',
          containers: 4,
          daysAtPort: 7,
          freeTimeDays: 4,
        },
      },
      {
        id: 'freight-entry',
        method: 'POST',
        path: '/api/v1/freight/customs-entries',
        summary: 'File Customs Entry',
        description: 'Files an import entry and updates shipment customs clearance state.',
        sampleBody: {
          bolNumber: 'BOL-904210',
          entryType: '01 - Consumption',
          brokerFilerCode: 'KST',
        },
      },
    ],
  },
  clinical: {
    id: 'clinical',
    name: 'Clinical FHIR & Prior Auth',
    shortName: 'Clinical FHIR',
    standard: 'HL7 FHIR R4 · ICD-10-CM · CPT/HCPCS',
    summary:
      'Prior authorization adjudication, HL7 FHIR R4 bundle validation, and specialty pharmacy formulary step-therapy verification.',
    mcpPath: '/mcp/clinical',
    restBasePath: '/api/v1/clinical',
    openApiPath: '/api/v1/clinical/openapi.json',
    tools: [
      {
        name: 'evaluate_prior_authorization',
        title: 'Evaluate Prior Authorization',
        description:
          'Applies payer medical-necessity criteria against ICD-10-CM diagnosis, CPT/HCPCS service, and step-therapy records.',
        mode: 'read',
        inputSchema: {
          type: 'object',
          properties: {
            pa_id: {
              type: 'string',
              description: 'Prior authorization case identifier (e.g. PA-44024).',
              example: 'PA-44024',
            },
          },
          required: ['pa_id'],
        },
      },
      {
        name: 'validate_fhir_bundle',
        title: 'Validate FHIR R4 Resource',
        description:
          'Validates structural conformance for HL7 FHIR R4 Claim or CoverageEligibilityRequest payloads.',
        mode: 'read',
        inputSchema: {
          type: 'object',
          properties: {
            resource_type: {
              type: 'string',
              description: 'FHIR R4 resource type.',
              enum: ['Claim', 'CoverageEligibilityRequest', 'PriorAuthorization'],
              example: 'Claim',
            },
            patient_reference: {
              type: 'string',
              description: 'FHIR Patient reference (e.g. Patient/pat-8821).',
              example: 'Patient/pat-8821',
            },
            icd10_code: {
              type: 'string',
              description: 'Primary ICD-10-CM diagnosis code.',
              example: 'E11.65',
            },
            cpt_or_hcpcs: {
              type: 'string',
              description: 'Requested CPT or HCPCS code.',
              example: 'J0178',
            },
          },
          required: ['resource_type', 'patient_reference', 'icd10_code', 'cpt_or_hcpcs'],
        },
      },
      {
        name: 'lookup_formulary_coverage',
        title: 'Lookup Specialty Formulary',
        description:
          'Returns payer tier placement, step-therapy prerequisites, and estimated member cost share for HCPCS/CPT codes.',
        mode: 'read',
        inputSchema: {
          type: 'object',
          properties: {
            code: {
              type: 'string',
              description: 'CPT or HCPCS procedure/biologic code (e.g. J0178, 70553, J9271).',
              example: 'J0178',
            },
            payer_plan: {
              type: 'string',
              description: 'Health plan name.',
              enum: ['Aetna Commercial PPO', 'Medicare Part B', 'BCBS Federal'],
              example: 'Aetna Commercial PPO',
            },
          },
          required: ['code', 'payer_plan'],
        },
      },
      {
        name: 'submit_prior_auth_request',
        title: 'Submit Prior Authorization',
        description:
          'Files a new prior authorization request into the live clinical docket and performs automated rules triage.',
        mode: 'write',
        inputSchema: {
          type: 'object',
          properties: {
            patient_ref: {
              type: 'string',
              description: 'De-identified patient token (e.g. pat-9140).',
              example: 'pat-9140',
            },
            icd10_code: {
              type: 'string',
              description: 'ICD-10-CM code.',
              example: 'M54.50',
            },
            cpt_or_hcpcs: {
              type: 'string',
              description: 'CPT or HCPCS code.',
              example: '70553',
            },
            service_description: {
              type: 'string',
              description: 'Clinical procedure or biologic description.',
              example: 'MRI Brain w/ & w/o Contrast',
            },
            payer_plan: {
              type: 'string',
              description: 'Payer plan.',
              enum: ['Aetna Commercial PPO', 'Medicare Part B', 'BCBS Federal'],
              example: 'Medicare Part B',
            },
            urgency: {
              type: 'string',
              description: 'Clinical turnaround priority.',
              enum: ['Routine', 'Urgent'],
              example: 'Urgent',
            },
            step_therapy_completed: {
              type: 'boolean',
              description: 'Whether prerequisite conservative or step therapy is documented.',
              example: true,
            },
          },
          required: [
            'patient_ref',
            'icd10_code',
            'cpt_or_hcpcs',
            'service_description',
            'payer_plan',
            'urgency',
            'step_therapy_completed',
          ],
        },
      },
    ],
    resources: [
      {
        uri: 'clinical://prior-auth/queue',
        name: 'Prior Authorization Docket',
        description: 'Live JSON docket of clinical prior authorization requests and determinations.',
        mimeType: 'application/json',
      },
      {
        uri: 'clinical://formulary/specialty-drugs',
        name: 'Specialty Formulary & Imaging Rules',
        description: 'Payer coverage policies, step therapy criteria, and tier cost shares.',
        mimeType: 'application/json',
      },
    ],
    prompts: [
      {
        name: 'peer_to_peer_appeal_letter',
        description:
          'Drafts a payer-ready clinical appeal brief citing ICD-10 medical necessity and step-therapy history.',
        arguments: [
          {
            name: 'pa_id',
            description: 'Prior authorization ID (e.g. PA-44024).',
            required: true,
          },
        ],
      },
    ],
    restEndpoints: [
      {
        id: 'clinical-list',
        method: 'GET',
        path: '/api/v1/clinical/prior-authorizations',
        summary: 'List Prior Authorizations',
        description: 'Retrieves active prior authorization cases with optional status filtering.',
        sampleQuery: '?status=Pending%20Clinical%20Review',
      },
      {
        id: 'clinical-create',
        method: 'POST',
        path: '/api/v1/clinical/prior-authorizations',
        summary: 'Submit Prior Auth',
        description: 'Creates a prior authorization case and runs deterministic medical-necessity triage.',
        sampleBody: {
          patientRef: 'pat-9140',
          icd10Code: 'C34.90',
          cptOrHcpcs: 'J9271',
          serviceDescription: 'Pembrolizumab 200mg Infusion',
          payerPlan: 'Medicare Part B',
          urgency: 'Urgent',
          stepTherapyCompleted: true,
        },
      },
      {
        id: 'clinical-validate',
        method: 'POST',
        path: '/api/v1/clinical/fhir/validate',
        summary: 'Validate FHIR R4 Bundle',
        description: 'Checks HL7 FHIR R4 coding systems, patient reference format, and required fields.',
        sampleBody: {
          resourceType: 'Claim',
          patientReference: 'Patient/pat-8821',
          icd10Code: 'E11.65',
          cptOrHcpcs: 'J0178',
        },
      },
      {
        id: 'clinical-formulary',
        method: 'POST',
        path: '/api/v1/clinical/formulary/check',
        summary: 'Check Formulary Coverage',
        description: 'Looks up specialty tier, prior-auth requirement, and member copay estimation.',
        sampleBody: {
          code: 'J0178',
          payerPlan: 'Aetna Commercial PPO',
        },
      },
    ],
  },
  treasury: {
    id: 'treasury',
    name: 'Treasury Clearing & AML',
    shortName: 'Treasury & AML',
    standard: 'ISO 20022 · SWIFT BIC · OFAC Screening',
    summary:
      'Cross-border pacs.008 payment validation, counterparty sanctions screening, FX clearing spreads, and Fedwire/TARGET2 settlement.',
    mcpPath: '/mcp/treasury',
    restBasePath: '/api/v1/treasury',
    openApiPath: '/api/v1/treasury/openapi.json',
    tools: [
      {
        name: 'screen_counterparty_sanctions',
        title: 'Screen Counterparty Sanctions',
        description:
          'Screens originator/beneficiary names and SWIFT BIC country codes against controlled entity watchlists.',
        mode: 'read',
        inputSchema: {
          type: 'object',
          properties: {
            entity_name: {
              type: 'string',
              description: 'Legal entity or counterparty name.',
              example: 'Nordic Maritime Holdings GmbH',
            },
            bic_code: {
              type: 'string',
              description: '8 or 11 character ISO 9362 SWIFT BIC code.',
              example: 'DEUTDEFF',
            },
          },
          required: ['entity_name', 'bic_code'],
        },
      },
      {
        name: 'validate_iso20022_pacs008',
        title: 'Validate ISO 20022 pacs.008',
        description:
          'Validates pacs.008.001.08 credit transfer schema fields including BIC format, currency ISO 4217, and settlement rail.',
        mode: 'read',
        inputSchema: {
          type: 'object',
          properties: {
            originator_bic: {
              type: 'string',
              description: 'Debtor agent BIC.',
              example: 'CHASUS33',
            },
            beneficiary_bic: {
              type: 'string',
              description: 'Creditor agent BIC.',
              example: 'HSBCGB2L',
            },
            currency: {
              type: 'string',
              description: 'ISO 4217 settlement currency.',
              enum: ['USD', 'EUR', 'GBP', 'JPY'],
              example: 'EUR',
            },
            amount: {
              type: 'number',
              description: 'Interbank settlement amount.',
              example: 1250000,
            },
          },
          required: ['originator_bic', 'beneficiary_bic', 'currency', 'amount'],
        },
      },
      {
        name: 'calculate_fx_settlement_quote',
        title: 'Calculate FX Settlement Quote',
        description:
          'Computes institutional spot conversion rate, basis point spread, wire fee, and rail cut-off window.',
        mode: 'read',
        inputSchema: {
          type: 'object',
          properties: {
            base_currency: {
              type: 'string',
              description: 'Source currency.',
              enum: ['USD', 'EUR', 'GBP', 'JPY'],
              example: 'USD',
            },
            quote_currency: {
              type: 'string',
              description: 'Target settlement currency.',
              enum: ['USD', 'EUR', 'GBP', 'JPY'],
              example: 'EUR',
            },
            amount: {
              type: 'number',
              description: 'Notional principal in base currency.',
              example: 500000,
            },
          },
          required: ['base_currency', 'quote_currency', 'amount'],
        },
      },
      {
        name: 'initiate_wire_settlement',
        title: 'Initiate Wire Settlement',
        description:
          'Runs automated OFAC screening and records a live ISO 20022 settlement instruction in the treasury ledger.',
        mode: 'write',
        inputSchema: {
          type: 'object',
          properties: {
            originator_name: {
              type: 'string',
              description: 'Originating corporate entity.',
              example: 'Kestrel Industrial Corp',
            },
            originator_bic: {
              type: 'string',
              description: 'Originating bank BIC.',
              example: 'CHASUS33',
            },
            beneficiary_name: {
              type: 'string',
              description: 'Beneficiary legal entity.',
              example: 'Bavaria Precision GmbH',
            },
            beneficiary_bic: {
              type: 'string',
              description: 'Beneficiary bank BIC.',
              example: 'DEUTDEFF',
            },
            currency: {
              type: 'string',
              description: 'Settlement currency.',
              enum: ['USD', 'EUR', 'GBP', 'JPY'],
              example: 'EUR',
            },
            amount: {
              type: 'number',
              description: 'Transfer principal amount.',
              example: 420000,
            },
            rail: {
              type: 'string',
              description: 'Clearing rail.',
              enum: ['Fedwire', 'CHIPS', 'TARGET2', 'SWIFT gpi'],
              example: 'TARGET2',
            },
          },
          required: [
            'originator_name',
            'originator_bic',
            'beneficiary_name',
            'beneficiary_bic',
            'currency',
            'amount',
            'rail',
          ],
        },
      },
    ],
    resources: [
      {
        uri: 'treasury://settlements/ledger',
        name: 'Institutional Settlement Ledger',
        description: 'Live ISO 20022 wire transfers and compliance hold dispositions.',
        mimeType: 'application/json',
      },
      {
        uri: 'treasury://rails/cutoff-windows',
        name: 'Clearing Rail Cut-Off Windows',
        description: 'Daily settlement deadlines and Nostro fee schedules in UTC.',
        mimeType: 'application/json',
      },
    ],
    prompts: [
      {
        name: 'compliance_escalation_memo',
        description:
          'Generates an AML/OFAC escalation memorandum for a held or high-value wire instruction.',
        arguments: [
          {
            name: 'transaction_id',
            description: 'Transaction ID from the settlement ledger (e.g. TXN-77112).',
            required: true,
          },
        ],
      },
    ],
    restEndpoints: [
      {
        id: 'treasury-list',
        method: 'GET',
        path: '/api/v1/treasury/settlements',
        summary: 'List Wire Settlements',
        description: 'Retrieves live treasury settlement instructions with status filter support.',
        sampleQuery: '?status=Compliance%20Hold',
      },
      {
        id: 'treasury-create',
        method: 'POST',
        path: '/api/v1/treasury/settlements',
        summary: 'Initiate Wire Settlement',
        description: 'Screens counterparty against sanctions lists and books an ISO 20022 instruction.',
        sampleBody: {
          originatorName: 'Vanguard Energy Partners',
          originatorBic: 'CHASUS33',
          beneficiaryName: 'Rotterdam Terminal BV',
          beneficiaryBic: 'ABNANL2A',
          currency: 'EUR',
          amount: 875000,
          rail: 'TARGET2',
        },
      },
      {
        id: 'treasury-screen',
        method: 'POST',
        path: '/api/v1/treasury/sanctions/screen',
        summary: 'Screen Counterparty Sanctions',
        description: 'Evaluates entity name and BIC jurisdiction against controlled watchlists.',
        sampleBody: {
          entityName: 'Caspian Trade Syndicate LLC',
          bicCode: 'DEUTDEFF',
        },
      },
      {
        id: 'treasury-iso',
        method: 'POST',
        path: '/api/v1/treasury/iso20022/validate',
        summary: 'Validate pacs.008 Payload',
        description: 'Checks BIC structure, ISO 4217 currency code, and settlement amount invariants.',
        sampleBody: {
          originatorBic: 'CHASUS33',
          beneficiaryBic: 'HSBCGB2L',
          currency: 'GBP',
          amount: 640000,
        },
      },
    ],
  },
};
