import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, Search, X } from 'lucide-react';
import type {
  AuditLogEntry,
  ClinicalPriorAuthRecord,
  FreightShipmentRecord,
  IndustryId,
  TreasurySettlementRecord,
} from '../shared/industries.ts';

interface LiveLedgerViewProps {
  industry: IndustryId;
  refreshSignal: number;
  onDataMutated: () => void;
}

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('cleared') || s.includes('approved') || s.includes('settled') || s === 'clear') {
    return 'text-emerald-700 font-medium';
  }
  if (s.includes('hold') || s.includes('pending') || s.includes('additional') || s === 'review') {
    return 'text-amber-700 font-medium';
  }
  if (s.includes('denied') || s.includes('returned') || s === 'blocked') {
    return 'text-red-700 font-medium';
  }
  return 'text-slate-700 font-medium';
}

export function LiveLedgerView({ industry, refreshSignal, onDataMutated }: LiveLedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [freightRows, setFreightRows] = useState<FreightShipmentRecord[]>([]);
  const [clinicalRows, setClinicalRows] = useState<ClinicalPriorAuthRecord[]>([]);
  const [treasuryRows, setTreasuryRows] = useState<TreasurySettlementRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Form states for creating new live records
  const [freightForm, setFreightForm] = useState({
    vesselName: 'M/V NORDIC HORIZON',
    originPort: 'DEHAM',
    destinationPort: 'USNYC',
    hsCode: '8708.99',
    commodity: 'Precision Gearbox Assemblies',
    incoterm: 'FOB',
    containers: 3,
    declaredValueUsd: 312000,
  });

  const [clinicalForm, setClinicalForm] = useState({
    patientRef: 'pat-9140',
    icd10Code: 'C34.90',
    cptOrHcpcs: 'J9271',
    serviceDescription: 'Pembrolizumab 200mg IV Infusion',
    payerPlan: 'Medicare Part B',
    urgency: 'Urgent',
    stepTherapyCompleted: true,
  });

  const [treasuryForm, setTreasuryForm] = useState({
    originatorName: 'Vanguard Energy Partners',
    originatorBic: 'CHASUS33',
    beneficiaryName: 'Rotterdam Terminal BV',
    beneficiaryBic: 'ABNANL2A',
    currency: 'EUR',
    amount: 875000,
    rail: 'TARGET2',
  });

  useEffect(() => {
    setStatusFilter('All');
    setSearchQuery('');
    setShowCreateModal(false);
  }, [industry]);

  const fetchRecords = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const endpoint =
        industry === 'freight'
          ? '/api/v1/freight/shipments'
          : industry === 'clinical'
            ? '/api/v1/clinical/prior-authorizations'
            : '/api/v1/treasury/settlements';

      const [dataRes, logRes] = await Promise.all([
        fetch(endpoint),
        fetch(`/api/audit-logs?industry=${industry}`),
      ]);

      if (!dataRes.ok) {
        throw new Error(`HTTP ${dataRes.status}`);
      }
      const dataJson = await dataRes.json();
      const logJson = await logRes.json();

      if (industry === 'freight') {
        setFreightRows(dataJson.shipments ?? []);
      } else if (industry === 'clinical') {
        setClinicalRows(dataJson.priorAuthorizations ?? []);
      } else {
        setTreasuryRows(dataJson.settlements ?? []);
      }
      setAuditLogs(logJson.logs ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load records');
    } finally {
      setIsLoading(false);
    }
  }, [industry]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords, refreshSignal]);

  const statusOptions = useMemo(() => {
    if (industry === 'freight') {
      return ['All', 'Cleared', 'Hold - Inspection', 'Pending Entry', 'In Transit'];
    }
    if (industry === 'clinical') {
      return ['All', 'Approved', 'Pending Clinical Review', 'Additional Info Required'];
    }
    return ['All', 'Settled', 'Compliance Hold', 'Pending Cut-Off'];
  }, [industry]);

  const filteredFreight = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return freightRows.filter((row) => {
      if (statusFilter !== 'All' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.bolNumber.toLowerCase().includes(q) ||
        row.vesselName.toLowerCase().includes(q) ||
        row.commodity.toLowerCase().includes(q) ||
        row.originPort.toLowerCase().includes(q) ||
        row.destinationPort.toLowerCase().includes(q) ||
        row.hsCode.toLowerCase().includes(q)
      );
    });
  }, [freightRows, searchQuery, statusFilter]);

  const filteredClinical = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clinicalRows.filter((row) => {
      if (statusFilter !== 'All' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.paId.toLowerCase().includes(q) ||
        row.patientRef.toLowerCase().includes(q) ||
        row.icd10Code.toLowerCase().includes(q) ||
        row.cptOrHcpcs.toLowerCase().includes(q) ||
        row.serviceDescription.toLowerCase().includes(q) ||
        row.payerPlan.toLowerCase().includes(q)
      );
    });
  }, [clinicalRows, searchQuery, statusFilter]);

  const filteredTreasury = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return treasuryRows.filter((row) => {
      if (statusFilter !== 'All' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.transactionId.toLowerCase().includes(q) ||
        row.originatorName.toLowerCase().includes(q) ||
        row.beneficiaryName.toLowerCase().includes(q) ||
        row.originatorBic.toLowerCase().includes(q) ||
        row.beneficiaryBic.toLowerCase().includes(q) ||
        row.rail.toLowerCase().includes(q)
      );
    });
  }, [treasuryRows, searchQuery, statusFilter]);

  const activeFilteredCount =
    industry === 'freight'
      ? filteredFreight.length
      : industry === 'clinical'
        ? filteredClinical.length
        : filteredTreasury.length;

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateSubmitting(true);
    setCreateError(null);
    try {
      const url =
        industry === 'freight'
          ? '/api/v1/freight/shipments'
          : industry === 'clinical'
            ? '/api/v1/clinical/prior-authorizations'
            : '/api/v1/treasury/settlements';
      const payload =
        industry === 'freight'
          ? freightForm
          : industry === 'clinical'
            ? clinicalForm
            : treasuryForm;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setShowCreateModal(false);
      onDataMutated();
      await fetchRecords();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Creation failed');
    } finally {
      setCreateSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Ledger Toolbar + Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, entity, code..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 w-60 focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
              {statusOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setStatusFilter(opt)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === opt
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchRecords}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setShowCreateModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0f4c81] hover:bg-[#0c3d68] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {industry === 'freight'
                  ? 'Register Manifest'
                  : industry === 'clinical'
                    ? 'Submit Prior Auth'
                    : 'Initiate Wire'}
              </span>
            </button>
          </div>
        </div>

        {errorMsg ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-xs text-red-700 font-medium">Unable to load ledger: {errorMsg}</p>
            <button
              type="button"
              onClick={fetchRecords}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : isLoading ? (
          <div className="divide-y divide-slate-200">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="px-5 py-3.5 flex items-center justify-between gap-4 animate-pulse">
                <div className="h-3.5 w-28 bg-slate-200 rounded" />
                <div className="h-3.5 w-48 bg-slate-100 rounded" />
                <div className="h-3.5 w-24 bg-slate-200 rounded" />
                <div className="h-3.5 w-20 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : activeFilteredCount === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">No matching records in live ledger</p>
            <p className="text-xs text-slate-500">
              Clear your search filter or register a new record via the button above or MCP tools.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('All');
              }}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {industry === 'freight' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">BOL Number</th>
                    <th className="py-2.5 px-4">Vessel & Commodity</th>
                    <th className="py-2.5 px-4">Route</th>
                    <th className="py-2.5 px-4">HS Code</th>
                    <th className="py-2.5 px-4 text-right">Containers</th>
                    <th className="py-2.5 px-4 text-right">Value (USD)</th>
                    <th className="py-2.5 px-4 text-right">Port Days</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredFreight.map((row) => (
                    <tr key={row.bolNumber} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {row.bolNumber}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{row.commodity}</div>
                        <div className="text-[11px] text-slate-500">{row.vesselName} · {row.incoterm}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {row.originPort} → {row.destinationPort}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {row.hsCode}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-800">
                        {row.containers}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900">
                        ${row.declaredValueUsd.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">
                        {row.daysAtPort}/{row.freeTimeDays}d
                      </td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${statusTone(row.status)}`}>
                        {row.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {industry === 'clinical' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Case ID</th>
                    <th className="py-2.5 px-4">Service & Payer</th>
                    <th className="py-2.5 px-4">Patient</th>
                    <th className="py-2.5 px-4">ICD-10</th>
                    <th className="py-2.5 px-4">CPT/HCPCS</th>
                    <th className="py-2.5 px-4">Urgency</th>
                    <th className="py-2.5 px-4 text-right">Est. Charge</th>
                    <th className="py-2.5 px-4">Determination</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredClinical.map((row) => (
                    <tr key={row.paId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {row.paId}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{row.serviceDescription}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.payerPlan} · Step therapy {row.stepTherapyCompleted ? 'documented' : 'missing'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {row.patientRef}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-800 whitespace-nowrap">
                        {row.icd10Code}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-800 whitespace-nowrap">
                        {row.cptOrHcpcs}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{row.urgency}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900">
                        ${row.estimatedChargeUsd.toLocaleString()}
                      </td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${statusTone(row.status)}`}>
                        {row.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {industry === 'treasury' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Txn ID</th>
                    <th className="py-2.5 px-4">Counterparties</th>
                    <th className="py-2.5 px-4">ISO Message</th>
                    <th className="py-2.5 px-4">Rail</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4">OFAC</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredTreasury.map((row) => (
                    <tr key={row.transactionId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {row.transactionId}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">
                          {row.originatorName} → {row.beneficiaryName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {row.originatorBic} → {row.beneficiaryBic}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {row.messageType}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{row.rail}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                        {row.currency} {row.amount.toLocaleString()}
                      </td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${statusTone(row.sanctionsDisposition)}`}>
                        {row.sanctionsDisposition}
                      </td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${statusTone(row.status)}`}>
                        {row.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>

      {/* Live Session Request Audit Log */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Protocol Request Audit Log</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live trace of MCP JSON-RPC 2.0 and REST calls processed for this vertical
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {auditLogs.length} events
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-xs text-slate-500">
              No MCP or REST calls recorded yet in this session. Invoke a tool in MCP Inspector or send a REST request to observe live server traces here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-4">Timestamp</th>
                  <th className="py-2 px-4">Protocol</th>
                  <th className="py-2 px-4">Operation</th>
                  <th className="py-2 px-4">Outcome</th>
                  <th className="py-2 px-4 text-right">Duration</th>
                  <th className="py-2 px-4">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {auditLogs.slice(0, 15).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                      {log.protocol}
                    </td>
                    <td className="py-2 px-4 font-mono text-slate-800 whitespace-nowrap">
                      {log.operation}
                    </td>
                    <td className={`py-2 px-4 whitespace-nowrap ${log.status === 'ok' ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}`}>
                      {log.status === 'ok' ? 'Success' : 'Error'}
                    </td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                      {log.durationMs} ms
                    </td>
                    <td className="py-2 px-4 text-slate-700">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create Record Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {industry === 'freight'
                  ? 'Register Ocean Bill of Lading'
                  : industry === 'clinical'
                    ? 'Submit Prior Authorization Case'
                    : 'Initiate ISO 20022 Wire Settlement'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRecord} className="p-5 space-y-4">
              {createError && (
                <div className="px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded">
                  {createError}
                </div>
              )}

              {industry === 'freight' && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="col-span-2">
                    <label className="block font-medium text-slate-700 mb-1">Vessel Name</label>
                    <input
                      required
                      value={freightForm.vesselName}
                      onChange={(e) => setFreightForm({ ...freightForm, vesselName: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Origin UN/LOCODE</label>
                    <input
                      required
                      value={freightForm.originPort}
                      onChange={(e) => setFreightForm({ ...freightForm, originPort: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Destination UN/LOCODE</label>
                    <input
                      required
                      value={freightForm.destinationPort}
                      onChange={(e) => setFreightForm({ ...freightForm, destinationPort: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">HS Code (XXXX.XX)</label>
                    <input
                      required
                      value={freightForm.hsCode}
                      onChange={(e) => setFreightForm({ ...freightForm, hsCode: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Incoterm</label>
                    <select
                      value={freightForm.incoterm}
                      onChange={(e) => setFreightForm({ ...freightForm, incoterm: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="CIF">CIF</option>
                      <option value="FOB">FOB</option>
                      <option value="DDP">DDP</option>
                      <option value="EXW">EXW</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block font-medium text-slate-700 mb-1">Commodity Description</label>
                    <input
                      required
                      value={freightForm.commodity}
                      onChange={(e) => setFreightForm({ ...freightForm, commodity: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Containers</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={freightForm.containers}
                      onChange={(e) => setFreightForm({ ...freightForm, containers: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Declared Value (USD)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={freightForm.declaredValueUsd}
                      onChange={(e) => setFreightForm({ ...freightForm, declaredValueUsd: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                </div>
              )}

              {industry === 'clinical' && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Patient Reference</label>
                    <input
                      required
                      value={clinicalForm.patientRef}
                      onChange={(e) => setClinicalForm({ ...clinicalForm, patientRef: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Payer Plan</label>
                    <select
                      value={clinicalForm.payerPlan}
                      onChange={(e) => setClinicalForm({ ...clinicalForm, payerPlan: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="Medicare Part B">Medicare Part B</option>
                      <option value="Aetna Commercial PPO">Aetna Commercial PPO</option>
                      <option value="BCBS Federal">BCBS Federal</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">ICD-10-CM Code</label>
                    <input
                      required
                      value={clinicalForm.icd10Code}
                      onChange={(e) => setClinicalForm({ ...clinicalForm, icd10Code: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">CPT / HCPCS Code</label>
                    <input
                      required
                      value={clinicalForm.cptOrHcpcs}
                      onChange={(e) => setClinicalForm({ ...clinicalForm, cptOrHcpcs: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block font-medium text-slate-700 mb-1">Service Description</label>
                    <input
                      required
                      value={clinicalForm.serviceDescription}
                      onChange={(e) => setClinicalForm({ ...clinicalForm, serviceDescription: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Urgency</label>
                    <select
                      value={clinicalForm.urgency}
                      onChange={(e) => setClinicalForm({ ...clinicalForm, urgency: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="Routine">Routine</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={clinicalForm.stepTherapyCompleted}
                        onChange={(e) =>
                          setClinicalForm({ ...clinicalForm, stepTherapyCompleted: e.target.checked })
                        }
                      />
                      <span>Step therapy documented</span>
                    </label>
                  </div>
                </div>
              )}

              {industry === 'treasury' && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Originator Name</label>
                    <input
                      required
                      value={treasuryForm.originatorName}
                      onChange={(e) => setTreasuryForm({ ...treasuryForm, originatorName: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Originator BIC</label>
                    <input
                      required
                      value={treasuryForm.originatorBic}
                      onChange={(e) => setTreasuryForm({ ...treasuryForm, originatorBic: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Beneficiary Name</label>
                    <input
                      required
                      value={treasuryForm.beneficiaryName}
                      onChange={(e) => setTreasuryForm({ ...treasuryForm, beneficiaryName: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Beneficiary BIC</label>
                    <input
                      required
                      value={treasuryForm.beneficiaryBic}
                      onChange={(e) => setTreasuryForm({ ...treasuryForm, beneficiaryBic: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Currency</label>
                    <select
                      value={treasuryForm.currency}
                      onChange={(e) => setTreasuryForm({ ...treasuryForm, currency: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                      <option value="JPY">JPY</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Rail</label>
                    <select
                      value={treasuryForm.rail}
                      onChange={(e) => setTreasuryForm({ ...treasuryForm, rail: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="Fedwire">Fedwire</option>
                      <option value="CHIPS">CHIPS</option>
                      <option value="TARGET2">TARGET2</option>
                      <option value="SWIFT gpi">SWIFT gpi</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block font-medium text-slate-700 mb-1">Amount</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={treasuryForm.amount}
                      onChange={(e) => setTreasuryForm({ ...treasuryForm, amount: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-4 py-1.5 text-xs font-medium text-white bg-[#0f4c81] hover:bg-[#0c3d68] rounded-md cursor-pointer disabled:opacity-50"
                >
                  {createSubmitting ? 'Saving...' : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
