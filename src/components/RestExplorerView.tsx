import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Play, RefreshCw } from 'lucide-react';
import type { IndustryCatalog } from '../shared/industries.ts';

interface RestExplorerViewProps {
  catalog: IndustryCatalog;
  originUrl: string;
  initialEndpointId?: string;
  onDataMutated: () => void;
}

export function RestExplorerView({
  catalog,
  originUrl,
  initialEndpointId,
  onDataMutated,
}: RestExplorerViewProps) {
  const [selectedId, setSelectedId] = useState<string>(
    initialEndpointId || catalog.restEndpoints[0]?.id || '',
  );
  const [queryText, setQueryText] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [responseBody, setResponseBody] = useState<string>('');
  const [copiedCurl, setCopiedCurl] = useState(false);

  useEffect(() => {
    const next =
      initialEndpointId && catalog.restEndpoints.some((e) => e.id === initialEndpointId)
        ? initialEndpointId
        : catalog.restEndpoints[0]?.id || '';
    setSelectedId(next);
    setResponseBody('');
    setHttpStatus(null);
    setLatencyMs(null);
  }, [catalog, initialEndpointId]);

  const activeEndpoint = useMemo(
    () => catalog.restEndpoints.find((e) => e.id === selectedId) ?? catalog.restEndpoints[0],
    [catalog, selectedId],
  );

  useEffect(() => {
    if (!activeEndpoint) return;
    setQueryText(activeEndpoint.sampleQuery ?? '');
    setBodyText(
      activeEndpoint.sampleBody ? JSON.stringify(activeEndpoint.sampleBody, null, 2) : '',
    );
  }, [activeEndpoint]);

  const fullRequestPath = useMemo(() => {
    if (!activeEndpoint) return '';
    const q = queryText.trim();
    if (activeEndpoint.method === 'GET' && q) {
      return `${activeEndpoint.path}${q.startsWith('?') ? q : `?${q}`}`;
    }
    return activeEndpoint.path;
  }, [activeEndpoint, queryText]);

  const curlSnippet = useMemo(() => {
    if (!activeEndpoint) return '';
    const targetUrl = `${originUrl}${fullRequestPath}`;
    if (activeEndpoint.method === 'GET') {
      return `curl -s "${targetUrl}"`;
    }
    return `curl -s -X POST "${targetUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '${bodyText.replace(/\n/g, ' ')}'`;
  }, [activeEndpoint, originUrl, fullRequestPath, bodyText]);

  const handleSend = async () => {
    if (!activeEndpoint) return;
    setIsLoading(true);
    const started = performance.now();

    try {
      const options: RequestInit = {
        method: activeEndpoint.method,
        headers: { 'Content-Type': 'application/json' },
      };
      if (activeEndpoint.method === 'POST') {
        try {
          JSON.parse(bodyText || '{}');
        } catch {
          setHttpStatus(400);
          setResponseBody(JSON.stringify({ error: 'Invalid JSON request body' }, null, 2));
          setIsLoading(false);
          return;
        }
        options.body = bodyText || '{}';
      }

      const res = await fetch(fullRequestPath, options);
      const json = await res.json();
      setHttpStatus(res.status);
      setLatencyMs(Math.max(1, Math.round(performance.now() - started)));
      setResponseBody(JSON.stringify(json, null, 2));

      if (activeEndpoint.method === 'POST' && res.ok) {
        onDataMutated();
      }
    } catch (err) {
      setHttpStatus(500);
      setResponseBody(
        JSON.stringify({ error: err instanceof Error ? err.message : 'Request failed' }, null, 2),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyCurl = async () => {
    try {
      await navigator.clipboard.writeText(curlSnippet);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Endpoint selector */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-4 py-3 text-xs font-semibold text-slate-700">
          {catalog.shortName} REST Endpoints
        </div>
        {catalog.restEndpoints.map((ep) => {
          const selected = ep.id === activeEndpoint?.id;
          return (
            <button
              key={ep.id}
              type="button"
              onClick={() => setSelectedId(ep.id)}
              className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                selected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
              }`}
            >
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
              <div className="text-xs font-medium text-slate-800 mt-1">{ep.summary}</div>
            </button>
          );
        })}
      </div>

      {/* Request & Response */}
      <div className="lg:col-span-8 space-y-6">
        {activeEndpoint && (
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span
                    className={`font-semibold ${
                      activeEndpoint.method === 'GET' ? 'text-emerald-700' : 'text-[#0f4c81]'
                    }`}
                  >
                    {activeEndpoint.method}
                  </span>
                  <span className="text-slate-800">{activeEndpoint.path}</span>
                </div>
                <h2 className="text-base font-semibold text-slate-900 mt-1">
                  {activeEndpoint.summary}
                </h2>
                <p className="text-xs text-slate-600 mt-1">{activeEndpoint.description}</p>
              </div>

              <button
                type="button"
                disabled={isLoading}
                onClick={handleSend}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0f4c81] hover:bg-[#0c3d68] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                <span>Send Request</span>
              </button>
            </div>

            {activeEndpoint.method === 'GET' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Optional Query String
                </label>
                <input
                  type="text"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="?status=..."
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Request JSON Body
                </label>
                <textarea
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  rows={8}
                  className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                />
              </div>
            )}

            {/* cURL snippet */}
            <div className="pt-4 border-t border-slate-200">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-600">cURL Example</span>
                <button
                  type="button"
                  onClick={handleCopyCurl}
                  className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {copiedCurl ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCurl ? 'Copied' : 'Copy cURL'}</span>
                </button>
              </div>
              <pre className="text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded p-3 overflow-x-auto">
                {curlSnippet}
              </pre>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">HTTP Response</span>
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              {latencyMs !== null && <span className="text-slate-500">{latencyMs} ms</span>}
              {httpStatus !== null && (
                <span className={httpStatus < 300 ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                  HTTP {httpStatus}
                </span>
              )}
            </div>
          </div>

          {!responseBody ? (
            <div className="p-8 text-center">
              <p className="text-xs text-slate-500">
                Click Send Request above to invoke the live Express endpoint and inspect the JSON response.
              </p>
            </div>
          ) : (
            <pre className="p-4 text-xs font-mono text-slate-900 bg-slate-50 overflow-auto max-h-96 whitespace-pre-wrap break-words">
              {responseBody}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
