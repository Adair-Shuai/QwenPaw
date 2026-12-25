import { hostFetch } from "../core/runtime";

export class ApiError extends Error {
  readonly status: number;
  readonly reason?: string;
  constructor(status: number, message: string, reason?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.reason = reason;
  }
}

interface Options extends RequestInit {
  timeout?: number;
  retries?: 0;
}

export async function request<T>(
  path: string,
  options: Options = {},
): Promise<T> {
  // Do not replay model requests or attention feedback on network errors.
  const { timeout = 30000, signal, retries: _, ...rest } = options;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.throwIfAborted();
  signal?.addEventListener("abort", cancel, { once: true });
  const timer = window.setTimeout(cancel, timeout);
  try {
    const response = await hostFetch(path, {
      ...rest,
      cache: "no-store",
      signal: controller.signal,
      headers: rest.body ? { "Content-Type": "application/json" } : undefined,
    });
    if (response.status === 204) return undefined as T;
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const reason = body?.detail?.reason ?? body?.reason;
      throw new ApiError(
        response.status,
        "Uno request failed",
        typeof reason === "string" ? reason : undefined,
      );
    }
    if (body === null) throw new ApiError(502, "Invalid Uno response");
    return body as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
