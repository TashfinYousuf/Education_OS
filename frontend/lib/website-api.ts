// frontend/lib/website-api.ts
import { resolveApiUrl } from "./api-client.ts";
import { encodeSiteSnapshotKey, readEdgeConfigItem } from "./tenant-domain.ts";

export interface PublicNoticeItem {
  id: string;
  memo_no?: string | null;
  title: string;
  content: string;
  category: string;
  target_audience?: string;
  target_class?: string | null;
  is_pinned: boolean;
  attachment_url?: string | null;
  published_at?: string | null;
  expiry_date?: string | null;
}

export interface PublicGalleryItem {
  id: string;
  media_type: "IMAGE" | "VIDEO";
  media_url: string;
  thumbnail_url?: string | null;
  caption?: string | null;
  caption_bn?: string | null;
  alt_text?: string | null;
  is_featured: boolean;
}

export interface PublicGalleryAlbum {
  id: string;
  title: string;
  title_bn?: string | null;
  category: string;
  description?: string | null;
  description_bn?: string | null;
  cover_image_url?: string | null;
  is_featured: boolean;
  items?: PublicGalleryItem[];
}

export interface PublicTeacherProfile {
  id: string;
  full_name: string;
  name_bn?: string | null;
  designation?: string | null;
  department?: string | null;
  subjects_taught?: string | null;
  photo_url?: string | null;
  bio?: string | null;
  display_order: number;
}

export interface HeroSlideConfig {
  id: string;
  image_url?: string | null;
  desktop_focal_point?: string | null;
  mobile_focal_point?: string | null;
  badge_en?: string | null;
  badge_bn?: string | null;
  headline_en?: string | null;
  headline_bn?: string | null;
  description_en?: string | null;
  description_bn?: string | null;
  cta_label_en?: string | null;
  cta_label_bn?: string | null;
  cta_href?: string | null;
  secondary_cta_label_en?: string | null;
  secondary_cta_label_bn?: string | null;
  secondary_cta_href?: string | null;
}

export interface PublicFeeStructure {
  id: string;
  academic_year: string;
  class_name: string;
  class_name_bn?: string | null;
  admission_fee: number;
  tuition_fee_monthly: number;
  session_fee?: number | null;
  exam_fee?: number | null;
  waiver_summary?: string | null;
  waiver_summary_bn?: string | null;
  notes?: string | null;
  notes_bn?: string | null;
  sort_order: number;
  is_public: boolean;
}

export interface PublicSchoolEvent {
  id: string;
  title: string;
  title_bn?: string | null;
  category: string;
  event_date?: string | null;
  end_date?: string | null;
  time_label?: string | null;
  venue?: string | null;
  venue_bn?: string | null;
  description?: string | null;
  description_bn?: string | null;
  cover_image_url?: string | null;
  is_featured: boolean;
  is_public: boolean;
}

export interface PublicMarksDistribution {
  id: string;
  class_name: string;
  subject_name: string;
  subject_name_bn?: string | null;
  written_marks: number;
  mcq_or_oral_marks: number;
  practical_or_ca_marks: number;
  total_marks: number;
  pass_marks: number;
  grading_notes?: string | null;
  sort_order: number;
  is_public: boolean;
}

export interface PublicExamSchedule {
  id: string;
  exam_name: string;
  exam_name_bn?: string | null;
  term?: string | null;
  academic_year: string;
  class_name: string;
  subject_name: string;
  subject_name_bn?: string | null;
  exam_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  room_number?: string | null;
  syllabus_note?: string | null;
  is_public: boolean;
}

export interface PublicCoreExam {
  id: string;
  name: string;
  term?: string | null;
  status: string;
  academic_year: string;
  class_name?: string | null;
  subject: string;
  max_marks: number;
  pass_marks: number;
  start_date?: string | null;
  end_date?: string | null;
}

export interface PublicLeadershipMember {
  id: string;
  full_name: string;
  full_name_bn?: string | null;
  role_title: string;
  role_title_bn?: string | null;
  category: string;
  qualification?: string | null;
  photo_url?: string | null;
  message?: string | null;
  message_bn?: string | null;
  email_public?: string | null;
  sort_order: number;
  is_featured_principal: boolean;
  is_public: boolean;
}

export interface PublicSiteBootstrap {
  slug: string;
  is_preview?: boolean;
  domain?: {
    hostname?: string;
    canonical_hostname?: string;
    canonical_url?: string;
  } | null;
  revision_number: number;
  cache_version: number;
  published_at?: string | null;
  theme_config: Record<string, string>;
  brand_identity: Record<string, any>;
  home_sections: Record<string, any>;
  about_sections: Record<string, any>;
  academics_sections: Record<string, any>;
  admission_sections: Record<string, any>;
  seo_settings: Record<string, any>;
  latest_notices: PublicNoticeItem[];
  featured_albums: PublicGalleryAlbum[];
  featured_principal?: PublicLeadershipMember | null;
  upcoming_events?: PublicSchoolEvent[];
  classes: { id: string; name: string; description?: string | null }[];
}

export interface PublicAcademicsData {
  slug: string;
  academics_sections: Record<string, any>;
  grade_levels: {
    id: string;
    name: string;
    description?: string | null;
    academic_year?: string | null;
    subjects: {
      id: string;
      name: string;
      subject_code?: string | null;
      is_optional: boolean;
      is_nctb_standard: boolean;
    }[];
  }[];
  routines: {
    id: string;
    class_name: string;
    section?: string;
    shift?: string;
    day_of_week: string;
    period_number: string;
    start_time: string;
    end_time: string;
    subject: string;
    room_number?: string;
  }[];
}

export const BD_PHONE_PATTERN = /^(?:\+?88)?01[3-9]\d{8}$/;

export function formatPublicDate(isoDate?: string | null): string {
  if (!isoDate) return "—";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(d);
}

export function isValidBangladeshiPhone(raw: string): boolean {
  const cleaned = (raw || "").replace(/[\s\-().]/g, "");
  return BD_PHONE_PATTERN.test(cleaned);
}

export function buildWhatsAppHref(rawPhone?: string | null, prefillText?: string): string | null {
  if (!rawPhone) return null;
  let digits = rawPhone.replace(/\D/g, "");
  if (digits.startsWith("01") && digits.length === 11) {
    digits = `88${digits}`;
  }
  if (!digits || digits.length < 11) return null;
  const base = `https://wa.me/${digits}`;
  return prefillText ? `${base}?text=${encodeURIComponent(prefillText)}` : base;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === "string" && HEX_COLOR_RE.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

export function sanitizeSafeHttpUrl(
  rawUrl?: string | null,
  options?: { httpsOnly?: boolean }
): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (options?.httpsOnly) {
      return parsed.protocol === "https:" ? parsed.toString() : null;
    }
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function resolvePublicMediaUrl(
  url?: string | null,
  slug?: string | null,
  previewToken?: string | null
): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/images/")) {
    return trimmed;
  }
  if (trimmed.startsWith("/api/")) {
    let target = trimmed;
    if (trimmed.startsWith("/api/v1/public/site/media/") && (slug || previewToken)) {
      const sep = trimmed.includes("?") ? "&" : "?";
      const params = new URLSearchParams();
      if (slug) params.set("slug", slug);
      if (previewToken) params.set("preview_token", previewToken);
      target = `${trimmed}${sep}${params.toString()}`;
    }
    return resolveApiUrl(target);
  }
  return trimmed;
}

export function buildSchoolHref(
  basePath: string,
  subpath: string = "",
  previewToken?: string | null
): string {
  const cleanSub = subpath.startsWith("/") ? subpath : subpath ? `/${subpath}` : "";
  const cleanBase = basePath.endsWith("/") ? basePath.slice(0, -1) : basePath;
  const raw = cleanBase ? `${cleanBase}${cleanSub}` : cleanSub || "/";
  if (!previewToken) return raw;
  const [pathPart, hashPart] = raw.split("#");
  const sep = pathPart.includes("?") ? "&" : "?";
  const withToken = `${pathPart}${sep}preview_token=${encodeURIComponent(previewToken)}`;
  return hashPart ? `${withToken}#${hashPart}` : withToken;
}

/**
 * Consent-aware conversion tracking hook.
 * Emits ONLY when institutional analytics is explicitly enabled and consent has been granted.
 * Never injects hardcoded or fake tracking IDs.
 */
export function trackSchoolConversion(
  eventName:
    | "admission_inquiry_submitted"
    | "admission_application_start"
    | "admission_application_submitted"
    | "whatsapp_click"
    | "phone_click"
    | "portal_login_click",
  payload: Record<string, unknown>,
  analyticsEnabled?: boolean
): void {
  if (!analyticsEnabled || typeof window === "undefined") return;
  try {
    const consent = localStorage.getItem("educationos_analytics_consent");
    if (consent !== "granted") return;
    window.dispatchEvent(
      new CustomEvent("educationos:conversion", {
        detail: { event: eventName, timestamp: new Date().toISOString(), ...payload },
      })
    );
  } catch {
    // Ignore storage/event errors safely
  }
}

export class PublicSiteFetchError extends Error {
  status: number;
  code: string;
  path: string;

  constructor(status: number, code: string, message: string, path: string) {
    super(message);
    this.name = "PublicSiteFetchError";
    this.status = status;
    this.code = code;
    this.path = path;
  }
}

async function fetchPublicJson<T>(path: string): Promise<T | null> {
  const url = resolveApiUrl(path);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const errorName = err instanceof Error ? err.name : "NetworkError";
    console.error("[website-api] Network failure calling public site API", { path, errorName });
    throw new PublicSiteFetchError(
      503,
      errorName === "AbortError" ? "UPSTREAM_TIMEOUT" : "UPSTREAM_UNREACHABLE",
      "Unable to reach the school information service.",
      path
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (res.status === 404) {
    let payload: Record<string, unknown> | null = null;
    try {
      payload = (await res.json()) as Record<string, unknown>;
    } catch {
      payload = null;
    }
    const detail = typeof payload?.detail === "string" ? payload.detail : "";
    const isGenuineSite404 = /institutional website|not currently published/i.test(detail);
    if (isGenuineSite404) {
      return null;
    }
    console.error("[website-api] Upstream returned generic 404 (route unmounted or wrong API base URL)", {
      path,
      status: res.status,
      detail: detail || null,
    });
    throw new PublicSiteFetchError(
      502,
      "UPSTREAM_ROUTE_MISSING",
      "School website API route was not found on the configured backend.",
      path
    );
  }

  if (!res.ok) {
    if ((res.status === 401 || res.status === 403) && path.includes("preview_token=")) {
      return null;
    }
    console.error("[website-api] Upstream HTTP error calling public site API", {
      path,
      status: res.status,
    });
    throw new PublicSiteFetchError(
      res.status >= 500 ? res.status : 502,
      "UPSTREAM_HTTP_ERROR",
      `School website API returned HTTP ${res.status}.`,
      path
    );
  }

  try {
    const data = (await res.json()) as T;
    if (!data || typeof data !== "object") {
      throw new Error("Non-object JSON payload");
    }
    return data;
  } catch {
    console.error("[website-api] Invalid JSON payload from public site API", { path, status: res.status });
    throw new PublicSiteFetchError(
      502,
      "UPSTREAM_INVALID_JSON",
      "School website API returned an invalid response.",
      path
    );
  }
}

export async function fetchPublicBootstrapForMetadata(
  slug: string,
  previewToken?: string | null
): Promise<PublicSiteBootstrap | null> {
  try {
    return await fetchPublicBootstrap(slug, previewToken);
  } catch {
    return null;
  }
}

const BOOTSTRAP_L1_FRESH_MS = 60_000;
const BOOTSTRAP_L1_STALE_MS = 30 * 60_000;
const BOOTSTRAP_L1_MAX = 100;
const bootstrapL1Cache = new Map<string, { data: PublicSiteBootstrap; fetchedAt: number }>();
const inFlightBootstrap = new Map<string, Promise<PublicSiteBootstrap | null>>();

export function clearBootstrapSnapshotCache(): void {
  bootstrapL1Cache.clear();
  inFlightBootstrap.clear();
}

export async function fetchPublicBootstrap(
  slug: string,
  previewToken?: string | null
): Promise<PublicSiteBootstrap | null> {
  const cleanSlug = String(slug || "").trim().toLowerCase();
  const isPreview = Boolean(previewToken);
  const cached = !isPreview ? bootstrapL1Cache.get(cleanSlug) : undefined;
  if (cached && Date.now() - cached.fetchedAt < BOOTSTRAP_L1_FRESH_MS) {
    return cached.data;
  }

  // Deduplicate concurrent SSR calls (generateViewport, generateMetadata, layout, page)
  // strictly per normalized tenant slug, never sharing preview requests.
  if (!isPreview) {
    const existing = inFlightBootstrap.get(cleanSlug);
    if (existing) {
      return existing;
    }
  }

  const execute = async (): Promise<PublicSiteBootstrap | null> => {
    const params = new URLSearchParams({ slug });
    if (previewToken) params.set("preview_token", previewToken);
    try {
      const live = await fetchPublicJson<PublicSiteBootstrap>(
        `/api/v1/public/site/bootstrap?${params.toString()}`
      );
      if (!isPreview) {
        if (live && live.slug?.toLowerCase() === cleanSlug) {
          if (bootstrapL1Cache.size >= BOOTSTRAP_L1_MAX) {
            const oldest = bootstrapL1Cache.keys().next().value;
            if (oldest) bootstrapL1Cache.delete(oldest);
          }
          bootstrapL1Cache.set(cleanSlug, { data: live, fetchedAt: Date.now() });
        } else if (live === null) {
          bootstrapL1Cache.delete(cleanSlug);
        }
      }
      return live;
    } catch (err) {
      if (
        !isPreview &&
        err instanceof PublicSiteFetchError &&
        err.status >= 500
      ) {
        if (cached && Date.now() - cached.fetchedAt < BOOTSTRAP_L1_STALE_MS) {
          return cached.data;
        }
        const edgeKey = encodeSiteSnapshotKey(cleanSlug);
        if (edgeKey && process.env.EDGE_CONFIG) {
          const snap = await readEdgeConfigItem<PublicSiteBootstrap>(edgeKey);
          if (
            snap.found &&
            snap.value &&
            !snap.value.is_preview &&
            snap.value.slug?.toLowerCase() === cleanSlug
          ) {
            return snap.value;
          }
        }
      }
      throw err;
    }
  };

  if (isPreview) {
    return execute();
  }

  const promise = execute().finally(() => {
    if (inFlightBootstrap.get(cleanSlug) === promise) {
      inFlightBootstrap.delete(cleanSlug);
    }
  });
  inFlightBootstrap.set(cleanSlug, promise);
  return promise;
}

export async function fetchPublicNotices(
  slug: string,
  category?: string,
  q?: string,
  previewToken?: string | null
): Promise<{ total: number; notices: PublicNoticeItem[] } | null> {
  const params = new URLSearchParams({ slug });
  if (category && category !== "ALL") params.set("category", category);
  if (q && q.trim()) params.set("q", q.trim());
  if (previewToken) params.set("preview_token", previewToken);
  return fetchPublicJson(`/api/v1/public/site/notices?${params.toString()}`);
}

/**
 * Loads an optional secondary public website section (e.g. academics, notices, gallery)
 * without crashing the entire page on transient upstream 5xx/timeout errors.
 * Never swallows 401/403 authentication errors or 404 not-found responses.
 */
export async function fetchOptionalPublicSection<T>(
  loader: () => Promise<T | null>,
  label: string
): Promise<{ data: T | null; degraded: boolean }> {
  try {
    const data = await loader();
    return { data, degraded: false };
  } catch (err) {
    if (err instanceof PublicSiteFetchError && err.status >= 500) {
      console.warn("[website-api] Optional public section degraded", {
        label,
        status: err.status,
        code: err.code,
      });
      return { data: null, degraded: true };
    }
    throw err;
  }
}

export async function fetchPublicAcademics(
  slug: string,
  previewToken?: string | null
): Promise<PublicAcademicsData | null> {
  const params = new URLSearchParams({ slug });
  if (previewToken) params.set("preview_token", previewToken);
  return fetchPublicJson<PublicAcademicsData>(
    `/api/v1/public/site/academics?${params.toString()}`
  );
}

export async function fetchPublicGallery(
  slug: string,
  category?: string,
  previewToken?: string | null
): Promise<{ albums: PublicGalleryAlbum[] } | null> {
  const params = new URLSearchParams({ slug });
  if (category && category !== "ALL") params.set("category", category);
  if (previewToken) params.set("preview_token", previewToken);
  return fetchPublicJson(`/api/v1/public/site/gallery?${params.toString()}`);
}

export async function fetchPublicTeachers(
  slug: string,
  previewToken?: string | null
): Promise<{ teachers: PublicTeacherProfile[] } | null> {
  const params = new URLSearchParams({ slug });
  if (previewToken) params.set("preview_token", previewToken);
  return fetchPublicJson(`/api/v1/public/site/teachers?${params.toString()}`);
}

export async function fetchPublicFees(
  slug: string,
  previewToken?: string | null
): Promise<{ admission_sections: Record<string, any>; fees: PublicFeeStructure[] } | null> {
  const params = new URLSearchParams({ slug });
  if (previewToken) params.set("preview_token", previewToken);
  return fetchPublicJson(`/api/v1/public/site/fees?${params.toString()}`);
}

export async function fetchPublicEvents(
  slug: string,
  category?: string,
  previewToken?: string | null
): Promise<{ events: PublicSchoolEvent[] } | null> {
  const params = new URLSearchParams({ slug });
  if (category && category !== "ALL") params.set("category", category);
  if (previewToken) params.set("preview_token", previewToken);
  return fetchPublicJson(`/api/v1/public/site/events?${params.toString()}`);
}

export async function fetchPublicExams(
  slug: string,
  className?: string,
  term?: string,
  previewToken?: string | null
): Promise<{ schedules: PublicExamSchedule[]; exams: PublicCoreExam[] } | null> {
  const params = new URLSearchParams({ slug });
  if (className && className !== "ALL") params.set("class_name", className);
  if (term && term !== "ALL") params.set("term", term);
  if (previewToken) params.set("preview_token", previewToken);
  return fetchPublicJson(`/api/v1/public/site/exams?${params.toString()}`);
}

export async function fetchPublicMarksDistribution(
  slug: string,
  className?: string,
  previewToken?: string | null
): Promise<{ distributions: PublicMarksDistribution[] } | null> {
  const params = new URLSearchParams({ slug });
  if (className && className !== "ALL") params.set("class_name", className);
  if (previewToken) params.set("preview_token", previewToken);
  return fetchPublicJson(`/api/v1/public/site/marks-distribution?${params.toString()}`);
}

export async function fetchPublicLeadership(
  slug: string,
  category?: string,
  previewToken?: string | null
): Promise<{ members: PublicLeadershipMember[] } | null> {
  const params = new URLSearchParams({ slug });
  if (category && category !== "ALL") params.set("category", category);
  if (previewToken) params.set("preview_token", previewToken);
  return fetchPublicJson(`/api/v1/public/site/leadership?${params.toString()}`);
}
