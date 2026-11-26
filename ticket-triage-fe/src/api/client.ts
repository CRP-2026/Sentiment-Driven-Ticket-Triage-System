export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: string,
    public code?: string
  ) {
    super(`[${status}] ${detail}`);
    this.name = "ApiError";
  }
}

let sessionToken: string | null = null;

export const setApiSessionToken = (token: string | null) => {
  sessionToken = token;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...Object.fromEntries(new Headers(init?.headers).entries()) };
  if (sessionToken && !headers.Authorization) headers.Authorization = `Bearer ${sessionToken}`;
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(
      res.status,
      body.detail ?? "Đã xảy ra lỗi không xác định từ máy chủ",
      body.code
    );
  }

  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown, accessToken?: string) =>
    request<T>(path, {
      method: "POST",
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      body: JSON.stringify(body),
    }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
};
