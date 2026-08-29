import { db } from '@/db';
import { settings } from '@/db/schema';
import { eq } from 'drizzle-orm';

export interface AppSettings {
  jinaApiKey: string;
  staggerMs: number;
  cacheTtlHours: number;
}

export const SETTING_DEFAULTS: AppSettings = {
  jinaApiKey: '',
  staggerMs: 4000,
  cacheTtlHours: 24,
};

const MASK_PREFIX = '****';

/**
 * Read a single setting, falling back to the built-in default.
 * Database errors are swallowed so a missing table never blocks the UI.
 */
export async function getSetting(key: keyof AppSettings): Promise<string> {
  try {
    const rows = await db.select().from(settings).where(eq(settings.key, key));
    const row = rows[0];
    if (row?.value != null) return row.value;
  } catch {
    /* fall through to default */
  }
  return String(SETTING_DEFAULTS[key]);
}

export async function getSettings(): Promise<AppSettings> {
  const [jinaApiKey, staggerMs, cacheTtlHours] = await Promise.all([
    getSetting('jinaApiKey'),
    getSetting('staggerMs'),
    getSetting('cacheTtlHours'),
  ]);

  return {
    jinaApiKey,
    staggerMs: clampInt(staggerMs, 0, 60_000, SETTING_DEFAULTS.staggerMs),
    cacheTtlHours: clampInt(cacheTtlHours, 0, 24 * 365, SETTING_DEFAULTS.cacheTtlHours),
  };
}

/**
 * Settings as returned to the browser. The Jina key is masked so it is never
 * rendered in plain text; `hasJinaApiKey` tells the UI whether one is set.
 */
export async function getSettingsForClient(): Promise<{
  jinaApiKey: string;
  hasJinaApiKey: boolean;
  staggerMs: number;
  cacheTtlHours: number;
}> {
  const s = await getSettings();
  return {
    jinaApiKey: s.jinaApiKey ? maskKey(s.jinaApiKey) : '',
    hasJinaApiKey: s.jinaApiKey.length > 0,
    staggerMs: s.staggerMs,
    cacheTtlHours: s.cacheTtlHours,
  };
}

function maskKey(key: string): string {
  if (key.length <= 4) return MASK_PREFIX;
  return `${MASK_PREFIX}${key.slice(-4)}`;
}

/**
 * Persist settings. A masked key (sent back unchanged by the settings form) is
 * ignored rather than stored as the literal mask.
 */
export async function updateSettings(
  patch: Partial<Record<keyof AppSettings, string | number>>
): Promise<void> {
  const entries: Array<[string, string]> = [];

  if (typeof patch.jinaApiKey === 'string') {
    const value = patch.jinaApiKey.trim();
    if (value && !value.startsWith(MASK_PREFIX)) {
      entries.push(['jinaApiKey', value]);
    }
  }
  if (patch.staggerMs !== undefined) {
    const n = clampInt(String(patch.staggerMs), 0, 60_000, SETTING_DEFAULTS.staggerMs);
    entries.push(['staggerMs', String(n)]);
  }
  if (patch.cacheTtlHours !== undefined) {
    const n = clampInt(String(patch.cacheTtlHours), 0, 24 * 365, SETTING_DEFAULTS.cacheTtlHours);
    entries.push(['cacheTtlHours', String(n)]);
  }

  for (const [key, value] of entries) {
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }
}

function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
