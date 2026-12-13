export interface OpenRouterModelItem {
  id: string;
  name: string;
}

export interface OpenRouterCatalog {
  sttModels: OpenRouterModelItem[];
  multimodalAudioModels: OpenRouterModelItem[];
  chatModels: OpenRouterModelItem[];
  /** Per-model `prompt` parameter support parsed from OpenRouter `supported_parameters`. */
  sttPromptSupport?: Record<string, boolean>;
  /** Unix timestamp (ms) when this catalog was fetched from OpenRouter. */
  fetchedAt?: number;
  /** True when returned from local cache after an offline/failed refresh. */
  cached?: boolean;
}

export interface CatalogPersistenceAdapter {
  read(): unknown;
  write(catalog: OpenRouterCatalog | null): void;
}

let memoryCache: OpenRouterCatalog | null = null;
let loadedFromAdapter = false;
let persistenceAdapter: CatalogPersistenceAdapter | null = null;

function isValidModelList(value: unknown): value is OpenRouterModelItem[] {
  return Array.isArray(value) && value.every(
    (item) => typeof item === 'object' && item !== null
      && typeof (item as OpenRouterModelItem).id === 'string'
      && typeof (item as OpenRouterModelItem).name === 'string',
  );
}

function sanitizeStoredCatalog(raw: unknown): OpenRouterCatalog | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    !isValidModelList(obj.sttModels)
    || !isValidModelList(obj.multimodalAudioModels)
    || !isValidModelList(obj.chatModels)
  ) {
    return null;
  }
  const sttPromptSupport: Record<string, boolean> = {};
  if (obj.sttPromptSupport && typeof obj.sttPromptSupport === 'object' && !Array.isArray(obj.sttPromptSupport)) {
    for (const [key, val] of Object.entries(obj.sttPromptSupport as Record<string, unknown>)) {
      if (typeof val === 'boolean') sttPromptSupport[key] = val;
    }
  }
  return {
    sttModels: obj.sttModels,
    multimodalAudioModels: obj.multimodalAudioModels,
    chatModels: obj.chatModels,
    ...(Object.keys(sttPromptSupport).length > 0 ? { sttPromptSupport } : {}),
    ...(typeof obj.fetchedAt === 'number' && Number.isFinite(obj.fetchedAt) ? { fetchedAt: obj.fetchedAt } : {}),
  };
}

export function bindOpenRouterCatalogPersistence(adapter: CatalogPersistenceAdapter): void {
  persistenceAdapter = adapter;
  loadedFromAdapter = false;
}

export function getCachedOpenRouterCatalog(): OpenRouterCatalog | null {
  if (!loadedFromAdapter && persistenceAdapter) {
    loadedFromAdapter = true;
    try {
      memoryCache = sanitizeStoredCatalog(persistenceAdapter.read());
    } catch {
      memoryCache = null;
    }
  }
  return memoryCache;
}

export function setCachedOpenRouterCatalog(catalog: OpenRouterCatalog): void {
  const toPersist: OpenRouterCatalog = {
    sttModels: catalog.sttModels,
    multimodalAudioModels: catalog.multimodalAudioModels,
    chatModels: catalog.chatModels,
    ...(catalog.sttPromptSupport && Object.keys(catalog.sttPromptSupport).length > 0
      ? { sttPromptSupport: catalog.sttPromptSupport }
      : {}),
    ...(typeof catalog.fetchedAt === 'number' ? { fetchedAt: catalog.fetchedAt } : {}),
  };
  memoryCache = toPersist;
  loadedFromAdapter = true;
  if (persistenceAdapter) {
    try {
      persistenceAdapter.write(toPersist);
    } catch {
      // Keep in-memory cache even if disk persistence fails.
    }
  }
}

export function clearCachedOpenRouterCatalog(): void {
  memoryCache = null;
  loadedFromAdapter = true;
  if (persistenceAdapter) {
    try {
      persistenceAdapter.write(null);
    } catch {
      // Ignore persistence errors during cleanup.
    }
  }
}
