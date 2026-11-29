"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  formAnswerApi,
  type FormAnswer,
  type FormAnswerReviewStatus,
} from "@/lib/api";
import { formatDate, safeExternalUrl, titleCase } from "@/lib/format";
import { Icon } from "@/components/icons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Modal,
  Pagination,
  Toast,
} from "@/components/ui";

const platforms = [
  "all",
  "linkedin",
  "naukri",
  "hirist",
  "wellfound",
  "indeed",
  "instahyre",
  "cutshort",
  "glassdoor",
];

function reviewTone(status: string) {
  if (status === "approved" || status === "corrected") return "success" as const;
  if (status === "ignored") return "neutral" as const;
  return "warning" as const;
}

function outcomeTone(status: string) {
  if (status === "confirmed" || status === "applied") return "success" as const;
  if (status === "failed") return "danger" as const;
  if (status === "needs_attention" || status === "manual_required") return "warning" as const;
  return "neutral" as const;
}

function effectiveAnswer(item: FormAnswer) {
  return item.corrected_answer || item.answer || "";
}

export default function FormAnswersPage() {
  const [items, setItems] = useState<FormAnswer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pages, setPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [platform, setPlatform] = useState("all");
  const [reviewStatus, setReviewStatus] = useState("all");
  const [outcome, setOutcome] = useState("all");
  const [queryDraft, setQueryDraft] = useState("");
  const [query, setQuery] = useState("");
  const [reviewTarget, setReviewTarget] = useState<FormAnswer | null>(null);
  const [correctedAnswer, setCorrectedAnswer] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await formAnswerApi.list({
        page,
        pageSize,
        platform,
        applicationOutcome: outcome,
        reviewStatus,
        query,
      });
      if (payload.pages > 0 && page > payload.pages) {
        setPage(payload.pages);
        return;
      }
      setItems(payload.items);
      setPages(payload.pages);
      setTotal(payload.total);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load captured form answers.");
    } finally {
      setLoading(false);
    }
  }, [outcome, page, pageSize, platform, query, reviewStatus]);

  useEffect(() => { load(); }, [load]);

  const pageCounts = useMemo(() => ({
    unreviewed: items.filter((item) => item.review_status === "unreviewed").length,
    approved: items.filter((item) => item.review_status === "approved").length,
    corrected: items.filter((item) => item.review_status === "corrected").length,
  }), [items]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setQuery(queryDraft.trim());
  }

  function openReview(item: FormAnswer) {
    setReviewTarget(item);
    setCorrectedAnswer(effectiveAnswer(item));
    setReviewNotes(item.review_notes || "");
    setReviewError("");
  }

  async function saveReview(status: FormAnswerReviewStatus) {
    if (!reviewTarget) return;
    const correction = correctedAnswer.trim();
    if (status === "corrected" && !correction) {
      setReviewError("Enter the answer that should be used next time.");
      return;
    }
    setReviewBusy(true);
    setReviewError("");
    try {
      await formAnswerApi.review(reviewTarget.id, {
        review_status: status,
        corrected_answer: status === "corrected" ? correction : null,
        review_notes: reviewNotes.trim() || null,
      });
      setReviewTarget(null);
      setToast(
        status === "corrected"
          ? reviewTarget.reuse_eligible === false
            ? "Correction saved as audit history; this company-specific question will not auto-reuse"
            : "Corrected answer saved for future applications"
          : status === "approved"
            ? reviewTarget.reuse_eligible === false
              ? "Answer approved as audit history; this company-specific question will not auto-reuse"
              : "Answer approved for future applications"
            : status === "ignored"
              ? "Answer ignored"
              : "Answer returned to review",
      );
      await load();
    } catch (reason) {
      setReviewError(reason instanceof Error ? reason.message : "Could not save this review.");
    } finally {
      setReviewBusy(false);
    }
  }

  return <main className="page-shell">
    <header className="page-header">
      <div>
        <p className="eyebrow">ANSWER MEMORY</p>
        <h1>See what the worker filled.</h1>
        <p className="page-lead">Review each captured question, correct wrong answers, and approve reliable profile answers for future applications. Company-specific prompts remain audit-only.</p>
      </div>
      <Button variant="secondary" onClick={() => load()}><Icon name="refresh"/>Refresh</Button>
    </header>

    {error && <ErrorState message={error} retry={load}/>} 
    <Card className="answer-filter-card">
      <form className="answer-filters" onSubmit={submitSearch}>
        <label className="answer-query">
          <Icon name="search"/>
          <input value={queryDraft} onChange={(event) => setQueryDraft(event.target.value)} placeholder="Search captured questions" aria-label="Search captured questions"/>
        </label>
        <select value={platform} onChange={(event) => { setPlatform(event.target.value); setPage(1); }} aria-label="Filter by platform">
          {platforms.map((item) => <option value={item} key={item}>{item === "all" ? "All platforms" : titleCase(item)}</option>)}
        </select>
        <select value={reviewStatus} onChange={(event) => { setReviewStatus(event.target.value); setPage(1); }} aria-label="Filter by review status">
          <option value="all">All review states</option>
          <option value="unreviewed">Needs review</option>
          <option value="approved">Approved</option>
          <option value="corrected">Corrected</option>
          <option value="ignored">Ignored</option>
        </select>
        <select value={outcome} onChange={(event) => { setOutcome(event.target.value); setPage(1); }} aria-label="Filter by application outcome">
          <option value="all">All outcomes</option>
          <option value="confirmed">Confirmed</option>
          <option value="needs_attention">Needs attention</option>
          <option value="failed">Failed</option>
          <option value="manual_required">Manual required</option>
        </select>
        <Button type="submit" variant="secondary"><Icon name="search"/>Search</Button>
      </form>
    </Card>

    {!loading && <section className="answer-summary" aria-label="Current page review summary">
      <Card><span>History rows</span><strong>{total}</strong><small>matching these filters</small></Card>
      <Card><span>Needs review</span><strong>{pageCounts.unreviewed}</strong><small>on this page</small></Card>
      <Card><span>Approved</span><strong>{pageCounts.approved}</strong><small>on this page</small></Card>
      <Card><span>Corrected</span><strong>{pageCounts.corrected}</strong><small>on this page</small></Card>
    </section>}

    {loading ? <LoadingState label="Loading form-answer history"/> : <section className="section-block answer-history-section">
      <div className="section-heading"><div><p className="eyebrow">CAPTURED ANSWERS</p><h2>Question-by-question audit</h2></div></div>
      <Card className="answer-table">
        {items.length ? <>
          <div className="answer-table-head"><span>Job</span><span>Question and answer</span><span>Source</span><span>Outcome</span><span>Review</span><span>Actions</span></div>
          {items.map((item) => {
            const jobUrl = safeExternalUrl(item.job_url);
            const displayed = effectiveAnswer(item);
            return <div className="answer-table-row" key={item.id}>
              <span className="answer-job">
                <span className="company-monogram">{item.company?.[0]?.toUpperCase() || item.platform?.[0]?.toUpperCase() || "?"}</span>
                <span><strong>{item.job_title || `Job #${item.job_match_id}`}</strong><small>{item.company || titleCase(item.platform)} · {formatDate(item.created_at)}</small></span>
              </span>
              <span className="answer-copy">
                <strong>{item.question}</strong>
                {displayed ? <em className={item.corrected_answer ? "answer-corrected" : ""}>{displayed}</em> : <em className="answer-missing">No answer was available</em>}
                {item.corrected_answer && item.answer && item.answer !== item.corrected_answer && <small>Originally filled: {item.answer}</small>}
                {item.reuse_eligible === false && <small>Audit only · company-specific answer</small>}
              </span>
              <span className="answer-source"><strong>{titleCase(item.answer_source)}</strong><small>{titleCase(item.field_type)}</small></span>
              <span className="answer-outcome"><Badge tone={outcomeTone(item.application_outcome)}>{titleCase(item.application_outcome)}</Badge><small>Attempt {item.attempt_number}</small></span>
              <span><Badge tone={reviewTone(item.review_status)}>{item.review_status === "unreviewed" ? "Needs review" : titleCase(item.review_status)}</Badge></span>
              <span className="answer-actions"><Button size="sm" variant="secondary" onClick={() => openReview(item)}>Review</Button>{jobUrl && <a href={jobUrl} target="_blank" rel="noreferrer" className="icon-button subtle" aria-label="Open job"><Icon name="external"/></a>}</span>
            </div>;
          })}
        </> : <EmptyState icon="file" title="No form answers in this view" copy="Answers captured during future application attempts will appear here for review."/>}
      </Card>
      <Pagination
        page={page}
        pages={pages}
        total={total}
        pageSize={pageSize}
        label="captured answers"
        onPageChange={setPage}
        onPageSizeChange={(next) => { setPageSize(next); setPage(1); }}
      />
    </section>}

    <Modal
      open={Boolean(reviewTarget)}
      onClose={() => !reviewBusy && setReviewTarget(null)}
      eyebrow="FORM ANSWER REVIEW"
      title={reviewTarget?.question || "Review answer"}
      footer={<>
        {reviewTarget?.review_status !== "unreviewed" && <Button variant="ghost" disabled={reviewBusy} onClick={() => saveReview("unreviewed")}>Mark unreviewed</Button>}
        <Button variant="ghost" disabled={reviewBusy} onClick={() => saveReview("ignored")}>Ignore</Button>
        <Button variant="secondary" disabled={reviewBusy || !reviewTarget?.answer} onClick={() => saveReview("approved")}>Approve original</Button>
        <Button loading={reviewBusy} onClick={() => saveReview("corrected")}>Save correction</Button>
      </>}
    >
      {reviewTarget && <div className="answer-review-form">
        <div className="answer-review-context">
          <span><strong>{reviewTarget.job_title || `Job #${reviewTarget.job_match_id}`}</strong><small>{reviewTarget.company || titleCase(reviewTarget.platform)} · {titleCase(reviewTarget.platform)}</small></span>
          <Badge tone={outcomeTone(reviewTarget.application_outcome)}>{titleCase(reviewTarget.application_outcome)}</Badge>
        </div>
        <div className="answer-original"><span>Originally captured</span><p>{reviewTarget.answer || "No answer was available."}</p></div>
        <Field label="Correct answer" hint={reviewTarget.reuse_eligible === false ? "This company-specific correction stays in history and will not be reused for another employer." : "Saving a correction makes this the preferred answer for the same normalized question next time."}>
          <textarea className="input textarea" rows={5} value={correctedAnswer} onChange={(event) => setCorrectedAnswer(event.target.value)} placeholder="Enter the answer that should be used"/>
        </Field>
        <Field label="Review note" hint="Optional context for why this answer is correct.">
          <textarea className="input textarea" rows={3} value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} placeholder="Example: updated notice period on 27 Nov"/>
        </Field>
        {reviewError && <div className="inline-error"><Icon name="warning"/>{reviewError}</div>}
        <div className="safety-note"><Icon name="check"/><div><strong>History stays intact</strong><p>{reviewTarget.reuse_eligible === false ? "The original attempt and correction are preserved, but this employer-specific answer remains audit-only." : "The original attempt is preserved. Your correction is stored separately and becomes the answer memory used for future matching questions."}</p></div></div>
      </div>}
    </Modal>
    {toast && <Toast message={toast} onClose={() => setToast("")}/>} 
  </main>;
}
