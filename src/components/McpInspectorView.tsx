import { useEffect, useMemo, useState } from 'react';
import { Play, RefreshCw } from 'lucide-react';
import type { IndustryCatalog } from '../shared/industries.ts';

interface McpInspectorViewProps {
  catalog: IndustryCatalog;
  initialToolName?: string;
  onDataMutated: () => void;
}

type InspectorKind = 'tools' | 'resources' | 'prompts';

export function McpInspectorView({
  catalog,
  initialToolName,
  onDataMutated,
}: McpInspectorViewProps) {
  const [kind, setKind] = useState<InspectorKind>('tools');
  const [selectedToolName, setSelectedToolName] = useState<string>(
    initialToolName || catalog.tools[0]?.name || '',
  );
  const [selectedResourceUri, setSelectedResourceUri] = useState<string>(
    catalog.resources[0]?.uri || '',
  );
  const [selectedPromptName, setSelectedPromptName] = useState<string>(
    catalog.prompts[0]?.name || '',
  );

  const [toolFormValues, setToolFormValues] = useState<Record<string, unknown>>({});
  const [promptArgs, setPromptArgs] = useState<Record<string, string>>({});
  const [rawMode, setRawMode] = useState(false);
  const [rawJsonInput, setRawJsonInput] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [lastRequestPayload, setLastRequestPayload] = useState<string>('');
  const [lastResponsePayload, setLastResponsePayload] = useState<string>('');
  const [lastIsError, setLastIsError] = useState<boolean>(false);

  // Sync when industry vertical changes
  useEffect(() => {
    const nextTool = initialToolName && catalog.tools.some((t) => t.name === initialToolName)
      ? initialToolName
      : catalog.tools[0]?.name || '';
    setSelectedToolName(nextTool);
    setSelectedResourceUri(catalog.resources[0]?.uri || '');
    setSelectedPromptName(catalog.prompts[0]?.name || '');
    setLastRequestPayload('');
    setLastResponsePayload('');
    setLastLatencyMs(null);
  }, [catalog, initialToolName]);

  const activeTool = useMemo(
    () => catalog.tools.find((t) => t.name === selectedToolName) ?? catalog.tools[0],
    [catalog, selectedToolName],
  );

  const activeResource = useMemo(
    () => catalog.resources.find((r) => r.uri === selectedResourceUri) ?? catalog.resources[0],
    [catalog, selectedResourceUri],
  );

  const activePrompt = useMemo(
    () => catalog.prompts.find((p) => p.name === selectedPromptName) ?? catalog.prompts[0],
    [catalog, selectedPromptName],
  );

  // Seed tool form defaults whenever selected tool changes
  useEffect(() => {
    if (!activeTool) return;
    const defaults: Record<string, unknown> = {};
    for (const [key, schema] of Object.entries(activeTool.inputSchema.properties)) {
      if (schema.example !== undefined) {
        defaults[key] = schema.example;
      } else if (schema.default !== undefined) {
        defaults[key] = schema.default;
      } else if (schema.type === 'boolean') {
        defaults[key] = false;
      } else if (schema.type === 'number') {
        defaults[key] = 0;
      } else {
        defaults[key] = '';
      }
    }
    setToolFormValues(defaults);
    setRawJsonInput(JSON.stringify(defaults, null, 2));
  }, [activeTool]);

  useEffect(() => {
    if (!activePrompt) return;
    const defaults: Record<string, string> = {};
    for (const arg of activePrompt.arguments) {
      defaults[arg.name] =
        catalog.id === 'freight'
          ? 'BOL-904182'
          : catalog.id === 'clinical'
            ? 'PA-44024'
            : 'TXN-77112';
    }
    setPromptArgs(defaults);
  }, [activePrompt, catalog.id]);

  const sendJsonRpc = async (method: string, params: Record<string, unknown>, mutating = false) => {
    setIsLoading(true);
    setLastIsError(false);
    const rpcBody = {
      jsonrpc: '2.0',
      id: Date.now(),
      method,
      params,
    };
    setLastRequestPayload(JSON.stringify(rpcBody, null, 2));
    const started = performance.now();

    try {
      const res = await fetch(catalog.mcpPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rpcBody),
      });
      const json = await res.json();
      const elapsed = Math.max(1, Math.round(performance.now() - started));
      setLastLatencyMs(elapsed);
      setLastResponsePayload(JSON.stringify(json, null, 2));
      setLastIsError(Boolean(json?.error || json?.result?.isError));
      if (mutating) {
        onDataMutated();
      }
    } catch (err) {
      setLastIsError(true);
      setLastResponsePayload(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Network request failed' },
          null,
          2,
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleRunTool = async () => {
    if (!activeTool) return;
    let parsedArgs = toolFormValues;
    if (rawMode) {
      try {
        parsedArgs = JSON.parse(rawJsonInput || '{}');
      } catch {
        setLastIsError(true);
        setLastResponsePayload(JSON.stringify({ error: 'Invalid JSON in argument editor' }, null, 2));
        return;
      }
    }
    await sendJsonRpc(
      'tools/call',
      { name: activeTool.name, arguments: parsedArgs },
      activeTool.mode === 'write',
    );
  };

  const handleReadResource = async () => {
    if (!activeResource) return;
    await sendJsonRpc('resources/read', { uri: activeResource.uri });
  };

  const handleGetPrompt = async () => {
    if (!activePrompt) return;
    await sendJsonRpc('prompts/get', { name: activePrompt.name, arguments: promptArgs });
  };

  return (
    <div className="space-y-6">
      {/* Handshake & Capability bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(['tools', 'resources', 'prompts'] as InspectorKind[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setKind(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                kind === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab} (
              {tab === 'tools'
                ? catalog.tools.length
                : tab === 'resources'
                  ? catalog.resources.length
                  : catalog.prompts.length}
              )
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => sendJsonRpc('initialize', { protocolVersion: '2025-03-26', clientInfo: { name: 'strata-inspector', version: '1.0.0' } })}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            Run initialize
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => sendJsonRpc(`${kind}/list`, {})}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            Call {kind}/list
          </button>
        </div>
      </div>

      {/* Main Inspector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-4 py-3 text-xs font-semibold text-slate-700">
            {kind === 'tools'
              ? 'Registered MCP Tools'
              : kind === 'resources'
                ? 'Registered MCP Resources'
                : 'Registered MCP Prompts'}
          </div>

          {kind === 'tools' &&
            catalog.tools.map((tool) => {
              const selected = tool.name === activeTool?.name;
              return (
                <button
                  key={tool.name}
                  type="button"
                  onClick={() => setSelectedToolName(tool.name)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    selected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-mono font-semibold truncate ${selected ? 'text-[#0f4c81]' : 'text-slate-900'}`}>
                      {tool.name}
                    </span>
                    <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                      {tool.mode === 'write' ? 'Write' : 'Read'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{tool.description}</p>
                </button>
              );
            })}

          {kind === 'resources' &&
            catalog.resources.map((res) => {
              const selected = res.uri === activeResource?.uri;
              return (
                <button
                  key={res.uri}
                  type="button"
                  onClick={() => setSelectedResourceUri(res.uri)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    selected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className={`text-xs font-mono font-semibold truncate ${selected ? 'text-[#0f4c81]' : 'text-slate-900'}`}>
                    {res.uri}
                  </div>
                  <div className="text-xs text-slate-700 mt-0.5">{res.name}</div>
                  <p className="text-xs text-slate-500 mt-1">{res.description}</p>
                </button>
              );
            })}

          {kind === 'prompts' &&
            catalog.prompts.map((prompt) => {
              const selected = prompt.name === activePrompt?.name;
              return (
                <button
                  key={prompt.name}
                  type="button"
                  onClick={() => setSelectedPromptName(prompt.name)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    selected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className={`text-xs font-mono font-semibold truncate ${selected ? 'text-[#0f4c81]' : 'text-slate-900'}`}>
                    {prompt.name}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{prompt.description}</p>
                </button>
              );
            })}
        </div>

        {/* Right Execution & Wire Output */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            {kind === 'tools' && activeTool && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono text-slate-700">{catalog.mcpPath}</span>
                      <span aria-hidden="true">·</span>
                      <span>tools/call</span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 mt-1">{activeTool.title}</h2>
                    <p className="text-xs text-slate-600 mt-1">{activeTool.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!rawMode) {
                          setRawJsonInput(JSON.stringify(toolFormValues, null, 2));
                        }
                        setRawMode(!rawMode);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {rawMode ? 'Form View' : 'Raw JSON'}
                    </button>
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={handleRunTool}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#0f4c81] hover:bg-[#0c3d68] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      <span>Execute Tool</span>
                    </button>
                  </div>
                </div>

                {rawMode ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      JSON Arguments Payload
                    </label>
                    <textarea
                      value={rawJsonInput}
                      onChange={(e) => setRawJsonInput(e.target.value)}
                      rows={9}
                      className="w-full font-mono text-xs bg-slate-50 border border-slate-300 rounded-md p-3 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Object.entries(activeTool.inputSchema.properties).map(([key, prop]) => {
                      const isRequired = activeTool.inputSchema.required.includes(key);
                      const val = toolFormValues[key];
                      return (
                        <div key={key} className="space-y-1">
                          <label className="flex items-center justify-between text-xs font-medium text-slate-700">
                            <span className="font-mono">{key}</span>
                            <span className="text-[11px] text-slate-400">
                              {prop.type}{isRequired ? ' · required' : ''}
                            </span>
                          </label>
                          {prop.enum ? (
                            <select
                              value={String(val ?? prop.enum[0])}
                              onChange={(e) =>
                                setToolFormValues((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                            >
                              {prop.enum.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : prop.type === 'boolean' ? (
                            <label className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) =>
                                  setToolFormValues((prev) => ({ ...prev, [key]: e.target.checked }))
                                }
                                className="rounded border-slate-300 text-[#0f4c81] focus:ring-[#0f4c81]"
                              />
                              <span>{Boolean(val) ? 'True — Completed' : 'False — Not Documented'}</span>
                            </label>
                          ) : (
                            <input
                              type={prop.type === 'number' ? 'number' : 'text'}
                              value={val !== undefined ? String(val) : ''}
                              onChange={(e) =>
                                setToolFormValues((prev) => ({
                                  ...prev,
                                  [key]:
                                    prop.type === 'number'
                                      ? e.target.value === ''
                                        ? ''
                                        : Number(e.target.value)
                                      : e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                            />
                          )}
                          <p className="text-[11px] text-slate-500">{prop.description}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {kind === 'resources' && activeResource && (
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    resources/read · {activeResource.mimeType}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 mt-1">{activeResource.name}</h2>
                  <p className="text-xs text-slate-600 mt-1">{activeResource.description}</p>
                  <div className="mt-3 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded px-3 py-2 inline-block">
                    {activeResource.uri}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleReadResource}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#0f4c81] hover:bg-[#0c3d68] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Read Resource</span>
                </button>
              </div>
            )}

            {kind === 'prompts' && activePrompt && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono text-slate-500">prompts/get</div>
                    <h2 className="text-base font-semibold text-slate-900 mt-1">{activePrompt.name}</h2>
                    <p className="text-xs text-slate-600 mt-1">{activePrompt.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={handleGetPrompt}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#0f4c81] hover:bg-[#0c3d68] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Render Prompt</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activePrompt.arguments.map((arg) => (
                    <div key={arg.name} className="space-y-1">
                      <label className="block text-xs font-mono font-medium text-slate-700">
                        {arg.name}
                      </label>
                      <input
                        type="text"
                        value={promptArgs[arg.name] ?? ''}
                        onChange={(e) =>
                          setPromptArgs((prev) => ({ ...prev, [arg.name]: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                      />
                      <p className="text-[11px] text-slate-500">{arg.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Wire Request / Response Panel */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800">JSON-RPC 2.0 Wire Output</div>
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                {lastLatencyMs !== null && (
                  <span className="text-slate-500">{lastLatencyMs} ms</span>
                )}
                {lastResponsePayload && (
                  <span className={lastIsError ? 'text-red-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                    {lastIsError ? 'Error' : '200 OK'}
                  </span>
                )}
              </div>
            </div>

            {!lastResponsePayload ? (
              <div className="p-8 text-center">
                <p className="text-xs text-slate-500">
                  Execute a tool, read a resource, or invoke an MCP protocol method above to inspect the live JSON-RPC 2.0 payload.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
                <div className="p-4">
                  <div className="text-[11px] font-medium text-slate-500 mb-2">Request Payload</div>
                  <pre className="text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded p-3 overflow-auto max-h-96 whitespace-pre-wrap break-words">
                    {lastRequestPayload}
                  </pre>
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-medium text-slate-500 mb-2">Server Response</div>
                  <pre className="text-xs font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded p-3 overflow-auto max-h-96 whitespace-pre-wrap break-words">
                    {lastResponsePayload}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
