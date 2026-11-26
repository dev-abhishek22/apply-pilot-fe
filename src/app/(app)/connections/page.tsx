"use client";

import { useCallback, useEffect, useState } from "react";
import { connectionApi, type PlatformConnection } from "@/lib/api";
import { formatDate, titleCase } from "@/lib/format";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, ErrorState, LoadingState, Modal, Toast } from "@/components/ui";

const platforms = [
  { id: "linkedin", name: "LinkedIn", mark: "in", color: "#1466c3", copy: "Discover jobs and apply to supported Easy Apply listings." },
  { id: "naukri", name: "Naukri", mark: "N", color: "#4a57d4", copy: "Search India-focused roles and submit supported applications." },
  { id: "hirist", name: "Hirist", mark: "H", color: "#151515", copy: "Search technology roles; save external destinations for review." },
  { id: "wellfound", name: "Wellfound", mark: "W", color: "#151515", copy: "Discover startup opportunities and supported applications." },
  { id: "indeed", name: "Indeed", mark: "i", color: "#2557a7", copy: "Search jobs and track external or supported apply paths." },
  { id: "instahyre", name: "Instahyre", mark: "I", color: "#ef7047", copy: "Search curated technology openings and retain their links." },
  { id: "cutshort", name: "Cutshort", mark: "C", color: "#6558d3", copy: "Search technology roles and preserve manual application links." },
  { id: "glassdoor", name: "Glassdoor", mark: "G", color: "#0caa41", copy: "Discover openings and route unsupported flows to manual review." },
] as const;

function list(payload: { items: PlatformConnection[] } | PlatformConnection[]) { return Array.isArray(payload) ? payload : payload.items; }
function tone(status: PlatformConnection["status"]) { return status === "connected" ? "success" as const : status === "expiring" ? "warning" as const : status === "error" || status === "expired" || status === "needs_attention" ? "danger" as const : "neutral" as const; }
function capabilityLabel(value?: PlatformConnection["capabilities"]) { if (!value) return "Search · Save · Apply when supported"; const items = Array.isArray(value) ? value : Object.entries(value).filter(([, enabled]) => enabled).map(([name]) => name); return items.length ? items.map(titleCase).join(" · ") : "Session only"; }

export default function ConnectionsPage() {
  const [connections, setConnections] = useState<PlatformConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [disconnect, setDisconnect] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setConnections(list(await connectionApi.list())); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load connections."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const byPlatform = new Map(connections.map((item) => [item.platform.toLowerCase(), item]));

  async function perform(platform: string, action: "connect" | "verify") {
    setBusy(platform); setError("");
    try {
      await (action === "connect" ? connectionApi.connect(platform) : connectionApi.verify(platform));
      setToast(action === "connect" ? `Login started for ${titleCase(platform)}` : `${titleCase(platform)} session verified`);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Connection action failed."); }
    finally { setBusy(""); }
  }
  async function confirmDisconnect() {
    if (!disconnect) return;
    setBusy(disconnect);
    try { await connectionApi.disconnect(disconnect); setDisconnect(null); setToast("Saved browser session removed"); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not disconnect platform."); }
    finally { setBusy(""); }
  }

  return <main className="page-shell">
    <header className="page-header"><div><p className="eyebrow">BROWSER SESSIONS</p><h1>Platform connections.</h1><p className="page-lead">Connect once in a visible browser. The worker reuses that local session in headless mode until the site asks you to sign in again.</p></div><Button variant="secondary" onClick={load}><Icon name="refresh"/>Verify all</Button></header>
    {error && <ErrorState message={error} retry={load}/>} 
    <Card className="connection-note"><span><Icon name="warning"/></span><div><strong>Passwords do not belong in config files</strong><p>Connect opens a visible browser. Sign in, return to the terminal, and press Enter when prompted; the saved local session can then run headless. CAPTCHAs always pause for you.</p></div></Card>
    {loading ? <LoadingState label="Checking saved sessions"/> : <section className="connection-grid">{platforms.map((platform) => {
      const connection = byPlatform.get(platform.id);
      const status = connection?.status ?? "not_connected";
      const connected = status === "connected" || status === "expiring";
      return <Card className="connection-card" key={platform.id}>
        <div className="connection-top"><span className="platform-mark" style={{ background: platform.color }}>{platform.mark}</span><Badge tone={tone(status)}><span className="status-dot"/>{titleCase(status)}</Badge></div>
        <div className="connection-copy"><h2>{platform.name}</h2><p>{platform.copy}</p></div>
        {connection?.last_error && <div className="mini-alert"><Icon name="warning"/>{connection.last_error}</div>}
        <dl className="connection-meta"><div><dt>Account</dt><dd>{connection?.account_label || "—"}</dd></div><div><dt>Last verified</dt><dd>{formatDate(connection?.last_verified_at)}</dd></div><div><dt>Capabilities</dt><dd>{capabilityLabel(connection?.capabilities)}</dd></div></dl>
        <div className="connection-actions">{connected ? <><Button size="sm" variant="secondary" loading={busy === platform.id} onClick={() => perform(platform.id, "verify")}><Icon name="refresh"/>Verify</Button><Button size="sm" variant="ghost" onClick={() => setDisconnect(platform.id)}>Disconnect</Button></> : <Button size="sm" loading={busy === platform.id} onClick={() => perform(platform.id, "connect")}><Icon name="link"/>Connect {platform.name}</Button>}</div>
      </Card>;
    })}</section>}
    <Modal open={Boolean(disconnect)} title={`Disconnect ${titleCase(disconnect ?? "platform")}?`} eyebrow="REMOVE SESSION" onClose={() => setDisconnect(null)} footer={<><Button variant="ghost" onClick={() => setDisconnect(null)}>Cancel</Button><Button variant="danger" loading={Boolean(busy)} onClick={confirmDisconnect}>Disconnect</Button></>}><p>The saved local browser session will be deleted. Job records and application history will not be removed.</p></Modal>
    {toast && <Toast message={toast} onClose={() => setToast("")}/>} 
  </main>;
}
