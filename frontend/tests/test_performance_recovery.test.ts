import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  clearPublicAdmissionsInFlight,
  fetchPublicAdmissionOptions,
  fetchPublicAdmissionQuote,
} from "../lib/public-admissions-api.ts";
import {
  clearBootstrapSnapshotCache,
  fetchPublicBootstrap,
} from "../lib/website-api.ts";
import {
  clearClientRequestCaches,
  clearSession,
  safeFetch,
  wakeBackendIfIdle,
} from "../lib/api-client.ts";

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Production Performance Recovery & Resilience Suite", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearPublicAdmissionsInFlight();
    clearBootstrapSnapshotCache();
    clearClientRequestCaches();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearPublicAdmissionsInFlight();
    clearBootstrapSnapshotCache();
    clearClientRequestCaches();
  });

  it("distinguishes timeout from genuine empty sessions on admission options", async () => {
    let calls = 0;
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      calls += 1;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }) as typeof fetch;

    const result = await fetchPublicAdmissionOptions("alpha-school", {
      timeoutMs: 30,
      maxRetries: 1,
      baseDelayMs: 10,
    });
    assert.equal(result.status, "timeout");
    assert.equal(calls, 2);
  });

  it("retries transient 503 on admission options and recovers when backend wakes", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls === 1) {
        return makeJsonResponse({ detail: "Service waking up" }, 503);
      }
      return makeJsonResponse({
        application_enabled: true,
        sessions: [
          {
            id: "sess-1",
            session_name: "Session 2026-27",
            academic_year: "2026-27",
            classes: ["Play Group", "Nursery"],
          },
        ],
      });
    }) as typeof fetch;

    const result = await fetchPublicAdmissionOptions("alpha-school", {
      timeoutMs: 2000,
      maxRetries: 2,
      baseDelayMs: 10,
    });
    assert.equal(calls, 2);
    assert.equal(result.status, "ok");
    if (result.status === "ok") {
      assert.equal(result.data.sessions.length, 1);
      assert.equal(result.data.sessions[0].session_name, "Session 2026-27");
    }
  });

  it("returns unavailable (not empty) after exhausting retries on persistent 500", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return makeJsonResponse({ detail: "Database pool busy" }, 500);
    }) as typeof fetch;

    const result = await fetchPublicAdmissionOptions("alpha-school", {
      timeoutMs: 2000,
      maxRetries: 2,
      baseDelayMs: 10,
    });
    assert.equal(calls, 3);
    assert.equal(result.status, "unavailable");
    if (result.status === "unavailable") {
      assert.equal(result.httpStatus, 500);
    }
  });

  it("does not retry non-retryable 404 responses on admission options", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return makeJsonResponse({ detail: "Not found" }, 404);
    }) as typeof fetch;

    const result = await fetchPublicAdmissionOptions("unknown-school", {
      timeoutMs: 2000,
      maxRetries: 2,
      baseDelayMs: 10,
    });
    assert.equal(calls, 1);
    assert.equal(result.status, "unavailable");
  });

  it("returns empty only when backend explicitly returns HTTP 200 with closed/empty sessions", async () => {
    globalThis.fetch = (async () =>
      makeJsonResponse({ application_enabled: false, sessions: [] }, 200)) as typeof fetch;

    const result = await fetchPublicAdmissionOptions("closed-school", {
      timeoutMs: 2000,
      maxRetries: 1,
      baseDelayMs: 10,
    });
    assert.equal(result.status, "empty");
  });

  it("aborts cleanly on caller unmount without surfacing an error state", async () => {
    const controller = new AbortController();
    globalThis.fetch = (async () =>
      new Promise<Response>((resolve) => {
        setTimeout(() => resolve(makeJsonResponse({ application_enabled: true, sessions: [] })), 500);
      })) as typeof fetch;

    const pending = fetchPublicAdmissionOptions("alpha-school", {
      signal: controller.signal,
      timeoutMs: 2000,
      maxRetries: 0,
    });
    controller.abort();
    const result = await pending;
    assert.equal(result.status, "aborted");
  });

  it("deduplicates concurrent admission options requests for the same tenant slug", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 25));
      return makeJsonResponse({
        application_enabled: true,
        sessions: [{ id: "s1", session_name: "2026-27", academic_year: "2026-27", classes: ["KG"] }],
      });
    }) as typeof fetch;

    const [a, b] = await Promise.all([
      fetchPublicAdmissionOptions("alpha-school", { timeoutMs: 2000, maxRetries: 0 }),
      fetchPublicAdmissionOptions("alpha-school", { timeoutMs: 2000, maxRetries: 0 }),
    ]);
    assert.equal(calls, 1);
    assert.equal(a.status, "ok");
    assert.equal(b.status, "ok");
  });

  it("handles configured, unconfigured, and failing admission fee quotes distinctly", async () => {
    globalThis.fetch = (async () =>
      makeJsonResponse({
        configured: true,
        quote: {
          quote_id: "q1",
          academic_year: "2026-27",
          class_name: "Play Group",
          medium: "Bangla",
          channel: "ONLINE",
          currency: "BDT",
          line_items: [],
          gross_total: "7200",
          discount_type: "ONLINE_APPLICATION_DISCOUNT",
          discount_pct: "40",
          discount_amount: "2880",
          discounts_stacked: false,
          net_total: "4320",
        },
      })) as typeof fetch;

    const okRes = await fetchPublicAdmissionQuote({
      slug: "alpha-school",
      sessionId: "s1",
      className: "Play Group",
      medium: "Bangla",
    });
    assert.equal(okRes.status, "ok");

    globalThis.fetch = (async () =>
      makeJsonResponse({ configured: false, quote: null })) as typeof fetch;
    const emptyRes = await fetchPublicAdmissionQuote({
      slug: "alpha-school",
      sessionId: "s1",
      className: "Class 5",
      medium: "English",
    });
    assert.equal(emptyRes.status, "empty");

    globalThis.fetch = (async () =>
      makeJsonResponse({ detail: "Upstream error" }, 502)) as typeof fetch;
    const failRes = await fetchPublicAdmissionQuote(
      {
        slug: "alpha-school",
        sessionId: "s1",
        className: "Class 5",
        medium: "English",
      },
      { maxRetries: 0 }
    );
    assert.equal(failRes.status, "unavailable");
  });

  it("deduplicates concurrent fetchPublicBootstrap SSR fan-out while isolating tenants and bypassing cache on previewToken", async () => {
    const calls: string[] = [];
    globalThis.fetch = (async (url: unknown) => {
      const s = String(url);
      calls.push(s);
      await new Promise((r) => setTimeout(r, 20));
      const slug = new URL(s).searchParams.get("slug") || "";
      const isPreview = Boolean(new URL(s).searchParams.get("preview_token"));
      return makeJsonResponse({
        slug,
        is_preview: isPreview,
        revision_number: isPreview ? 99 : 1,
        cache_version: 1,
        theme_config: {},
        brand_identity: { school_name: isPreview ? "Draft School" : `School ${slug}` },
        home_sections: {},
        about_sections: {},
        academics_sections: {},
        admission_sections: {},
        seo_settings: {},
        latest_notices: [],
        featured_albums: [],
        classes: [],
      });
    }) as typeof fetch;

    const [r1, r2, r3, beta] = await Promise.all([
      fetchPublicBootstrap("alpha"),
      fetchPublicBootstrap("alpha"),
      fetchPublicBootstrap("ALPHA"),
      fetchPublicBootstrap("beta"),
    ]);

    assert.equal(r1?.slug, "alpha");
    assert.equal(r2?.slug, "alpha");
    assert.equal(r3?.slug, "alpha");
    assert.equal(beta?.slug, "beta");
    // Only 2 fetches total: 1 for alpha (deduped across 3 concurrent callers) + 1 for beta
    assert.equal(calls.length, 2);

    // Preview token must bypass both L1 cache and in-flight dedup
    const preview = await fetchPublicBootstrap("alpha", "signed-preview-jwt");
    assert.equal(preview?.is_preview, true);
    assert.equal(preview?.revision_number, 99);
    assert.equal(calls.length, 3);

    // Subsequent live fetch still receives cached live snapshot, never preview draft
    const liveAgain = await fetchPublicBootstrap("alpha");
    assert.equal(liveAgain?.is_preview, false);
    assert.equal(liveAgain?.revision_number, 1);
  });

  it("wakeBackendIfIdle recovers from proxy 503 and respects timeout and AbortSignal", async () => {
    let attempts = 0;
    globalThis.fetch = (async () => {
      attempts += 1;
      if (attempts === 1) {
        return new Response("Service waking", { status: 503 });
      }
      return makeJsonResponse({ status: "ready" }, 200);
    }) as typeof fetch;

    const seenAttempts: number[] = [];
    const okWake = await wakeBackendIfIdle({
      maxWaitMs: 5000,
      probeTimeoutMs: 500,
      onAttempt: (n) => seenAttempts.push(n),
    });
    assert.equal(okWake.ready, true);
    assert.deepEqual(seenAttempts, [1, 2]);

    const abortCtrl = new AbortController();
    abortCtrl.abort();
    const aborted = await wakeBackendIfIdle({
      maxWaitMs: 5000,
      signal: abortCtrl.signal,
    });
    assert.equal(aborted.ready, false);
    assert.equal(aborted.reason, "aborted");
  });

  it("deduplicates tenant-scoped safeFetch GETs and purges sessionStorage/localStorage caches on clearSession", async () => {
    const lsMap = new Map<string, string>();
    const ssMap = new Map<string, string>();
    const makeStorage = (m: Map<string, string>): Storage => ({
      get length() {
        return m.size;
      },
      clear: () => m.clear(),
      getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
      key: (i: number) => Array.from(m.keys())[i] ?? null,
      removeItem: (k: string) => {
        m.delete(k);
      },
      setItem: (k: string, v: string) => {
        m.set(k, String(v));
      },
    });
    const fakeLocal = new Proxy(makeStorage(lsMap), {
      ownKeys: () => Array.from(lsMap.keys()),
      getOwnPropertyDescriptor: (_t, k) =>
        typeof k === "string" && lsMap.has(k)
          ? { enumerable: true, configurable: true, value: lsMap.get(k) }
          : undefined,
    });
    const fakeSession = new Proxy(makeStorage(ssMap), {
      ownKeys: () => Array.from(ssMap.keys()),
      getOwnPropertyDescriptor: (_t, k) =>
        typeof k === "string" && ssMap.has(k)
          ? { enumerable: true, configurable: true, value: ssMap.get(k) }
          : undefined,
    });

    const origWindow = (globalThis as Record<string, unknown>).window;
    const origLocal = (globalThis as Record<string, unknown>).localStorage;
    const origSession = (globalThis as Record<string, unknown>).sessionStorage;

    (globalThis as Record<string, unknown>).window = {
      dispatchEvent: () => true,
      location: { pathname: "/dashboard", href: "" },
    };
    (globalThis as Record<string, unknown>).localStorage = fakeLocal;
    (globalThis as Record<string, unknown>).sessionStorage = fakeSession;

    try {
      lsMap.set("tenant_id", "tenant-A");
      lsMap.set("user_id", "user-1");
      lsMap.set("active_workspace_id", "ws-1");
      lsMap.set("access_token", "tok-A");
      ssMap.set("educationos_dashboard_metrics_cache_tenant-A_ws-1_user-1", JSON.stringify({ total_students: 42 }));

      let fetchCount = 0;
      globalThis.fetch = (async () => {
        fetchCount += 1;
        await new Promise((r) => setTimeout(r, 20));
        return makeJsonResponse({ total_students: 42 });
      }) as typeof fetch;

      const [m1, m2] = await Promise.all([
        safeFetch<{ total_students: number }>("/api/v1/dashboard/metrics"),
        safeFetch<{ total_students: number }>("/api/v1/dashboard/metrics"),
      ]);
      assert.equal(fetchCount, 1);
      assert.equal(m1.data?.total_students, 42);
      assert.equal(m2.data?.total_students, 42);

      // Logout clears both localStorage caches AND sessionStorage metrics cache
      clearSession();
      assert.equal(lsMap.get("tenant_id"), undefined);
      assert.equal(lsMap.get("access_token"), undefined);
      assert.equal(
        ssMap.get("educationos_dashboard_metrics_cache_tenant-A_ws-1_user-1"),
        undefined
      );
      assert.equal(
        Array.from(lsMap.keys()).filter((k) => k.startsWith("EducationOS_cache_")).length,
        0
      );
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
      (globalThis as Record<string, unknown>).localStorage = origLocal;
      (globalThis as Record<string, unknown>).sessionStorage = origSession;
    }
  });
});
