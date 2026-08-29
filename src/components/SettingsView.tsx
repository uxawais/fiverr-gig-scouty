'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { FetchLogEntry } from '@/lib/types';
import { Badge, Field } from './ui';
import { PasteImport } from './PasteImport';
import { apiGet, apiPost, apiPut } from '@/lib/client-api';

interface SettingsData {
  jinaApiKey: string | null;
  staggerMs: number;
  cacheTtlHours: number;
}

interface RateLimitData {
  capacity: number;
  tokens: number;
  staggerMs: number;
  minIntervalMs: number;
}

export function SettingsView({
  initialSettings,
}: {
  initialSettings: SettingsData;
}) {
  const router = useRouter();

  // Settings form state
  const [apiKey, setApiKey] = useState(initialSettings.jinaApiKey ?? '');
  const [stagger, setStagger] = useState(String(initialSettings.staggerMs));
  const [ttl, setTtl] = useState(String(initialSettings.cacheTtlHours));
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Rate limit state
  const [rateLimit, setRateLimit] = useState<RateLimitData | null>(null);

  // Fetch log state
  const [fetchLogs, setFetchLogs] = useState<FetchLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Import state
  const [importJson, setImportJson] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; skipped: Array<{ url: string; reason: string }> } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Paste modal state
  const [pasteOpen, setPasteOpen] = useState(false);

  async function loadLogs() {
    setLoadingLogs(true);
    try {
      const data = await apiGet<{ entries: FetchLogEntry[] }>('/api/fetch-log?limit=50');
      setFetchLogs(data.entries);
    } catch {
      // ignore
    } finally {
      setLoadingLogs(false);
    }
  }

  async function loadSettings() {
    try {
      const data = await apiGet<{ settings: SettingsData; rateLimit: RateLimitData }>('/api/settings');
      setRateLimit(data.rateLimit);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadSettings();
    loadLogs();
  }, []);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSaved(false);
    setSettingsError(null);

    try {
      const payload: Record<string, unknown> = {
        staggerMs: Number(stagger) || 4000,
        cacheTtlHours: Number(ttl) || 24,
      };
      // If user typed a new key or cleared it
      if (apiKey !== initialSettings.jinaApiKey) {
        payload.jinaApiKey = apiKey;
      }

      await apiPut('/api/settings', payload);
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 3000);
      router.refresh();
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleImportJson(e: React.FormEvent) {
    e.preventDefault();
    if (!importJson.trim()) return;

    setImporting(true);
    setImportResult(null);
    setImportError(null);

    try {
      let parsed;
      try {
        parsed = JSON.parse(importJson);
      } catch {
        throw new Error('Invalid JSON format. Please check your syntax.');
      }

      const res = await apiPost<{
        imported: number;
        skipped: Array<{ url: string; reason: string }>;
      }>('/api/import', parsed);

      setImportResult(res);
      setImportJson('');
      loadLogs();
      router.refresh();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setImportJson(content);
      }
    };
    reader.readAsText(file);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Administration</div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: 'var(--space-xs)' }}>
            Settings & Audit Log
          </h1>
          <p className="subtle">
            Configure proxy credentials, manage rate limits, import/export data, and inspect the fetch audit trail.
          </p>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 'var(--space-sm)' }}>
          <button type="button" className="btn btn-primary" onClick={() => setPasteOpen(true)}>
            Paste Content Fallback
          </button>
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start', marginBottom: 'var(--space-2xl)' }}>
        {/* Core Settings Form */}
        <div className="card">
          <h2 className="panel-title">Proxy & Rate Limits</h2>
          <form onSubmit={handleSaveSettings}>
            <Field
              label="Jina Reader API Key (Optional)"
              htmlFor="jina-key"
              hint="Free tier allows ~20 req/min without key. Adding your key increases limits."
            >
              <input
                id="jina-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="jina_..."
                autoComplete="off"
              />
            </Field>

            <div className="grid grid-2" style={{ gap: 'var(--space-md)' }}>
              <Field
                label="Request Stagger (ms)"
                htmlFor="stagger"
                hint="Default: 4000ms (3–5s recommended)"
              >
                <input
                  id="stagger"
                  type="number"
                  min={1000}
                  max={30000}
                  step={500}
                  value={stagger}
                  onChange={(e) => setStagger(e.target.value)}
                  required
                />
              </Field>

              <Field
                label="Cache TTL (Hours)"
                htmlFor="ttl"
                hint="Default: 24h before re-fetch"
              >
                <input
                  id="ttl"
                  type="number"
                  min={1}
                  max={720}
                  value={ttl}
                  onChange={(e) => setTtl(e.target.value)}
                  required
                />
              </Field>
            </div>

            {settingsError && (
              <div className="error-card" style={{ marginBottom: 'var(--space-md)' }} role="alert">
                {settingsError}
              </div>
            )}

            {settingsSaved && (
              <div className="card" style={{ marginBottom: 'var(--space-md)', borderColor: 'var(--accent-green)', padding: 'var(--space-sm)' }}>
                <span style={{ color: 'var(--accent-green)', fontSize: '0.875rem' }}>✓ Settings saved successfully.</span>
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={savingSettings}>
              {savingSettings ? 'Saving…' : 'Save Configuration'}
            </button>
          </form>

          {rateLimit && (
            <div style={{ marginTop: 'var(--space-lg)', paddingTop: 'var(--space-md)', borderTop: '1px solid var(--border-muted)' }}>
              <strong style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>Live Token Bucket</strong>
              <div style={{ display: 'flex', gap: 'var(--space-md)', marginTop: 'var(--space-xs)', fontSize: '0.8125rem' }}>
                <span className="mono">Tokens: {rateLimit.tokens.toFixed(1)} / {rateLimit.capacity}</span>
                <span className="mono">Stagger: {rateLimit.staggerMs}ms</span>
              </div>
            </div>
          )}
        </div>

        {/* Library Backup & Import */}
        <div className="card">
          <h2 className="panel-title">Library Backup & Restore</h2>
          <p className="subtle" style={{ marginBottom: 'var(--space-md)' }}>
            Export your entire collection or import a previously exported JSON backup file with zero network calls.
          </p>

          <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', marginBottom: 'var(--space-lg)' }}>
            <a className="btn" href="/api/export/json" download>
              Download JSON Backup
            </a>
            <a className="btn" href="/api/export/csv" download>
              Download CSV Report
            </a>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-default)', margin: 'var(--space-md) 0' }} />

          <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-sm)' }}>Import JSON</h3>
          <form onSubmit={handleImportJson}>
            <div style={{ marginBottom: 'var(--space-sm)' }}>
              <label htmlFor="file-upload" className="btn" style={{ display: 'inline-block', cursor: 'pointer' }}>
                Choose .json file…
              </label>
              <input
                id="file-upload"
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                style={{ display: 'none' }}
              />
            </div>

            <Field label="Or paste JSON payload directly" htmlFor="import-text">
              <textarea
                id="import-text"
                rows={5}
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                placeholder={'{"gigs": [...]}\n\nor paste the array of gigs directly'}
                disabled={importing}
              />
            </Field>

            {importError && (
              <div className="error-card" style={{ marginBottom: 'var(--space-md)' }} role="alert">
                {importError}
              </div>
            )}

            {importResult && (
              <div className="card" style={{ marginBottom: 'var(--space-md)', borderColor: 'var(--accent-green)', padding: 'var(--space-md)' }}>
                <strong style={{ color: 'var(--accent-green)' }}>
                  ✓ Successfully imported {importResult.imported} gig(s).
                </strong>
                {importResult.skipped.length > 0 && (
                  <div style={{ marginTop: 'var(--space-xs)', fontSize: '0.8125rem' }}>
                    <span className="muted">Skipped {importResult.skipped.length} item(s):</span>
                    <ul style={{ paddingLeft: 'var(--space-md)' }}>
                      {importResult.skipped.map((s, idx) => (
                        <li key={idx} className="muted">
                          {s.url}: {s.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={importing || !importJson.trim()}>
              {importing ? 'Importing…' : 'Import Library JSON'}
            </button>
          </form>
        </div>
      </div>

      {/* Fetch History Log Section */}
      <section className="section" aria-labelledby="fetchlog-heading">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
          <h2 className="section-title" id="fetchlog-heading" style={{ marginBottom: 0, borderBottom: 'none' }}>
            Fetch History & Audit Log
          </h2>
          <button type="button" className="btn" onClick={loadLogs} disabled={loadingLogs}>
            {loadingLogs ? 'Refreshing…' : 'Refresh Log'}
          </button>
        </div>

        <p className="subtle" style={{ marginBottom: 'var(--space-md)' }}>
          Audit trail of all data ingestion events. Verified source provenance (proxy vs paste vs cache).
        </p>

        {fetchLogs.length === 0 ? (
          <div className="card empty-state">
            <p className="subtle">No fetch events recorded yet.</p>
          </div>
        ) : (
          <div className="compare-scroll">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '150px' }}>Timestamp</th>
                  <th style={{ width: '90px' }}>Source</th>
                  <th style={{ width: '90px' }}>Target Type</th>
                  <th>Target</th>
                  <th style={{ width: '90px' }}>Status</th>
                  <th style={{ width: '100px' }}>Duration</th>
                  <th>Details / Error</th>
                </tr>
              </thead>
              <tbody>
                {fetchLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="mono muted" style={{ fontSize: '0.75rem' }}>
                      {new Date(log.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td>
                      <Badge
                        tone={
                          log.source === 'cache'
                            ? 'green'
                            : log.source === 'paste'
                              ? 'amber'
                              : 'neutral'
                        }
                      >
                        {log.source}
                      </Badge>
                    </td>
                    <td className="mono" style={{ fontSize: '0.8125rem' }}>
                      {log.targetType ?? '—'}
                    </td>
                    <td className="mono" style={{ fontSize: '0.75rem', wordBreak: 'break-all' }}>
                      {log.target ?? '—'}
                    </td>
                    <td>
                      <Badge tone={log.status === 'ok' || log.status === 'fresh' || log.status === 'cached' ? 'green' : 'red'}>
                        {log.status ?? '—'}
                      </Badge>
                    </td>
                    <td className="mono muted" style={{ fontSize: '0.75rem' }}>
                      {log.durationMs !== null ? `${log.durationMs}ms` : '—'}
                    </td>
                    <td style={{ fontSize: '0.8125rem', color: log.error ? 'var(--accent-red)' : 'var(--text-tertiary)' }}>
                      {log.error ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {pasteOpen && (
        <PasteImport
          onClose={() => setPasteOpen(false)}
          onSaved={() => {
            setPasteOpen(false);
            loadLogs();
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
