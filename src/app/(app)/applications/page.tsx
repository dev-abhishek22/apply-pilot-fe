"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { applicationApi, type Application, type Batch } from "@/lib/api";
import { formatDate, safeExternalUrl, scorePercent, titleCase } from "@/lib/format";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState } from "@/components/ui";

function unwrap<T>(payload: { items: T[] } | T[]) { return Array.isArray(payload) ? payload : payload.items; }
function statusTone(status: string) { return status === "applied" || status === "confirmed" || status === "completed" ? "success" as const : status === "failed" ? "danger" as const : status === "needs_attention" || status === "partial" ? "warning" as const : status === "running" || status === "applying" || status === "queued" ? "accent" as const : "neutral" as const; }

export default function ApplicationsPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [history, setHistory] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true); setError("");
    try { const [batchPayload, historyPayload] = await Promise.all([applicationApi.batches(), applicationApi.list()]); setBatches(unwrap(batchPayload)); setHistory(unwrap(historyPayload)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load applications."); }
    finally { if (!quiet) setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const hasActive = batches.some((batch) => ["queued", "running", "applying"].includes(batch.status));
  useEffect(() => { if (!hasActive) return; const timer = window.setInterval(() => load(true), 3000); return () => window.clearInterval(timer); }, [hasActive, load]);

  const totals = useMemo(() => batches.reduce((sum, batch) => ({ total: sum.total + batch.total_count, successful: sum.successful + batch.successful_count, attention: sum.attention + batch.attention_count, failed: sum.failed + batch.failed_count }), { total: 0, successful: 0, attention: 0, failed: 0 }), [batches]);
  const visible = filter === "all" ? history : history.filter((item) => item.status === filter || (filter === "applied" && item.status === "confirmed"));

  return <main className="page-shell">
    <header className="page-header"><div><p className="eyebrow">AUDIT TRAIL</p><h1>Application control room.</h1><p className="page-lead">A job counts as applied only after the worker sees a credible confirmation. Everything else stays explicit.</p></div><Button variant="secondary" onClick={() => load()}><Icon name="refresh"/>Refresh</Button></header>
    {error && <ErrorState message={error} retry={() => load()}/>} 
    {loading ? <LoadingState label="Loading application history"/> : <>
      <section className="metrics-grid application-metrics"><Card className="metric-card"><span className="metric-icon"><Icon name="send"/></span><span className="metric-label">Attempted</span><strong>{totals.total}</strong><small>across all batches</small></Card><Card className="metric-card"><span className="metric-icon success-icon"><Icon name="check"/></span><span className="metric-label">Confirmed</span><strong>{totals.successful}</strong><small>submission evidence found</small></Card><Card className="metric-card"><span className="metric-icon warning-icon"><Icon name="warning"/></span><span className="metric-label">Needs attention</span><strong>{totals.attention}</strong><small>paused safely for you</small></Card><Card className="metric-card"><span className="metric-icon danger-icon"><Icon name="close"/></span><span className="metric-label">Failed</span><strong>{totals.failed}</strong><small>recorded with a reason</small></Card></section>
      <section className="section-block"><div className="section-heading"><div><p className="eyebrow">BATCHES</p><h2>Worker progress</h2></div>{hasActive && <Badge tone="accent"><span className="status-pulse"/>Live · updates every 3s</Badge>}</div>
        {batches.length ? <div className="batch-grid">{batches.slice(0, 6).map((batch) => { const complete = batch.total_count ? Math.round(batch.completed_count / batch.total_count * 100) : 0; return <Card className="batch-card" key={batch.id}><div className="batch-top"><span><strong>Batch #{batch.id}</strong><small>{formatDate(batch.created_at)} · {batch.headless ? "Headless" : "Visible browser"}</small></span><Badge tone={statusTone(batch.status)}>{titleCase(batch.status)}</Badge></div><div className="batch-progress"><span><i style={{ width: `${complete}%` }}/></span><strong>{complete}%</strong></div><div className="batch-counts"><span><strong>{batch.successful_count}</strong> applied</span><span><strong>{batch.attention_count}</strong> attention</span><span><strong>{batch.failed_count}</strong> failed</span><span><strong>{Math.max(0, batch.total_count - batch.completed_count)}</strong> remaining</span></div></Card>; })}</div> : <Card><EmptyState icon="send" title="No application batches yet" copy="Select automation-ready jobs in Discover and queue your first controlled batch."/></Card>}
      </section>
      <section className="section-block"><div className="section-heading"><div><p className="eyebrow">RESULTS</p><h2>Submission history</h2></div><div className="segmented">{["all", "applied", "needs_attention", "failed"].map((item) => <button className={filter === item ? "active" : ""} key={item} onClick={() => setFilter(item)}>{titleCase(item)}</button>)}</div></div>
        <Card className="application-table">{visible.length ? <><div className="application-head"><span>Role</span><span>Platform</span><span>Match</span><span>Result</span><span>Date</span><span/></div>{visible.map((item) => { const applyUrl = safeExternalUrl(item.apply_url); return <div className="application-row" key={item.id}><span className="application-role"><span className="company-monogram">{item.company?.[0]?.toUpperCase() || "?"}</span><span><strong>{item.job_title}</strong><small>{item.company}</small></span></span><span>{titleCase(item.platform)}</span><span>{item.match_score != null ? `${scorePercent(item.match_score)}%` : "—"}</span><span><Badge tone={statusTone(item.status)}>{titleCase(item.status)}</Badge>{item.error && <small className="error-copy">{item.error}</small>}</span><time>{formatDate(item.submitted_at ?? item.applied_at)}</time>{applyUrl ? <a className="icon-button subtle" href={applyUrl} target="_blank" rel="noreferrer" aria-label="Open job"><Icon name="external"/></a> : <span/>}</div>; })}</> : <EmptyState icon="briefcase" title="No results in this view" copy="Completed or paused application attempts will appear here with their evidence."/>}</Card>
      </section>
      <Card className="truth-card"><span><Icon name="check"/></span><div><strong>What “confirmed” means</strong><p>A success page, application ID, confirmation message, or verifiable application record was detected. A clicked submit button alone is never enough.</p></div></Card>
    </>}
  </main>;
}
