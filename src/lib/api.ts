export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:8000";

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
    response = await fetch(`${API_URL}${path}`, {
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
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
};

export type SearchRun = {
  id: number | string;
  status: "queued" | "running" | "completed" | "partial" | "failed" | "cancelled";
  keywords: string[];
  location?: string;
  platforms: string[];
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

export const authApi = {
  me: () => api<User>("/v1/auth/me"),
  signup: (body: { name: string; email: string; password: string }) =>
    api<User>("/v1/auth/signup", { method: "POST", body: JSON.stringify({ display_name: body.name, email: body.email, password: body.password }) }),
  login: (body: { email: string; password: string }) =>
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
  list: () => api<{ items: Resume[] } | Resume[]>("/v1/resumes"),
  upload: (form: FormData) => api<Resume>("/v1/resumes", { method: "POST", body: form }),
  activate: (id: number | string) =>
    api<Resume>(`/v1/resumes/${id}/activate`, { method: "POST" }),
  remove: (id: number | string) => api<void>(`/v1/resumes/${id}`, { method: "DELETE" }),
  downloadUrl: (id: number | string) => `${API_URL}/v1/resumes/${id}/download`,
};

export const connectionApi = {
  list: () => api<{ items: PlatformConnection[] } | PlatformConnection[]>("/v1/connections"),
  connect: (platform: string) =>
    api<{ id: number | string; status: string }>(`/v1/connections/${platform}/begin`, { method: "POST" }),
  verify: (platform: string) =>
    api<PlatformConnection>(`/v1/connections/${platform}/verify`, { method: "POST" }),
  disconnect: (platform: string) =>
    api<PlatformConnection>(`/v1/connections/${platform}/disconnect`, { method: "POST" }),
};

export const jobsApi = {
  list: async (params: URLSearchParams) => {
    const payload = await api<Paginated<Job> | Job[]>(`/v1/jobs?${params}`);
    return Array.isArray(payload) ? { items: payload, total: payload.length, page: 1, page_size: payload.length, pages: 1 } : payload;
  },
  get: (id: number | string) => api<Job>(`/v1/jobs/${id}`),
  update: (id: number | string, body: Record<string, unknown>) =>
    api<Job>(`/v1/jobs/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  override: (id: number | string) =>
    api<Job>(`/v1/jobs/${id}`, { method: "PATCH", body: JSON.stringify({ user_override: true, user_decision: "apply_anyway" }) }),
  importUrl: (url: string) =>
    api<Job>("/v1/jobs/import-url", { method: "POST", body: JSON.stringify({ url }) }),
  queue: (jobIds: Array<number | string>, resumeId?: number | string) =>
    api<Batch>("/v1/application-batches", {
      method: "POST",
      body: JSON.stringify({ job_ids: jobIds, resume_id: resumeId, headless: true }),
    }),
};

export const searchApi = {
  create: (body: Record<string, unknown>) =>
    api<SearchRun>("/v1/search-runs", { method: "POST", body: JSON.stringify(body) }),
  list: () => api<{ items: SearchRun[] } | SearchRun[]>("/v1/search-runs"),
  get: (id: number | string) => api<SearchRun>(`/v1/search-runs/${id}`),
};

export const applicationApi = {
  list: () => api<{ items: Application[] } | Application[]>("/v1/applications/history"),
  batches: () => api<{ items: Batch[] } | Batch[]>("/v1/application-batches"),
  retry: (id: number | string) =>
    api<Application>(`/v1/applications/${id}/retry`, { method: "POST" }),
};

export const dashboardApi = {
  stats: async () => {
    try { return await api<DashboardStats>("/v1/dashboard"); }
    catch (reason) {
      if (!(reason instanceof ApiError) || reason.status !== 404) throw reason;
      const [profile, connections, jobs, batches, applications, resumes, searches] = await Promise.all([
        profileApi.get(), connectionApi.list(), jobsApi.list(new URLSearchParams({ limit: "100" })),
        applicationApi.batches(), applicationApi.list(), resumeApi.list(), searchApi.list(),
      ]);
      const connectionRows = Array.isArray(connections) ? connections : connections.items;
      const batchRows = Array.isArray(batches) ? batches : batches.items;
      const applicationRows = Array.isArray(applications) ? applications : applications.items;
      const resumeRows = Array.isArray(resumes) ? resumes : resumes.items;
      const searchRows = Array.isArray(searches) ? searches : searches.items;
      const filled = [profile.headline, profile.location, profile.summary, profile.target_roles?.length, profile.skills?.length, profile.work_experiences?.length, profile.educations?.length].filter(Boolean).length;
      return {
        profile_completeness: Math.round(filled / 7 * 100), connected_platforms: connectionRows.filter((item) => item.status === "connected").length,
        strong_matches: jobs.items.filter((item) => item.recommendation_state === "recommended").length,
        manual_required: jobs.items.filter((item) => item.recommendation_state === "manual_required").length,
        queued: jobs.items.filter((item) => item.review_status === "queued" || item.review_status === "applying").length,
        applied: batchRows.reduce((sum, item) => sum + item.successful_count, 0),
        needs_attention: batchRows.reduce((sum, item) => sum + item.attention_count, 0), active_resume: resumeRows.find((item) => item.is_active),
        recent_jobs: jobs.items.slice(0, 6), recent_applications: applicationRows.slice(0, 4), active_searches: searchRows.filter((item) => item.status === "queued" || item.status === "running"),
      };
    }
  },
};

