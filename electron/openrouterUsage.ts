import type { AppSettings } from './config';
import { providerJson, ProviderRequestError } from './providerRequest';
import { RUNTIME } from '../src/lib/runtimeConfig';

export const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';

/** Amounts are OpenRouter credits (1 credit = 1 USD). */
export interface OpenRouterUsage {
  daily: number;
  weekly: number;
  monthly: number;
  total: number;
  /** Key spending limit left, or null when the key has no limit. */
  keyLimitRemaining: number | null;
  /** Account balance, or null when /credits is not allowed for this key. */
  balance: number | null;
}

export type UsageResult =
  | { ok: true; usage: OpenRouterUsage }
  | { ok: false; error: string };

export function isOpenRouterProvider(settings: Pick<AppSettings, 'apiBaseUrl'>): boolean {
  return settings.apiBaseUrl.replace(/\/$/, '') === OPENROUTER_API_BASE;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sanitizeApiKey(raw: string): string {
  // Copy-paste often leaves whitespace / invisible controls that OpenRouter rejects as 401.
  return raw.replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, '');
}

/** null when the provider is not OpenRouter (nothing to show). */
export async function getOpenRouterUsage(settings: AppSettings): Promise<UsageResult | null> {
  if (!isOpenRouterProvider(settings)) return null;
  const apiKey = sanitizeApiKey(settings.apiKey);
  if (!apiKey) return { ok: false, error: 'ยังไม่ได้ตั้งค่า API key ในหน้า Settings' };
  const init = {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    },
  };
  const label = 'OpenRouter usage API';
  // /credits may require a management key; the account balance is optional.
  const [key, credits] = await Promise.allSettled([
    providerJson(`${OPENROUTER_API_BASE}/key`, init, label, RUNTIME.chatTimeoutMs),
    providerJson(`${OPENROUTER_API_BASE}/credits`, init, label, RUNTIME.chatTimeoutMs),
  ]);
  if (key.status === 'rejected') {
    const rawError = key.reason instanceof ProviderRequestError ? key.reason.message : 'โหลด usage ไม่สำเร็จ';
    const error = rawError.includes('(401)')
      ? 'API key ไม่ถูกต้องหรือหมดอายุ — วาง key ใหม่ใน Settings แล้วบันทึก'
      : rawError;
    return { ok: false, error };
  }
  const data = (key.value as { data?: Record<string, unknown> } | null)?.data;
  const total = num(data?.usage);
  if (!data || total === null) return { ok: false, error: `${label} ส่งผลลัพธ์ไม่ถูกต้อง — ลองใหม่อีกครั้ง` };
  const account = credits.status === 'fulfilled'
    ? (credits.value as { data?: Record<string, unknown> } | null)?.data
    : undefined;
  const purchased = num(account?.total_credits);
  const used = num(account?.total_usage);
  return {
    ok: true,
    usage: {
      daily: num(data.usage_daily) ?? 0,
      weekly: num(data.usage_weekly) ?? 0,
      monthly: num(data.usage_monthly) ?? 0,
      total,
      keyLimitRemaining: num(data.limit_remaining),
      balance: purchased !== null && used !== null ? purchased - used : null,
    },
  };
}
