'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { FetchLogEntry } from '@/lib/types';
import type { rateLimitState } from '@/lib/rate-limit';
import { Badge, Field } from './ui';
import { PasteImport } from './PasteImport';
import { apiGet, apiPost, apiPut } from '@/lib/client-api';
import { IMPORT_BATCH_SIZE, MAX_BACKUP_GIGS, splitBatches } from '@/lib/batches';

interface SettingsData {
  jinaApiKey: string | null;
  staggerMs: number;
  cacheTtlHours: number;
}

export function SettingsView({
  initialSettings,
  rateLimit,
}: {
  initialSettings: SettingsData;
  rateLimit: ReturnType<typeof rateLimitState>;
}) {
  const router = useRouter();

  // Settings form state
  const [apiKey, setApiKey] = useState(initialSettings.jinaApiKey ?? '');
  const [stagger, setStagger] = useState(String(initialSettings.staggerMs));
  const [ttl, setTtl] = useState(String(initialSettings.cacheTtlHours));
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Fetch log state
  const [fetchLogs, setFetchLogs] = useState<FetchLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [logError, setLogError] = useState(false);
  const [logVersion, setLogVersion] = useState(0);

  // Import state
  const [importJson, setImportJson] = useState('');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importResult, setImportResult] = useState<{ imported: number; skipped: Array<{ url: string; reason: string }> } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Paste modal state
  const [pasteOpen, setPasteOpen] = useState(false);

  function loadLogs() {
    setLoadingLogs(true);
    setLogError(false);
    setLogVersion((version) => version + 1);
  }

  useEffect(() => {
    let active = true;
    apiGet<{ entries: FetchLogEntry[] }>('/api/fetch-log?limit=50')
      .then(({ entries }) => { if (active) setFetchLogs(entries); })
      .catch(() => { if (active) setLogError(true); })
      .finally(() => { if (active) setLoadingLogs(false); });
    return () => { active = false; };
  }, [logVersion]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSaved(false);
    setSettingsError(null);

    try {
      const payload: Record<string, unknown> = {
        staggerMs: Number(stagger),
        cacheTtlHours: Number(ttl),
      };
      // If user typed a new key or cleared it
      if (apiKey !== initialSettings.jinaApiKey) {
        payload.jinaApiKey = apiKey;
      }

      const { settings } = await apiPut<{ settings: SettingsData }>('/api/settings', payload);
      setApiKey(settings.jinaApiKey ?? '');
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

    const report = { imported: 0, skipped: [] as Array<{ url: string; reason: string }> };
    let processed = 0;

    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(importJson);
      } catch {
        throw new Error('Invalid JSON format. Please check your syntax.');
      }
      const gigs = Array.isArray(parsed) ? parsed : (parsed as { gigs?: unknown } | null)?.gigs;
      if (!Array.isArray(gigs)) throw new Error('Choose a Scouty backup with a list of gigs.');
      if (!gigs.length) throw new Error('That file contains no gigs.');
      if (gigs.length > MAX_BACKUP_GIGS) throw new Error(`Choose a backup with up to ${MAX_BACKUP_GIGS} gigs.`);

      for (const batch of splitBatches(gigs, IMPORT_BATCH_SIZE)) {
        setImportProgress(`Importing gigs (${processed}/${gigs.length})…`);
        const result = await apiPost<typeof report>('/api/import', { gigs: batch });
        report.imported += result.imported;
        report.skipped.push(...result.skipped);
        processed += batch.length;
      }

      setImportResult(report);
      if (!report.skipped.length) setImportJson('');
    } catch (err) {
      if (processed) setImportResult(report);
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
      setImportProgress('');
      if (processed) {
        loadLogs();
        router.refresh();
      }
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
          <h1>Settings</h1>
          <p className="subtle">Manage page fetching, backups and activity.</p>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 'var(--space-sm)' }}>
          <button type="button" className="btn btn-primary" onClick={() => setPasteOpen(true)}>
            Paste page text
          </button>
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start', marginBottom: 'var(--space-2xl)' }}>
        {/* Core Settings Form */}
        <div className="card">
          <h2 className="panel-title">Reader settings</h2>
          <form onSubmit={handleSaveSettings}>
            <Field
              label="Jina Reader key (optional)"
              htmlFor="jina-key"
              hint="Leave blank to use the server key, if one is set."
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
                label="Delay between requests (ms)"
                htmlFor="stagger"
                hint="Default: 4,000 ms"
              >
                <input
                  id="stagger"
                  type="number"
                  min={0}
                  max={60000}
                  value={stagger}
                  onChange={(e) => setStagger(e.target.value)}
                  required
                />
              </Field>

              <Field
                label="Keep results for (hours)"
                htmlFor="ttl"
                hint="Default: 24 hours"
              >
                <input
                  id="ttl"
                  type="number"
                  min={0}
                  max={8760}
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
              <div className="status-note" role="status" style={{ marginBottom: 'var(--space-md)' }}>
                Settings saved.
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={savingSettings}>
              {savingSettings ? 'Saving…' : 'Save settings'}
            </button>
          </form>

          {rateLimit && (
            <div style={{ marginTop: 'var(--space-lg)', paddingTop: 'var(--space-md)', borderTop: '1px solid var(--border-muted)' }}>
              <strong style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>Reader capacity at page load</strong>
              <div style={{ display: 'flex', gap: 'var(--space-md)', marginTop: 'var(--space-xs)', fontSize: '0.8125rem' }}>
                <span className="mono">{rateLimit.available} / {rateLimit.maxPerMinute} requests available</span>
                <span className="mono">Refill in {rateLimit.secondsUntilRefill}s</span>
              </div>
            </div>
          )}
        </div>

        {/* Library Backup & Import */}
        <div className="card">
          <h2 className="panel-title">Library backup</h2>
          <p className="subtle" style={{ marginBottom: 'var(--space-md)' }}>
            Export or import saved gig reports. History and settings are not included.
          </p>

          <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', marginBottom: 'var(--space-lg)' }}>
            <a className="btn" href="/api/export/json" download>
              Download JSON
            </a>
            <a className="btn" href="/api/export/csv" download>
              Download CSV
            </a>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-default)', margin: 'var(--space-md) 0' }} />

          <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-sm)' }}>Import JSON</h3>
          <form onSubmit={handleImportJson}>
            <div style={{ marginBottom: 'var(--space-sm)' }}>
              <Field label="Choose a JSON file" htmlFor="file-upload">
                <input id="file-upload" type="file" accept=".json,application/json" onChange={handleFileUpload} disabled={importing} />
              </Field>
            </div>

            <Field label="Or paste JSON" htmlFor="import-text">
              <textarea
                id="import-text"
                rows={5}
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                placeholder='Paste an exported JSON report'
                disabled={importing}
              />
            </Field>

            {importError && (
              <div className="error-card" style={{ marginBottom: 'var(--space-md)' }} role="alert">
                {importError}
              </div>
            )}

            {importResult && (
              <div className="card" role="status" style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-md)' }}>
                <strong>
                  {importResult.imported ? `Imported ${importResult.imported} gig(s).` : 'No gigs imported.'}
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
              {importing ? importProgress || 'Importing…' : 'Import gigs'}
            </button>
          </form>
        </div>
      </div>

      {/* Fetch History Log Section */}
      <section className="section" aria-labelledby="fetchlog-heading">
        <div className="section-head">
          <h2 className="section-title" id="fetchlog-heading" style={{ marginBottom: 0, borderBottom: 'none' }}>
            Fetch activity
          </h2>
          <button type="button" className="btn" onClick={loadLogs} disabled={loadingLogs}>
            {loadingLogs ? 'Refreshing…' : 'Refresh activity'}
          </button>
        </div>

        <p className="subtle" style={{ marginBottom: 'var(--space-md)' }}>
          See recent fetches, imports and cache hits.
        </p>

        {logError ? (
          <p role="alert">Unable to load activity. Try refreshing the log.</p>
        ) : loadingLogs ? (
          <p role="status">Loading activity…</p>
        ) : fetchLogs.length === 0 ? (
          <div className="card empty-state">
            <p className="subtle">No fetch activity yet.</p>
          </div>
        ) : (
          <div className="compare-scroll" role="region" aria-label="Fetch activity table" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '150px' }}>Timestamp</th>
                  <th style={{ width: '90px' }}>Source</th>
                  <th style={{ width: '90px' }}>Type</th>
                  <th>Target</th>
                  <th style={{ width: '90px' }}>Status</th>
                  <th style={{ width: '100px' }}>Duration</th>
                  <th>Details</th>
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
