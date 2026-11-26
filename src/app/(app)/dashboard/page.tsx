"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { dashboardApi, type DashboardStats, type Job } from "@/lib/api";
import { compactNumber, formatDate, scorePercent, titleCase } from "@/lib/format";
import { Icon, type IconName } from "@/components/icons";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState } from "@/components/ui";

const emptyStats: DashboardStats = {
  profile_completeness: 0, connected_platforms: 0, strong_matches: 0,
  manual_required: 0, queued: 0, applied: 0, needs_attention: 0,
};

function jobTone(job: Job) {
  if (job.recommendation_state === "recommended") return "success" as const;
  if (job.recommendation_state === "manual_required") return "warning" as const;
  return "neutral" as const;
}

export default function DashboardPage() {
  const today = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date()).toUpperCase();
  const [stats, setStats] = useState<DashboardStats>(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setStats(await dashboardApi.stats()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load your overview."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const metrics: Array<{ label: string; value: number; copy: string; icon: IconName; tone?: string }> = [
    { label: "Strong matches", value: stats.strong_matches, copy: "ready to review", icon: "spark", tone: "accent" },
    { label: "Manual apply", value: stats.manual_required, copy: "external destinations", icon: "external" },
    { label: "In queue", value: stats.queued, copy: "waiting or applying", icon: "clock" },
    { label: "Confirmed", value: stats.applied, copy: "applications recorded", icon: "check" },
  ];

  return (
    <main className="page-shell">
      <header className="page-header hero-header">
        <div><p className="eyebrow">{today}</p><h1>Your job search,<br/><span>under control.</span></h1><p className="page-lead">Review the signal, clear attention items, then let the worker handle the repetitive parts.</p></div>
        <div className="header-actions"><Button variant="secondary" onClick={load}><Icon name="refresh"/>Refresh</Button><Link href="/jobs" className="button button-primary button-md"><Icon name="search"/>Find jobs</Link></div>
      </header>
      {loading ? <LoadingState label="Building your overview"/> : error ? <ErrorState message={error} retry={load}/> : <>
        <section className="metrics-grid">
          {metrics.map((metric) => <Card key={metric.label} className={metric.tone === "accent" ? "metric-card metric-accent" : "metric-card"}><span className="metric-icon"><Icon name={metric.icon}/></span><span className="metric-label">{metric.label}</span><strong>{compactNumber(metric.value)}</strong><small>{metric.copy}</small></Card>)}
        </section>
        {stats.needs_attention > 0 && <section className="attention-banner"><span className="attention-icon"><Icon name="warning"/></span><div><strong>{stats.needs_attention} application{stats.needs_attention === 1 ? "" : "s"} need your input</strong><p>A required question, expired session or CAPTCHA paused the worker.</p></div><Link href="/applications" className="button button-secondary button-sm">Review now <Icon name="arrow"/></Link></section>}
        <section className="overview-grid">
          <div className="overview-main">
            <div className="section-heading"><div><p className="eyebrow">TOP SIGNAL</p><h2>Recent strong matches</h2></div><Link href="/jobs">View all <Icon name="arrow"/></Link></div>
            <Card className="table-card">
              {stats.recent_jobs?.length ? <div className="compact-jobs">{stats.recent_jobs.slice(0, 6).map((job) => <Link href={`/jobs?open=${job.id}`} key={job.id} className="compact-job"><span className="company-monogram">{job.company?.[0] ?? "?"}</span><span className="compact-job-copy"><strong>{job.title}</strong><small>{job.company} · {job.location || "Location not listed"}</small></span><Badge tone={jobTone(job)}>{titleCase(job.recommendation_state)}</Badge><span className="mini-score">{scorePercent(job.match_score)}%</span><Icon name="chevron"/></Link>)}</div> : <EmptyState icon="spark" title="No matches yet" copy="Run a search and your strongest opportunities will collect here." action={<Link href="/jobs" className="button button-secondary button-sm">Start a search</Link>}/>} 
            </Card>
          </div>
          <aside className="overview-side">
            <div className="section-heading"><div><p className="eyebrow">READINESS</p><h2>Workspace setup</h2></div></div>
            <Card className="readiness-card">
              <div className="completion-ring" style={{ "--progress": `${stats.profile_completeness || 0}%` } as React.CSSProperties}><span>{stats.profile_completeness || 0}%</span></div>
              <div><strong>Profile completeness</strong><p>A complete profile improves scoring and form answers.</p><Link href="/profile">Complete profile <Icon name="arrow"/></Link></div>
            </Card>
            <Card className="setup-list">
              <Link href="/profile/resumes"><span className="setup-icon"><Icon name="file"/></span><span><strong>{stats.active_resume ? stats.active_resume.original_filename : "Add a resume"}</strong><small>{stats.active_resume ? "Active resume" : "Required before applying"}</small></span><Icon name="chevron"/></Link>
              <Link href="/connections"><span className="setup-icon"><Icon name="link"/></span><span><strong>{stats.connected_platforms} platforms connected</strong><small>Verify login sessions</small></span><Icon name="chevron"/></Link>
            </Card>
          </aside>
        </section>
        <section className="overview-grid lower-grid">
          <div className="overview-main"><div className="section-heading"><div><p className="eyebrow">AUTOMATION</p><h2>Search activity</h2></div></div><Card className="activity-list">{stats.active_searches?.length ? stats.active_searches.map((run) => <Link key={run.id} href={`/searches/${run.id}`}><span className="status-pulse"/><span><strong>{run.keywords.join(", ")}</strong><small>{titleCase(run.status)} · {run.discovered_count} discovered · {run.recommended_count ?? run.matched_count ?? 0} recommended</small></span><Icon name="chevron"/></Link>) : <EmptyState icon="search" title="Nothing running" copy="Your next cross-platform search will show live progress here."/>}</Card></div>
          <aside className="overview-side"><div className="section-heading"><div><p className="eyebrow">RECENT</p><h2>Applications</h2></div><Link href="/applications">History <Icon name="arrow"/></Link></div><Card className="timeline-card">{stats.recent_applications?.length ? stats.recent_applications.slice(0, 4).map((item) => <div key={item.id} className="timeline-item"><span className={`timeline-dot status-${item.status}`}/><span><strong>{item.job_title}</strong><small>{item.company} · {titleCase(item.status)}</small></span><time>{formatDate(item.submitted_at ?? item.applied_at)}</time></div>) : <p className="muted-copy">Confirmed application events will appear here.</p>}</Card></aside>
        </section>
      </>}
    </main>
  );
}
