"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { applicationApi, type Application, type ApplicationActivity, type Batch, type BatchSummary } from "@/lib/api";
import { formatDate, safeExternalUrl, scorePercent, titleCase } from "@/lib/format";
import { Icon } from "@/components/icons";
import { LiveBrowserPreview } from "@/components/live-browser-preview";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Modal, Pagination, Toast } from "@/components/ui";

function statusTone(status: string) { return status === "applied" || status === "confirmed" || status === "completed" ? "success" as const : status === "failed" ? "danger" as const : status === "needs_attention" || status === "partial" ? "warning" as const : status === "running" || status === "applying" || status === "queued" ? "accent" as const : "neutral" as const; }
const emptySummary: BatchSummary = { total_count: 0, successful_count: 0, attention_count: 0, failed_count: 0, active_count: 0, remaining_count: 0 };

function outcomeExplanation(status: string) {
  if (status === "applied" || status === "confirmed") return "The worker found credible evidence that the application was submitted.";
  if (status === "needs_attention") return "The result is uncertain. The worker could not prove whether the site submitted the application, so check the platform before retrying.";
  if (status === "failed") return "The worker did not confirm a submission and recorded an error. Review the reason below before retrying.";
  if (status === "manual_required") return "This application reached a step that needs you to finish it on the platform.";
  return "This is the latest recorded state for the application attempt.";
}

export default function ApplicationsPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [history, setHistory] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [batchPage, setBatchPage] = useState(1);
  const [batchPageSize, setBatchPageSize] = useState(6);
  const [batchPages, setBatchPages] = useState(0);
  const [batchTotal, setBatchTotal] = useState(0);
  const [batchSummary, setBatchSummary] = useState<BatchSummary>(emptySummary);
  const [activity, setActivity] = useState<ApplicationActivity | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(25);
  const [historyPages, setHistoryPages] = useState(0);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [retryTarget, setRetryTarget] = useState<Application | null>(null);
  const [detailsTarget, setDetailsTarget] = useState<Application | null>(null);
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryError, setRetryError] = useState("");
  const [retryAcknowledged, setRetryAcknowledged] = useState(false);
  const [toast, setToast] = useState("");

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true); setError("");
    try {
      const [batchPayload, historyPayload, activityPayload] = await Promise.all([
        applicationApi.batches({ page: batchPage, pageSize: batchPageSize }),
        applicationApi.list({ page: historyPage, pageSize: historyPageSize, status: filter }),
        applicationApi.activity(),
      ]);
      if (batchPayload.pages > 0 && batchPage > batchPayload.pages) setBatchPage(batchPayload.pages);
      else setBatches(batchPayload.items);
      if (historyPayload.pages > 0 && historyPage > historyPayload.pages) setHistoryPage(historyPayload.pages);
      else setHistory(historyPayload.items);
      setBatchPages(batchPayload.pages); setBatchTotal(batchPayload.total);
      setBatchSummary(batchPayload.summary ?? batchPayload.items.reduce<BatchSummary>((summary, batch) => ({
        total_count: summary.total_count + batch.total_count,
        successful_count: summary.successful_count + batch.successful_count,
        attention_count: summary.attention_count + batch.attention_count,
        failed_count: summary.failed_count + batch.failed_count,
        active_count: summary.active_count + (["queued", "running", "applying"].includes(batch.status) ? 1 : 0),
        remaining_count: summary.remaining_count + Math.max(0, batch.total_count - batch.completed_count),
      }), emptySummary));
      setHistoryPages(historyPayload.pages); setHistoryTotal(historyPayload.total);
      setActivity(activityPayload);
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load applications."); }
    finally { if (!quiet) setLoading(false); }
  }, [batchPage, batchPageSize, filter, historyPage, historyPageSize]);
  useEffect(() => { load(); }, [load]);
  const liveBatch = activity?.batch ?? null;
  const liveCurrent = activity?.current ?? null;
  const hasActive = Boolean(liveBatch) || batchSummary.active_count > 0 || batches.some((batch) => ["queued", "running", "applying"].includes(batch.status));
  useEffect(() => { if (!hasActive) return; const timer = window.setInterval(() => load(true), 2000); return () => window.clearInterval(timer); }, [hasActive, load]);

  const totals = useMemo(() => ({ total: batchSummary.total_count, successful: batchSummary.successful_count, attention: batchSummary.attention_count, failed: batchSummary.failed_count }), [batchSummary]);
  const livePercent = liveBatch?.total_count ? Math.round(liveBatch.completed_count / liveBatch.total_count * 100) : 0;
  const liveApplyUrl = safeExternalUrl(liveCurrent?.apply_url);

  function openRetry(item: Application) {
    setDetailsTarget(null);
    setRetryError("");
    setRetryAcknowledged(false);
    setRetryTarget(item);
  }

  async function confirmRetry() {
    if (!retryTarget) return;
    const uncertain = retryTarget.status === "needs_attention";
    if (uncertain && !retryAcknowledged) return;
    setRetryBusy(true); setRetryError("");
    try {
      const batch = await applicationApi.retry(retryTarget.id, uncertain);
      setRetryTarget(null); setRetryAcknowledged(false); setBatchPage(1); setHistoryPage(1);
      setToast(`Retry queued in headless batch #${batch.id}`);
      await load();
    } catch (reason) {
      setRetryError(reason instanceof Error ? reason.message : "Could not queue this retry.");
    } finally {
      setRetryBusy(false);
    }
  }

  return <main className="page-shell">
    <header className="page-header"><div><p className="eyebrow">AUDIT TRAIL</p><h1>Application control room.</h1><p className="page-lead">A job counts as applied only after the worker sees a credible confirmation. Everything else stays explicit.</p></div><Button variant="secondary" onClick={() => load()}><Icon name="refresh"/>Refresh</Button></header>
    {error && <ErrorState message={error} retry={() => load()}/>} 
    {loading ? <LoadingState label="Loading application history"/> : <>
      {liveBatch && <Card className="live-application-card" aria-live="polite">
        <div className="live-application-head">
          <div className="live-application-title">
            <span className="live-label"><span className="status-pulse"/>Live application worker</span>
            <h2>{liveCurrent?.title || `Batch #${liveBatch.id} is waiting to start`}</h2>
            <p>{liveCurrent ? <>{liveCurrent.company}{liveCurrent.location ? ` · ${liveCurrent.location}` : ""}</> : "The batch is queued and will begin when the worker is available."}</p>
          </div>
          <Badge tone="accent">{titleCase(liveCurrent?.status ?? liveBatch.status)}</Badge>
        </div>
        <div className="live-application-meta">
          <div><span>Platform</span><strong>{liveCurrent?.platform ? titleCase(liveCurrent.platform) : "Waiting"}</strong></div>
          <div><span>Browser</span><strong>{liveBatch.headless ? "Headless" : "Visible"}</strong></div>
          <div><span>Position</span><strong>{liveCurrent ? `${liveCurrent.position} of ${liveCurrent.total}` : `${liveBatch.completed_count} of ${liveBatch.total_count}`}</strong></div>
          <div><span>Queued batches</span><strong>{activity?.queued_batch_count ?? 0}</strong></div>
        </div>
        <div className="live-application-progress"><span><i style={{ width: `${livePercent}%` }}/></span><strong>{livePercent}%</strong></div>
        <div className="live-application-counts">
          <span><strong>{liveBatch.successful_count}</strong> confirmed</span>
          <span><strong>{liveBatch.attention_count}</strong> attention</span>
          <span><strong>{liveBatch.failed_count}</strong> failed</span>
          <span><strong>{liveBatch.pending_count}</strong> pending</span>
        </div>
        <LiveBrowserPreview key={String(liveBatch.id)} batchId={liveBatch.id} browserMode={liveBatch.headless ? "Headless" : "Visible"}/>
        <div className="live-application-latest">
          <span className="live-latest-icon"><Icon name="spark"/></span>
          <span><small>Latest status</small><strong>{liveCurrent?.message || (liveCurrent ? `${titleCase(liveCurrent.status)} ${liveCurrent.title}` : `Batch ${titleCase(liveBatch.status)}`)}</strong></span>
          {liveApplyUrl && <a className="button button-secondary button-sm" href={liveApplyUrl} target="_blank" rel="noreferrer"><Icon name="external"/>Open job</a>}
        </div>
      </Card>}
      <section className="metrics-grid application-metrics"><Card className="metric-card"><span className="metric-icon"><Icon name="send"/></span><span className="metric-label">Attempted</span><strong>{totals.total}</strong><small>across all batches</small></Card><Card className="metric-card"><span className="metric-icon success-icon"><Icon name="check"/></span><span className="metric-label">Confirmed</span><strong>{totals.successful}</strong><small>submission evidence found</small></Card><Card className="metric-card"><span className="metric-icon warning-icon"><Icon name="warning"/></span><span className="metric-label">Needs attention</span><strong>{totals.attention}</strong><small>paused safely for you</small></Card><Card className="metric-card"><span className="metric-icon danger-icon"><Icon name="close"/></span><span className="metric-label">Failed</span><strong>{totals.failed}</strong><small>recorded with a reason</small></Card></section>
      <section className="section-block"><div className="section-heading"><div><p className="eyebrow">BATCHES</p><h2>Worker progress</h2></div>{hasActive && <Badge tone="accent"><span className="status-pulse"/>Live · updates every 2s</Badge>}</div>
        {batches.length ? <div className="batch-grid">{batches.map((batch) => { const complete = batch.total_count ? Math.round(batch.completed_count / batch.total_count * 100) : 0; return <Card className="batch-card" key={batch.id}><div className="batch-top"><span><strong>Batch #{batch.id}</strong><small>{formatDate(batch.created_at)} · {batch.headless ? "Headless" : "Visible browser"}</small></span><Badge tone={statusTone(batch.status)}>{titleCase(batch.status)}</Badge></div><div className="batch-progress"><span><i style={{ width: `${complete}%` }}/></span><strong>{complete}%</strong></div><div className="batch-counts"><span><strong>{batch.successful_count}</strong> applied</span><span><strong>{batch.attention_count}</strong> attention</span><span><strong>{batch.failed_count}</strong> failed</span><span><strong>{Math.max(0, batch.total_count - batch.completed_count)}</strong> remaining</span></div></Card>; })}</div> : <Card><EmptyState icon="send" title="No application batches yet" copy="Select automation-ready jobs in Discover and queue your first controlled batch."/></Card>}
        {batchTotal > 0 && <Pagination
          page={batchPage} pages={batchPages} total={batchTotal} pageSize={batchPageSize}
          label="batches" pageSizeOptions={[6, 12, 24]} onPageChange={setBatchPage}
          onPageSizeChange={(next) => { setBatchPageSize(next); setBatchPage(1); }}
        />}
      </section>
      <section className="section-block"><div className="section-heading"><div><p className="eyebrow">RESULTS</p><h2>Submission history</h2></div><div className="segmented">{["all", "applied", "needs_attention", "failed"].map((item) => <button className={filter === item ? "active" : ""} key={item} onClick={() => { setFilter(item); setHistoryPage(1); }}>{titleCase(item)}</button>)}</div></div>
        <Card className="application-table">{history.length ? <><div className="application-head"><span>Role</span><span>Platform</span><span>Match</span><span>Result</span><span>Date</span><span>Actions</span></div>{history.map((item) => { const applyUrl = safeExternalUrl(item.apply_url); const canRetry = item.status === "failed" || item.status === "needs_attention"; return <div className="application-row" key={item.id}><span className="application-role"><span className="company-monogram">{item.company?.[0]?.toUpperCase() || "?"}</span><span><strong>{item.job_title}</strong><small>{item.company}</small></span></span><span>{titleCase(item.platform)}</span><span>{item.match_score != null ? `${scorePercent(item.match_score)}%` : "—"}</span><span><Badge tone={statusTone(item.status)}>{titleCase(item.status)}</Badge>{item.error && <small className="error-copy" title={item.error}>{item.error}</small>}</span><time>{formatDate(item.submitted_at ?? item.applied_at)}</time><span className="application-actions"><Button size="sm" variant="ghost" onClick={() => setDetailsTarget(item)}>Details</Button>{canRetry && <Button size="sm" variant="secondary" onClick={() => openRetry(item)}><Icon name="refresh"/>Retry</Button>}{applyUrl && <a className="icon-button subtle" href={applyUrl} target="_blank" rel="noreferrer" aria-label="Open job"><Icon name="external"/></a>}</span></div>; })}</> : <EmptyState icon="briefcase" title="No results in this view" copy="Completed or paused application attempts will appear here with their evidence."/>}</Card>
        {historyTotal > 0 && <Pagination
          page={historyPage} pages={historyPages} total={historyTotal} pageSize={historyPageSize}
          label="application results" onPageChange={setHistoryPage}
          onPageSizeChange={(next) => { setHistoryPageSize(next); setHistoryPage(1); }}
        />}
      </section>
      <Card className="truth-card"><span><Icon name="check"/></span><div><strong>What “confirmed” means</strong><p>A success page, application ID, confirmation message, or verifiable application record was detected. A clicked submit button alone is never enough.</p></div></Card>
    </>}
    <Modal
      open={Boolean(detailsTarget)}
      onClose={() => setDetailsTarget(null)}
      eyebrow="APPLICATION ATTEMPT"
      title={detailsTarget?.job_title ?? "Application details"}
      footer={<><Button variant="ghost" onClick={() => setDetailsTarget(null)}>Close</Button>{detailsTarget && (detailsTarget.status === "failed" || detailsTarget.status === "needs_attention") && <Button variant="secondary" onClick={() => openRetry(detailsTarget)}><Icon name="refresh"/>Retry</Button>}{safeExternalUrl(detailsTarget?.apply_url) && <a className="button button-primary" href={safeExternalUrl(detailsTarget?.apply_url) ?? undefined} target="_blank" rel="noreferrer"><Icon name="external"/>Open job</a>}</>}
    >
      {detailsTarget && <div className="application-detail">
        <div className="application-detail-status"><Badge tone={statusTone(detailsTarget.status)}>{titleCase(detailsTarget.status)}</Badge><p>{outcomeExplanation(detailsTarget.status)}</p></div>
        <dl className="application-detail-grid">
          <div><dt>Company</dt><dd>{detailsTarget.company || "—"}</dd></div>
          <div><dt>Platform</dt><dd>{titleCase(detailsTarget.platform)}</dd></div>
          <div><dt>Attempted</dt><dd>{formatDate(detailsTarget.submitted_at ?? detailsTarget.applied_at)}</dd></div>
          <div><dt>Match</dt><dd>{detailsTarget.match_score != null ? `${scorePercent(detailsTarget.match_score)}%` : "—"}</dd></div>
          <div><dt>Resume</dt><dd>{detailsTarget.resume_filename || "Not recorded"}</dd></div>
          <div><dt>Record</dt><dd>{detailsTarget.source === "batch" ? "Automated batch" : "Legacy application"}</dd></div>
        </dl>
        <section className={`application-detail-reason ${detailsTarget.error ? "has-error" : ""}`}>
          <span>{detailsTarget.error ? "Recorded reason" : "Confirmation evidence"}</span>
          <p>{detailsTarget.error || detailsTarget.confirmation || "No additional evidence was recorded for this attempt."}</p>
        </section>
        {detailsTarget.status === "needs_attention" && <div className="mini-alert"><Icon name="warning"/>Do not retry blindly: this status can mean the platform submitted the application but did not show confirmation.</div>}
      </div>}
    </Modal>
    <Modal
      open={Boolean(retryTarget)}
      onClose={() => { if (!retryBusy) { setRetryTarget(null); setRetryError(""); setRetryAcknowledged(false); } }}
      eyebrow="RETRY APPLICATION"
      title={`Retry ${retryTarget?.job_title ?? "this application"}?`}
      footer={<><Button variant="ghost" disabled={retryBusy} onClick={() => { setRetryTarget(null); setRetryError(""); setRetryAcknowledged(false); }}>Cancel</Button><Button loading={retryBusy} disabled={retryTarget?.status === "needs_attention" && !retryAcknowledged} onClick={confirmRetry}><Icon name="refresh"/>Queue retry</Button></>}
    >
      <p>This creates a new headless application batch using your active resume. The original attempt and its error remain in the audit history.</p>
      {retryTarget?.status === "needs_attention" && <div className="retry-warning"><div className="mini-alert"><Icon name="warning"/>The previous outcome is uncertain and may already have submitted. Check the platform&apos;s application history before retrying.</div><label className="check-line"><input type="checkbox" checked={retryAcknowledged} onChange={(event) => setRetryAcknowledged(event.target.checked)}/>I checked and want to make another attempt.</label></div>}
      {retryError && <div className="mini-alert"><Icon name="warning"/>{retryError}</div>}
    </Modal>
    {toast && <Toast message={toast} onClose={() => setToast("")}/>}
  </main>;
}
