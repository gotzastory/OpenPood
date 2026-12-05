import { useEffect, useState } from "react";
import { RUNTIME } from "./runtimeConfig";

export type MicPermission = "granted" | "denied";

export interface MicDevice {
  deviceId: string;
  label: string;
}

export interface MicDeviceList {
  devices: MicDevice[];
  permission: MicPermission;
}

export interface MicOption {
  value: string;
  label: string;
  missing?: boolean;
}

/** The parts of `navigator.mediaDevices` this module uses (injectable for tests). */
export type MediaDevicesLike = Pick<
  MediaDevices,
  "getUserMedia" | "enumerateDevices" | "addEventListener" | "removeEventListener"
>;

type DeviceInfoLike = Pick<MediaDeviceInfo, "kind" | "deviceId" | "label">;

export const MIC_PERMISSION_HINT = "ไม่ได้รับสิทธิ์ไมโครโฟน จึงแสดงรายการอุปกรณ์ไม่ได้";
export const MISSING_MIC_LABEL = "อุปกรณ์ที่เลือกไว้ (ไม่พบ)";

// Chromium's virtual aliases; "ค่าเริ่มต้นของระบบ" (value "") already covers them.
const VIRTUAL_DEVICE_IDS = new Set(["default", "communications"]);

/**
 * Real audio inputs only: drops the empty-id placeholder Chromium returns
 * without permission, the default/communications aliases, and duplicates.
 */
export function filterAudioInputs(devices: readonly DeviceInfoLike[]): MicDevice[] {
  const seen = new Set<string>();
  const result: MicDevice[] = [];
  for (const device of devices) {
    if (device.kind !== "audioinput") continue;
    const id = device.deviceId;
    if (!id || VIRTUAL_DEVICE_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push({ deviceId: id, label: device.label });
  }
  return result;
}

export function micLabel(device: MicDevice, index: number): string {
  return device.label || `ไมโครโฟน ${index + 1}`;
}

/**
 * Options for the mic select, after the "ค่าเริ่มต้นของระบบ" ("") option.
 * A saved device that is not in the list stays selectable as "(ไม่พบ)" so the
 * stored setting is never changed silently. While the list is still loading
 * (`devices === null`), the saved device is shown without the "(ไม่พบ)" mark.
 */
export function micOptions(devices: readonly MicDevice[] | null, savedId: string): MicOption[] {
  const options: MicOption[] = (devices ?? []).map((device, index) => ({
    value: device.deviceId,
    label: micLabel(device, index),
  }));
  if (savedId && !options.some((option) => option.value === savedId)) {
    options.push(
      devices === null
        ? { value: savedId, label: "อุปกรณ์ที่เลือกไว้" }
        : { value: savedId, label: MISSING_MIC_LABEL, missing: true },
    );
  }
  return options;
}

type ProbeResult = "granted" | "denied" | "timeout";

/**
 * Asks for audio once so Chromium exposes real device ids and labels. The
 * stream is always stopped, also when it arrives after the timeout.
 */
async function probeMicrophone(media: MediaDevicesLike, timeoutMs: number): Promise<ProbeResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const probe = media
    .getUserMedia({ audio: true })
    .then((stream) => {
      stream.getTracks().forEach((track) => track.stop());
      return "granted" as const;
    })
    .catch(() => "denied" as const);
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });
  try {
    return await Promise.race([probe, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function listMicDevices(
  media: MediaDevicesLike | undefined = globalThis.navigator?.mediaDevices,
  options: { probe?: boolean; timeoutMs?: number } = {},
): Promise<MicDeviceList> {
  if (!media) return { devices: [], permission: "denied" };
  const probe = options.probe === false
    ? "granted"
    : await probeMicrophone(media, options.timeoutMs ?? RUNTIME.micStartTimeoutMs);
  let devices: MicDevice[] = [];
  try {
    devices = filterAudioInputs(await media.enumerateDevices());
  } catch {
    devices = [];
  }
  if (probe === "denied") return { devices, permission: "denied" };
  // Without a probe answer, real ids in the list mean access was granted earlier.
  if (probe === "timeout") return { devices, permission: devices.length ? "granted" : "denied" };
  return { devices, permission: "granted" };
}

/**
 * Lists devices now and again on every `devicechange`. Results that arrive
 * after `stop()` are dropped. Returns `stop`, which removes the listener.
 */
export function watchMicDevices(
  media: MediaDevicesLike | undefined,
  onList: (list: MicDeviceList) => void,
  timeoutMs: number = RUNTIME.micStartTimeoutMs,
): () => void {
  let stopped = false;
  let sequence = 0;
  let lastPermission: MicPermission | null = null;
  const refresh = () => {
    const current = ++sequence;
    // Once access is granted, labels stay visible; skip re-opening the mic.
    void listMicDevices(media, { probe: lastPermission !== "granted", timeoutMs }).then((list) => {
      if (stopped || current !== sequence) return;
      lastPermission = list.permission;
      onList(list);
    });
  };
  refresh();
  if (!media) return () => { stopped = true; };
  media.addEventListener("devicechange", refresh);
  return () => {
    stopped = true;
    media.removeEventListener("devicechange", refresh);
  };
}

/** React binding for Settings and Onboarding: `null` while the first list loads. */
export function useMicDevices(enabled = true): MicDeviceList | null {
  const [list, setList] = useState<MicDeviceList | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return watchMicDevices(globalThis.navigator?.mediaDevices, setList);
  }, [enabled]);
  return list;
}
