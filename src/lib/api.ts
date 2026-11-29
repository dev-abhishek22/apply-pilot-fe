export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:8000";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Keep browser API requests on the same loopback hostname as the dashboard.
 * Cookies set for localhost are not shared with 127.0.0.1 (and vice versa),
 * even though both names point to this Mac.
 */
export function getApiUrl() {
  if (typeof window === "undefined") return API_URL;

  try {
    const configured = new URL(API_URL);
    const dashboardHost = window.location.hostname.toLowerCase();
    if (
      LOOPBACK_HOSTS.has(dashboardHost) &&
      LOOPBACK_HOSTS.has(configured.hostname.toLowerCase())
    ) {
      configured.hostname = dashboardHost;
      return configured.toString().replace(/\/$/, "");
    }
  } catch {
    // A custom non-URL value will fail normally when fetch uses it below.
  }

  return API_URL;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type RequestOptions = RequestInit & { raw?: boolean };

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${getApiUrl()}${path}`, {
      ...options,
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "The local API is unavailable. Start the Python API and try again.",
      0,
    );
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = (await response.json()) as { detail?: string | { message?: string }; message?: string };
      message = typeof payload.detail === "string" ? payload.detail : payload.detail?.message ?? payload.message ?? message;
    } catch {
      // Keep the status-based message when the server did not return JSON.
    }
    throw new ApiError(message, response.status);
  }

  if (options.raw) return response as T;
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export type User = {
  id: number | string;
  email: string;
  name?: string;
  display_name?: string;
  is_active?: boolean;
  created_at?: string;
};

export type Skill = {
  id?: number | string;
  name: string;
  experience_months: number;
  proficiency: "beginner" | "intermediate" | "advanced" | "expert";
  is_primary: boolean;
  last_used_year?: number | null;
};

export type WorkExperience = {
  id?: number | string;
  company: string;
  title: string;
  employment_type?: string;
  location?: string;
  start_date?: string;
  end_date?: string | null;
  is_current?: boolean;
  description?: string;
};

export type Education = {
  id?: number | string;
  institution: string;
  degree: string;
  field_of_study?: string;
  start_year?: number | null;
  end_year?: number | null;
  grade?: string;
};

export type Certification = {
  id?: number | string;
  name: string;
  issuer?: string;
  issued_date?: string | null;
  expiry_date?: string | null;
  credential_url?: string;
};

export type Profile = {
  id?: number | string;
  phone: string;
  headline: string;
  summary: string;
  location: string;
  country?: string;
  gender?: string;
  date_of_birth?: string | null;
  total_experience_months: number;
  employment_status: string;
  notice_period_days?: number | null;
  current_ctc?: number | null;
  expected_ctc?: number | null;
  work_authorization?: string;
  requires_sponsorship?: boolean;
  target_roles: string[];
  preferred_locations: string[];
  remote_preference?: string;
  employment_types: string[];
  avoided_companies: string[];
  avoided_keywords: string[];
  min_match_score: number;
  experience_tolerance_months?: number;
  willing_to_relocate: boolean;
  skills: Skill[];
  work_experiences: WorkExperience[];
  educations: Education[];
  certifications: Certification[];
  completeness?: number;
};

export type Resume = {
  id: number | string;
  original_filename: string;
  file_size?: number;
  size_bytes?: number;
  uploaded_at?: string;
  created_at?: string;
  parse_status: "pending" | "processing" | "ready" | "parsed" | "failed";
  is_active: boolean;
  extracted_text?: string | null;
};

export type ResumeProfileImportPreview = {
  resume_id: number | string;
  original_filename: string;
  parse_status: Resume["parse_status"];
  contact: {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    links: string[];
  };
  basics: Partial<Pick<Profile,
    | "phone"
    | "headline"
    | "summary"
    | "location"
    | "country"
    | "total_experience_months"
  >>;
  skills: Skill[];
  work_experiences: WorkExperience[];
  educations: Education[];
  certifications: Certification[];
  warnings: string[];
};

export type ResumeProfileImportSelection = {
  basic_fields: string[];
  skill_names: string[];
  work_experience_indexes: number[];
  education_indexes: number[];
  certification_indexes: number[];
  basic_overrides?: Partial<ResumeProfileImportPreview["basics"]>;
  skill_overrides?: Record<string, Skill>;
  work_experience_overrides?: Record<number, WorkExperience>;
  education_overrides?: Record<number, Education>;
  certification_overrides?: Record<number, Certification>;
};

export type PlatformConnection = {
  id?: number | string;
  platform: string;
  status:
    | "not_connected"
    | "connecting"
    | "connected"
    | "expiring"
    | "expired"
    | "needs_attention"
    | "error";
  account_label?: string;
  last_verified_at?: string | null;
  last_search_at?: string | null;
  last_application_at?: string | null;
  capabilities?: string[] | Record<string, boolean>;
  last_error?: string | null;
};

export type Job = {
  id: number | string;
  platform: string;
  title: string;
  company: string;
  location?: string;
  salary?: string;
  description?: string;
  source_url?: string;
  apply_url?: string;
  external_apply_url?: string | null;
  apply_mode: "auto" | "external" | "unknown";
  match_score: number;
  role_score?: number;
  skill_score?: number;
  location_score?: number;
  experience_score?: number;
  experience_min?: number | null;
  experience_max?: number | null;
  posted_days_ago?: number | null;
  recommendation_state:
    | "recommended"
    | "needs_review"
    | "manual_required"
    | "excluded";
  automation_ready: boolean;
  warning_reasons: string[];
  matched_skills?: string[];
  missing_skills?: string[];
  match_explanation?: Record<string, unknown>;
  review_status:
    | "new"
    | "saved"
    | "manual_required"
    | "queued"
    | "applying"
    | "needs_attention"
    | "applied"
    | "failed"
    | "dismissed"
    | "expired";
  user_override?: boolean;
  notes?: string | null;
  first_seen_at?: string;
  created_at?: string;
  updated_at?: string;
};

export type JobCounts = {
  recommended: number;
  review: number;
  manual: number;
  saved: number;
  queued: number;
  applying: number;
  attention: number;
  applied: number;
  failed: number;
  dismissed: number;
  all: number;
};

export type BulkJobStatusResult = {
  updated_count: number;
  review_status: "dismissed" | "new";
};

export type Paginated<T, Summary = unknown> = {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
  summary?: Summary;
};

export type BatchSummary = {
  total_count: number;
  successful_count: number;
  attention_count: number;
  failed_count: number;
  active_count: number;
  remaining_count: number;
};

export type SearchRun = {
  id: number | string;
  status: "queued" | "running" | "completed" | "partial" | "failed" | "cancelled";
  keywords: string[];
  preferred_keywords?: string[];
  excluded_keywords?: string[];
  location?: string;
  platforms: string[];
  target_companies?: string[];
  max_results?: number;
  discovered_count: number;
  matched_count?: number;
  recommended_count?: number;
  created_at?: string;
  started_at?: string | null;
  finished_at?: string | null;
  platform_progress?: Array<{
    platform: string;
    status: string;
    discovered_count: number;
    error?: string | null;
  }>;
};

export type TargetCompany = {
  id: number | string;
  name: string;
  normalized_name?: string;
  source: "catalog" | "custom" | string;
  website?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type CompanyImportResult = {
  imported_count: number;
  skipped_count: number;
  total: number;
};

export type Application = {
  id: number | string;
  job_id?: number | string;
  job_title: string;
  company: string;
  platform: string;
  status: string;
  match_score?: number;
  submitted_at?: string | null;
  applied_at?: string | null;
  confirmation?: string | null;
  error?: string | null;
  apply_url?: string;
  resume_filename?: string;
  source?: "batch" | "legacy" | string;
};

export type FormAnswerReviewStatus =
  | "unreviewed"
  | "approved"
  | "corrected"
  | "ignored";

export type FormAnswer = {
  id: number | string;
  batch_id: number | string;
  batch_item_id: number | string;
  job_match_id: number | string;
  platform: string;
  question: string;
  normalized_question: string;
  answer?: string | null;
  answer_status: "answered" | "unanswered" | string;
  field_type: string;
  answer_source: string;
  confidence?: number | string | null;
  application_outcome: string;
  attempt_number: number;
  sequence_number: number;
  review_status: FormAnswerReviewStatus;
  corrected_answer?: string | null;
  review_notes?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
  job_title?: string | null;
  company?: string | null;
  job_url?: string | null;
  reuse_eligible?: boolean;
};

export type Batch = {
  id: number | string;
  status: string;
  resume_id?: number | string;
  headless?: boolean;
  total_count: number;
  completed_count: number;
  successful_count: number;
  attention_count: number;
  failed_count: number;
  created_at?: string;
};

export type ApplicationActivity = {
  batch: null | {
    id: number | string;
    resume_id?: number | string | null;
    status: string;
    headless: boolean;
    total_count: number;
    completed_count: number;
    successful_count: number;
    attention_count: number;
    failed_count: number;
    pending_count: number;
    created_at?: string | null;
    started_at?: string | null;
    finished_at?: string | null;
  };
  current: null | {
    event_id: number | string;
    batch_item_id: number | string;
    job_id: number | string;
    status: string;
    message?: string | null;
    platform: string;
    title: string;
    company: string;
    location?: string | null;
    apply_url?: string | null;
    position: number;
    total: number;
    started_at?: string | null;
  };
  queued_batch_count: number;
};

export type DashboardStats = {
  profile_completeness: number;
  connected_platforms: number;
  strong_matches: number;
  manual_required: number;
  queued: number;
  applied: number;
  needs_attention: number;
  active_resume?: Resume | null;
  recent_jobs?: Job[];
  recent_applications?: Application[];
  active_searches?: SearchRun[];
};

function normalizePage<T, Summary = unknown>(
  payload: Paginated<T, Summary> | T[],
  page = 1,
  pageSize = 25,
): Paginated<T, Summary> {
  if (!Array.isArray(payload)) return payload;
  return {
    items: payload,
    total: payload.length,
    page,
    page_size: pageSize,
    pages: payload.length ? 1 : 0,
  };
}

export const authApi = {
  me: () => api<User>("/v1/auth/me"),
  signup: (body: { name: string; email: string; password: string }) =>
    api<User>("/v1/auth/signup", { method: "POST", body: JSON.stringify({ display_name: body.name, email: body.email, password: body.password }) }),
  login: (body: { email: string; password: string; remember_me?: boolean }) =>
    api<User>("/v1/auth/login", { method: "POST", body: JSON.stringify(body) }),
  logout: () => api<void>("/v1/auth/logout", { method: "POST" }),
};

export const profileApi = {
  get: () => api<Profile>("/v1/profile"),
  update: (body: Partial<Profile>) =>
    api<Profile>("/v1/profile", { method: "PATCH", body: JSON.stringify({
      phone: body.phone, headline: body.headline, summary: body.summary, location: body.location,
      country: body.country, gender: body.gender, date_of_birth: body.date_of_birth,
      employment_status: body.employment_status, total_experience_months: body.total_experience_months,
      notice_period_days: body.notice_period_days, current_ctc: body.current_ctc, expected_ctc: body.expected_ctc,
      work_authorization: body.work_authorization, requires_sponsorship: body.requires_sponsorship,
      willing_to_relocate: body.willing_to_relocate, remote_preference: body.remote_preference,
      target_roles: body.target_roles, preferred_locations: body.preferred_locations,
      employment_types: body.employment_types, avoided_companies: body.avoided_companies,
      avoided_keywords: body.avoided_keywords, min_match_score: body.min_match_score,
      experience_tolerance_months: body.experience_tolerance_months,
    }) }),
  skills: (skills: Skill[]) =>
    api<Skill[]>("/v1/profile/skills", {
      method: "PUT",
      body: JSON.stringify(skills),
    }),
  experiences: (items: WorkExperience[]) =>
    api<WorkExperience[]>("/v1/profile/work-experiences", {
      method: "PUT",
      body: JSON.stringify(items.map((item) => ({ ...item,
        start_date: item.start_date?.length === 7 ? `${item.start_date}-01` : item.start_date,
        end_date: item.end_date?.length === 7 ? `${item.end_date}-01` : item.end_date,
      }))),
    }),
  educations: (items: Education[]) =>
    api<Education[]>("/v1/profile/educations", {
      method: "PUT",
      body: JSON.stringify(items),
    }),
  certifications: (items: Certification[]) =>
    api<Certification[]>("/v1/profile/certifications", {
      method: "PUT",
      body: JSON.stringify(items),
    }),
};

export const resumeApi = {
  list: async ({ page = 1, pageSize = 25 }: { page?: number; pageSize?: number } = {}) => {
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    return normalizePage(await api<Paginated<Resume> | Resume[]>(`/v1/resumes?${params}`), page, pageSize);
  },
  upload: (form: FormData) => api<Resume>("/v1/resumes", { method: "POST", body: form }),
  activate: (id: number | string) =>
    api<Resume>(`/v1/resumes/${id}/activate`, { method: "POST" }),
  remove: (id: number | string) => api<void>(`/v1/resumes/${id}`, { method: "DELETE" }),
  previewProfileImport: (id: number | string) =>
    api<ResumeProfileImportPreview>(`/v1/resumes/${id}/profile-import/preview`, { method: "POST" }),
  applyProfileImport: (id: number | string, body: ResumeProfileImportSelection) =>
    api<Profile>(`/v1/resumes/${id}/profile-import/apply`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  downloadUrl: (id: number | string) => `${getApiUrl()}/v1/resumes/${id}/download`,
};

export const connectionApi = {
  list: () => api<{ items: PlatformConnection[] } | PlatformConnection[]>("/v1/connections"),
  connect: (platform: string) =>
    api<{ id: number | string; status: string }>(`/v1/connections/${platform}/begin`, { method: "POST" }),
  verify: (platform: string) =>
    api<PlatformConnection>(`/v1/connections/${platform}/verify`, { method: "POST" }),
  cancel: (platform: string) =>
    api<PlatformConnection>(`/v1/connections/${platform}/cancel`, { method: "POST" }),
  disconnect: (platform: string) =>
    api<PlatformConnection>(`/v1/connections/${platform}/disconnect`, { method: "POST" }),
};

export const jobsApi = {
  counts: () => api<JobCounts>("/v1/jobs/counts"),
  list: async (params: URLSearchParams) => {
    const payload = await api<Paginated<Job> | Job[]>(`/v1/jobs?${params}`);
    return normalizePage(payload, Number(params.get("page") || 1), Number(params.get("page_size") || 25));
  },
  get: (id: number | string) => api<Job>(`/v1/jobs/${id}`),
  update: (id: number | string, body: Record<string, unknown>) =>
    api<Job>(`/v1/jobs/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  bulkStatus: (
    jobIds: Array<number | string>,
    action: "dismiss" | "restore",
  ) => api<BulkJobStatusResult>("/v1/jobs/bulk-status", {
    method: "POST",
    body: JSON.stringify({ job_ids: jobIds.map(Number), action }),
  }),
  override: (id: number | string) =>
    api<Job>(`/v1/jobs/${id}`, { method: "PATCH", body: JSON.stringify({ user_override: true, user_decision: "apply_anyway" }) }),
  importUrl: (url: string) =>
    api<Job>("/v1/jobs/import-url", { method: "POST", body: JSON.stringify({ url }) }),
  queue: (
    jobIds: Array<number | string>,
    resumeId?: number | string,
    approveNeedsReview = false,
  ) =>
    api<Batch>("/v1/application-batches", {
      method: "POST",
      body: JSON.stringify({
        job_ids: jobIds,
        resume_id: resumeId,
        headless: true,
        approve_needs_review: approveNeedsReview,
      }),
    }),
};

async function listCompanies({
    page = 1,
    pageSize = 25,
    query = "",
  }: {
    page?: number;
    pageSize?: number;
    query?: string;
  } = {}) {
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    });
    if (query.trim()) params.set("q", query.trim());
    return normalizePage(
      await api<Paginated<TargetCompany> | TargetCompany[]>(`/v1/companies?${params}`),
      page,
      pageSize,
    );
}

export const companyApi = {
  list: listCompanies,
  listAll: async ({ query = "", limit = 500 }: { query?: string; limit?: number } = {}) => {
    const pageSize = 100;
    const first = await listCompanies({ page: 1, pageSize, query });
    const lastPage = Math.min(first.pages, Math.ceil(limit / pageSize));
    const remaining = lastPage > 1
      ? await Promise.all(
        Array.from({ length: lastPage - 1 }, (_, index) =>
          listCompanies({ page: index + 2, pageSize, query }),
        ),
      )
      : [];
    return [first, ...remaining].flatMap((result) => result.items).slice(0, limit);
  },
  create: (name: string) =>
    api<TargetCompany>("/v1/companies", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  remove: (id: number | string) =>
    api<void>(`/v1/companies/${id}`, { method: "DELETE" }),
  importCsv: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api<CompanyImportResult>("/v1/companies/import", {
      method: "POST",
      body: form,
    });
  },
};

export const searchApi = {
  create: (body: Record<string, unknown>) =>
    api<SearchRun>("/v1/search-runs", { method: "POST", body: JSON.stringify(body) }),
  list: async ({ page = 1, pageSize = 25, status, active }: { page?: number; pageSize?: number; status?: string; active?: boolean } = {}) => {
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    if (status) params.set("status", status);
    if (active) params.set("active", "true");
    return normalizePage(await api<Paginated<SearchRun> | SearchRun[]>(`/v1/search-runs?${params}`), page, pageSize);
  },
  get: (id: number | string) => api<SearchRun>(`/v1/search-runs/${id}`),
};

export const applicationApi = {
  list: async ({ page = 1, pageSize = 25, status }: { page?: number; pageSize?: number; status?: string } = {}) => {
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    if (status && status !== "all") params.set("status", status);
    return normalizePage(await api<Paginated<Application> | Application[]>(`/v1/applications/history?${params}`), page, pageSize);
  },
  batches: async ({ page = 1, pageSize = 6 }: { page?: number; pageSize?: number } = {}) => {
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    return normalizePage<Batch, BatchSummary>(await api<Paginated<Batch, BatchSummary> | Batch[]>(`/v1/application-batches?${params}`), page, pageSize);
  },
  activity: () => api<ApplicationActivity>("/v1/application-batches/activity"),
  preview: (batchId: number | string) =>
    api<Response>(`/v1/application-batches/${batchId}/preview`, { raw: true }),
  retry: (id: number | string, acknowledgeUncertain = false) =>
    api<Batch>(`/v1/applications/${id}/retry`, {
      method: "POST",
      body: JSON.stringify({ acknowledge_uncertain: acknowledgeUncertain }),
    }),
};

export const formAnswerApi = {
  list: async ({
    page = 1,
    pageSize = 25,
    platform,
    applicationOutcome,
    reviewStatus,
    query,
  }: {
    page?: number;
    pageSize?: number;
    platform?: string;
    applicationOutcome?: string;
    reviewStatus?: string;
    query?: string;
  } = {}) => {
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    });
    if (platform && platform !== "all") params.set("platform", platform);
    if (applicationOutcome && applicationOutcome !== "all") {
      params.set("application_outcome", applicationOutcome);
    }
    if (reviewStatus && reviewStatus !== "all") {
      params.set("review_status", reviewStatus);
    }
    if (query?.trim()) params.set("q", query.trim());
    return normalizePage(
      await api<Paginated<FormAnswer> | FormAnswer[]>(`/v1/form-answers?${params}`),
      page,
      pageSize,
    );
  },
  review: (
    id: number | string,
    body: {
      review_status: FormAnswerReviewStatus;
      corrected_answer?: string | null;
      review_notes?: string | null;
    },
  ) => api<FormAnswer>(`/v1/form-answers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  }),
};

export const dashboardApi = {
  stats: async () => {
    try { return await api<DashboardStats>("/v1/dashboard"); }
    catch (reason) {
      if (!(reason instanceof ApiError) || reason.status !== 404) throw reason;
      const [profile, connections, jobs, batches, applications, resumes, searches] = await Promise.all([
        profileApi.get(), connectionApi.list(), jobsApi.list(new URLSearchParams({ page: "1", page_size: "100" })),
        applicationApi.batches({ page: 1, pageSize: 100 }), applicationApi.list({ page: 1, pageSize: 4 }), resumeApi.list({ page: 1, pageSize: 100 }), searchApi.list({ page: 1, pageSize: 100 }),
      ]);
      const connectionRows = Array.isArray(connections) ? connections : connections.items;
      const batchRows = batches.items;
      const applicationRows = applications.items;
      const resumeRows = resumes.items;
      const searchRows = searches.items;
      const filled = [profile.headline, profile.location, profile.summary, profile.target_roles?.length, profile.skills?.length, profile.work_experiences?.length, profile.educations?.length].filter(Boolean).length;
      return {
        profile_completeness: Math.round(filled / 7 * 100), connected_platforms: connectionRows.filter((item) => item.status === "connected").length,
        strong_matches: jobs.items.filter((item) => item.recommendation_state === "recommended").length,
        manual_required: jobs.items.filter((item) => item.recommendation_state === "manual_required").length,
        queued: jobs.items.filter((item) => item.review_status === "queued" || item.review_status === "applying").length,
        applied: batches.summary?.successful_count ?? batchRows.reduce((sum, item) => sum + item.successful_count, 0),
        needs_attention: batches.summary?.attention_count ?? batchRows.reduce((sum, item) => sum + item.attention_count, 0), active_resume: resumeRows.find((item) => item.is_active),
        recent_jobs: jobs.items.slice(0, 6), recent_applications: applicationRows.slice(0, 4), active_searches: searchRows.filter((item) => item.status === "queued" || item.status === "running"),
      };
    }
  },
};

