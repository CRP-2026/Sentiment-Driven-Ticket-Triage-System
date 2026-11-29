import type { TokenStoragePort } from "../ports";

const DEFAULT_STORAGE_KEY = "triage_access_token";

export class LocalStorageTokenStorage implements TokenStoragePort {
  constructor(private readonly storageKey = DEFAULT_STORAGE_KEY) {}

  getToken(): string | null {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(this.storageKey);
    } catch {
      return null;
    }
  }

  setToken(token: string | null): void {
    if (typeof window === "undefined") return;
    try {
      if (token) {
        window.localStorage.setItem(this.storageKey, token);
      } else {
        window.localStorage.removeItem(this.storageKey);
      }
    } catch {
      // Ignore storage quota or private-mode errors safely.
    }
  }
}

export class MemoryTokenStorage implements TokenStoragePort {
  private token: string | null;

  constructor(initialToken: string | null = null) {
    this.token = initialToken;
  }

  getToken(): string | null {
    return this.token;
  }

  setToken(token: string | null): void {
    this.token = token;
  }
}
