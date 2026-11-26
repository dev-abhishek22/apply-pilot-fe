"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { jobsApi, resumeApi, searchApi, type Job, type Resume, type SearchRun } from "@/lib/api";
import { cn, safeExternalUrl, scorePercent, titleCase } from "@/lib/format";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, EmptyState, ErrorState, Field, LoadingState, Modal, Toast } from "@/components/ui";

const tabs = [
  ["recommended", "Recommended"], ["review", "Needs review"], ["manual", "Manual"],
  ["saved", "Saved"], ["queued", "Queued"], ["applying", "Applying"], ["attention", "Attention"],
  ["applied", "Applied"], ["failed", "Failed"], ["all", "All jobs"],
] as const;
type Tab = typeof tabs[number][0];
const platforms = ["linkedin", "naukri", "hirist", "wellfound", "indeed", "instahyre", "cutshort", "glassdoor"];
function unwrap<T>(payload: { items: T[] } | T[]) { return Array.isArray(payload) ? payload : payload.items; }
function tone(job: Job) { return job.recommendation_state === "recommended" ? "success" as const : job.recommendation_state === "needs_review" ? "warning" as const : job.recommendation_state === "manual_required" ? "info" as const : "neutral" as const; }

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
  const [searchOpen, setSearchOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [resumeId, setResumeId] = useState<string>("");
  const [runs, setRuns] = useState<SearchRun[]>([]);
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("all");
  const [minScore, setMinScore] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ limit: "100" });
    if (tab === "recommended") params.set("recommendation", "recommended");
    else if (tab === "review") params.set("recommendation", "needs_review");
    else if (tab === "manual") params.set("recommendation", "manual_required");
    else if (tab !== "all") params.set("review_status", tab === "attention" ? "needs_attention" : tab);
    if (platform !== "all") params.set("platform", platform);
    if (minScore) params.set("min_score", String(minScore / 100));
    try { const result = await jobsApi.list(params); const needle = query.trim().toLowerCase(); const visible = needle ? result.items.filter((job) => `${job.title} ${job.company} ${job.description ?? ""}`.toLowerCase().includes(needle)) : result.items; setJobs(visible); setTotal(visible.length); setSelected(new Set()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load jobs."); }
    finally { setLoading(false); }
  }, [tab, query, platform, minScore]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    Promise.all([resumeApi.list(), searchApi.list()]).then(([resumePayload, runPayload]) => {
      const resumeRows = unwrap(resumePayload); setResumes(resumeRows); setResumeId(String(resumeRows.find((item) => item.is_active)?.id ?? resumeRows[0]?.id ?? "")); setRuns(unwrap(runPayload));
    }).catch(() => undefined);
    const openId = new URLSearchParams(window.location.search).get("open");
    if (openId) jobsApi.get(openId).then(setDetail).catch(() => undefined);
  }, []);

  const eligibleSelected = useMemo(() => jobs.filter((job) => selected.has(String(job.id)) && job.apply_mode === "auto" && job.automation_ready && (job.recommendation_state === "recommended" || job.user_override)), [jobs, selected]);
  const toggleAll = () => setSelected(selected.size === jobs.length ? new Set() : new Set(jobs.map((job) => String(job.id))));
  async function updateJob(job: Job, body: Record<string, unknown>, message: string) {
    setBusy(true); setError("");
    try { const next = await jobsApi.update(job.id, body); setJobs((current) => current.map((item) => item.id === next.id ? next : item)); if (detail?.id === next.id) setDetail(next); setToast(message); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update this job."); }
    finally { setBusy(false); }
  }
  async function applyAnyway(job: Job) {
    setBusy(true);
    const blockers = Array.isArray(job.match_explanation?.blockers) ? job.match_explanation.blockers : [];
    if (job.apply_mode !== "auto" || blockers.length > 0 || job.recommendation_state === "manual_required" || job.recommendation_state === "excluded") { setBusy(false); setError("This job has a hard automation blocker. Resolve it or keep the job in the manual apply list."); return; }
    try { const next = await jobsApi.override(job.id); setDetail(next); setJobs((current) => current.map((item) => item.id === next.id ? next : item)); setToast(next.automation_ready ? "Soft mismatch override saved — this job can now be queued" : "Override saved; resolve the remaining readiness items before queueing"); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save override."); }
    finally { setBusy(false); }
  }
  async function queue() {
    if (!resumeId || !eligibleSelected.length) return;
    setBusy(true);
    try { const batch = await jobsApi.queue(eligibleSelected.map((job) => job.id), resumeId); setQueueOpen(false); setSelected(new Set()); setToast(`${eligibleSelected.length} job${eligibleSelected.length === 1 ? "" : "s"} queued in batch #${batch.id}`); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not create application batch."); }
    finally { setBusy(false); }
  }

  return <main className="page-shell jobs-page">
    <header className="page-header"><div><p className="eyebrow">OPPORTUNITY INBOX</p><h1>Discover and decide.</h1><p className="page-lead">Every job stays visible. Strong matches are ready; soft mismatches wait for your decision; external links stay manual.</p></div><div className="header-actions"><Button variant="secondary" onClick={() => setImportOpen(true)}><Icon name="plus"/>Save link</Button><Button onClick={() => setSearchOpen(true)}><Icon name="search"/>New search</Button></div></header>
    {runs.some((run) => run.status === "queued" || run.status === "running") && <Card className="active-run">{runs.filter((run) => run.status === "queued" || run.status === "running").slice(0, 1).map((run) => <Link key={run.id} href={`/searches/${run.id}`}><span className="spinner spinner-small"/><span><strong>Searching {run.platforms.length} platforms</strong><small>{run.keywords.join(", ")} · {run.discovered_count} discovered so far</small></span><span>View progress <Icon name="arrow"/></span></Link>)}</Card>}
    <div className="job-tabs" role="tablist">{tabs.map(([id, label]) => <button role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} key={id} onClick={() => setTab(id)}>{label}</button>)}</div>
    <Card className="job-toolbar"><div className="search-input"><Icon name="search"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, company or skill"/></div><select value={platform} onChange={(event) => setPlatform(event.target.value)}><option value="all">All platforms</option>{platforms.map((item) => <option key={item} value={item}>{titleCase(item)}</option>)}</select><label className="score-filter">Score ≥ <strong>{minScore}%</strong><input type="range" min="0" max="90" step="10" value={minScore} onChange={(event) => setMinScore(Number(event.target.value))}/></label><Button size="sm" variant="ghost" onClick={load}><Icon name="refresh"/></Button></Card>
    {error && <ErrorState message={error} retry={load}/>} 
    {selected.size > 0 && <div className="selection-bar"><span><strong>{selected.size}</strong> selected</span><span>{eligibleSelected.length} automation-ready · {selected.size - eligibleSelected.length} manual or blocked</span><Button size="sm" onClick={() => setQueueOpen(true)} disabled={!eligibleSelected.length}><Icon name="send"/>Review & queue</Button><Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button></div>}
    {loading ? <LoadingState label="Scoring opportunities"/> : jobs.length ? <Card className="jobs-list-card"><div className="job-list-head"><label><input type="checkbox" checked={selected.size === jobs.length && jobs.length > 0} onChange={toggleAll}/></label><span>{total} job{total === 1 ? "" : "s"}</span><span>Fit</span><span>Route</span><span>Status</span><span/></div>{jobs.map((job) => <article className={cn("job-row", selected.has(String(job.id)) && "selected")} key={job.id}>
      <label className="job-check"><input type="checkbox" checked={selected.has(String(job.id))} onChange={(event) => setSelected((current) => { const next = new Set(current); if (event.target.checked) next.add(String(job.id)); else next.delete(String(job.id)); return next; })}/></label>
      <button className="job-identity" onClick={() => setDetail(job)}><span className="company-monogram">{job.company?.[0]?.toUpperCase() || "?"}</span><span><strong>{job.title}</strong><small>{job.company} · {job.location || "Location not listed"}</small><span className="job-tags"><Badge tone={tone(job)}>{titleCase(job.recommendation_state)}</Badge>{job.posted_days_ago != null && <em>{job.posted_days_ago === 0 ? "Today" : `${job.posted_days_ago}d ago`}</em>}</span></span></button>
      <button className="score-cell" onClick={() => setDetail(job)}><span className={`score-orb score-${scorePercent(job.match_score) >= 75 ? "high" : scorePercent(job.match_score) >= 50 ? "mid" : "low"}`}>{scorePercent(job.match_score)}</span><small>match</small></button>
      <span className="route-cell"><Icon name={job.apply_mode === "auto" ? "spark" : "external"}/><span>{job.apply_mode === "auto" ? "Auto apply" : "External link"}</span></span>
      <Badge tone={job.review_status === "applied" ? "success" : job.review_status === "failed" || job.review_status === "needs_attention" ? "danger" : job.review_status === "queued" || job.review_status === "applying" ? "accent" : "neutral"}>{titleCase(job.review_status)}</Badge>
      <button className="icon-button subtle" onClick={() => setDetail(job)} aria-label="View job"><Icon name="chevron"/></button>
    </article>)}</Card> : <Card><EmptyState icon="briefcase" title="No jobs in this view" copy={tab === "recommended" ? "Run a search to collect opportunities that clear your match threshold." : "Nothing has reached this state yet."} action={<Button onClick={() => setSearchOpen(true)}><Icon name="search"/>Run cross-platform search</Button>}/></Card>}

    <JobDetail job={detail} busy={busy} onClose={() => setDetail(null)} onOverride={applyAnyway} onSave={(job) => updateJob(job, { user_decision: "save", review_status: "saved" }, "Job saved")} onDismiss={(job) => updateJob(job, { user_decision: "dismiss", review_status: "dismissed" }, "Job dismissed")} onQueue={(job) => { setSelected(new Set([String(job.id)])); setDetail(null); setQueueOpen(true); }}/>
    <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} onCreated={(run) => { setSearchOpen(false); setRuns((current) => [run, ...current]); setToast("Search queued — results will appear as platforms finish"); }}/>
    <ImportModal open={importOpen} onClose={() => setImportOpen(false)} onImported={(job) => { setImportOpen(false); setJobs((current) => [job, ...current]); setDetail(job); setToast("Job link saved for review"); }}/>
    <Modal open={queueOpen} onClose={() => setQueueOpen(false)} eyebrow="FINAL REVIEW" title={`Queue ${eligibleSelected.length} application${eligibleSelected.length === 1 ? "" : "s"}?`} footer={<><Button variant="ghost" onClick={() => setQueueOpen(false)}>Cancel</Button><Button loading={busy} onClick={queue} disabled={!resumeId || !eligibleSelected.length}><Icon name="send"/>Start headless batch</Button></>}>
      <div className="queue-summary"><div><span>{eligibleSelected.length}</span><p>ready to automate</p></div><div><span>{selected.size - eligibleSelected.length}</span><p>excluded from this batch</p></div></div><Field label="Active resume for this batch"><select className="input" value={resumeId} onChange={(event) => setResumeId(event.target.value)}><option value="">Choose an active resume</option>{resumes.filter((resume) => resume.is_active).map((resume) => <option value={String(resume.id)} key={resume.id}>{resume.original_filename} · active</option>)}</select></Field>{!resumes.some((resume) => resume.is_active) && <div className="mini-alert"><Icon name="warning"/><span>Activate a resume before applying. <Link href="/profile/resumes">Open resume library</Link></span></div>}<div className="safety-note"><Icon name="warning"/><div><strong>Every result stays visible</strong><p>CAPTCHA, login expiry, browser interruption, and uncertain final states are recorded as Needs attention.</p></div></div>
    </Modal>
    {toast && <Toast message={toast} onClose={() => setToast("")}/>} 
  </main>;
}

function JobDetail({ job, busy, onClose, onOverride, onSave, onDismiss, onQueue }: { job: Job | null; busy: boolean; onClose: () => void; onOverride: (job: Job) => void; onSave: (job: Job) => void; onDismiss: (job: Job) => void; onQueue: (job: Job) => void }) {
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
  const canQueue = job.apply_mode === "auto" && job.automation_ready && (job.recommendation_state === "recommended" || job.user_override);
  const applyUrl = safeExternalUrl(job.external_apply_url || job.apply_url || job.source_url);
  return <div className="drawer-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><aside className="job-drawer">
    <header className="drawer-head"><div><Badge tone={tone(job)}>{titleCase(job.recommendation_state)}</Badge><p>{titleCase(job.platform)}</p></div><button className="icon-button" onClick={onClose}><Icon name="close"/></button></header>
    <div className="drawer-scroll"><div className="job-title-block"><span className="company-monogram large">{job.company?.[0]?.toUpperCase()}</span><div><h2>{job.title}</h2><p>{job.company} · {job.location || "Location not listed"}</p><span>{job.salary || "Salary not listed"} {job.posted_days_ago != null ? `· ${job.posted_days_ago} days ago` : ""}</span></div><div className="detail-score"><strong>{score}</strong><small>match</small></div></div>
      {job.warning_reasons?.length > 0 && <section className="warning-panel"><div><Icon name="warning"/><strong>Review before applying</strong></div><ul>{job.warning_reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>{!job.user_override && canOverride && <Button size="sm" variant="secondary" loading={busy} onClick={() => onOverride(job)}>Accept soft mismatch & apply anyway</Button>}{job.user_override && <Badge tone="accent"><Icon name="check"/>Soft mismatch approved</Badge>}{!canOverride && !job.user_override && blockers.length > 0 && <p className="hard-blocker-copy">Resolve the listed blockers before queueing. Hard blockers cannot be overridden.</p>}</section>}
      <section className="detail-section"><p className="eyebrow">WHY THIS SCORE</p>{components.length ? <div className="score-breakdown">{components.map(([label, value]) => <div key={label}><span><strong>{label}</strong><small>{scorePercent(Number(value))}%</small></span><i><b style={{ width: `${scorePercent(Number(value))}%` }}/></i></div>)}</div> : <p className="muted-copy">The overall score is available; this source did not provide separate component scores.</p>}{Boolean(explanation.summary) && <p className="explanation-copy">{String(explanation.summary)}</p>}</section>
      {(matchedSkills.length || missingSkills.length) ? <section className="detail-section"><p className="eyebrow">SKILL SIGNALS</p>{matchedSkills.length ? <div className="skill-signals"><strong>Matched</strong><span>{matchedSkills.map((skill) => <Badge key={skill} tone="success">{skill}</Badge>)}</span></div> : null}{missingSkills.length ? <div className="skill-signals"><strong>Missing or unclear</strong><span>{missingSkills.map((skill) => <Badge key={skill}>{skill}</Badge>)}</span></div> : null}</section> : null}
      <section className="detail-section"><p className="eyebrow">ROLE DESCRIPTION</p><div className="job-description">{job.description || "The source did not provide a description. Open the original listing before deciding."}</div></section>
      <section className="detail-section source-box"><span><Icon name="link"/></span><div><strong>{job.apply_mode === "auto" ? "Supported apply path" : "Manual application required"}</strong><p>{job.apply_mode === "auto" ? "The worker can attempt this flow and record its final result." : "The destination is saved; open it when you are ready to complete the form."}</p></div>{applyUrl && <a href={applyUrl} target="_blank" rel="noreferrer" className="button button-secondary button-sm">Open source <Icon name="external"/></a>}</section>
    </div><footer className="drawer-footer"><Button variant="ghost" onClick={() => onDismiss(job)}>Dismiss</Button><Button variant="secondary" onClick={() => onSave(job)}><Icon name="bookmark"/>Save</Button>{canQueue ? <Button onClick={() => onQueue(job)}><Icon name="send"/>Queue application</Button> : applyUrl ? <a href={applyUrl} target="_blank" rel="noreferrer" className="button button-primary button-md">Apply manually <Icon name="external"/></a> : <Button disabled>No apply link</Button>}</footer>
  </aside></div>;
}

function SearchModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (run: SearchRun) => void }) {
  const [keywords, setKeywords] = useState("SDE 1, Backend Engineer, Full Stack Engineer"); const [location, setLocation] = useState("India"); const [selected, setSelected] = useState<string[]>(["linkedin", "naukri", "hirist"]); const [remote, setRemote] = useState(true); const [age, setAge] = useState(30); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit() { setBusy(true); setError(""); try { const run = await searchApi.create({ keywords: keywords.split(",").map((item) => item.trim()).filter(Boolean), location, platforms: selected, remote, max_age_days: age }); onCreated(run); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not start search."); } finally { setBusy(false); } }
  return <Modal open={open} onClose={onClose} eyebrow="DISCOVER" title="New cross-platform search" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!selected.length || !keywords.trim()} onClick={submit}><Icon name="search"/>Start search</Button></>}><div className="modal-form"><Field label="Roles or keywords" hint="Separate several searches with commas"><textarea className="input textarea" rows={3} value={keywords} onChange={(event) => setKeywords(event.target.value)}/></Field><div className="form-grid"><Field label="Location"><input className="input" value={location} onChange={(event) => setLocation(event.target.value)}/></Field><Field label="Posted within"><select className="input" value={age} onChange={(event) => setAge(Number(event.target.value))}><option value={1}>24 hours</option><option value={7}>7 days</option><option value={30}>30 days</option><option value={60}>60 days</option></select></Field></div><label className="check-line"><input type="checkbox" checked={remote} onChange={(event) => setRemote(event.target.checked)}/>Include remote roles</label><div className="field"><span className="field-label">Platforms</span><div className="choice-row platform-choices">{platforms.map((item) => <label className={`choice ${selected.includes(item) ? "selected" : ""}`} key={item}><input type="checkbox" checked={selected.includes(item)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, item] : current.filter((value) => value !== item))}/><span><Icon name="check"/>{titleCase(item)}</span></label>)}</div></div>{error && <div className="mini-alert"><Icon name="warning"/>{error}</div>}</div></Modal>;
}

function ImportModal({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: (job: Job) => void }) {
  const [url, setUrl] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit() { setBusy(true); setError(""); try { onImported(await jobsApi.importUrl(url)); setUrl(""); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not import this link."); } finally { setBusy(false); } }
  return <Modal open={open} onClose={onClose} eyebrow="MANUAL DISCOVERY" title="Save a job link" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!/^https?:\/\//.test(url)} onClick={submit}>Save link</Button></>}><div className="modal-form"><p>Paste a LinkedIn, Naukri, Hirist, company careers, or other job URL. ApplyPilot stores the source for manual review without fetching or submitting anything.</p><Field label="Job URL"><input className="input" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…"/></Field>{error && <div className="mini-alert"><Icon name="warning"/>{error}</div>}</div></Modal>;
}
