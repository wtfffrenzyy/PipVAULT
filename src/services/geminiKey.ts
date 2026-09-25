// Client-side helper for user-configured Gemini API Key & model preference

const API_KEY_STORAGE_KEY = 'surgex_custom_gemini_api_key';
const MODEL_STORAGE_KEY = 'surgex_gemini_preferred_model';

export const geminiKeyService = {
  getKey(): string {
    return localStorage.getItem(API_KEY_STORAGE_KEY) || '';
  },

  setKey(key: string): void {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
    window.dispatchEvent(new Event('gemini_key_changed'));
  },

  clearKey(): void {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
    window.dispatchEvent(new Event('gemini_key_changed'));
  },

  hasCustomKey(): boolean {
    const k = localStorage.getItem(API_KEY_STORAGE_KEY);
    return !!(k && k.trim().length > 0);
  },

  getPreferredModel(): string {
    const stored = localStorage.getItem(MODEL_STORAGE_KEY);
    const validModels = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];
    if (stored && validModels.includes(stored)) {
      return stored;
    }
    return 'gemini-3.5-flash';
  },

  setPreferredModel(model: string): void {
    localStorage.setItem(MODEL_STORAGE_KEY, model);
  },

  getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const customKey = this.getKey();
    if (customKey) {
      headers['x-gemini-api-key'] = customKey;
    }
    const model = this.getPreferredModel();
    if (model) {
      headers['x-gemini-model'] = model;
    }
    return headers;
  },

  async verifyKey(testKey?: string): Promise<{ success: boolean; model?: string; message?: string; error?: string }> {
    try {
      const keyToVerify = testKey !== undefined ? testKey.trim() : this.getKey();
      const res = await fetch('/api/coach/verify-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(keyToVerify ? { 'x-gemini-api-key': keyToVerify } : {}),
        },
        body: JSON.stringify({ apiKey: keyToVerify }),
      });

      const data = await res.json();
      return data;
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to verify API key connection.',
      };
    }
  },

  async checkServerStatus(): Promise<{ serverKeyConfigured: boolean; availableModels: string[]; defaultModel: string }> {
    try {
      const res = await fetch('/api/coach/status');
      return await res.json();
    } catch {
      return {
        serverKeyConfigured: false,
        availableModels: ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'],
        defaultModel: 'gemini-3.5-flash',
      };
    }
  }
};
