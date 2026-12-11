import { useEffect, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { IndustryCatalog } from '../shared/industries.ts';

interface IntegrationConfigViewProps {
  catalog: IndustryCatalog;
  originUrl: string;
}

export function IntegrationConfigView({ catalog, originUrl }: IntegrationConfigViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [openApiJson, setOpenApiJson] = useState<string>('');

  useEffect(() => {
    let active = true;
    fetch(catalog.openApiPath)
      .then((res) => res.json())
      .then((data) => {
        if (active) setOpenApiJson(JSON.stringify(data, null, 2));
      })
      .catch(() => {
        if (active) setOpenApiJson('');
      });
    return () => {
      active = false;
    };
  }, [catalog.openApiPath]);

  const mcpEndpointUrl = `${originUrl}${catalog.mcpPath}`;

  const mcpClientConfig = JSON.stringify(
    {
      mcpServers: {
        [`strata-${catalog.id}`]: {
          transport: 'http',
          url: mcpEndpointUrl,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      },
    },
    null,
    2,
  );

  const tsSnippet = `const response = await fetch("${mcpEndpointUrl}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: "${catalog.tools[0]?.name}",
      arguments: ${JSON.stringify(
        Object.fromEntries(
          Object.entries(catalog.tools[0]?.inputSchema.properties ?? {}).map(([k, v]) => [
            k,
            v.example ?? '',
          ]),
        ),
      )}
    }
  })
});

const payload = await response.json();
console.log(payload.result);`;

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadOpenApi = () => {
    if (!openApiJson) return;
    const blob = new Blob([openApiJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `strata-${catalog.id}-openapi-3.1.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">MCP Client Configuration</h2>
              <p className="text-xs text-slate-500 mt-1">
                Connect Cursor, Claude Desktop, or custom agent runtimes to {catalog.shortName} via Streamable HTTP JSON-RPC 2.0.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('mcp-config', mcpClientConfig)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'mcp-config' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'mcp-config' ? 'Copied' : 'Copy JSON'}</span>
            </button>
          </div>

          <pre className="text-xs font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-md p-4 overflow-x-auto flex-1">
            {mcpClientConfig}
          </pre>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">TypeScript JSON-RPC Client</h2>
              <p className="text-xs text-slate-500 mt-1">
                Direct zero-dependency invocation example targeting <span className="font-mono">{catalog.mcpPath}</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('ts-snippet', tsSnippet)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'ts-snippet' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'ts-snippet' ? 'Copied' : 'Copy Code'}</span>
            </button>
          </div>

          <pre className="text-xs font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-md p-4 overflow-x-auto flex-1">
            {tsSnippet}
          </pre>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">OpenAPI 3.1 Specification</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Generated live from <span className="font-mono">{catalog.openApiPath}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy('openapi', openApiJson)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'openapi' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'openapi' ? 'Copied' : 'Copy Spec'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadOpenApi}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0f4c81] hover:bg-[#0c3d68] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download JSON</span>
            </button>
          </div>
        </div>
        <pre className="p-5 text-xs font-mono text-slate-800 bg-slate-50 overflow-auto max-h-[420px]">
          {openApiJson || 'Loading OpenAPI 3.1 document...'}
        </pre>
      </section>
    </div>
  );
}
