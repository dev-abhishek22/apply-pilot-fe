"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { applicationApi, connectionApi, jobsApi, resumeApi, searchApi, type ApplicationActivity, type Job, type JobCounts, type PlatformConnection, type Resume, type SearchRun } from "@/lib/api";
import { cn, formatDate, safeExternalUrl, scorePercent, titleCase } from "@/lib/format";
import { Icon } from "@/components/icons";
import { LiveBrowserPreview } from "@/components/live-browser-preview";
import { Badge, Button, Card, EmptyState, ErrorState, Field, LoadingState, Modal, Pagination, Toast } from "@/components/ui";

const tabs = [
  ["recommended", "Recommended"], ["review", "Needs review"], ["manual", "Manual"],
  ["saved", "Saved"], ["queued", "Queued"], ["applying", "Applying"], ["attention", "Attention"],
  ["applied", "Applied"], ["failed", "Failed"], ["dismissed", "Dismissed"], ["all", "All jobs"],
] as const;
type Tab = typeof tabs[number][0];
const tabDescriptions: Record<Tab, string> = {
  recommended: "Strong profile matches. Queue only rows marked automation-ready.",
  review: "Soft mismatches that need your decision before queueing.",
  manual: "External or unsupported forms that you must complete yourself.",
  saved: "Jobs you bookmarked to revisit later.",
  queued: "Jobs waiting for the local application worker.",
  applying: "Jobs the worker is currently attempting.",
  attention: "Uncertain or blocked attempts that need your inspection.",
  applied: "Applications with confirmed submission evidence.",
  failed: "Attempts that ended with a definite error and may be retried.",
  dismissed: "Jobs you chose not to pursue. Restore any job to reconsider it.",
  all: "Every discovered job, regardless of its current state.",
};
const platforms = ["linkedin", "naukri", "hirist", "wellfound", "indeed", "instahyre", "cutshort", "glassdoor"];
const platformLabels: Record<string, string> = { linkedin: "LinkedIn", naukri: "Naukri", hirist: "Hirist", wellfound: "Wellfound", indeed: "Indeed", instahyre: "Instahyre", cutshort: "Cutshort", glassdoor: "Glassdoor" };
function unwrap<T>(payload: { items: T[] } | T[]) { return Array.isArray(payload) ? payload : payload.items; }
function tone(job: Job) { return job.recommendation_state === "recommended" ? "success" as const : job.recommendation_state === "needs_review" ? "warning" as const : job.recommendation_state === "manual_required" ? "info" as const : "neutral" as const; }
function platformLabel(platform: string) { return platformLabels[platform.toLowerCase()] ?? titleCase(platform); }

const reviewReasonLabels: Record<string, string> = {
  low_match_score: "Below your preferred match score",
  title_mismatch: "Title differs from your target roles",
  seniority_stretch: "Seniority is above your target level",
  experience_stretch: "Required experience is above your range",
  missing_required_skills: "Some required skills are missing or unclear",
  avoided_role_keyword: "Contains a role keyword you avoid",
  avoided_company: "Company is on your review list",
  unknown_experience_requirement: "Experience requirement could not be confirmed",
  stale_job: "Older than your preferred posting age",
  unknown_posting_age: "Posting date could not be confirmed",
  missing_active_resume: "No active resume is available",
  platform_not_connected: "Platform session is not connected",
  missing_or_invalid_url: "The application link is missing or invalid",
  already_applied: "An application is already recorded",
  expired_job: "The job may no longer be active",
  hard_excluded_company: "Company is on your excluded list",
  external_application: "Application must be completed externally",
  unknown_application_flow: "The application flow is not supported yet",
};

function explanationValues(job: Job, key: "warnings" | "blockers") {
  const values = job.match_explanation?.[key];
  return Array.isArray(values) ? values.map(String).filter(Boolean) : [];
}

function jobBlockers(job: Job) {
  return explanationValues(job, "blockers");
}

function reviewReasons(job: Job) {
  const codes = Array.from(new Set([
    ...(job.warning_reasons ?? []),
    ...explanationValues(job, "warnings"),
    ...jobBlockers(job),
  ].map(String).filter(Boolean)));
  if (!codes.length) return ["Profile fit needs your approval"];
  return codes.map((code) => reviewReasonLabels[code] ?? titleCase(code));
}

const protectedJobStatuses = new Set([
  "queued", "running", "applying", "applied", "submitted", "confirmed", "manual_applied",
]);

function isQueueable(job: Job) {
  if (job.review_status === "dismissed" || protectedJobStatuses.has(job.review_status)) return false;
  if (job.apply_mode !== "auto" || !job.automation_ready || jobBlockers(job).length > 0) return false;
  return job.recommendation_state === "recommended" || job.user_override === true || job.recommendation_state === "needs_review";
}

function isDismissible(job: Job) {
  return !protectedJobStatuses.has(job.review_status);
}

function normalizeUtcTimestamp(value?: string) {
  if (!value) return undefined;
  return /(?:z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`;
}

function foundTimestamp(job: Job) {
  return normalizeUtcTimestamp(job.first_seen_at ?? job.created_at);
}

function formatFoundTime(value?: string) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return "";
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(parsed);
}

function exactDateTime(value?: string) {
  if (!value) return "Discovery time unavailable";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return "Discovery time unavailable";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}

export default function JobsPage() {
  const [tab, setTab] = useState<Tab>("recommended");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<Job | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [bulkAction, setBulkAction] = useState<"dismiss" | "restore" | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [resumeId, setResumeId] = useState<string>("");
  const [runs, setRuns] = useState<SearchRun[]>([]);
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("all");
  const [minScore, setMinScore] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pages, setPages] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [tabCounts, setTabCounts] = useState<Partial<JobCounts>>({});
  const [activity, setActivity] = useState<ApplicationActivity | null>(null);
  const activeBatch = activity?.batch ?? null;
  const activeJob = activity?.current ?? null;
  const hasActiveBatch = Boolean(activeBatch);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize), _revision: String(refreshKey) });
    if (tab === "recommended") params.set("recommendation", "recommended");
    else if (tab === "review") params.set("recommendation", "needs_review");
    else if (tab === "manual") params.set("recommendation", "manual_required");
    else if (tab !== "all") params.set("review_status", tab === "attention" ? "needs_attention" : tab);
    if (platform !== "all") params.set("platform", platform);
    if (minScore) params.set("min_score", String(minScore / 100));
    if (query.trim()) params.set("q", query.trim());
    try {
      const result = await jobsApi.list(params);
      if (result.pages > 0 && page > result.pages) { setPage(result.pages); return; }
      setJobs(result.items); setTotal(result.total); setPages(result.pages); setSelected(new Set());
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load jobs."); }
    finally { setLoading(false); }
  }, [tab, query, platform, minScore, page, pageSize, refreshKey]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setSelected(new Set()); }, [tab, query, platform, minScore, page, pageSize]);
  useEffect(() => { jobsApi.counts().then(setTabCounts).catch(() => undefined); }, [refreshKey]);
  useEffect(() => { applicationApi.activity().then(setActivity).catch(() => undefined); }, []);
  useEffect(() => {
    if (!hasActiveBatch) return;
    const timer = window.setInterval(async () => {
      try {
        const [next, counts] = await Promise.all([applicationApi.activity(), jobsApi.counts()]);
        setActivity(next);
        setTabCounts(counts);
        if (!next.batch) setRefreshKey((value) => value + 1);
      } catch { /* Keep the current snapshot during a transient polling failure. */ }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasActiveBatch]);
  useEffect(() => {
    Promise.all([resumeApi.list({ page: 1, pageSize: 100 }), searchApi.list({ page: 1, pageSize: 1, active: true })]).then(([resumePayload, runPayload]) => {
      const resumeRows = unwrap(resumePayload); setResumes(resumeRows); setResumeId(String(resumeRows.find((item) => item.is_active)?.id ?? resumeRows[0]?.id ?? "")); setRuns(runPayload.items);
    }).catch(() => undefined);
    const openId = new URLSearchParams(window.location.search).get("open");
    if (openId) jobsApi.get(openId).then(setDetail).catch(() => undefined);
  }, []);

  const queueableSelected = useMemo(
    () => jobs.filter((job) => selected.has(String(job.id)) && isQueueable(job)),
    [jobs, selected],
  );
  const reviewApprovalSelected = useMemo(
    () => queueableSelected.filter((job) => job.recommendation_state === "needs_review" && !job.user_override),
    [queueableSelected],
  );
  const selectedJobs = useMemo(
    () => jobs.filter((job) => selected.has(String(job.id))),
    [jobs, selected],
  );
  const dismissibleSelected = useMemo(
    () => selectedJobs.filter(isDismissible),
    [selectedJobs],
  );
  const canBulkDismiss = ["recommended", "review", "manual", "saved", "failed"].includes(tab);
  const toggleAll = () => setSelected(selected.size === jobs.length ? new Set() : new Set(jobs.map((job) => String(job.id))));
  async function updateJob(job: Job, body: Record<string, unknown>, message: string) {
    setBusy(true); setError("");
    try { const next = await jobsApi.update(job.id, body); if (detail?.id === next.id) setDetail(next); setToast(message); setRefreshKey((value) => value + 1); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update this job."); }
    finally { setBusy(false); }
  }
  async function applyAnyway(job: Job) {
    setBusy(true);
    const blockers = Array.isArray(job.match_explanation?.blockers) ? job.match_explanation.blockers : [];
    if (job.apply_mode !== "auto" || blockers.length > 0 || job.recommendation_state === "manual_required" || job.recommendation_state === "excluded") { setBusy(false); setError("This job has a hard automation blocker. Resolve it or keep the job in the manual apply list."); return; }
    try { const next = await jobsApi.override(job.id); setDetail(next); setToast(next.automation_ready ? "Soft mismatch override saved — this job can now be queued" : "Override saved; resolve the remaining readiness items before queueing"); setRefreshKey((value) => value + 1); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save override."); }
    finally { setBusy(false); }
  }
  async function queue() {
    if (!resumeId || !queueableSelected.length) return;
    setBusy(true);
    try {
      const batch = await jobsApi.queue(
        queueableSelected.map((job) => job.id),
        resumeId,
        reviewApprovalSelected.length > 0,
      );
      setQueueOpen(false); setSelected(new Set());
      setActivity({
        batch: { ...batch, headless: Boolean(batch.headless), pending_count: Math.max(0, batch.total_count - batch.completed_count) },
        current: null,
        queued_batch_count: 1,
      });
      setToast(`${queueableSelected.length} job${queueableSelected.length === 1 ? "" : "s"} queued in batch #${batch.id}`);
      setRefreshKey((value) => value + 1);
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not create application batch."); }
    finally { setBusy(false); }
  }
  async function updateSelectedStatus(action: "dismiss" | "restore") {
    const targetJobs = action === "dismiss" ? dismissibleSelected : selectedJobs;
    if (!targetJobs.length) return;
    setBusy(true); setError("");
    try {
      const result = await jobsApi.bulkStatus(targetJobs.map((job) => job.id), action);
      setBulkAction(null); setSelected(new Set()); setDetail(null);
      setToast(action === "dismiss"
        ? `${result.updated_count} job${result.updated_count === 1 ? "" : "s"} moved to Dismissed`
        : `${result.updated_count} job${result.updated_count === 1 ? "" : "s"} restored`);
      setRefreshKey((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `Could not ${action} the selected jobs.`);
    } finally {
      setBusy(false);
    }
  }
  async function restoreOne(job: Job) {
    setSelected(new Set([String(job.id)]));
    setBusy(true); setError("");
    try {
      await jobsApi.bulkStatus([job.id], "restore");
      setDetail(null); setSelected(new Set()); setToast("Job restored");
      setRefreshKey((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not restore this job.");
    } finally {
      setBusy(false);
    }
  }
  async function dismissOne(job: Job) {
    setBusy(true); setError("");
    try {
      await jobsApi.bulkStatus([job.id], "dismiss");
      setDetail(null); setSelected(new Set()); setToast("Job moved to Dismissed");
      setRefreshKey((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not dismiss this job.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="page-shell jobs-page">
    <header className="page-header"><div><p className="eyebrow">OPPORTUNITY INBOX</p><h1>Discover and decide.</h1><p className="page-lead">Every job stays visible. Strong matches are ready; soft mismatches wait for your decision; external links stay manual.</p></div><div className="header-actions"><Button variant="secondary" onClick={() => setImportOpen(true)}><Icon name="plus"/>Save link</Button><Button onClick={() => setSearchOpen(true)}><Icon name="search"/>New search</Button></div></header>
    {runs.some((run) => run.status === "queued" || run.status === "running") && <Card className="active-run">{runs.filter((run) => run.status === "queued" || run.status === "running").slice(0, 1).map((run) => <Link key={run.id} href={`/searches/${run.id}`}><span className="spinner spinner-small"/><span><strong>Searching {run.platforms.length} platforms</strong><small>{run.keywords.join(", ")} · {run.discovered_count} of up to {run.max_results ?? 100} jobs</small></span><span>View progress <Icon name="arrow"/></span></Link>)}</Card>}
    {activeBatch && <Card className="live-application-card jobs-live-application" aria-live="polite">
      <div className="live-application-head"><div className="live-application-title"><span className="live-label"><span className="status-pulse"/>Live application worker</span><h2>{activeJob?.title || `Batch #${activeBatch.id} is waiting to start`}</h2><p>{activeJob ? <>{activeJob.company}{activeJob.location ? ` · ${activeJob.location}` : ""}</> : "The current job will appear here as soon as the worker starts."}</p></div><Badge tone="accent">{titleCase(activeJob?.status ?? activeBatch.status)}</Badge></div>
      <div className="live-application-meta"><div><span>Platform</span><strong>{activeJob?.platform ? platformLabel(activeJob.platform) : "Waiting"}</strong></div><div><span>Browser</span><strong>{activeBatch.headless ? "Headless" : "Visible"}</strong></div><div><span>Position</span><strong>{activeJob ? `${activeJob.position} of ${activeJob.total}` : `${activeBatch.completed_count} of ${activeBatch.total_count}`}</strong></div><div><span>Remaining</span><strong>{activeBatch.pending_count}</strong></div></div>
      <div className="live-application-progress"><span><i style={{ width: `${activeBatch.total_count ? Math.round(activeBatch.completed_count / activeBatch.total_count * 100) : 0}%` }}/></span><strong>{activeBatch.total_count ? Math.round(activeBatch.completed_count / activeBatch.total_count * 100) : 0}%</strong></div>
      <LiveBrowserPreview key={String(activeBatch.id)} batchId={activeBatch.id} browserMode={activeBatch.headless ? "Headless" : "Visible"}/>
      <div className="live-application-latest"><span className="live-latest-icon"><Icon name="spark"/></span><span><small>Current activity</small><strong>{activeJob?.message || `Batch ${titleCase(activeBatch.status)}`}</strong></span><Link className="button button-secondary button-sm" href="/applications">Full details <Icon name="arrow"/></Link></div>
    </Card>}
    <div className="job-tabs" role="tablist">{tabs.map(([id, label]) => <button role="tab" aria-selected={tab === id} aria-label={`${label}, ${tabCounts[id] ?? 0} jobs`} className={tab === id ? "active" : ""} key={id} onClick={() => { setTab(id); setPage(1); setSelected(new Set()); }}><span>{label}</span><em className="job-tab-count">{tabCounts[id] ?? "—"}</em></button>)}</div>
    <div className="job-tab-guide"><span><strong>{tabs.find(([id]) => id === tab)?.[1]}</strong>{tabDescriptions[tab]}</span>{["attention", "applied", "failed"].includes(tab) && <Link href="/applications">View attempt details <Icon name="arrow"/></Link>}</div>
    <Card className="job-toolbar"><div className="search-input"><Icon name="search"/><input value={query} onChange={(event) => { setSelected(new Set()); setQuery(event.target.value); setPage(1); }} placeholder="Search title, company or skill"/></div><select value={platform} onChange={(event) => { setSelected(new Set()); setPlatform(event.target.value); setPage(1); }}><option value="all">All platforms</option>{platforms.map((item) => <option key={item} value={item}>{platformLabel(item)}</option>)}</select><label className="score-filter">Score ≥ <strong>{minScore}%</strong><input type="range" min="0" max="90" step="10" value={minScore} onChange={(event) => { setSelected(new Set()); setMinScore(Number(event.target.value)); setPage(1); }}/></label><Button size="sm" variant="ghost" onClick={() => setRefreshKey((value) => value + 1)}><Icon name="refresh"/></Button></Card>
    {error && <ErrorState message={error} retry={load}/>} 
    {selected.size > 0 && <div className="selection-bar"><span><strong>{selected.size}</strong> selected</span>{tab === "dismissed" ? <><span>Restore selected jobs to their matching view.</span><Button size="sm" variant="secondary" onClick={() => setBulkAction("restore")}><Icon name="refresh"/>Restore selected</Button></> : <><span>{queueableSelected.length} queueable{reviewApprovalSelected.length > 0 ? ` · ${reviewApprovalSelected.length} need approval` : ""} · {selected.size - queueableSelected.length} manual or blocked</span><Button size="sm" onClick={() => setQueueOpen(true)} disabled={!queueableSelected.length}><Icon name="send"/>Review & queue</Button>{canBulkDismiss && <Button size="sm" variant="secondary" onClick={() => setBulkAction("dismiss")} disabled={!dismissibleSelected.length}><Icon name="trash"/>Dismiss {dismissibleSelected.length} selected</Button>}</>}<Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button></div>}
    {loading ? <LoadingState label="Scoring opportunities"/> : jobs.length ? <Card className="jobs-list-card"><div className={cn("job-list-head", tab === "review" && "has-review-reason")}><label><input type="checkbox" aria-label="Select all jobs on this page" title="Select all jobs on this page" checked={selected.size === jobs.length && jobs.length > 0} onChange={toggleAll}/></label><span>{total} job{total === 1 ? "" : "s"}</span><span>Source</span><span>Fit</span><span>Route</span><span>Status</span>{tab === "review" && <span>Why review</span>}<span>Found</span><span/></div>{jobs.map((job) => {
      const reasons = reviewReasons(job);
      const foundAt = foundTimestamp(job);
      return <article className={cn("job-row", tab === "review" && "has-review-reason", selected.has(String(job.id)) && "selected")} key={job.id}>
        <label className="job-check"><input type="checkbox" checked={selected.has(String(job.id))} onChange={(event) => setSelected((current) => { const next = new Set(current); if (event.target.checked) next.add(String(job.id)); else next.delete(String(job.id)); return next; })}/></label>
        <button className="job-identity" onClick={() => setDetail(job)}><span className="company-monogram">{job.company?.[0]?.toUpperCase() || "?"}</span><span><strong>{job.title}</strong><small>{job.company} · {job.location || "Location not listed"}</small><span className="job-tags"><Badge tone={tone(job)}>{titleCase(job.recommendation_state)}</Badge>{job.posted_days_ago != null && <em>{job.posted_days_ago === 0 ? "Today" : `${job.posted_days_ago}d ago`}</em>}</span></span></button>
        <span className="job-source"><i aria-hidden="true"/><strong>{platformLabel(job.platform || "unknown")}</strong></span>
        <button className="score-cell" onClick={() => setDetail(job)}><span className={`score-orb score-${scorePercent(job.match_score) >= 75 ? "high" : scorePercent(job.match_score) >= 50 ? "mid" : "low"}`}>{scorePercent(job.match_score)}</span><small>match</small></button>
        <span className="route-cell"><Icon name={job.apply_mode === "auto" ? "spark" : "external"}/><span>{job.apply_mode === "auto" ? "Auto apply" : "External link"}</span></span>
        <Badge tone={job.review_status === "applied" ? "success" : job.review_status === "failed" || job.review_status === "needs_attention" ? "danger" : job.review_status === "queued" || job.review_status === "applying" ? "accent" : "neutral"}>{titleCase(job.review_status)}</Badge>
        {tab === "review" && <span className="review-reason-cell" title={reasons.join(" · ")}><Icon name="warning"/><span>{reasons[0]}{reasons.length > 1 ? ` +${reasons.length - 1}` : ""}</span></span>}
        <time className="found-cell" dateTime={foundAt} title={exactDateTime(foundAt)}><strong>{formatDate(foundAt)}</strong><small>{formatFoundTime(foundAt)}</small></time>
        <button className="icon-button subtle" onClick={() => setDetail(job)} aria-label="View job"><Icon name="chevron"/></button>
      </article>;
    })}</Card> : <Card><EmptyState icon="briefcase" title={tab === "dismissed" ? "No dismissed jobs" : "No jobs in this view"} copy={tab === "recommended" ? "Run a search to collect opportunities that clear your match threshold." : tab === "dismissed" ? "Jobs you dismiss from Recommended or another decision view will appear here." : "Nothing has reached this state yet."} action={tab === "dismissed" ? undefined : <Button onClick={() => setSearchOpen(true)}><Icon name="search"/>Run cross-platform search</Button>}/></Card>}
    {!loading && total > 0 && <Pagination
      page={page} pages={pages} total={total} pageSize={pageSize} label="jobs"
      onPageChange={(next) => { setSelected(new Set()); setPage(next); }}
      onPageSizeChange={(next) => { setSelected(new Set()); setPageSize(next); setPage(1); }}
    />}

    <JobDetail job={detail} busy={busy} onClose={() => setDetail(null)} onOverride={applyAnyway} onSave={(job) => updateJob(job, { user_decision: "save", review_status: "saved" }, "Job saved")} onDismiss={dismissOne} onRestore={restoreOne} onQueue={(job) => { setSelected(new Set([String(job.id)])); setDetail(null); setQueueOpen(true); }}/>
    <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} onCreated={(run) => { setSearchOpen(false); setRuns((current) => [run, ...current]); setToast("Search queued — results will appear as platforms finish"); }}/>
    <ImportModal open={importOpen} onClose={() => setImportOpen(false)} onImported={(job) => { setImportOpen(false); setTab("saved"); setPage(1); setRefreshKey((value) => value + 1); setDetail(job); setToast("Job link saved for review"); }}/>
    <Modal open={queueOpen} onClose={() => setQueueOpen(false)} eyebrow="FINAL REVIEW" title={`Queue ${queueableSelected.length} application${queueableSelected.length === 1 ? "" : "s"}?`} footer={<><Button variant="ghost" onClick={() => setQueueOpen(false)}>Cancel</Button><Button loading={busy} onClick={queue} disabled={!resumeId || !queueableSelected.length}><Icon name="send"/>Start headless batch</Button></>}>
      <div className="queue-summary"><div><span>{queueableSelected.length}</span><p>ready to automate</p></div><div><span>{selected.size - queueableSelected.length}</span><p>excluded from this batch</p></div></div>{reviewApprovalSelected.length > 0 && <div className="review-approval-note"><Icon name="warning"/><div><strong>Approve {reviewApprovalSelected.length} Needs review decision{reviewApprovalSelected.length === 1 ? "" : "s"}</strong><p>Starting this batch records “Apply anyway” for these soft mismatches. Hard blockers and manual applications remain excluded.</p></div></div>}<Field label="Active resume for this batch"><select className="input" value={resumeId} onChange={(event) => setResumeId(event.target.value)}><option value="">Choose an active resume</option>{resumes.filter((resume) => resume.is_active).map((resume) => <option value={String(resume.id)} key={resume.id}>{resume.original_filename} · active</option>)}</select></Field>{!resumes.some((resume) => resume.is_active) && <div className="mini-alert"><Icon name="warning"/><span>Activate a resume before applying. <Link href="/profile/resumes">Open resume library</Link></span></div>}<div className="safety-note"><Icon name="warning"/><div><strong>Every result stays visible</strong><p>CAPTCHA, login expiry, browser interruption, and uncertain final states are recorded as Needs attention.</p></div></div>
    </Modal>
    <Modal open={Boolean(bulkAction)} onClose={() => !busy && setBulkAction(null)} eyebrow={bulkAction === "restore" ? "RESTORE JOBS" : "DISMISS JOBS"} title={bulkAction === "restore" ? `Restore ${selectedJobs.length} selected job${selectedJobs.length === 1 ? "" : "s"}?` : `Dismiss ${dismissibleSelected.length} selected job${dismissibleSelected.length === 1 ? "" : "s"}?`} footer={<><Button variant="ghost" onClick={() => setBulkAction(null)} disabled={busy}>Cancel</Button><Button variant={bulkAction === "dismiss" ? "danger" : "secondary"} loading={busy} onClick={() => bulkAction && updateSelectedStatus(bulkAction)}>{bulkAction === "restore" ? <><Icon name="refresh"/>Restore jobs</> : <><Icon name="trash"/>Dismiss jobs</>}</Button></>}>
      <p>{bulkAction === "restore" ? "These jobs will leave Dismissed and return to their profile-matching views." : <>These jobs will be removed from Recommended and moved to the Dismissed tab. You can restore them later.{selectedJobs.length > dismissibleSelected.length ? ` ${selectedJobs.length - dismissibleSelected.length} active or applied job${selectedJobs.length - dismissibleSelected.length === 1 ? " was" : "s were"} excluded from this action.` : ""}</>}</p>
    </Modal>
    {toast && <Toast message={toast} onClose={() => setToast("")}/>} 
  </main>;
}

function JobDetail({ job, busy, onClose, onOverride, onSave, onDismiss, onRestore, onQueue }: { job: Job | null; busy: boolean; onClose: () => void; onOverride: (job: Job) => void; onSave: (job: Job) => void; onDismiss: (job: Job) => void; onRestore: (job: Job) => void; onQueue: (job: Job) => void }) {
  if (!job) return null;
  const score = scorePercent(job.match_score);
  const explanation = job.match_explanation ?? {};
  const components = ([
    ["Role", job.role_score ?? explanation.role_score],
    ["Skills", job.skill_score ?? explanation.skill_score],
    ["Location", job.location_score ?? explanation.location_score],
    ["Experience", job.experience_score ?? explanation.experience_score],
  ] as Array<[string, unknown]>).filter(([, value]) => value !== undefined && value !== null && value !== "" && Number.isFinite(Number(value)));
  const matchedSkills = job.matched_skills ?? (Array.isArray(explanation.matched_skills) ? explanation.matched_skills.map(String) : []);
  const missingSkills = job.missing_skills ?? (Array.isArray(explanation.missing_skills) ? explanation.missing_skills.map(String) : []);
  const blockers = Array.isArray(explanation.blockers) ? explanation.blockers : [];
  const canOverride = job.apply_mode === "auto" && blockers.length === 0 && job.recommendation_state === "needs_review";
  const canQueue = isQueueable(job);
  const applyUrl = safeExternalUrl(job.external_apply_url || job.apply_url || job.source_url);
  return <div className="drawer-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><aside className="job-drawer">
    <header className="drawer-head"><div><Badge tone={tone(job)}>{titleCase(job.recommendation_state)}</Badge><p>{platformLabel(job.platform)}</p></div><button className="icon-button" onClick={onClose}><Icon name="close"/></button></header>
    <div className="drawer-scroll"><div className="job-title-block"><span className="company-monogram large">{job.company?.[0]?.toUpperCase()}</span><div><h2>{job.title}</h2><p>{job.company} · {job.location || "Location not listed"}</p><span>{job.salary || "Salary not listed"} {job.posted_days_ago != null ? `· ${job.posted_days_ago} days ago` : ""}</span></div><div className="detail-score"><strong>{score}</strong><small>match</small></div></div>
      {job.warning_reasons?.length > 0 && <section className="warning-panel"><div><Icon name="warning"/><strong>Review before applying</strong></div><ul>{job.warning_reasons.map((reason) => <li key={reason}>{reviewReasonLabels[reason] ?? titleCase(reason)}</li>)}</ul>{!job.user_override && canOverride && <Button size="sm" variant="secondary" loading={busy} onClick={() => onOverride(job)}>Accept soft mismatch & apply anyway</Button>}{job.user_override && <Badge tone="accent"><Icon name="check"/>Soft mismatch approved</Badge>}{!canOverride && !job.user_override && blockers.length > 0 && <p className="hard-blocker-copy">Resolve the listed blockers before queueing. Hard blockers cannot be overridden.</p>}</section>}
      <section className="detail-section"><p className="eyebrow">WHY THIS SCORE</p>{components.length ? <div className="score-breakdown">{components.map(([label, value]) => <div key={label}><span><strong>{label}</strong><small>{scorePercent(Number(value))}%</small></span><i><b style={{ width: `${scorePercent(Number(value))}%` }}/></i></div>)}</div> : <p className="muted-copy">The overall score is available; this source did not provide separate component scores.</p>}{Boolean(explanation.summary) && <p className="explanation-copy">{String(explanation.summary)}</p>}</section>
      {(matchedSkills.length || missingSkills.length) ? <section className="detail-section"><p className="eyebrow">SKILL SIGNALS</p>{matchedSkills.length ? <div className="skill-signals"><strong>Matched</strong><span>{matchedSkills.map((skill) => <Badge key={skill} tone="success">{skill}</Badge>)}</span></div> : null}{missingSkills.length ? <div className="skill-signals"><strong>Missing or unclear</strong><span>{missingSkills.map((skill) => <Badge key={skill}>{skill}</Badge>)}</span></div> : null}</section> : null}
      <section className="detail-section"><p className="eyebrow">ROLE DESCRIPTION</p><div className="job-description">{job.description || "The source did not provide a description. Open the original listing before deciding."}</div></section>
      <section className="detail-section source-box"><span><Icon name="link"/></span><div><strong>{job.apply_mode === "auto" ? "Supported apply path" : "Manual application required"}</strong><p>{job.apply_mode === "auto" ? "The worker can attempt this flow and record its final result." : "The destination is saved; open it when you are ready to complete the form."}</p></div>{applyUrl && <a href={applyUrl} target="_blank" rel="noreferrer" className="button button-secondary button-sm">Open source <Icon name="external"/></a>}</section>
    </div><footer className="drawer-footer">{job.review_status === "dismissed" ? <Button onClick={() => onRestore(job)} loading={busy}><Icon name="refresh"/>Restore job</Button> : <>{isDismissible(job) && <Button variant="ghost" onClick={() => onDismiss(job)}>Dismiss</Button>}<Button variant="secondary" onClick={() => onSave(job)}><Icon name="bookmark"/>Save</Button>{canQueue ? <Button onClick={() => onQueue(job)}><Icon name="send"/>{job.recommendation_state === "needs_review" && !job.user_override ? "Review & queue" : "Queue application"}</Button> : applyUrl ? <a href={applyUrl} target="_blank" rel="noreferrer" className="button button-primary button-md">Apply manually <Icon name="external"/></a> : <Button disabled>No apply link</Button>}</>}</footer>
  </aside></div>;
}

function SearchModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (run: SearchRun) => void }) {
  const [keywords, setKeywords] = useState("SDE 1, Backend Engineer, Full Stack Engineer"); const [preferredKeywords, setPreferredKeywords] = useState("Node.js, TypeScript, JavaScript, Python, NestJS, Express.js"); const [excludedKeywords, setExcludedKeywords] = useState("Java"); const [location, setLocation] = useState("India"); const [connectedPlatforms, setConnectedPlatforms] = useState<string[]>([]); const [selected, setSelected] = useState<string[]>([]); const [connectionsLoading, setConnectionsLoading] = useState(false); const [connectionsError, setConnectionsError] = useState(""); const [remote, setRemote] = useState(true); const [age, setAge] = useState(30); const [maxResults, setMaxResults] = useState(100); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    let active = true;
    let knownConnected: string[] = [];
    let selectionInitialized = false;
    async function loadConnections() {
      setConnectionsLoading(true); setConnectionsError("");
      try {
        const rows = unwrap<PlatformConnection>(await connectionApi.list());
        if (!active) return;
        const connected = new Set(rows.filter((item) => item.status === "connected").map((item) => item.platform.toLowerCase()));
        const available = platforms.filter((platform) => connected.has(platform));
        setConnectedPlatforms(available);
        setSelected((current) => {
          const hadAllKnownSelected = !selectionInitialized || knownConnected.every((platform) => current.includes(platform));
          const retained = current.filter((platform) => available.includes(platform));
          return hadAllKnownSelected ? available : retained;
        });
        knownConnected = available;
        selectionInitialized = true;
      } catch (reason) {
        if (!active) return;
        setConnectedPlatforms([]); setSelected([]);
        setConnectionsError(reason instanceof Error ? reason.message : "Could not check platform connections.");
        knownConnected = [];
        selectionInitialized = true;
      } finally {
        if (active) setConnectionsLoading(false);
      }
    }
    loadConnections();
    window.addEventListener("focus", loadConnections);
    return () => { active = false; window.removeEventListener("focus", loadConnections); };
  }, [open]);
  async function submit() { const split = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean); setBusy(true); setError(""); try { const run = await searchApi.create({ keywords: split(keywords), preferred_keywords: split(preferredKeywords), excluded_keywords: split(excludedKeywords), location, platforms: selected, remote, max_age_days: age, max_results: maxResults }); onCreated(run); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not start search."); } finally { setBusy(false); } }
  return <Modal open={open} onClose={onClose} eyebrow="DISCOVER" title="New cross-platform search" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={connectionsLoading || !selected.length || !keywords.trim()} onClick={submit}><Icon name="search"/>Start search</Button></>}><div className="modal-form"><Field label="Roles or keywords" hint="These are the searches sent to each platform. Separate them with commas."><textarea className="input textarea" rows={3} value={keywords} onChange={(event) => setKeywords(event.target.value)}/></Field><div className="form-grid"><Field label="Preferred technologies" hint="Keep a job when at least one appears in its title or description. Leave blank to allow any stack."><textarea className="input textarea" rows={2} value={preferredKeywords} onChange={(event) => setPreferredKeywords(event.target.value)} placeholder="Node.js, TypeScript, Python"/></Field><Field label="Exclude technologies" hint="Drop a job when any appears. Java does not exclude JavaScript."><textarea className="input textarea" rows={2} value={excludedKeywords} onChange={(event) => setExcludedKeywords(event.target.value)} placeholder="Java, Spring Boot"/></Field></div><div className="form-grid"><Field label="Location"><input className="input" value={location} onChange={(event) => setLocation(event.target.value)}/></Field><Field label="Posted within"><select className="input" value={age} onChange={(event) => setAge(Number(event.target.value))}><option value={1}>24 hours</option><option value={7}>7 days</option><option value={30}>30 days</option><option value={60}>60 days</option></select></Field></div><Field label="Maximum jobs" hint="Caps the best unique jobs saved for this search (1–500)."><input className="input" type="number" min={1} max={500} step={1} value={maxResults} onChange={(event) => setMaxResults(Math.min(500, Math.max(1, Number(event.target.value) || 1)))}/></Field><label className="check-line"><input type="checkbox" checked={remote} onChange={(event) => setRemote(event.target.checked)}/>Include remote roles</label><div className="field"><span className="field-label">Connected platforms</span>{connectionsLoading ? <div className="mini-alert"><span className="spinner spinner-small"/>Checking connected platforms…</div> : connectionsError ? <div className="mini-alert"><Icon name="warning"/><span>{connectionsError} <Link href="/connections">Open connections</Link></span></div> : connectedPlatforms.length ? <div className="choice-row platform-choices">{connectedPlatforms.map((item) => <label className={`choice ${selected.includes(item) ? "selected" : ""}`} key={item}><input type="checkbox" checked={selected.includes(item)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, item] : current.filter((value) => value !== item))}/><span><Icon name="check"/>{platformLabel(item)}</span></label>)}</div> : <div className="mini-alert"><Icon name="warning"/><span>No platforms are connected. <Link href="/connections">Connect a platform</Link> before searching.</span></div>}</div>{error && <div className="mini-alert"><Icon name="warning"/>{error}</div>}</div></Modal>;
}

function ImportModal({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: (job: Job) => void }) {
  const [url, setUrl] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit() { setBusy(true); setError(""); try { onImported(await jobsApi.importUrl(url)); setUrl(""); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not import this link."); } finally { setBusy(false); } }
  return <Modal open={open} onClose={onClose} eyebrow="MANUAL DISCOVERY" title="Save a job link" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!/^https?:\/\//.test(url)} onClick={submit}>Save link</Button></>}><div className="modal-form"><p>Paste a LinkedIn, Naukri, Hirist, company careers, or other job URL. ApplyPilot stores the source for manual review without fetching or submitting anything.</p><Field label="Job URL"><input className="input" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…"/></Field>{error && <div className="mini-alert"><Icon name="warning"/>{error}</div>}</div></Modal>;
}
