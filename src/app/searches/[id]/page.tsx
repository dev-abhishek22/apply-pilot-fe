"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { searchApi, type SearchRun } from "@/lib/api";
import { formatDate, titleCase } from "@/lib/format";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, ErrorState, LoadingState } from "@/components/ui";

export default function SearchProgressPage() {
  const params = useParams<{ id: string }>();
  const [run, setRun] = useState<SearchRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async (quiet = false) => { if (!quiet) setLoading(true); setError(""); try { setRun(await searchApi.get(params.id)); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load this search."); } finally { if (!quiet) setLoading(false); } }, [params.id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!run || !["queued", "running"].includes(run.status)) return; const timer = window.setInterval(() => load(true), 2500); return () => window.clearInterval(timer); }, [run, load]);
  if (loading) return <main className="page-shell"><LoadingState label="Opening search progress"/></main>;
  if (error || !run) return <main className="page-shell"><ErrorState message={error || "Search not found"} retry={() => load()}/></main>;
  const active = run.status === "queued" || run.status === "running";
  const targetedCompanies = run.target_companies ?? [];
  const preferredKeywords = run.preferred_keywords ?? [];
  const excludedKeywords = run.excluded_keywords ?? [];
  return <main className="page-shell">
    <header className="page-header"><div><Link className="back-link" href={targetedCompanies.length ? "/companies" : "/jobs"}><Icon name="arrow"/>{targetedCompanies.length ? "Back to company search" : "Back to jobs"}</Link><p className="eyebrow">SEARCH RUN #{run.id}</p><h1>{run.keywords.join(" · ")}</h1><p className="page-lead">{run.location || "Any location"} · {run.platforms.length} platforms · maximum {run.max_results ?? 100} jobs · started {formatDate(run.started_at ?? run.created_at)}</p></div><Badge tone={run.status === "completed" ? "success" : run.status === "failed" ? "danger" : run.status === "partial" ? "warning" : "accent"}>{active && <span className="status-pulse"/>}{titleCase(run.status)}</Badge></header>
    {targetedCompanies.length > 0 && <Card className="search-company-scope"><span><Icon name="briefcase"/></span><div><p className="eyebrow">COMPANIES</p><div>{targetedCompanies.map((company) => <Badge key={company} tone="info">{company}</Badge>)}</div><small>Only listings matched to these companies are retained before profile scoring.</small></div></Card>}
    {(preferredKeywords.length > 0 || excludedKeywords.length > 0) && <Card className="search-company-scope"><span><Icon name="filter"/></span><div><p className="eyebrow">TECHNOLOGY FILTERS</p>{preferredKeywords.length > 0 && <div><strong>Keep any: </strong>{preferredKeywords.map((keyword) => <Badge key={`preferred-${keyword}`} tone="success">{keyword}</Badge>)}</div>}{excludedKeywords.length > 0 && <div><strong>Exclude: </strong>{excludedKeywords.map((keyword) => <Badge key={`excluded-${keyword}`} tone="danger">{keyword}</Badge>)}</div>}<small>Filters are matched against each job title, description, skills, and requirements before profile scoring.</small></div></Card>}
    <section className="search-hero"><Card><span><Icon name="search"/></span><div><strong>{run.discovered_count}</strong><small>jobs discovered</small></div></Card><Card><span><Icon name="spark"/></span><div><strong>{run.recommended_count ?? run.matched_count ?? 0}</strong><small>recommended</small></div></Card><Card><span><Icon name="clock"/></span><div><strong>{active ? "Live" : "Done"}</strong><small>{active ? "polling every 2.5s" : formatDate(run.finished_at)}</small></div></Card></section>
    <Card className="search-progress-card"><div className="section-heading"><div><p className="eyebrow">PLATFORMS</p><h2>{active ? "Searching your connected accounts" : "Platform results"}</h2></div>{active && <span className="spinner"/>}</div><div className="platform-progress">{run.platforms.map((platform, index) => { const detail = run.platform_progress?.find((item) => item.platform === platform); const status = detail?.status ?? (run.status === "completed" ? "completed" : run.status === "failed" ? "failed" : run.status === "partial" ? "partial" : index === 0 ? "running" : "queued"); return <div key={platform}><span className={`progress-platform status-${status}`}>{status === "completed" ? <Icon name="check"/> : status === "failed" || status === "partial" ? <Icon name="warning"/> : status === "running" ? <span className="spinner spinner-small"/> : <Icon name="clock"/>}</span><span><strong>{titleCase(platform)}</strong><small>{detail?.error || (detail ? `${detail.discovered_count} discovered` : status === "partial" ? "Run finished with incomplete platform data" : "No platform details recorded")}</small></span><Badge tone={status === "completed" ? "success" : status === "failed" ? "danger" : status === "partial" ? "warning" : status === "running" ? "accent" : "neutral"}>{titleCase(status)}</Badge></div>; })}</div></Card>
    {run.status === "failed" && <Card className="connection-note"><span><Icon name="warning"/></span><div><strong>The search stopped</strong><p>Check platform connections and start a new search. Jobs saved before the failure remain in your inbox.</p></div></Card>}
    <div className="center-actions"><Link href="/jobs" className="button button-primary button-lg">Review discovered jobs <Icon name="arrow"/></Link><Button variant="secondary" onClick={() => load()}><Icon name="refresh"/>Refresh</Button></div>
  </main>;
}
