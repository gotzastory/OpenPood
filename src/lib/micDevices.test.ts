import { afterEach, describe, expect, it, vi } from "vitest";
import {
  filterAudioInputs,
  listMicDevices,
  micOptions,
  MISSING_MIC_LABEL,
  watchMicDevices,
  type MediaDevicesLike,
} from "./micDevices";

type Info = { kind: MediaDeviceKind; deviceId: string; label: string };

const REAL_LIST: Info[] = [
  { kind: "audioinput", deviceId: "default", label: "Default - USB Mic" },
  { kind: "audioinput", deviceId: "communications", label: "Communications - Headset" },
  { kind: "audioinput", deviceId: "usb-1", label: "USB Mic" },
  { kind: "audioinput", deviceId: "headset-2", label: "Headset Mic" },
  { kind: "audioinput", deviceId: "usb-1", label: "USB Mic" },
  { kind: "videoinput", deviceId: "cam-1", label: "Webcam" },
  { kind: "audiooutput", deviceId: "spk-1", label: "Speakers" },
];
const PLACEHOLDER: Info[] = [{ kind: "audioinput", deviceId: "", label: "" }];

function fakeTrack() {
  return { stop: vi.fn() };
}

function fakeMedia(options: {
  getUserMedia?: () => Promise<{ getTracks: () => { stop: () => void }[] }>;
  devices?: () => Info[];
} = {}) {
  const listeners = new Set<() => void>();
  const media = {
    getUserMedia: vi.fn(options.getUserMedia ?? (() => Promise.resolve({ getTracks: () => [fakeTrack()] }))),
    enumerateDevices: vi.fn(() => Promise.resolve(options.devices ? options.devices() : REAL_LIST)),
    addEventListener: vi.fn((type: string, listener: () => void) => { if (type === "devicechange") listeners.add(listener); }),
    removeEventListener: vi.fn((type: string, listener: () => void) => { if (type === "devicechange") listeners.delete(listener); }),
  };
  return {
    media: media as unknown as MediaDevicesLike,
    raw: media,
    listeners,
    fireDeviceChange: () => listeners.forEach((listener) => listener()),
  };
}

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

afterEach(() => {
  vi.useRealTimers();
});

describe("filterAudioInputs / listMicDevices", () => {
  it("T7: keeps only the real mics (no default, communications, duplicates or other kinds)", async () => {
    expect(filterAudioInputs(REAL_LIST)).toEqual([
      { deviceId: "usb-1", label: "USB Mic" },
      { deviceId: "headset-2", label: "Headset Mic" },
    ]);
    const { media } = fakeMedia();
    await expect(listMicDevices(media, { timeoutMs: 1000 })).resolves.toEqual({
      permission: "granted",
      devices: [
        { deviceId: "usb-1", label: "USB Mic" },
        { deviceId: "headset-2", label: "Headset Mic" },
      ],
    });
  });

  it("T8: a rejected probe reports permission denied and no placeholder entries", async () => {
    const { media } = fakeMedia({
      getUserMedia: () => Promise.reject(new DOMException("denied", "NotAllowedError")),
      devices: () => PLACEHOLDER,
    });
    await expect(listMicDevices(media, { timeoutMs: 1000 })).resolves.toEqual({ permission: "denied", devices: [] });
    await expect(listMicDevices(undefined)).resolves.toEqual({ permission: "denied", devices: [] });
  });

  it("T9: stops the probe tracks, also when the stream arrives after the timeout", async () => {
    const onTime = fakeTrack();
    let { media } = fakeMedia({ getUserMedia: () => Promise.resolve({ getTracks: () => [onTime] }) });
    await listMicDevices(media, { timeoutMs: 1000 });
    expect(onTime.stop).toHaveBeenCalledOnce();

    vi.useFakeTimers();
    const late = fakeTrack();
    let resolveStream: (stream: { getTracks: () => { stop: () => void }[] }) => void = () => undefined;
    ({ media } = fakeMedia({
      getUserMedia: () => new Promise((resolve) => { resolveStream = resolve; }),
      devices: () => PLACEHOLDER,
    }));
    const pending = listMicDevices(media, { timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toEqual({ permission: "denied", devices: [] });
    expect(late.stop).not.toHaveBeenCalled();
    resolveStream({ getTracks: () => [late] });
    await flush();
    expect(late.stop).toHaveBeenCalledOnce();
  });
});

describe("watchMicDevices", () => {
  it("T10: re-lists on devicechange and removes the listener on stop", async () => {
    let devices: Info[] = [{ kind: "audioinput", deviceId: "usb-1", label: "USB Mic" }];
    const fake = fakeMedia({ devices: () => devices });
    const onList = vi.fn();
    const stop = watchMicDevices(fake.media, onList, 1000);
    await flush();
    expect(onList).toHaveBeenLastCalledWith({ permission: "granted", devices: [{ deviceId: "usb-1", label: "USB Mic" }] });
    expect(fake.listeners.size).toBe(1);

    devices = [...devices, { kind: "audioinput", deviceId: "bt-3", label: "Bluetooth Mic" }];
    fake.fireDeviceChange();
    await flush();
    expect(onList).toHaveBeenLastCalledWith({
      permission: "granted",
      devices: [
        { deviceId: "usb-1", label: "USB Mic" },
        { deviceId: "bt-3", label: "Bluetooth Mic" },
      ],
    });
    // Access was already granted, so a device change does not reopen the mic.
    expect(fake.raw.getUserMedia).toHaveBeenCalledOnce();

    stop();
    expect(fake.listeners.size).toBe(0);
    expect(fake.raw.removeEventListener).toHaveBeenCalledWith("devicechange", expect.any(Function));
    const calls = onList.mock.calls.length;
    fake.fireDeviceChange();
    await flush();
    expect(onList).toHaveBeenCalledTimes(calls);
  });

  it("drops a result that arrives after stop", async () => {
    const fake = fakeMedia();
    const onList = vi.fn();
    const stop = watchMicDevices(fake.media, onList, 1000);
    stop();
    await flush();
    expect(onList).not.toHaveBeenCalled();
  });
});

describe("micOptions", () => {
  const devices = [
    { deviceId: "usb-1", label: "USB Mic" },
    { deviceId: "headset-2", label: "" },
  ];

  it("labels unnamed devices as ไมโครโฟน N", () => {
    expect(micOptions(devices, "")).toEqual([
      { value: "usb-1", label: "USB Mic" },
      { value: "headset-2", label: "ไมโครโฟน 2" },
    ]);
  });

  it("T11: keeps a missing saved device as (ไม่พบ) without changing its value", () => {
    const saved = "unplugged-9";
    const options = micOptions(devices, saved);
    expect(options.at(-1)).toEqual({ value: saved, label: MISSING_MIC_LABEL, missing: true });
    expect(options.filter((option) => option.value === saved)).toHaveLength(1);
    expect(micOptions(devices, "usb-1").some((option) => option.missing)).toBe(false);
    expect(micOptions(null, saved)).toEqual([{ value: saved, label: "อุปกรณ์ที่เลือกไว้" }]);
  });
});
