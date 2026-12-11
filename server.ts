import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { INDUSTRY_CATALOGS, type IndustryId } from './src/shared/industries.ts';
import {
  buildOpenApiSpec,
  computeCustomsAndDemurrage,
  createShipmentManifest,
  fileCustomsEntry,
  handleMcpJsonRpc,
  initiateWireSettlement,
  lookupFormulary,
  screenSanctions,
  store,
  submitPriorAuth,
  validateFhirResource,
  validatePacs008,
} from './server/industryEngine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isIndustryId(value: string): value is IndustryId {
  return value === 'freight' || value === 'clinical' || value === 'treasury';
}

function getOriginUrl(req: express.Request): string {
  const configured = process.env.APP_URL;
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/$/, '');
  }
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const host = req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Console summary & audit logs
  app.get('/api/overview', (_req, res) => {
    res.json({
      counts: {
        freight: store.freightShipments.length,
        clinical: store.clinicalPriorAuths.length,
        treasury: store.treasurySettlements.length,
      },
      auditCount: store.auditLogs.length,
    });
  });

  app.get('/api/audit-logs', (req, res) => {
    const industry = typeof req.query.industry === 'string' ? req.query.industry : '';
    const logs = industry && isIndustryId(industry)
      ? store.auditLogs.filter((l) => l.industry === industry)
      : store.auditLogs;
    res.json({ logs });
  });

  // MCP JSON-RPC 2.0 Transport Endpoints
  app.get('/mcp/:industry', (req, res) => {
    const { industry } = req.params;
    if (!isIndustryId(industry)) {
      res.status(404).json({ error: `Unknown industry MCP service: ${industry}` });
      return;
    }
    const catalog = INDUSTRY_CATALOGS[industry];
    res.json({
      protocol: 'Model Context Protocol (JSON-RPC 2.0 over HTTP)',
      protocolVersion: '2025-03-26',
      serverInfo: { name: `strata-${industry}-mcp`, version: '1.0.0' },
      industry: catalog.name,
      standard: catalog.standard,
      endpoint: `${getOriginUrl(req)}${catalog.mcpPath}`,
      tools: catalog.tools.map((t) => t.name),
      resources: catalog.resources.map((r) => r.uri),
      prompts: catalog.prompts.map((p) => p.name),
    });
  });

  app.post('/mcp/:industry', (req, res) => {
    const { industry } = req.params;
    if (!isIndustryId(industry)) {
      res.status(404).json({
        jsonrpc: '2.0',
        id: req.body?.id ?? null,
        error: { code: -32601, message: `Unknown industry vertical: ${industry}` },
      });
      return;
    }
    const responsePayload = handleMcpJsonRpc(industry, req.body ?? {});
    res.json(responsePayload);
  });

  // OpenAPI 3.1 Specification Endpoints
  app.get('/api/v1/:industry/openapi.json', (req, res) => {
    const { industry } = req.params;
    if (!isIndustryId(industry)) {
      res.status(404).json({ error: `Unknown industry vertical: ${industry}` });
      return;
    }
    res.json(buildOpenApiSpec(industry, getOriginUrl(req)));
  });

  // ---------------------------------------------------------------------------
  // 1. Maritime Freight & Customs REST API (/api/v1/freight/*)
  // ---------------------------------------------------------------------------
  app.get('/api/v1/freight/shipments', (req, res) => {
    const started = performance.now();
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let items = store.freightShipments;
    if (statusFilter && statusFilter !== 'All') {
      items = items.filter((s) => s.status.toLowerCase() === statusFilter.toLowerCase());
    }
    if (q) {
      items = items.filter(
        (s) =>
          s.bolNumber.toLowerCase().includes(q) ||
          s.vesselName.toLowerCase().includes(q) ||
          s.commodity.toLowerCase().includes(q) ||
          s.originPort.toLowerCase().includes(q) ||
          s.destinationPort.toLowerCase().includes(q) ||
          s.hsCode.toLowerCase().includes(q),
      );
    }

    store.recordAudit({
      industry: 'freight',
      protocol: 'REST',
      operation: 'GET /api/v1/freight/shipments',
      status: 'ok',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      summary: `Returned ${items.length} shipment manifests`,
    });
    res.json({ count: items.length, shipments: items });
  });

  app.get('/api/v1/freight/shipments/:bolNumber', (req, res) => {
    const found = store.freightShipments.find(
      (s) => s.bolNumber.toUpperCase() === req.params.bolNumber.toUpperCase(),
    );
    if (!found) {
      res.status(404).json({ error: `Bill of Lading ${req.params.bolNumber} not found` });
      return;
    }
    res.json({ shipment: found });
  });

  app.post('/api/v1/freight/shipments', (req, res) => {
    const started = performance.now();
    try {
      const b = req.body ?? {};
      const created = createShipmentManifest({
        vesselName: String(b.vesselName ?? ''),
        originPort: String(b.originPort ?? ''),
        destinationPort: String(b.destinationPort ?? ''),
        hsCode: String(b.hsCode ?? ''),
        commodity: String(b.commodity ?? ''),
        incoterm: (String(b.incoterm ?? 'CIF') as 'CIF' | 'FOB' | 'DDP' | 'EXW'),
        containers: Number(b.containers ?? 1),
        declaredValueUsd: Number(b.declaredValueUsd ?? 0),
      });
      store.recordAudit({
        industry: 'freight',
        protocol: 'REST',
        operation: 'POST /api/v1/freight/shipments',
        status: 'ok',
        durationMs: Math.max(1, Math.round(performance.now() - started)),
        summary: `Registered ${created.bolNumber}`,
      });
      res.status(201).json({ shipment: created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid shipment payload';
      store.recordAudit({
        industry: 'freight',
        protocol: 'REST',
        operation: 'POST /api/v1/freight/shipments',
        status: 'error',
        durationMs: Math.max(1, Math.round(performance.now() - started)),
        summary: msg,
      });
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/v1/freight/duty-quote', (req, res) => {
    const started = performance.now();
    const b = req.body ?? {};
    const quote = computeCustomsAndDemurrage({
      hsCode: String(b.hsCode ?? '8504.40'),
      declaredValueUsd: Number(b.declaredValueUsd ?? 0),
      originCountry: String(b.originCountry ?? 'CN'),
      containers: Number(b.containers ?? 1),
      daysAtPort: Number(b.daysAtPort ?? 0),
      freeTimeDays: b.freeTimeDays !== undefined ? Number(b.freeTimeDays) : 4,
    });
    store.recordAudit({
      industry: 'freight',
      protocol: 'REST',
      operation: 'POST /api/v1/freight/duty-quote',
      status: 'ok',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      summary: `Quoted HS ${quote.hsCode}: $${quote.totalEstimatedCustomsAndPortFeesUsd.toLocaleString()}`,
    });
    res.json(quote);
  });

  app.post('/api/v1/freight/customs-entries', (req, res) => {
    const started = performance.now();
    try {
      const b = req.body ?? {};
      const result = fileCustomsEntry({
        bolNumber: String(b.bolNumber ?? ''),
        entryType: String(b.entryType ?? '01 - Consumption'),
        brokerFilerCode: String(b.brokerFilerCode ?? 'KST'),
      });
      store.recordAudit({
        industry: 'freight',
        protocol: 'REST',
        operation: 'POST /api/v1/freight/customs-entries',
        status: 'ok',
        durationMs: Math.max(1, Math.round(performance.now() - started)),
        summary: `Filed ${result.entryNumber} -> ${result.disposition}`,
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Customs entry failed';
      res.status(400).json({ error: msg });
    }
  });

  // ---------------------------------------------------------------------------
  // 2. Clinical FHIR & Prior Auth REST API (/api/v1/clinical/*)
  // ---------------------------------------------------------------------------
  app.get('/api/v1/clinical/prior-authorizations', (req, res) => {
    const started = performance.now();
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let items = store.clinicalPriorAuths;
    if (statusFilter && statusFilter !== 'All') {
      items = items.filter((p) => p.status.toLowerCase() === statusFilter.toLowerCase());
    }
    if (q) {
      items = items.filter(
        (p) =>
          p.paId.toLowerCase().includes(q) ||
          p.patientRef.toLowerCase().includes(q) ||
          p.icd10Code.toLowerCase().includes(q) ||
          p.cptOrHcpcs.toLowerCase().includes(q) ||
          p.serviceDescription.toLowerCase().includes(q) ||
          p.payerPlan.toLowerCase().includes(q),
      );
    }

    store.recordAudit({
      industry: 'clinical',
      protocol: 'REST',
      operation: 'GET /api/v1/clinical/prior-authorizations',
      status: 'ok',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      summary: `Returned ${items.length} prior authorization records`,
    });
    res.json({ count: items.length, priorAuthorizations: items });
  });

  app.get('/api/v1/clinical/prior-authorizations/:id', (req, res) => {
    const found = store.clinicalPriorAuths.find(
      (p) => p.paId.toUpperCase() === req.params.id.toUpperCase(),
    );
    if (!found) {
      res.status(404).json({ error: `Prior authorization ${req.params.id} not found` });
      return;
    }
    res.json({ priorAuthorization: found });
  });

  app.post('/api/v1/clinical/prior-authorizations', (req, res) => {
    const started = performance.now();
    const b = req.body ?? {};
    const created = submitPriorAuth({
      patientRef: String(b.patientRef ?? 'pat-9001'),
      icd10Code: String(b.icd10Code ?? 'E11.3211'),
      cptOrHcpcs: String(b.cptOrHcpcs ?? 'J0178'),
      serviceDescription: String(b.serviceDescription ?? 'Specialty Biologic Therapy'),
      payerPlan: String(b.payerPlan ?? 'Aetna Commercial PPO'),
      urgency: (String(b.urgency ?? 'Routine') as 'Routine' | 'Urgent'),
      stepTherapyCompleted: Boolean(b.stepTherapyCompleted),
    });
    store.recordAudit({
      industry: 'clinical',
      protocol: 'REST',
      operation: 'POST /api/v1/clinical/prior-authorizations',
      status: 'ok',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      summary: `Created ${created.paId} (${created.status})`,
    });
    res.status(201).json({ priorAuthorization: created });
  });

  app.post('/api/v1/clinical/fhir/validate', (req, res) => {
    const started = performance.now();
    const b = req.body ?? {};
    const validation = validateFhirResource({
      resourceType: String(b.resourceType ?? 'Claim'),
      patientReference: String(b.patientReference ?? ''),
      icd10Code: String(b.icd10Code ?? ''),
      cptOrHcpcs: String(b.cptOrHcpcs ?? ''),
    });
    store.recordAudit({
      industry: 'clinical',
      protocol: 'REST',
      operation: 'POST /api/v1/clinical/fhir/validate',
      status: 'ok',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      summary: `FHIR validation ${validation.valid ? 'passed' : `flagged ${validation.issueCount} issues`}`,
    });
    res.json(validation);
  });

  app.post('/api/v1/clinical/formulary/check', (req, res) => {
    const started = performance.now();
    const b = req.body ?? {};
    const result = lookupFormulary(String(b.code ?? ''), String(b.payerPlan ?? 'Aetna Commercial PPO'));
    store.recordAudit({
      industry: 'clinical',
      protocol: 'REST',
      operation: 'POST /api/v1/clinical/formulary/check',
      status: 'ok',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      summary: `Checked formulary for ${result.code}`,
    });
    res.json(result);
  });

  // ---------------------------------------------------------------------------
  // 3. Treasury Clearing & Sanctions REST API (/api/v1/treasury/*)
  // ---------------------------------------------------------------------------
  app.get('/api/v1/treasury/settlements', (req, res) => {
    const started = performance.now();
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let items = store.treasurySettlements;
    if (statusFilter && statusFilter !== 'All') {
      items = items.filter((t) => t.status.toLowerCase() === statusFilter.toLowerCase());
    }
    if (q) {
      items = items.filter(
        (t) =>
          t.transactionId.toLowerCase().includes(q) ||
          t.originatorName.toLowerCase().includes(q) ||
          t.beneficiaryName.toLowerCase().includes(q) ||
          t.originatorBic.toLowerCase().includes(q) ||
          t.beneficiaryBic.toLowerCase().includes(q) ||
          t.rail.toLowerCase().includes(q),
      );
    }

    store.recordAudit({
      industry: 'treasury',
      protocol: 'REST',
      operation: 'GET /api/v1/treasury/settlements',
      status: 'ok',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      summary: `Returned ${items.length} settlement instructions`,
    });
    res.json({ count: items.length, settlements: items });
  });

  app.get('/api/v1/treasury/settlements/:id', (req, res) => {
    const found = store.treasurySettlements.find(
      (t) => t.transactionId.toUpperCase() === req.params.id.toUpperCase(),
    );
    if (!found) {
      res.status(404).json({ error: `Settlement ${req.params.id} not found` });
      return;
    }
    res.json({ settlement: found });
  });

  app.post('/api/v1/treasury/settlements', (req, res) => {
    const started = performance.now();
    try {
      const b = req.body ?? {};
      const result = initiateWireSettlement({
        originatorName: String(b.originatorName ?? ''),
        originatorBic: String(b.originatorBic ?? ''),
        beneficiaryName: String(b.beneficiaryName ?? ''),
        beneficiaryBic: String(b.beneficiaryBic ?? ''),
        currency: (String(b.currency ?? 'USD') as 'USD' | 'EUR' | 'GBP' | 'JPY'),
        amount: Number(b.amount ?? 0),
        rail: (String(b.rail ?? 'Fedwire') as 'Fedwire' | 'CHIPS' | 'TARGET2' | 'SWIFT gpi'),
      });
      store.recordAudit({
        industry: 'treasury',
        protocol: 'REST',
        operation: 'POST /api/v1/treasury/settlements',
        status: 'ok',
        durationMs: Math.max(1, Math.round(performance.now() - started)),
        summary: `Booked ${result.settlement.transactionId} (${result.settlement.status})`,
      });
      res.status(201).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Settlement instruction rejected';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/v1/treasury/sanctions/screen', (req, res) => {
    const started = performance.now();
    try {
      const b = req.body ?? {};
      const screening = screenSanctions(String(b.entityName ?? ''), String(b.bicCode ?? ''));
      store.recordAudit({
        industry: 'treasury',
        protocol: 'REST',
        operation: 'POST /api/v1/treasury/sanctions/screen',
        status: 'ok',
        durationMs: Math.max(1, Math.round(performance.now() - started)),
        summary: `Screened ${screening.entityName}: ${screening.disposition}`,
      });
      res.json(screening);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sanctions screening error';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/v1/treasury/iso20022/validate', (req, res) => {
    const started = performance.now();
    const b = req.body ?? {};
    const validation = validatePacs008({
      originatorBic: String(b.originatorBic ?? ''),
      beneficiaryBic: String(b.beneficiaryBic ?? ''),
      currency: String(b.currency ?? 'USD'),
      amount: Number(b.amount ?? 0),
    });
    store.recordAudit({
      industry: 'treasury',
      protocol: 'REST',
      operation: 'POST /api/v1/treasury/iso20022/validate',
      status: 'ok',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      summary: `pacs.008 validation ${validation.valid ? 'passed' : 'failed'}`,
    });
    res.json(validation);
  });

  // Vite middleware in dev, static serving in prod
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Strata Protocol server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
