import { ApiError } from "../../api/client";
import type { HttpClientPort, HttpRequestOptions, TokenStoragePort } from "../ports";

function resolveApiBaseUrl(explicitBaseUrl?: string): string {
  const raw = explicitBaseUrl ?? (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed ? `${trimmed}/api/v1` : "/api/v1";
}

export class FetchHttpClient implements HttpClientPort {
  private readonly apiBase: string;
  private onUnauthorized: (() => void) | null = null;

  constructor(
    private readonly tokenStorage: TokenStoragePort,
    baseUrl?: string,
  ) {
    this.apiBase = resolveApiBaseUrl(baseUrl);
  }

  setUnauthorizedHandler(handler: (() => void) | null): void {
    this.onUnauthorized = handler;
  }

  private async execute<T>(path: string, init: RequestInit, options?: HttpRequestOptions): Promise<T> {
    const headers: Record<string, string> = {
      ...(options?.headers ?? {}),
    };

    if (!(init.body instanceof FormData) && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    if (!options?.skipAuth && !headers.Authorization) {
      const token = this.tokenStorage.getToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    const res = await fetch(`${this.apiBase}${path}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      if (res.status === 401 && !options?.skipAuth) {
        this.onUnauthorized?.();
      }
      const body = await res.json().catch(() => ({}));
      throw new ApiError(
        res.status,
        body.detail ?? "Đã xảy ra lỗi không xác định từ máy chủ",
        body.code,
      );
    }

    if (res.status === 204) {
      return undefined as T;
    }

    return res.json() as Promise<T>;
  }

  get<T>(path: string, options?: HttpRequestOptions): Promise<T> {
    return this.execute<T>(path, { method: "GET" }, options);
  }

  post<T>(path: string, body: unknown, options?: HttpRequestOptions): Promise<T> {
    return this.execute<T>(path, { method: "POST", body: JSON.stringify(body) }, options);
  }

  patch<T>(path: string, body: unknown, options?: HttpRequestOptions): Promise<T> {
    return this.execute<T>(path, { method: "PATCH", body: JSON.stringify(body) }, options);
  }

  postForm<T>(path: string, formData: FormData, options?: HttpRequestOptions): Promise<T> {
    return this.execute<T>(path, { method: "POST", body: formData }, options);
  }
}
