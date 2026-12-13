import { useEffect, useState } from 'react';
import type { UpdatePhase, UpdateStatus } from '../lib/updateTypes';
import { BTN } from '../lib/uiClasses';
import { Icon } from './Icon';
import { icons } from '../lib/icons';

const LABELS: Record<UpdatePhase, string> = {
  disabled: 'อัปเดตได้จากแอปที่ติดตั้งบน Windows เท่านั้น',
  idle: 'ยังไม่ได้เช็กในรอบนี้',
  checking: 'กำลังเช็กเวอร์ชันใหม่…',
  current: 'คุณใช้เวอร์ชันล่าสุดแล้ว',
  available: 'มีเวอร์ชันใหม่พร้อมดาวน์โหลด',
  downloading: 'กำลังดาวน์โหลด… ใช้แอปต่อได้',
  downloaded: 'ดาวน์โหลดแล้ว พร้อมติดตั้งเมื่อคุณสะดวก',
  installing: 'กำลังเปิดตัวติดตั้ง แอปจะปิดและเปิดใหม่…',
  error: 'เช็กหรือดาวน์โหลดไม่สำเร็จ ลองใหม่อีกครั้ง',
};

/** Card subtitle (Figma Settings · "อัปเดต OpenPood"). */
export function updateSubtitle(phase: UpdatePhase | undefined): string {
  if (phase === 'disabled') return 'เวอร์ชันนี้ยังไม่เช็กอัปเดตเอง ติดตั้งเวอร์ชันใหม่ด้วยตัวติดตั้งล่าสุด';
  return 'เช็กเวอร์ชันใหม่อัตโนมัติเมื่อเปิดแอป และทุก 6 ชั่วโมง';
}

/** "1.0.3" → "v1.0.3" for the version pill. */
export function versionLabel(version: string): string {
  return /^v/i.test(version) ? version : `v${version}`;
}

export function UpdatePanel() {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [pending, setPending] = useState(false);
  const [bridgeError, setBridgeError] = useState('');

  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    const unsubscribe = window.typeless.onUpdateStatus((next) => {
      receivedEvent = true;
      if (active) setStatus(next);
    });
    void window.typeless.getUpdateStatus().then((next) => {
      if (active && !receivedEvent) setStatus(next);
    }).catch(() => { if (active) setBridgeError('โหลดข้อมูลอัปเดตไม่สำเร็จ เปิดหน้านี้ใหม่เพื่อลองอีกครั้ง'); });
    return () => { active = false; unsubscribe(); };
  }, []);

  const run = async (action: () => Promise<UpdateStatus>) => {
    setPending(true);
    setBridgeError('');
    try { setStatus(await action()); }
    catch { setBridgeError('ดำเนินการไม่สำเร็จ ลองใหม่อีกครั้ง'); }
    finally { setPending(false); }
  };
  const working = pending || status?.phase === 'checking' || status?.phase === 'downloading' || status?.phase === 'installing';
  const live = status && status.phase !== 'disabled';

  return (
    <section className="card card-border update-card rounded-2xl bg-base-100" aria-labelledby="updates-title">
      <div className="card-body gap-4 p-5">
        <div>
          <h2 id="updates-title" className="text-base font-semibold">อัปเดต OpenPood</h2>
          <p className="mt-0.5 text-xs text-secondary">{updateSubtitle(status?.phase)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {status && (
            <span className="badge badge-soft badge-sm font-mono" title="เวอร์ชันปัจจุบัน">
              {versionLabel(status.currentVersion)}
              {status.version ? ` → ${versionLabel(status.version)}` : ''}
            </span>
          )}
          <p role="status" aria-live="polite" className="flex min-w-0 flex-1 items-center gap-2 text-sm text-secondary">
            {live && (
              <span
                className={`status ${status.phase === 'error' ? 'status-error' : status.phase === 'available' || status.phase === 'downloaded' ? 'status-success' : status.phase === 'checking' || status.phase === 'downloading' || status.phase === 'installing' ? 'status-info' : 'status-neutral'}`}
                aria-hidden="true"
              />
            )}
            {(status?.phase === 'checking' || status?.phase === 'downloading' || status?.phase === 'installing') && (
              <span className="loading loading-spinner loading-xs" aria-hidden="true" />
            )}
            <span>{status ? LABELS[status.phase] : 'กำลังโหลด…'}</span>
          </p>
          {live && (
            <div className="flex flex-wrap gap-2">
              {status.phase !== 'downloaded' && status.phase !== 'installing' && (
                <button
                  type="button"
                  className={`${BTN} quiet-outline-btn`}
                  disabled={working}
                  onClick={() => void run(() => window.typeless.checkForUpdates())}
                >
                  <Icon svg={icons.refresh} />
                  <span>เช็กอัปเดต</span>
                </button>
              )}
              {(status.phase === 'available' || (status.phase === 'error' && status.version)) && (
                <button
                  type="button"
                  className={BTN}
                  disabled={working}
                  onClick={() => void run(() => window.typeless.downloadUpdate())}
                >
                  {status.phase === 'error' ? 'ดาวน์โหลดอีกครั้ง' : 'ดาวน์โหลดอัปเดต'}
                </button>
              )}
              {status.phase === 'downloaded' && (
                <button
                  type="button"
                  className={BTN}
                  disabled={working || status.busy}
                  onClick={() => void run(() => window.typeless.installUpdate())}
                >
                  Restart &amp; Update
                </button>
              )}
            </div>
          )}
        </div>
        {status?.phase === 'downloading' && (
          <div>
            <progress className="progress progress-primary w-full" max={100} value={status.percent ?? 0} aria-label="ความคืบหน้าดาวน์โหลด" />
            <p className="mt-1 text-xs text-secondary">{Math.round(status.percent ?? 0)}%</p>
          </div>
        )}
        {status?.releaseNotes && (
          <details className="text-sm">
            <summary className="cursor-pointer">มีอะไรใหม่</summary>
            <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-secondary">{status.releaseNotes}</pre>
          </details>
        )}
        {(bridgeError || status?.error) && (
          <div role="alert" className="alert alert-error alert-soft text-sm">{bridgeError || status?.error}</div>
        )}
        {status?.busy && status.phase === 'downloaded' && (
          <p className="text-sm text-secondary">รอให้การอัดเสียง ถอดเสียง และวางข้อความเสร็จก่อนติดตั้ง</p>
        )}
      </div>
    </section>
  );
}
