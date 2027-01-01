// frontend/lib/recruitment-api.ts
import { resolveApiUrl } from "./api-client.ts";

export interface PublicVacancy {
  id: string;
  slug: string;
  title: string;
  title_bn?: string | null;
  department: string;
  employment_type: string;
  location?: string | null;
  compensation_note?: string | null;
  description: string;
  responsibilities?: string | null;
  required_qualifications?: string | null;
  preferred_qualifications?: string | null;
  deadline?: string | null;
  published_at?: string | null;
}

export interface AdminJobPosting extends PublicVacancy {
  status: "draft" | "published" | "closed" | "archived";
  screening_criteria: Record<string, unknown>;
  applicant_count: number;
  created_by_user_id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CandidateDocumentMeta {
  id: string;
  original_filename: string;
  detected_mime: string;
  file_size_bytes: number;
  sha256_checksum: string;
  scan_status: "pending_scan" | "clean" | "quarantined" | "rejected";
  retention_state: string;
  uploaded_at?: string | null;
  scanned_at?: string | null;
  download_allowed: boolean;
}

export interface ApplicationEventItem {
  id: string;
  event_type: string;
  from_status?: string | null;
  to_status?: string | null;
  actor_user_id?: string | null;
  actor_role?: string | null;
  note?: string | null;
  created_at?: string | null;
  metadata?: Record<string, unknown>;
}

export interface ScreeningRunItem {
  id: string;
  provider: string;
  model_name: string;
  prompt_version: string;
  rubric_version: string;
  status: "completed" | "unavailable" | "failed";
  advisory_only: boolean;
  overall_score?: number | null;
  recommendation_band: string;
  evidence_items: unknown[];
  missing_evidence: unknown[];
  confidence?: number | null;
  limitations?: string | null;
  prompt_injection_detected: boolean;
  raw_summary?: string | null;
  created_at?: string | null;
}

export interface InterviewEventItem {
  id: string;
  scheduled_at: string;
  timezone_name: string;
  mode: string;
  location_or_link?: string | null;
  interviewer_name?: string | null;
  status: string;
  notes?: string | null;
}

export interface AdminJobApplication {
  id: string;
  public_reference: string;
  job_posting_id?: string | null;
  job_title?: string | null;
  job_slug?: string | null;
  application_type: "vacancy" | "general_cv";
  desired_department?: string | null;
  candidate_name: string;
  candidate_email: string;
  candidate_phone: string;
  structured_answers?: Record<string, unknown>;
  cover_note?: string | null;
  consent_accepted: boolean;
  consent_version: string;
  status: string;
  human_contact_requested: boolean;
  automation_paused: boolean;
  is_anonymized: boolean;
  retention_expires_at?: string | null;
  submitted_at?: string | null;
  documents?: CandidateDocumentMeta[];
  events?: ApplicationEventItem[];
  screening_runs?: ScreeningRunItem[];
  interviews?: InterviewEventItem[];
}

export interface OmnichannelChannelStatus {
  channel: string;
  label: string;
  connected: boolean;
  status: string;
  supports_public_publishing: boolean;
  supports_inbound_sync: boolean;
  requires_human_approval: boolean;
  setup_note: string;
}

export interface OmnichannelDraftItem {
  id: string;
  title: string;
  content_type: string;
  body_en: string;
  body_bn?: string | null;
  media_urls: string[];
  target_channels: string[];
  channel_previews: Record<string, Record<string, unknown>>;
  publish_results: Record<string, { status: string; delivered: boolean; message: string }>;
  approval_status: string;
  scheduled_for?: string | null;
  created_at?: string | null;
}

export async function fetchPublicVacancies(
  slug: string,
  previewToken?: string | null
): Promise<PublicVacancy[]> {
  const qs = new URLSearchParams({ slug });
  if (previewToken) qs.set("preview_token", previewToken);
  try {
    const res = await fetch(resolveApiUrl(`/api/v1/public/careers/vacancies?${qs.toString()}`), {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.vacancies) ? (data.vacancies as PublicVacancy[]) : [];
  } catch {
    return [];
  }
}

export async function fetchPublicVacancyDetail(
  slug: string,
  jobSlug: string,
  previewToken?: string | null
): Promise<PublicVacancy | null> {
  const qs = new URLSearchParams({ slug });
  if (previewToken) qs.set("preview_token", previewToken);
  try {
    const res = await fetch(
      resolveApiUrl(`/api/v1/public/careers/vacancies/${encodeURIComponent(jobSlug)}?${qs.toString()}`),
      {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return (data?.vacancy as PublicVacancy) ?? null;
  } catch {
    return null;
  }
}
