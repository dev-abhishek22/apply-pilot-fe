"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { resumeApi, type Resume } from "@/lib/api";
import { formatBytes, formatDate } from "@/lib/format";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Modal, Toast } from "@/components/ui";

function rows(payload: { items: Resume[] } | Resume[]) {
  return Array.isArray(payload) ? payload : payload.items;
}

export default function ResumesPage() {
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [remove, setRemove] = useState<Resume | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setItems(rows(await resumeApi.list())); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load resumes."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function upload(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return setError("Resume files must be smaller than 10 MB.");
    setBusy(true); setError("");
    const form = new FormData(); form.append("file", file);
    try { await resumeApi.upload(form); setToast("Resume uploaded and ready to parse"); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Upload failed."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  async function activate(item: Resume) {
    setBusy(true); setError("");
    try { await resumeApi.activate(item.id); setToast(`${item.original_filename} is now active`); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not activate this resume."); }
    finally { setBusy(false); }
  }

  async function confirmRemove() {
    if (!remove) return;
    setBusy(true);
    try { await resumeApi.remove(remove.id); setRemove(null); setToast("Resume deleted"); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete this resume."); }
    finally { setBusy(false); }
  }

  return <main className="page-shell">
    <header className="page-header"><div><p className="eyebrow">PROFILE · RESUMES</p><h1>Your resume library.</h1><p className="page-lead">Keep several versions, choose one active default, and select a different version before each batch.</p></div><Button onClick={() => input.current?.click()} loading={busy}><Icon name="upload"/>Upload PDF</Button><input ref={input} hidden type="file" accept="application/pdf,.pdf" onChange={(event) => upload(event.target.files)}/></header>
    {error && <ErrorState message={error} retry={load}/>} 
    <Card className="resume-guidance"><span className="guidance-mark"><Icon name="file"/></span><div><strong>Stored locally, never in object storage</strong><p>Files live in the configured local resume directory. A checksum prevents duplicate uploads.</p></div><Badge tone="success"><span className="health-dot"/>Local storage</Badge></Card>
    {loading ? <LoadingState label="Loading resume versions"/> : items.length ? <section className="resume-grid">{items.map((item, index) => <Card className={`resume-card ${item.is_active ? "active" : ""}`} key={item.id}>
      <div className="resume-preview"><span>PDF</span><Icon name="file"/>{item.is_active && <Badge tone="accent">Active</Badge>}</div>
      <div className="resume-copy"><div><h2>{item.original_filename}</h2><p>Version {(item as Resume & { version?: number }).version ?? items.length - index} · {formatBytes(item.size_bytes ?? item.file_size)} · {formatDate(item.created_at ?? item.uploaded_at)}</p></div><Badge tone={item.parse_status === "ready" || item.parse_status === "parsed" ? "success" : item.parse_status === "failed" ? "danger" : "warning"}>{item.parse_status === "ready" || item.parse_status === "parsed" ? "Parsed" : item.parse_status}</Badge></div>
      <div className="resume-actions"><a className="button button-secondary button-sm" href={resumeApi.downloadUrl(item.id)} target="_blank" rel="noreferrer"><Icon name="external"/>Open</a>{!item.is_active && <Button size="sm" variant="ghost" onClick={() => activate(item)} disabled={busy}>Set active</Button>}<button className="icon-button subtle danger-hover" onClick={() => setRemove(item)} disabled={item.is_active || busy} aria-label="Delete resume" title={item.is_active ? "Activate another resume before deleting" : "Delete resume"}><Icon name="trash"/></button></div>
    </Card>)}</section> : <Card><EmptyState icon="file" title="Upload your first resume" copy="PDF files up to 10 MB are stored locally and versioned automatically." action={<Button onClick={() => input.current?.click()}><Icon name="upload"/>Choose PDF</Button>}/></Card>}
    <Modal open={Boolean(remove)} onClose={() => setRemove(null)} eyebrow="DELETE VERSION" title="Remove this resume?" footer={<><Button variant="ghost" onClick={() => setRemove(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={confirmRemove}>Delete permanently</Button></>}><p>This removes <strong>{remove?.original_filename}</strong> from the local file store. Existing application audit records remain intact.</p></Modal>
    {toast && <Toast message={toast} onClose={() => setToast("")}/>} 
  </main>;
}
