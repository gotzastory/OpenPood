import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodePcm16Wav, encodeWav16kMono, isSilentRecording } from './recorder';

function ascii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += String.fromCharCode(view.getUint8(offset + i));
  return out;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isSilentRecording', () => {
  it('skips accidental double-taps regardless of level', () => {
    expect(isSilentRecording(0.5, 100)).toBe(true);
    expect(isSilentRecording(0.5, 399)).toBe(true);
  });

  it('skips clips with no speech', () => {
    expect(isSilentRecording(0, 5000)).toBe(true);
    expect(isSilentRecording(0.005, 5000)).toBe(true);
  });

  it('keeps real speech', () => {
    expect(isSilentRecording(0.05, 400)).toBe(false);
    expect(isSilentRecording(0.3, 60000)).toBe(false);
  });
});

describe('encodePcm16Wav', () => {
  it('writes a valid 44-byte RIFF/WAVE PCM16 mono 16kHz header and clamps samples', () => {
    const samples = new Float32Array([-1.5, -1, 0, 0.5, 1, 1.5]);
    const wav = encodePcm16Wav(samples, 16000);
    expect(wav.byteLength).toBe(44 + samples.length * 2);

    const view = new DataView(wav);
    expect(ascii(view, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + samples.length * 2);
    expect(ascii(view, 8, 4)).toBe('WAVE');
    expect(ascii(view, 12, 4)).toBe('fmt ');
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint32(28, true)).toBe(32000);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(ascii(view, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(samples.length * 2);

    expect(view.getInt16(44, true)).toBe(-32768);
    expect(view.getInt16(46, true)).toBe(-32768);
    expect(view.getInt16(48, true)).toBe(0);
    expect(view.getInt16(50, true)).toBe(Math.trunc(0.5 * 0x7fff));
    expect(view.getInt16(52, true)).toBe(32767);
    expect(view.getInt16(54, true)).toBe(32767);
  });
});

describe('encodeWav16kMono', () => {
  it('decodes, resamples to 16kHz mono WAV, and closes AudioContext', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    const decoded = { duration: 0.25 };
    const decodeAudioData = vi.fn().mockResolvedValue(decoded);
    const renderedSamples = new Float32Array([0, 0.25, -0.25, 0.5]);
    const connect = vi.fn();
    const start = vi.fn();
    const startRendering = vi.fn().mockResolvedValue({ getChannelData: () => renderedSamples });
    const offlineCtor = vi.fn();

    vi.stubGlobal('AudioContext', class {
      decodeAudioData = decodeAudioData;
      close = close;
    });
    vi.stubGlobal('OfflineAudioContext', class {
      destination = { kind: 'dest' };
      constructor(channels: number, length: number, sampleRate: number) {
        offlineCtor(channels, length, sampleRate);
      }
      createBufferSource() {
        return { buffer: null as unknown, connect, start };
      }
      startRendering = startRendering;
    });

    const input = new Uint8Array([1, 2, 3, 4]).buffer;
    const wav = await encodeWav16kMono(input);
    expect(decodeAudioData).toHaveBeenCalledOnce();
    expect(offlineCtor).toHaveBeenCalledWith(1, 4000, 16000);
    expect(connect).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledWith(0);
    expect(close).toHaveBeenCalledOnce();
    expect(wav.byteLength).toBe(44 + renderedSamples.length * 2);
    expect(ascii(new DataView(wav), 0, 4)).toBe('RIFF');
  });

  it('closes AudioContext even when decoding fails', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('AudioContext', class {
      decodeAudioData = vi.fn().mockRejectedValue(new Error('bad codec'));
      close = close;
    });

    await expect(encodeWav16kMono(new ArrayBuffer(8))).rejects.toThrow('bad codec');
    expect(close).toHaveBeenCalledOnce();
  });
});
