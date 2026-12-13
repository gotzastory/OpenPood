import { useEffect, useMemo, useState } from "react";
import { UpdatePanel } from "../components/UpdatePanel";
import { HotkeyBadges, HotkeyModal } from "../components/HotkeyModal";
import { ModelCombobox } from "../components/ModelCombobox";
import { MIC_PERMISSION_HINT, micOptions, useMicDevices } from "../lib/micDevices";
import type { AppSettings, CloudTestResult, OpenRouterCatalog } from "../types";
import { ELEVENLABS_STT_ONLY_MESSAGE, isElevenLabsProvider } from "../lib/elevenlabs";
import {
  GEMINI_MODELS,
  ELEVENLABS_MODELS,
  OPENAI_MODELS,
  OPENROUTER_CHAT_MODELS,
  OPENROUTER_MODELS,
  OPENROUTER_MULTIMODAL_AUDIO_MODELS,
  PROVIDER_DEFAULTS,
  isOpenRouterMultimodalAudioModel,
  mergeModelOptions,
  type TranscriptionModel,
} from "../lib/transcriptionModels";
import { StatusToast } from "../components/StatusToast";
import { Icon } from "../components/Icon";
import { icons } from "../lib/icons";
import {
  BTN_PRIMARY,
  FIELD_INPUT,
  FIELD_LABEL,
  FIELD_SELECT,
} from "../lib/uiClasses";

export type ProviderKey = "openai" | "openrouter" | "gemini" | "elevenlabs" | "custom";

/** API Base URL is auto-filled for built-in providers and only shown when Custom is selected. */
export function shouldShowApiBaseUrl(provider: ProviderKey): boolean {
  return provider === "custom";
}

export type SettingsForm = Pick<
  AppSettings,
  | "apiBaseUrl"
  | "model"
  | "language"
  | "translateTargetLang"
  | "stripFillersEnabled"
  | "thaiMaiYamokEnabled"
  | "allowQuestionMark"
  | "aiPolishEnabled"
  | "polishCustomRules"
  | "chatModel"
  | "micDeviceId"
  | "maxDurationSec"
  | "playSound"
  | "launchAtStartup"
  | "saveHistory"
> & { apiKey: string; hasApiKey: boolean };

const PROVIDER_PRESETS: Record<
  Exclude<ProviderKey, "custom">,
  { baseUrl: string; models: TranscriptionModel[]; chatModel: string }
> = {
  openai: {
    ...PROVIDER_DEFAULTS.openai,
    models: OPENAI_MODELS,
  },
  openrouter: {
    ...PROVIDER_DEFAULTS.openrouter,
    models: OPENROUTER_MODELS,
  },
  gemini: {
    ...PROVIDER_DEFAULTS.gemini,
    models: GEMINI_MODELS,
  },
  elevenlabs: {
    ...PROVIDER_DEFAULTS.elevenlabs,
    models: ELEVENLABS_MODELS,
  },
};

const TRANSLATE_LANGUAGES: Record<string, string> = {
  en: "อังกฤษ",
  th: "ไทย",
  ja: "ญี่ปุ่น",
  zh: "จีน",
  ko: "เกาหลี",
  fr: "ฝรั่งเศส",
  de: "เยอรมัน",
  es: "สเปน",
  vi: "เวียดนาม",
};

type ShortcutKey = "hotkey" | "rawDictateHotkey" | "translateHotkey";

const SHORTCUTS: { key: ShortcutKey; name: string; hint?: string; optional?: boolean }[] = [
  { key: "hotkey", name: "Dictate" },
  {
    key: "rawDictateHotkey",
    name: "Dictate (ไม่เกลา AI)",
    hint: "ไม่บังคับ · ข้าม AI Polish เฉพาะรอบนี้",
    optional: true,
  },
  { key: "translateHotkey", name: "Translate" },
];

function detectProvider(baseUrl: string): ProviderKey {
  if (isElevenLabsProvider({ apiBaseUrl: baseUrl })) return "elevenlabs";
  if (baseUrl === PROVIDER_PRESETS.openai.baseUrl) return "openai";
  if (baseUrl === PROVIDER_PRESETS.openrouter.baseUrl) return "openrouter";
  if (baseUrl === PROVIDER_PRESETS.gemini.baseUrl) return "gemini";
  return "custom";
}

function initialForm(settings: AppSettings): SettingsForm {
  return {
    apiKey: "",
    hasApiKey: settings.hasApiKey,
    apiBaseUrl: settings.apiBaseUrl,
    model: settings.model,
    language: settings.language,
    translateTargetLang: settings.translateTargetLang,
    stripFillersEnabled: settings.stripFillersEnabled,
    thaiMaiYamokEnabled: settings.thaiMaiYamokEnabled,
    allowQuestionMark: settings.allowQuestionMark,
    aiPolishEnabled: settings.aiPolishEnabled,
    polishCustomRules: settings.polishCustomRules,
    chatModel: settings.chatModel,
    micDeviceId: settings.micDeviceId,
    maxDurationSec: settings.maxDurationSec,
    playSound: settings.playSound,
    launchAtStartup: settings.launchAtStartup,
    saveHistory: settings.saveHistory,
  };
}

export function SettingsPage() {
  const [form, setForm] = useState<SettingsForm | null>(null);
  // Last saved values, to show the "unsaved changes" note in the save bar.
  const [savedForm, setSavedForm] = useState<SettingsForm | null>(null);
  const [provider, setProvider] = useState<ProviderKey>("custom");
  const micList = useMicDevices();
  const [loadingError, setLoadingError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  // Hotkeys save on their own from the modal (like Home), outside the form's save bar.
  const [hotkeys, setHotkeys] = useState<Pick<AppSettings, ShortcutKey> | null>(null);
  const [editingShortcut, setEditingShortcut] = useState<(typeof SHORTCUTS)[number] | null>(null);
  const [message, setMessage] = useState<{
    text: string;
    kind: "idle" | "success" | "error";
  }>({ text: "", kind: "idle" });
  const [openRouterCatalog, setOpenRouterCatalog] = useState<OpenRouterCatalog | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogNote, setCatalogNote] = useState("");
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<CloudTestResult | null>(null);

  useEffect(() => {
    let active = true;
    void window.typeless.getSettings()
      .then((settings) => {
        if (!active) return;
        const initial = initialForm(settings);
        setForm(initial);
        setSavedForm(initial);
        setHotkeys({
          hotkey: settings.hotkey,
          rawDictateHotkey: settings.rawDictateHotkey,
          translateHotkey: settings.translateHotkey,
        });
        setProvider(detectProvider(settings.apiBaseUrl));
      })
      .catch((error: unknown) => {
        console.error(error);
        if (active) setLoadingError(true);
      });
    document.getElementById("content")?.focus({ preventScroll: true });
    return () => {
      active = false;
    };
  }, []);

  const refreshOpenRouterModels = async (silent = false) => {
    if (typeof window.typeless?.fetchOpenRouterModels !== "function") return;
    setCatalogLoading(true);
    if (!silent) setCatalogNote("");
    try {
      const catalog = await window.typeless.fetchOpenRouterModels();
      setOpenRouterCatalog(catalog);
      const prefix = catalog.cached
        ? "ออฟไลน์ — ใช้รายการที่แคชไว้"
        : "อัปเดตจาก OpenRouter แล้ว";
      setCatalogNote(
        `${prefix} (STT ${catalog.sttModels.length} · Multimodal ${catalog.multimodalAudioModels.length} · Chat ${catalog.chatModels.length})`,
      );
    } catch {
      if (!silent) {
        setCatalogNote("ดึงรายการสดไม่สำเร็จ — ใช้รายการในแอปแทน");
      }
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    if (provider === "openrouter" && openRouterCatalog === null && !catalogLoading) {
      void refreshOpenRouterModels(true);
    }
  }, [provider]);

  const openRouterSttOptions = useMemo(
    () => mergeModelOptions(OPENROUTER_MODELS, openRouterCatalog?.sttModels),
    [openRouterCatalog],
  );
  const openRouterMultimodalOptions = useMemo(
    () => mergeModelOptions(OPENROUTER_MULTIMODAL_AUDIO_MODELS, openRouterCatalog?.multimodalAudioModels),
    [openRouterCatalog],
  );
  const openRouterChatOptions = useMemo(
    () => mergeModelOptions(OPENROUTER_CHAT_MODELS, openRouterCatalog?.chatModels),
    [openRouterCatalog],
  );

  const testConnection = async () => {
    if (!form) return;
    setTestingConnection(true);
    setTestResult(null);
    const elevenOnly = isElevenLabsProvider(form);
    try {
      const res = await window.typeless.testCloudConnection({
        apiKey: form.apiKey.trim() || undefined,
        apiBaseUrl: form.apiBaseUrl.trim(),
        model: form.model.trim(),
        chatModel: form.chatModel.trim(),
        language: form.language,
        testStt: true,
        testChat: !elevenOnly && form.aiPolishEnabled,
      });
      setTestResult(res);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      setTestResult({
        ok: false,
        summary: msg || "ทดสอบการเชื่อมต่อไม่สำเร็จ",
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const update = <K extends keyof SettingsForm>(
    key: K,
    value: SettingsForm[K],
  ) => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const changeProvider = (nextProvider: ProviderKey) => {
    setProvider(nextProvider);
    setTestResult(null);
    if (nextProvider === "custom") {
      update("apiBaseUrl", form?.apiBaseUrl ?? "");
      update("model", "");
      return;
    }
    const preset = PROVIDER_PRESETS[nextProvider];
    setForm((current) =>
      current
        ? {
            ...current,
            apiBaseUrl: preset.baseUrl,
            model: preset.models[0].id,
            chatModel: preset.chatModel,
            aiPolishEnabled: nextProvider === "elevenlabs" ? false : current.aiPolishEnabled,
          }
        : current,
    );
  };

  // Only the hotkey is sent, so unsaved form edits are neither saved nor reset.
  const saveShortcut = async (key: ShortcutKey, hotkey: string) => {
    const next = await window.typeless.setSettings({ [key]: hotkey });
    setHotkeys({
      hotkey: next.hotkey,
      rawDictateHotkey: next.rawDictateHotkey,
      translateHotkey: next.translateHotkey,
    });
    setMessage({ text: "บันทึกคีย์ลัดแล้ว", kind: "success" });
    window.setTimeout(() => setMessage({ text: "", kind: "idle" }), 4000);
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    setMessage({ text: "กำลังบันทึก…", kind: "idle" });
    try {
      const next = await window.typeless.setSettings({
        ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
        apiBaseUrl: form.apiBaseUrl.trim(),
        model: form.model.trim(),
        language: form.language,
        translateTargetLang: form.translateTargetLang,
        stripFillersEnabled: form.stripFillersEnabled,
        thaiMaiYamokEnabled: form.thaiMaiYamokEnabled,
        allowQuestionMark: form.allowQuestionMark,
        aiPolishEnabled: isElevenLabsProvider(form) ? false : form.aiPolishEnabled,
        polishCustomRules: form.polishCustomRules,
        chatModel: form.chatModel.trim(),
        micDeviceId: form.micDeviceId,
        maxDurationSec: Number(form.maxDurationSec) || 120,
        playSound: form.playSound,
        launchAtStartup: form.launchAtStartup,
        saveHistory: form.saveHistory,
      });
      const nextForm = initialForm(next);
      setForm(nextForm);
      setSavedForm(nextForm);
      setShowApiKey(false);
      setProvider(detectProvider(next.apiBaseUrl));
      setMessage({ text: "บันทึกแล้ว", kind: "success" });
    } catch (error: unknown) {
      console.error(error);
      setMessage({ text: saveErrorMessage(error), kind: "error" });
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage({ text: "", kind: "idle" }), 4000);
    }
  };

  if (loadingError) {
    return (
      <div
        role="alert"
        className="alert alert-error alert-soft mx-auto max-w-xl text-sm"
      >
        เปิดหน้า Settings ไม่สำเร็จ กรุณาลองใหม่
      </div>
    );
  }

  if (!form) {
    return (
      <div className="mx-auto max-w-[920px] text-sm text-base-content/65">
        กำลังโหลด Settings…
      </div>
    );
  }

  const isOpenRouter = provider === "openrouter";
  const models = provider === "custom" ? [] : PROVIDER_PRESETS[provider].models;
  const openRouterModelIsMultimodal =
    isOpenRouter && isOpenRouterMultimodalAudioModel(form.model, openRouterCatalog);
  const sttOnly = isElevenLabsProvider(form);
  const dirty = isSettingsDirty(form, savedForm);

  return (
    <div className="settings-page mx-auto w-full">
      <header className="mb-5">
        <h1 className="text-3xl font-semibold tracking-tight">การตั้งค่า</h1>
        <p className="mt-1 text-sm text-secondary">
          ค่าทั้งหมดเก็บเป็น JSON ในเครื่อง · API Key เข้ารหัสด้วย Windows DPAPI
        </p>
      </header>

      <div className="settings-columns">
        {/* Left: provider + shortcuts; right: output + devices + update. */}
        <div className="settings-columns-main">
          <fieldset
            className="fieldset rounded-2xl border border-base-300 bg-base-100 p-5"
            aria-labelledby="provider-title"
            aria-describedby="provider-subtitle"
          >
            <legend id="provider-title" className="fieldset-legend text-base font-semibold">
              ผู้ให้บริการและโมเดล
            </legend>
            <p id="provider-subtitle" className="settings-card-subtitle">
              เลือก provider แล้วแอปจะเติม Base URL และ model ให้อัตโนมัติ
            </p>
            <label className={FIELD_LABEL} htmlFor="settings-provider">ผู้ให้บริการ</label>
            <select
              id="settings-provider"
              className={FIELD_SELECT}
              value={provider}
              onChange={(event) => changeProvider(event.target.value as ProviderKey)}
            >
              <option value="openai">OpenAI (api.openai.com)</option>
              <option value="openrouter">OpenRouter (openrouter.ai)</option>
              <option value="gemini">Gemini (Google AI Studio)</option>
              <option value="elevenlabs">ElevenLabs (Speech to Text)</option>
              <option value="custom">กำหนดเอง</option>
            </select>
            <label className={FIELD_LABEL} htmlFor="settings-api-key">API Key</label>
            {/* The saved key never comes back from the backend, so the show/hide
                button appears only while the field holds a newly typed key. */}
            <div className={`${FIELD_INPUT} settings-secret-field pr-1`}>
              <input
                id="settings-api-key"
                className="grow"
                type={showApiKey ? "text" : "password"}
                value={form.apiKey}
                autoComplete="off"
                spellCheck={false}
                aria-describedby="settings-api-key-hint"
                onChange={(event) => {
                  update("apiKey", event.target.value);
                  if (!event.target.value) setShowApiKey(false);
                }}
                placeholder={
                  form.hasApiKey
                    ? "•••• บันทึกไว้แล้ว — พิมพ์ใหม่เพื่อเปลี่ยน"
                    : provider === "gemini"
                      ? "AIza..."
                      : sttOnly ? "ElevenLabs API key"
                      : "sk-..."
                }
              />
              {form.apiKey && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs btn-square"
                  aria-label={showApiKey ? "ซ่อน API Key" : "แสดง API Key"}
                  aria-pressed={showApiKey}
                  aria-controls="settings-api-key"
                  onClick={() => setShowApiKey((current) => !current)}
                >
                  <Icon svg={showApiKey ? icons.eyeOff : icons.eye} />
                </button>
              )}
            </div>
            <p id="settings-api-key-hint" className="text-xs text-secondary">
              คีย์ที่บันทึกไว้จะไม่ถูกส่งกลับมาแสดงในฟอร์ม
            </p>
            {shouldShowApiBaseUrl(provider) && (
              <>
                <label className={FIELD_LABEL} htmlFor="settings-base-url">API Base URL</label>
                <input
                  id="settings-base-url"
                  className={FIELD_INPUT}
                  type="text"
                  value={form.apiBaseUrl}
                  placeholder="https://api.example.com/v1"
                  onChange={(event) => update("apiBaseUrl", event.target.value)}
                />
              </>
            )}
            <div className="mt-1 flex items-center justify-between gap-2">
              <label className={FIELD_LABEL} htmlFor="settings-model">Model</label>
              {isOpenRouter && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs gap-1 text-xs"
                  disabled={catalogLoading}
                  onClick={() => void refreshOpenRouterModels(false)}
                >
                  {catalogLoading ? (
                    <span className="loading loading-spinner loading-xs" aria-hidden="true" />
                  ) : (
                    <Icon svg={icons.refresh} />
                  )}
                  <span>{catalogLoading ? "กำลังโหลด…" : "รีเฟรชรายการโมเดล"}</span>
                </button>
              )}
            </div>
            {provider === "custom" ? (
              <input
                id="settings-model"
                className={FIELD_INPUT}
                type="text"
                value={form.model}
                onChange={(event) => {
                  update("model", event.target.value);
                  setTestResult(null);
                }}
                placeholder="whisper-1"
              />
            ) : isOpenRouter ? (
              <>
                <ModelCombobox
                  id="settings-model"
                  value={form.model}
                  groups={[
                    {
                      label: "Dedicated STT (/audio/transcriptions · แนะนำ)",
                      options: openRouterSttOptions,
                    },
                    {
                      label: "Multimodal Chat (/chat/completions + input_audio)",
                      options: openRouterMultimodalOptions,
                    },
                  ]}
                  placeholder="พิมพ์ค้นหาหรือเลือกโมเดล เช่น microsoft/mai-transcribe-2.5"
                  onChange={(nextValue) => {
                    update("model", nextValue);
                    setTestResult(null);
                  }}
                />
                <p className="text-xs text-secondary">
                  {openRouterModelIsMultimodal
                    ? "เส้นทาง: Multimodal Chat (/chat/completions + input_audio)"
                    : "เส้นทาง: Dedicated STT (/audio/transcriptions · ส่งเสียง WAV 16kHz)"}
                  {catalogNote ? ` · ${catalogNote}` : ""}
                </p>
              </>
            ) : (
              <select
                id="settings-model"
                className={FIELD_SELECT}
                value={form.model}
                onChange={(event) => {
                  update("model", event.target.value);
                  setTestResult(null);
                }}
              >
                {models.map((model) => (
                  <option key={model.id} value={model.id}>{model.name}</option>
                ))}
              </select>
            )}
            <label className={FIELD_LABEL} htmlFor="settings-language">ภาษา</label>
            <select
              id="settings-language"
              className={FIELD_SELECT}
              value={form.language}
              onChange={(event) => update("language", event.target.value)}
            >
              <option value="">ไทย + อังกฤษ (แนะนำ)</option>
              <option value="th">ไทยเท่านั้น</option>
              <option value="en">อังกฤษเท่านั้น</option>
            </select>
            <p className="label px-0 text-xs font-normal text-secondary">
              โหมดแนะนำช่วยรองรับคำพูดหลายภาษา หากพูดภาษาเดียวเป็นหลัก ให้เลือกภาษานั้นเพื่อช่วยความแม่นยำ
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                id="settings-test-connection"
                type="button"
                className="btn btn-outline btn-sm gap-2"
                disabled={testingConnection}
                onClick={() => void testConnection()}
              >
                {testingConnection ? (
                  <span className="loading loading-spinner loading-xs" aria-hidden="true" />
                ) : (
                  <Icon svg={icons.zap} />
                )}
                <span>{testingConnection ? "กำลังทดสอบ…" : "ทดสอบการเชื่อมต่อ / โมเดล"}</span>
              </button>
              <span className="text-xs text-secondary">
                ทดสอบ API Key และโมเดลที่เลือกอยู่จริง (ส่งเสียงเงียบ 0.5 วินาที)
              </span>
            </div>
            {testResult && (
              <div
                role={testResult.ok ? "status" : "alert"}
                className={`alert alert-soft mt-2 px-3 py-2 text-xs ${
                  testResult.ok ? "alert-success" : "alert-error"
                }`}
              >
                <span>{testResult.summary}</span>
              </div>
            )}
            {sttOnly && (
              <div role="status" className="alert alert-info alert-soft mt-2 text-sm">
                {ELEVENLABS_STT_ONLY_MESSAGE} · Dictionary ใช้กฎแก้คำในเครื่อง; ยังไม่ส่งคำศัพท์เป็น keyterms
              </div>
            )}
          </fieldset>

          <section
            className="fieldset rounded-2xl border border-base-300 bg-base-100 p-5"
            aria-labelledby="shortcuts-title"
            aria-describedby="shortcuts-subtitle"
          >
            <h2 id="shortcuts-title" className="fieldset-legend text-base font-semibold">ปุ่มลัด</h2>
            <p id="shortcuts-subtitle" className="settings-card-subtitle">
              กดคีย์จริงเพื่อตั้งค่า ไม่ต้องจำรูปแบบคีย์ · มีผลทันทีที่บันทึกในหน้าต่างตั้งคีย์
            </p>
            <ul className="flex flex-col gap-3">
              {SHORTCUTS.map((shortcut) => (
                <li key={shortcut.key} className="settings-shortcut-row">
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{shortcut.name}</span>
                    {shortcut.hint && (
                      <span className="block text-xs text-secondary">{shortcut.hint}</span>
                    )}
                  </div>
                  <span className="flex flex-wrap gap-1.5">
                    {hotkeys ? <HotkeyBadges hotkey={hotkeys[shortcut.key]} /> : null}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm shrink-0 gap-2"
                    disabled={!hotkeys}
                    aria-label={`เปลี่ยนคีย์ลัด ${shortcut.name}`}
                    onClick={() => setEditingShortcut(shortcut)}
                  >
                    <Icon svg={icons.keyboard} />
                    <span>เปลี่ยน</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="settings-columns-side">
          <fieldset
            className="fieldset rounded-2xl border border-base-300 bg-base-100 p-5"
            aria-labelledby="output-title"
            aria-describedby="output-subtitle"
          >
            <legend id="output-title" className="fieldset-legend text-base font-semibold">
              ผลลัพธ์และการแปล
            </legend>
            <p id="output-subtitle" className="settings-card-subtitle">
              AI polish และ Translate ใช้ chat model (ElevenLabs ใช้ได้เฉพาะ Dictate)
            </p>
            <label className={FIELD_LABEL} htmlFor="settings-translate">แปลเป็นภาษา (โหมด Translate)</label>
            <select
              id="settings-translate"
              className={FIELD_SELECT}
              value={form.translateTargetLang}
              disabled={sttOnly}
              onChange={(event) => update("translateTargetLang", event.target.value)}
            >
              {Object.entries(TRANSLATE_LANGUAGES).map(([code, name]) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </select>
            <Toggle
              label="ตัดคำติดปากอัตโนมัติ"
              hint="ลบ เอ่อ อ่า อืม (และ um, uh) ออกจากข้อความ ไม่ใช้ AI"
              checked={form.stripFillersEnabled}
              onChange={(value) => update("stripFillersEnabled", value)}
            />
            <Toggle
              label="แปลงคำซ้ำเป็นไม้ยมก (ๆ)"
              hint="เช่น “งั้น งั้น” → “งั้นๆ”, “ดี ดี นะ” → “ดีๆ นะ” (ข้ามคำเชื่อม/พูดติดอ่าง)"
              checked={form.thaiMaiYamokEnabled}
              onChange={(value) => update("thaiMaiYamokEnabled", value)}
            />
            <Toggle
              label="ใส่เครื่องหมายคำถาม (?)"
              hint="ปิดหากไม่ต้องการให้มี ? ท้ายประโยคคำถาม (คง ? ใน URL ไว้)"
              checked={form.allowQuestionMark}
              onChange={(value) => update("allowQuestionMark", value)}
            />
            <Toggle
              label="ปรับข้อความด้วย AI"
              hint="เกลาประโยค Dictate ให้เรียบร้อยหลังถอดเสียง"
              checked={!sttOnly && form.aiPolishEnabled}
              disabled={sttOnly}
              onChange={(value) => update("aiPolishEnabled", value)}
            />
            <div className="mt-1">
              <div className="flex items-baseline justify-between gap-2">
                <label className={FIELD_LABEL} htmlFor="settings-polish-custom-rules">
                  กฎเว้นบางคำ / บางประโยค (สำหรับ AI Polish)
                </label>
                <span className="text-xs tabular-nums text-secondary">
                  {Array.from(form.polishCustomRules).length}/1000
                </span>
              </div>
              <textarea
                id="settings-polish-custom-rules"
                className="textarea textarea-bordered w-full rounded-lg border-base-300 bg-base-100 text-sm leading-relaxed"
                rows={3}
                maxLength={1000}
                disabled={sttOnly}
                value={form.polishCustomRules}
                onChange={(event) => update("polishCustomRules", event.target.value)}
                placeholder="เช่น ห้ามแก้ชื่อฟังก์ชัน/คำสั่ง CLI, คงคำลงท้าย ครับ/ค่ะ ตามที่พูด, ห้ามเกลาประโยคที่อยู่ในเครื่องหมายคำพูด"
              />
              {!sttOnly && !form.aiPolishEnabled && (
                <p className="mt-1 text-xs text-secondary">
                  จะเริ่มใช้งานเมื่อเปิดปรับข้อความด้วย AI (หรือเปิดในโปรไฟล์แอป)
                </p>
              )}
            </div>
            <label className={FIELD_LABEL} htmlFor="settings-chat-model">Chat model (ใช้กับ AI polish และ Translate)</label>
            {isOpenRouter ? (
              <ModelCombobox
                id="settings-chat-model"
                value={form.chatModel}
                disabled={sttOnly}
                groups={[
                  {
                    label: "OpenRouter Chat Models (AI Polish / Translate)",
                    options: openRouterChatOptions,
                  },
                ]}
                placeholder="google/gemini-2.5-flash-lite"
                onChange={(nextValue) => {
                  update("chatModel", nextValue);
                  setTestResult(null);
                }}
              />
            ) : (
              <input
                id="settings-chat-model"
                className={FIELD_INPUT}
                type="text"
                value={form.chatModel}
                disabled={sttOnly}
                onChange={(event) => {
                  update("chatModel", event.target.value);
                  setTestResult(null);
                }}
                placeholder="google/gemini-2.5-flash-lite"
                spellCheck={false}
              />
            )}
          </fieldset>

          <fieldset
            className="fieldset rounded-2xl border border-base-300 bg-base-100 p-5"
            aria-labelledby="device-title"
            aria-describedby="device-subtitle"
          >
            <legend id="device-title" className="fieldset-legend text-base font-semibold">
              อุปกรณ์และระบบ
            </legend>
            <p id="device-subtitle" className="settings-card-subtitle">
              ไมโครโฟน การอัด และการเริ่มต้นพร้อม Windows
            </p>
            <label className={FIELD_LABEL} htmlFor="settings-mic">ไมโครโฟน</label>
            <select
              id="settings-mic"
              className={FIELD_SELECT}
              value={form.micDeviceId}
              onChange={(event) => update("micDeviceId", event.target.value)}
              aria-describedby={micList?.permission === "denied" ? "settings-mic-hint" : undefined}
            >
              <option value="">ค่าเริ่มต้นของระบบ</option>
              {micOptions(micList?.devices ?? null, form.micDeviceId).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {micList?.permission === "denied" && (
              <div id="settings-mic-hint" role="status" className="alert alert-warning alert-soft mt-1 px-3 py-2 text-xs">
                {MIC_PERMISSION_HINT}
              </div>
            )}
            <label className={FIELD_LABEL} htmlFor="settings-duration">
              ระยะเวลาอัดสูงสุด <span className="badge badge-sm accent-pill ml-1 tabular-nums">{form.maxDurationSec} วินาที</span>
            </label>
            <input
              id="settings-duration"
              className="range range-primary range-sm"
              type="range"
              min={10}
              max={600}
              step={10}
              value={form.maxDurationSec}
              aria-valuetext={`${form.maxDurationSec} วินาที`}
              onChange={(event) => update("maxDurationSec", Number(event.target.value))}
            />
            <div className="flex justify-between px-1 text-xs text-secondary">
              <span>10 วินาที</span>
              <span>600 วินาที</span>
            </div>
            <Toggle
              label="เล่นเสียงเมื่อเริ่ม/หยุดอัด"
              checked={form.playSound}
              onChange={(value) => update("playSound", value)}
            />
            <Toggle
              label="เปิดแอปอัตโนมัติเมื่อเปิดเครื่อง"
              checked={form.launchAtStartup}
              onChange={(value) => update("launchAtStartup", value)}
            />
            <Toggle
              label="บันทึกประวัติการถอดเสียง"
              hint="ข้อความถูกเข้ารหัสเก็บในเครื่องนี้ ปิดแล้วจะไม่เก็บข้อความใหม่ ประวัติเดิมล้างได้ที่หน้าประวัติ"
              checked={form.saveHistory}
              onChange={(value) => update("saveHistory", value)}
            />
          </fieldset>

          <UpdatePanel />
        </div>
      </div>

      {/* Sticky so the save action stays in reach while scrolling the long form.
          The negative bottom offset and margin cancel #content's py-5 / lg:py-8,
          so the bar sits flush with the window edge (no form content shows
          underneath) and has the same py-3 height at every window size. */}
      <div className="settings-save-bar sticky -bottom-5 z-10 -mb-5 mt-4 flex items-center justify-end gap-4 border-t border-base-300 bg-base-200 py-3 lg:-bottom-8 lg:-mb-8">
        {dirty && !saving && (
          <p role="status" className="text-xs text-secondary">มีการเปลี่ยนแปลงที่ยังไม่บันทึก</p>
        )}
        <button
          type="button"
          className={`${BTN_PRIMARY} px-5`}
          disabled={saving}
          onClick={() => void save()}
        >
          {saving ? (
            <span className="loading loading-spinner loading-xs" aria-hidden="true" />
          ) : (
            <Icon svg={icons.check} />
          )}
          {saving ? "กำลังบันทึก…" : "บันทึกการตั้งค่า"}
        </button>
      </div>
      <StatusToast text={message.text} kind={message.kind} raised />
      {editingShortcut && hotkeys && (
        <HotkeyModal
          modeName={editingShortcut.name}
          currentHotkey={hotkeys[editingShortcut.key]}
          allowClear={Boolean(editingShortcut.optional)}
          onClose={() => setEditingShortcut(null)}
          onSave={(hotkey) => saveShortcut(editingShortcut.key, hotkey)}
        />
      )}
    </div>
  );
}

/** True when the form differs from the last saved values (a typed API key counts). */
export function isSettingsDirty(form: SettingsForm | null, saved: SettingsForm | null): boolean {
  if (!form || !saved) return false;
  if (form.apiKey.trim()) return true;
  return (Object.keys(form) as (keyof SettingsForm)[]).some(
    (key) => key !== "apiKey" && form[key] !== saved[key],
  );
}

const SAVE_ERROR_FALLBACK = "บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";

/**
 * User-facing text for a failed save. The main process throws Thai validation
 * messages (electron/config.ts) that are worth showing; anything else, such as
 * an English IPC or system error, falls back to a generic Thai message. The
 * raw error is still logged to the console by the caller.
 */
export function saveErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : "";
  // IPC wraps errors as "Error invoking remote method '...': Error: <message>".
  const reason = raw.split(/Error: /).pop()?.trim() ?? "";
  return /[฀-๿]/.test(reason) ? reason : SAVE_ERROR_FALLBACK;
}

function Toggle({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="label mt-2 cursor-pointer justify-between gap-4 rounded-lg border border-base-300 px-3 py-2">
      <span>
        <span className="block font-medium text-base-content">{label}</span>
        {hint && <span className="block text-xs font-normal text-secondary">{hint}</span>}
      </span>
      <input
        type="checkbox"
        className="toggle toggle-primary"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}
