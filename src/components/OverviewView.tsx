import { useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import type { IndustryCatalog, IndustryId } from '../shared/industries.ts';

interface OverviewViewProps {
  catalog: IndustryCatalog;
  recordCount: number;
  auditCount: number;
  originUrl: string;
  onSelectTool: (toolName: string) => void;
  onSelectEndpoint: (endpointId: string) => void;
  onNavigate: (tab: 'overview' | 'mcp' | 'rest' | 'ledger' | 'config') => void;
}

export function OverviewView({
  catalog,
  recordCount,
  auditCount,
  originUrl,
  onSelectTool,
  onSelectEndpoint,
  onNavigate,
}: OverviewViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const fullMcpUrl = `${originUrl}${catalog.mcpPath}`;
  const fullRestUrl = `${originUrl}${catalog.restBasePath}`;

  return (
    <div className="space-y-8">
      {/* Vertical header & endpoint bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-slate-500">{catalog.standard}</p>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
              {catalog.name} Gateway
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">{catalog.summary}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('mcp')}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0f4c81] hover:bg-[#0c3d68] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open MCP Inspector
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Live Records
            </button>
          </div>
        </div>

        <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-md">
            <div className="min-w-0">
              <div className="text-xs text-slate-500">MCP JSON-RPC 2.0 Endpoint</div>
              <div className="text-xs font-mono text-slate-900 truncate mt-0.5">{fullMcpUrl}</div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('mcp', fullMcpUrl)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'mcp' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'mcp' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-md">
            <div className="min-w-0">
              <div className="text-xs text-slate-500">REST API Base Path</div>
              <div className="text-xs font-mono text-slate-900 truncate mt-0.5">{fullRestUrl}</div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('rest', fullRestUrl)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'rest' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'rest' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4-column metric strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs text-slate-500">MCP Tools</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {catalog.tools.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">JSON Schema validated</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">MCP Resources & Prompts</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {catalog.resources.length + catalog.prompts.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {catalog.resources.length} resources · {catalog.prompts.length} prompt
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">REST Endpoints</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {catalog.restEndpoints.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">OpenAPI 3.1 documented</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Live Ledger Records</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {recordCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            <span className="tabular-nums">{auditCount}</span> requests logged this session
          </div>
        </div>
      </section>

      {/* Capabilities split: MCP Tools vs REST Endpoints */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white border border-slate-200 rounded-lg flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Exposed MCP Tools</h2>
              <p className="text-xs text-slate-500 mt-0.5">Select any tool to invoke it via JSON-RPC 2.0</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('mcp')}
              className="text-xs font-medium text-[#0f4c81] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect all
            </button>
          </div>
          <div className="divide-y divide-slate-200 flex-1">
            {catalog.tools.map((tool) => (
              <button
                key={tool.name}
                type="button"
                onClick={() => onSelectTool(tool.name)}
                className="w-full text-left px-6 py-4 hover:bg-slate-50 transition-colors flex items-start justify-between gap-4 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-900">{tool.name}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className={tool.mode === 'write' ? 'text-amber-700 font-medium' : 'text-slate-500'}>
                      {tool.mode === 'write' ? 'State Mutating' : 'Read Only'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{tool.description}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Industry REST Surface</h2>
              <p className="text-xs text-slate-500 mt-0.5">Select any endpoint to test with live payloads</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('rest')}
              className="text-xs font-medium text-[#0f4c81] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open explorer
            </button>
          </div>
          <div className="divide-y divide-slate-200 flex-1">
            {catalog.restEndpoints.map((ep) => (
              <button
                key={ep.id}
                type="button"
                onClick={() => onSelectEndpoint(ep.id)}
                className="w-full text-left px-6 py-4 hover:bg-slate-50 transition-colors flex items-start justify-between gap-4 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`font-mono font-semibold ${
                        ep.method === 'GET' ? 'text-emerald-700' : 'text-[#0f4c81]'
                      }`}
                    >
                      {ep.method}
                    </span>
                    <span className="font-mono text-slate-900 truncate">{ep.path}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                    {ep.summary} — {ep.description}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export type VerticalSwitchHandler = (id: IndustryId) => void;
