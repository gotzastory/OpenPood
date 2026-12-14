import type { UpdateStatus } from './lib/updateTypes';

export interface AppSettings {
  apiKey: string;
  /** Always true on reads: the main process redacts apiKey to '' and reports
   * whether one is saved via this flag. Never sent when saving. */
  hasApiKey: boolean;
  apiBaseUrl: string;
  model: string;
  hotkey: string;
  language: string;
  micDeviceId: string;
  launchAtStartup: boolean;
  playSound: boolean;
  maxDurationSec: number;
  onboardingCompleted: boolean;
  stripFillersEnabled: boolean;
  thaiMaiYamokEnabled: boolean;
  allowQuestionMark: boolean;
  aiPolishEnabled: boolean;
  polishCustomRules: string;
  chatModel: string;
  rawDictateHotkey: string;
  translateHotkey: string;
  translateTargetLang: string;
  /** When false, new transcripts are not written to history. Existing entries stay until cleared. */
  saveHistory: boolean;
}

export type RecordingMode = "dictate" | "dictate-raw" | "translate";

export interface TranscribeResult {
  ok: boolean;
  text?: string;
  error?: string;
  /** false when the foreground window changed mid-request and the text was
   * left on the clipboard instead of pasted. */
  pasted?: boolean;
}

export type WidgetState = "idle" | "starting" | "recording" | "processing" | "skipped";

export interface HistoryEntry {
  id: string;
  text: string;
  model: string;
  timestamp: number;
  durationMs: number;
  wordCount: number;
}

export interface HistoryStats {
  sessions: number;
  totalWords: number;
  totalMinutes: number;
  wpm: number;
  unreadable?: boolean;
}

/** Amounts are OpenRouter credits (1 credit = 1 USD). */
export interface OpenRouterUsage {
  daily: number;
  weekly: number;
  monthly: number;
  total: number;
  keyLimitRemaining: number | null;
  balance: number | null;
}

export type UsageResult =
  | { ok: true; usage: OpenRouterUsage }
  | { ok: false; error: string };

export interface OpenRouterModelItem {
  id: string;
  name: string;
}

export interface OpenRouterCatalog {
  sttModels: OpenRouterModelItem[];
  multimodalAudioModels: OpenRouterModelItem[];
  chatModels: OpenRouterModelItem[];
  sttPromptSupport?: Record<string, boolean>;
  fetchedAt?: number;
  cached?: boolean;
}

export interface CloudTestRequest {
  apiKey?: string;
  apiBaseUrl?: string;
  model?: string;
  chatModel?: string;
  language?: string;
  testStt?: boolean;
  testChat?: boolean;
}

export interface CloudTestResult {
  ok: boolean;
  summary: string;
  sttOk?: boolean;
  sttDetail?: string;
  chatOk?: boolean;
  chatDetail?: string;
}

export interface CorrectionRule {
  from: string;
  to: string;
  spaceBetween?: boolean;
}

export type AppCategory = "email" | "chat" | "code" | "docs" | "general";

export type PolishTone = "default" | "formal" | "casual" | "concise";

export interface AppProfile {
  processName: string;
  displayName: string;
  category: AppCategory;
  polishEnabled: boolean;
  tone: PolishTone;
}

export type WindowEditAction = "undo" | "redo" | "cut" | "copy" | "paste" | "selectAll";

export interface WindowControlsApi {
  minimize(): Promise<void>;
  toggleMaximize(): Promise<void>;
  close(): Promise<void>;
  isMaximized(): Promise<boolean>;
  edit(action: WindowEditAction): Promise<void>;
  onMaximizedChanged(callback: (maximized: boolean) => void): () => void;
}

interface TypelessApi {
  cancelTranscription(requestId?: string): Promise<void>;
  reportRecordingError(): void;
  getUpdateStatus(): Promise<UpdateStatus>;
  checkForUpdates(): Promise<UpdateStatus>;
  downloadUpdate(): Promise<UpdateStatus>;
  installUpdate(): Promise<UpdateStatus>;
  getWhatsNew(): Promise<{ version: string } | null>;
  ackWhatsNew(version: string): Promise<void>;
  onUpdateStatus(callback: (status: UpdateStatus) => void): () => void;
  getSettings(): Promise<AppSettings>;
  setSettings(partial: Partial<AppSettings>): Promise<AppSettings>;
  openMainWindow(route?: string): Promise<void>;
  runTranscription(
    requestId: string,
    buffer: ArrayBuffer,
    mimeType: string,
    durationMs: number,
    mode?: RecordingMode,
  ): Promise<TranscribeResult>;
  onToggleRecording(callback: (mode: RecordingMode) => void): () => void;
  onCancelRecording(callback: () => void): () => void;
  setRecordingState(state: WidgetState): void;
  onNavigate(callback: (route: string) => void): () => void;
  onHistoryUpdated(callback: () => void): () => void;
  /** Fires after a save changes the provider base URL or API key. */
  onProviderChanged(callback: () => void): () => void;
  listHistory(): Promise<HistoryEntry[]>;
  historyStats(): Promise<HistoryStats>;
  /** null when the provider is not OpenRouter. */
  getUsage(): Promise<UsageResult | null>;
  fetchOpenRouterModels(): Promise<OpenRouterCatalog>;
  testCloudConnection(request: CloudTestRequest): Promise<CloudTestResult>;
  clearHistory(): Promise<HistoryEntry[]>;
  deleteHistoryEntry(id: string): Promise<HistoryEntry[]>;
  listDictionary(): Promise<string[]>;
  setDictionary(words: string[]): Promise<string[]>;
  listCorrections(): Promise<CorrectionRule[]>;
  setCorrections(rules: CorrectionRule[]): Promise<CorrectionRule[]>;
  listAppProfiles(): Promise<AppProfile[]>;
  setAppProfiles(profiles: AppProfile[]): Promise<AppProfile[]>;
  upsertAppProfile(profile: AppProfile): Promise<AppProfile[]>;
  deleteAppProfile(processName: string): Promise<AppProfile[]>;
  windowControls: WindowControlsApi;
}

declare global {
  interface Window {
    typeless: TypelessApi;
  }
}
