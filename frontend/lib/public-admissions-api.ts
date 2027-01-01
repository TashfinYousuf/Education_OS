// frontend/lib/public-admissions-api.ts
/**
 * Resilient, timeout-bounded, deduplicated public admissions API helpers.
 *
 * Design guarantees:
 * - Explicit AbortController timeout per attempt (default 8s).
 * - Caller AbortSignal cancellation (unmount / param change) immediately stops
 *   waiting without triggering retries.
 * - Bounded exponential backoff + jitter on network errors, attempt timeouts,
 *   and transient 5xx (500/502/503/504/408). Never retries 4xx validation/not-found.
 * - Concurrent in-flight request deduplication keyed by normalized tenant-scoped URL.
 * - Explicit discriminated status ("ok" | "empty" | "timeout" | "unavailable" | "aborted")
 *   so UI never conflates upstream outages with genuine "no open sessions".
 */
import { resolveApiUrl } from "./api-client.ts";

export interface PublicAdmissionSessionOption {
  id: string;
  session_name: string;
  academic_year: string;
  classes: string[];
}

export interface PublicAdmissionOptionsPayload {
  application_enabled: boolean;
  sessions: PublicAdmissionSessionOption[];
}

export interface PublicFeeQuoteLineItem {
  key: string;
  label: string;
  amount: string;
  discount_eligible: boolean;
}

export interface PublicFeeQuote {
  quote_id: string;
  academic_year: string;
  class_name: string;
  medium: string;
  channel: string;
  currency: string;
  line_items: PublicFeeQuoteLineItem[];
  gross_total: string;
  discount_type: string;
  discount_pct: string;
  discount_amount: string;
  discounts_stacked: boolean;
  net_total: string;
}

export interface PublicAdmissionQuotePayload {
  configured: boolean;
  quote?: PublicFeeQuote | null;
}

export type ResilientFetchResult<T> =
  | { status: "ok"; data: T }
  | { status: "empty"; data: T }
  | { status: "timeout"; error: string }
  | { status: "unavailable"; httpStatus?: number; error: string }
  | { status: "aborted" };

export interface ResilientFetchOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
}

type InternalOutcome<T> =
  | { kind: "ok"; data: T }
  | { kind: "timeout"; error: string }
  | { kind: "unavailable"; httpStatus?: number; error: string };

const RETRYABLE_STATUSES = new Set([408, 500, 502, 503, 504]);
const inFlightPublicGet = new Map<string, Promise<InternalOutcome<unknown>>>();

export function clearPublicAdmissionsInFlight(): void {
  inFlightPublicGet.clear();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function raceWithSignal<T>(
  promise: Promise<T>,
  signal?: AbortSignal
): Promise<{ aborted: true } | { aborted: false; value: T }> {
  if (!signal) {
    return promise.then((value) => ({ aborted: false as const, value }));
  }
  if (signal.aborted) {
    return Promise.resolve({ aborted: true as const });
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => resolve({ aborted: true as const });
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve({ aborted: false as const, value });
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      }
    );
  });
}

async function executeWithRetry<T>(
  url: string,
  timeoutMs: number,
  maxRetries: number,
  baseDelayMs: number
): Promise<InternalOutcome<T>> {
  let lastOutcome: InternalOutcome<T> = {
    kind: "unavailable",
    error: "Admission service is temporarily unavailable.",
  };

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let timedOut = false;
    controller.signal.addEventListener("abort", () => {
      timedOut = true;
    });

    try {
      const res = await fetch(url, {
        method: "GET",
        cache: "default",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      clearTimeout(timer);

      const data = await res.json().catch(() => null);
      if (res.ok) {
        if (data && typeof data === "object") {
          return { kind: "ok", data: data as T };
        }
        return {
          kind: "unavailable",
          httpStatus: res.status,
          error: "Received an invalid response from the admissions service.",
        };
      }

      const detail =
        typeof (data as { detail?: unknown } | null)?.detail === "string"
          ? ((data as { detail: string }).detail)
          : `Admissions service returned HTTP ${res.status}.`;

      lastOutcome = {
        kind: "unavailable",
        httpStatus: res.status,
        error: detail,
      };

      if (!RETRYABLE_STATUSES.has(res.status)) {
        return lastOutcome;
      }
    } catch (err: unknown) {
      clearTimeout(timer);
      const isAbort =
        timedOut || (err instanceof Error && err.name === "AbortError");
      lastOutcome = isAbort
        ? {
            kind: "timeout",
            error: "Admissions service timed out while responding. Please retry.",
          }
        : {
            kind: "unavailable",
            error: "Unable to reach the admissions service. Please check your connection and retry.",
          };
    }

    if (attempt < maxRetries) {
      const exp = baseDelayMs * Math.pow(2, attempt);
      const jitter = Math.floor(Math.random() * Math.max(25, Math.floor(baseDelayMs / 2)));
      await sleep(exp + jitter);
    }
  }

  return lastOutcome;
}

async function fetchDeduplicatedPublicGet<T>(
  path: string,
  opts?: ResilientFetchOptions
): Promise<InternalOutcome<T> | { kind: "aborted" }> {
  if (opts?.signal?.aborted) {
    return { kind: "aborted" };
  }

  const url = resolveApiUrl(path);
  const timeoutMs = opts?.timeoutMs ?? 8000;
  const maxRetries = opts?.maxRetries ?? 2;
  const baseDelayMs = opts?.baseDelayMs ?? 400;

  let shared = inFlightPublicGet.get(url) as Promise<InternalOutcome<T>> | undefined;
  if (!shared) {
    shared = executeWithRetry<T>(url, timeoutMs, maxRetries, baseDelayMs).finally(() => {
      if (inFlightPublicGet.get(url) === shared) {
        inFlightPublicGet.delete(url);
      }
    });
    inFlightPublicGet.set(url, shared);
  }

  const raced = await raceWithSignal(shared, opts?.signal);
  if (raced.aborted) {
    return { kind: "aborted" };
  }
  return raced.value;
}

export async function fetchPublicAdmissionOptions(
  slug?: string | null,
  opts?: ResilientFetchOptions
): Promise<ResilientFetchResult<PublicAdmissionOptionsPayload>> {
  const qs = slug ? `?slug=${encodeURIComponent(slug)}` : "";
  const outcome = await fetchDeduplicatedPublicGet<Record<string, unknown>>(
    `/api/v1/public/site/admissions/options${qs}`,
    opts
  );

  if (outcome.kind === "aborted") return { status: "aborted" };
  if (outcome.kind === "timeout") return { status: "timeout", error: outcome.error };
  if (outcome.kind === "unavailable") {
    return { status: "unavailable", httpStatus: outcome.httpStatus, error: outcome.error };
  }

  const raw = outcome.data || {};
  const sessions = Array.isArray(raw.sessions)
    ? (raw.sessions as PublicAdmissionSessionOption[])
    : [];
  const application_enabled = Boolean(raw.application_enabled);
  const payload: PublicAdmissionOptionsPayload = { application_enabled, sessions };

  if (!application_enabled || sessions.length === 0) {
    return { status: "empty", data: payload };
  }
  return { status: "ok", data: payload };
}

export async function fetchPublicAdmissionQuote(
  params: {
    slug?: string | null;
    sessionId: string;
    className: string;
    medium: string;
    channel?: "ONLINE" | "OFFICE";
  },
  opts?: ResilientFetchOptions
): Promise<ResilientFetchResult<PublicAdmissionQuotePayload>> {
  const qs = new URLSearchParams({
    session_id: params.sessionId,
    class_name: params.className,
    medium: params.medium,
    channel: params.channel ?? "ONLINE",
    ...(params.slug ? { slug: params.slug } : {}),
  });

  const outcome = await fetchDeduplicatedPublicGet<Record<string, unknown>>(
    `/api/v1/public/site/admissions/quote?${qs.toString()}`,
    opts
  );

  if (outcome.kind === "aborted") return { status: "aborted" };
  if (outcome.kind === "timeout") return { status: "timeout", error: outcome.error };
  if (outcome.kind === "unavailable") {
    return { status: "unavailable", httpStatus: outcome.httpStatus, error: outcome.error };
  }

  const raw = outcome.data || {};
  const configured = Boolean(raw.configured);
  const quote = configured && raw.quote ? (raw.quote as PublicFeeQuote) : null;
  const payload: PublicAdmissionQuotePayload = { configured, quote };

  if (!configured || !quote) {
    return { status: "empty", data: payload };
  }
  return { status: "ok", data: payload };
}
