import { useCallback, useEffect, useState } from 'react';
import {
  Anchor,
  Check,
  Copy,
  Database,
  FileCode2,
  Landmark,
  LayoutGrid,
  Menu,
  Stethoscope,
  Terminal,
  Webhook,
  X,
} from 'lucide-react';
import { INDUSTRY_CATALOGS, type IndustryId } from './shared/industries.ts';
import { OverviewView } from './components/OverviewView.tsx';
import { McpInspectorView } from './components/McpInspectorView.tsx';
import { RestExplorerView } from './components/RestExplorerView.tsx';
import { LiveLedgerView } from './components/LiveLedgerView.tsx';
import { IntegrationConfigView } from './components/IntegrationConfigView.tsx';

type WorkspaceTab = 'overview' | 'mcp' | 'rest' | 'ledger' | 'config';

const TAB_LABELS: Record<WorkspaceTab, string> = {
  overview: 'Overview',
  mcp: 'MCP Inspector',
  rest: 'REST Explorer',
  ledger: 'Live Ledger',
  config: 'Client & OpenAPI',
};

const VERTICAL_ORDER: IndustryId[] = ['freight', 'clinical', 'treasury'];

function VerticalIcon({ id, className }: { id: IndustryId; className?: string }) {
  if (id === 'freight') return <Anchor className={className} />;
  if (id === 'clinical') return <Stethoscope className={className} />;
  return <Landmark className={className} />;
}

export default function App() {
  const [industry, setIndustry] = useState<IndustryId>('freight');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [selectedToolName, setSelectedToolName] = useState<string | undefined>(undefined);
  const [selectedEndpointId, setSelectedEndpointId] = useState<string | undefined>(undefined);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [counts, setCounts] = useState<Record<IndustryId, number>>({
    freight: 4,
    clinical: 4,
    treasury: 4,
  });
  const [auditCount, setAuditCount] = useState<number>(0);
  const [refreshSignal, setRefreshSignal] = useState<number>(0);
  const [copiedHeaderUri, setCopiedHeaderUri] = useState(false);

  const catalog = INDUSTRY_CATALOGS[industry];
  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/overview');
      if (!res.ok) return;
      const data = await res.json();
      if (data.counts) setCounts(data.counts);
      if (typeof data.auditCount === 'number') setAuditCount(data.auditCount);
    } catch {
      // Ignore transient overview polling failure
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview, refreshSignal]);

  const handleDataMutated = useCallback(() => {
    setRefreshSignal((prev) => prev + 1);
  }, []);

  const handleSelectIndustry = (nextId: IndustryId) => {
    setIndustry(nextId);
    setSelectedToolName(undefined);
    setSelectedEndpointId(undefined);
    setMobileNavOpen(false);
  };

  const handleSelectTool = (toolName: string) => {
    setSelectedToolName(toolName);
    setActiveTab('mcp');
  };

  const handleSelectEndpoint = (endpointId: string) => {
    setSelectedEndpointId(endpointId);
    setActiveTab('rest');
  };

  const handleCopyHeaderMcp = async () => {
    try {
      await navigator.clipboard.writeText(`${originUrl}${catalog.mcpPath}`);
      setCopiedHeaderUri(true);
      setTimeout(() => setCopiedHeaderUri(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const navItems: Array<{ id: WorkspaceTab; label: string; icon: typeof LayoutGrid }> = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'mcp', label: 'MCP Inspector', icon: Terminal },
    { id: 'rest', label: 'REST Explorer', icon: Webhook },
    { id: 'ledger', label: 'Live Ledger', icon: Database },
    { id: 'config', label: 'Client & OpenAPI', icon: FileCode2 },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-14 px-5 flex items-center border-b border-slate-200 shrink-0">
        <span className="text-base font-display font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Strata Protocol
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div>
          <div className="px-2.5 text-[11px] font-semibold text-slate-500 mb-2">
            Industry Gateways
          </div>
          <div className="space-y-1">
            {VERTICAL_ORDER.map((id) => {
              const item = INDUSTRY_CATALOGS[id];
              const isActive = id === industry;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectIndustry(id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-md text-left text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0f4c81]/10 text-[#0f4c81]'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <VerticalIcon id={id} className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.shortName}</span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    {counts[id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200">
          <div className="px-2.5 text-[11px] font-semibold text-slate-500 mb-2">
            Service Console
          </div>
          <nav className="space-y-1">
            {navItems.map((nav) => {
              const Icon = nav.icon;
              const isActive = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(nav.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{nav.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="px-5 py-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-0.5">
        <div className="font-medium text-slate-700">Active Transport</div>
        <div className="font-mono truncate">{catalog.mcpPath} · JSON-RPC 2.0</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-[260px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-[260px] h-full relative z-10">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
            className="flex-1 bg-slate-900/40"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar (SaaS Top Bar Contract: Breadcrumb left, 1 primary action right) */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              className="md:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md border border-slate-200 cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
              <span className="hidden sm:inline font-medium text-slate-700 whitespace-nowrap">
                {catalog.name}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {TAB_LABELS[activeTab]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyHeaderMcp}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedHeaderUri ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>{copiedHeaderUri ? 'MCP URL Copied' : 'Copy MCP Endpoint'}</span>
          </button>
        </header>

        <main className="flex-1 px-4 lg:px-8 py-6 max-w-[1200px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              catalog={catalog}
              recordCount={counts[industry]}
              auditCount={auditCount}
              originUrl={originUrl}
              onSelectTool={handleSelectTool}
              onSelectEndpoint={handleSelectEndpoint}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'mcp' && (
            <McpInspectorView
              catalog={catalog}
              initialToolName={selectedToolName}
              onDataMutated={handleDataMutated}
            />
          )}
          {activeTab === 'rest' && (
            <RestExplorerView
              catalog={catalog}
              originUrl={originUrl}
              initialEndpointId={selectedEndpointId}
              onDataMutated={handleDataMutated}
            />
          )}
          {activeTab === 'ledger' && (
            <LiveLedgerView
              industry={industry}
              refreshSignal={refreshSignal}
              onDataMutated={handleDataMutated}
            />
          )}
          {activeTab === 'config' && (
            <IntegrationConfigView catalog={catalog} originUrl={originUrl} />
          )}
        </main>
      </div>
    </div>
  );
}
