import { RUNTIME } from '../src/lib/runtimeConfig';

export class ProviderRequestError extends Error {}

const MAX_ERROR_BODY_BYTES = 64 * 1024;
const MAX_ERROR_DETAIL_CHARS = 220;

function httpHint(status: number): string {
  if (status === 401 || status === 403) return 'ตรวจสอบ API key และสิทธิ์ใช้งาน';
  if (status === 429) return 'ตรวจสอบโควตาหรือรอสักครู่แล้วลองใหม่';
  if (status >= 500) return 'ผู้ให้บริการขัดข้อง ลองใหม่อีกครั้ง';
  return 'ตรวจสอบโมเดลและการตั้งค่าแล้วลองใหม่';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function sanitizeErrorDetail(raw: string): string | null {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (!collapsed) return null;
  const lowered = collapsed.toLowerCase();
  if (lowered.startsWith('<!doctype') || lowered.startsWith('<html')) return null;

  let out = '';
  let count = 0;
  for (const ch of collapsed) {
    if (count >= MAX_ERROR_DETAIL_CHARS) {
      out += '…';
      break;
    }
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code !== 0x7f && (code < 0x80 || code > 0x9f)) {
      out += ch;
      count++;
    }
  }
  const cleaned = out.trim();
  return cleaned || null;
}

function parseNestedRawError(rawStr: string): string | null {
  try {
    const inner = asRecord(JSON.parse(rawStr));
    if (inner) {
      const innerErr = inner.error;
      const candidate =
        (asRecord(innerErr)?.message ?? (typeof innerErr === 'string' ? innerErr : undefined))
        ?? inner.message
        ?? inner.detail;
      if (typeof candidate === 'string') return sanitizeErrorDetail(candidate);
    }
  } catch {
    // Non-JSON upstream raw string — sanitize directly below.
  }
  return sanitizeErrorDetail(rawStr);
}

/**
 * Extracts a safe, bounded error detail from a JSON provider error response.
 * Returns null for HTML, empty, or non-JSON bodies so callers fall back to httpHint(status).
 */
export function extractProviderErrorDetail(body: Uint8Array): string | null {
  if (body.byteLength === 0) return null;
  const slice = body.byteLength > MAX_ERROR_BODY_BYTES ? body.subarray(0, MAX_ERROR_BODY_BYTES) : body;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(slice).toString('utf8'));
  } catch {
    return null;
  }
  const json = asRecord(parsed);
  if (!json) return null;

  if (json.error !== undefined) {
    const errObj = asRecord(json.error);
    if (errObj) {
      const msg = typeof errObj.message === 'string' ? sanitizeErrorDetail(errObj.message) : null;
      const rawField = asRecord(errObj.metadata)?.raw;
      const raw = typeof rawField === 'string' ? parseNestedRawError(rawField) : null;
      if (msg && raw && msg.toLowerCase() !== raw.toLowerCase() && !msg.includes(raw)) {
        return sanitizeErrorDetail(`${msg} (${raw})`);
      }
      if (msg) return msg;
      if (raw) return raw;
    } else if (typeof json.error === 'string') {
      const msg = sanitizeErrorDetail(json.error);
      if (msg) return msg;
    }
  }

  if (json.detail !== undefined) {
    const detailStr = typeof json.detail === 'string'
      ? json.detail
      : typeof asRecord(json.detail)?.message === 'string'
        ? (asRecord(json.detail)!.message as string)
        : null;
    if (detailStr) {
      const msg = sanitizeErrorDetail(detailStr);
      if (msg) return msg;
    }
  }

  if (typeof json.message === 'string') {
    const msg = sanitizeErrorDetail(json.message);
    if (msg) return msg;
  }

  return null;
}

async function readBoundedErrorBody(
  body: ReadableStream<Uint8Array> | null,
  signal: AbortSignal,
): Promise<Uint8Array> {
  if (!body) return new Uint8Array(0);
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  const abortBody = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener('abort', abortBody, { once: true });
  try {
    while (length < MAX_ERROR_BODY_BYTES) {
      if (signal.aborted) break;
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = MAX_ERROR_BODY_BYTES - length;
      const part = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      chunks.push(part);
      length += part.byteLength;
      if (length >= MAX_ERROR_BODY_BYTES) {
        void reader.cancel().catch(() => undefined);
        break;
      }
    }
  } catch {
    return new Uint8Array(0);
  } finally {
    signal.removeEventListener('abort', abortBody);
    reader.releaseLock();
  }
  return Buffer.concat(chunks, length);
}

// The deadline covers headers AND the response body. Never expose server bodies,
// transport errors, URLs, credentials or user text through errors/logs.
export async function providerJson(
  url: string,
  init: RequestInit,
  label: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<unknown> {
  return providerJsonWithLimit(url, init, label, timeoutMs, signal, RUNTIME.maxResponseBytes);
}

export async function providerJsonWithLimit(
  url: string,
  init: RequestInit,
  label: string,
  timeoutMs: number,
  signal?: AbortSignal,
  maxBytes: number = RUNTIME.maxResponseBytes,
): Promise<unknown> {
  const deadline = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
  try {
    combined.throwIfAborted();
    const response = await fetch(url, { ...init, signal: combined, redirect: 'error' });
    if (!response.ok) {
      const errorBody = await readBoundedErrorBody(response.body, combined);
      const detail = extractProviderErrorDetail(errorBody);
      throw new ProviderRequestError(
        `${label} error (${response.status}): ${detail ?? httpHint(response.status)}`,
      );
    }
    if (!response.body) throw new ProviderRequestError(`${label} ส่งผลลัพธ์ไม่ถูกต้อง — ลองใหม่อีกครั้ง`);
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    const abortBody = () => { void reader.cancel().catch(() => undefined); };
    combined.addEventListener('abort', abortBody, { once: true });
    try {
      while (true) {
        combined.throwIfAborted();
        const { done, value } = await reader.read();
        combined.throwIfAborted();
        if (done) break;
        length += value.byteLength;
        if (length > maxBytes) {
          void reader.cancel().catch(() => undefined);
          throw new ProviderRequestError(`${label} ส่งผลลัพธ์ใหญ่เกินขีดจำกัด`);
        }
        chunks.push(value);
      }
    } finally {
      combined.removeEventListener('abort', abortBody);
      reader.releaseLock();
    }
    try {
      return JSON.parse(Buffer.concat(chunks, length).toString('utf8')) as unknown;
    } catch {
      throw new ProviderRequestError(`${label} ส่งผลลัพธ์ไม่ถูกต้อง — ลองใหม่อีกครั้ง`);
    }
  } catch (error) {
    if (signal?.aborted) throw new ProviderRequestError('ยกเลิกการทำงานแล้ว');
    if (deadline.aborted) throw new ProviderRequestError(`${label} หมดเวลา — ลองใหม่อีกครั้ง`);
    if (error instanceof ProviderRequestError) throw error;
    throw new ProviderRequestError(`เชื่อมต่อ ${label} ไม่สำเร็จ — ตรวจสอบเครือข่ายแล้วลองใหม่`);
  }
}

export function responseText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length > RUNTIME.maxTextChars) {
    throw new ProviderRequestError(`${label} ส่งผลลัพธ์ไม่ถูกต้องหรือยาวเกินขีดจำกัด`);
  }
  return value.trim();
}
