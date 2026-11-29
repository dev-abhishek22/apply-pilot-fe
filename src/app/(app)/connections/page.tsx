"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
function tone(status: PlatformConnection["status"]) { return status === "connected" ? "success" as const : status === "connecting" ? "accent" as const : status === "expiring" ? "warning" as const : status === "error" || status === "expired" || status === "needs_attention" ? "danger" as const : "neutral" as const; }
function capabilityLabel(value?: PlatformConnection["capabilities"]) { if (!value) return "Search · Save · Apply when supported"; const items = Array.isArray(value) ? value : Object.entries(value).filter(([, enabled]) => enabled).map(([name]) => name); return items.length ? items.map(titleCase).join(" · ") : "Session only"; }

export default function ConnectionsPage() {
  const [connections, setConnections] = useState<PlatformConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [cancelling, setCancelling] = useState("");
  const [pendingConnections, setPendingConnections] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [disconnect, setDisconnect] = useState<string | null>(null);
  const loadRequest = useRef(0);

  const load = useCallback(async (quiet = false) => {
    const request = ++loadRequest.current;
    if (!quiet) { setLoading(true); setError(""); }
    try {
      const rows = list(await connectionApi.list());
      if (request !== loadRequest.current) return;
      setConnections(rows);
      setPendingConnections((current) => current.filter((platform) => {
        const status = rows.find((item) => item.platform.toLowerCase() === platform)?.status;
        return !status || status === "not_connected" || status === "connecting";
      }));
    }
    catch (reason) { if (!quiet && request === loadRequest.current) setError(reason instanceof Error ? reason.message : "Could not load connections."); }
    finally { if (request === loadRequest.current) setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const hasPendingConnection = pendingConnections.length > 0 || connections.some((item) => item.status === "connecting");
  useEffect(() => {
    if (!hasPendingConnection) return;
    const timer = window.setInterval(() => load(true), 2000);
    return () => window.clearInterval(timer);
  }, [hasPendingConnection, load]);
  const byPlatform = new Map(connections.map((item) => [item.platform.toLowerCase(), item]));

  async function perform(platform: string, action: "connect" | "verify") {
    if (busy === platform || pendingConnections.includes(platform)) return;
    setBusy(platform); setError("");
    try {
      await (action === "connect" ? connectionApi.connect(platform) : connectionApi.verify(platform));
      if (action === "connect") setPendingConnections((current) => current.includes(platform) ? current : [...current, platform]);
      setToast(action === "connect" ? `Login started for ${titleCase(platform)}. This page will update automatically.` : `${titleCase(platform)} session verified`);
      await load(true);
    } catch (reason) {
      setPendingConnections((current) => current.filter((item) => item !== platform));
      setError(reason instanceof Error ? reason.message : "Connection action failed.");
    }
    finally { setBusy(""); }
  }
  async function cancelConnection(platform: string) {
    if (busy === platform || cancelling === platform) return;
    setBusy(platform); setCancelling(platform); setError("");
    try {
      const cancelled = await connectionApi.cancel(platform);
      loadRequest.current += 1;
      setPendingConnections((current) => current.filter((item) => item !== platform));
      setConnections((current) => {
        const exists = current.some((item) => item.platform.toLowerCase() === platform);
        return exists
          ? current.map((item) => item.platform.toLowerCase() === platform ? cancelled : item)
          : [...current, cancelled];
      });
      setToast(`${titleCase(platform)} connection cancelled`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not cancel connection.");
    }
    finally { setBusy(""); setCancelling(""); }
  }
  async function confirmDisconnect() {
    if (!disconnect) return;
    setBusy(disconnect);
    try { await connectionApi.disconnect(disconnect); setDisconnect(null); setToast("Saved browser session removed"); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not disconnect platform."); }
    finally { setBusy(""); }
  }

  return <main className="page-shell">
    <header className="page-header"><div><p className="eyebrow">BROWSER SESSIONS</p><h1>Platform connections.</h1><p className="page-lead">Connect once in a visible browser. The worker reuses that local session in headless mode until the site asks you to sign in again.</p></div><Button variant="secondary" onClick={() => load()}><Icon name="refresh"/>Refresh</Button></header>
    {error && <ErrorState message={error} retry={() => load()}/>}
    <Card className="connection-note"><span><Icon name="warning"/></span><div><strong>Account identity depends on the platform</strong><p>Supported platforms show the signed-in identity detected after login. Other platforms show the configured account ID as a hint. Passwords and cookie contents are never displayed.</p></div></Card>
    {loading ? <LoadingState label="Checking saved sessions"/> : <section className="connection-grid">{platforms.map((platform) => {
      const connection = byPlatform.get(platform.id);
      const status = connection?.status ?? "not_connected";
      const pending = status === "connecting" || pendingConnections.includes(platform.id) || busy === platform.id && !connection;
      const displayStatus: PlatformConnection["status"] = pending ? "connecting" : status;
      const connected = status === "connected" || status === "expiring";
      const accountLabel = connection?.account_label?.trim();
      const accountDisplay = pending ? "Waiting for sign-in" : connected ? accountLabel || "ID unavailable" : "Not connected";
      return <Card className="connection-card" key={platform.id}>
        <div className="connection-top"><span className="platform-mark" style={{ background: platform.color }}>{platform.mark}</span><Badge tone={tone(displayStatus)}><span className={pending ? "status-pulse" : "status-dot"}/>{titleCase(displayStatus)}</Badge></div>
        <div className="connection-copy"><span className="connection-platform-label">Platform</span><h2>{platform.name}</h2><p>{platform.copy}</p></div>
        <div className={`connection-account${connected && accountLabel ? " identified" : ""}`}>
          <span>Account ID</span>
          <strong title={connected ? accountLabel || undefined : undefined}>{accountDisplay}</strong>
          {connected && !accountLabel && <small>This platform did not expose a signed-in email or username.</small>}
          {pending ? <small>Complete sign-in in the opened browser. This page checks the saved session automatically.</small> : !connected && <small>Connect {platform.name} to show its detected identity or configured account hint.</small>}
        </div>
        {connection?.last_error && !pending && <div className="mini-alert"><Icon name="warning"/>{connection.last_error}</div>}
        <dl className="connection-meta"><div><dt>Platform</dt><dd>{platform.name}</dd></div><div><dt>Last verified</dt><dd>{formatDate(connection?.last_verified_at)}</dd></div><div><dt>Capabilities</dt><dd>{capabilityLabel(connection?.capabilities)}</dd></div></dl>
        <div className="connection-actions">{connected ? <><Button size="sm" variant="secondary" loading={busy === platform.id} onClick={() => perform(platform.id, "verify")}><Icon name="refresh"/>Verify</Button><Button size="sm" variant="ghost" onClick={() => setDisconnect(platform.id)}>Disconnect</Button></> : pending ? <><Button size="sm" loading={cancelling !== platform.id} disabled aria-live="polite">Waiting for {platform.name}</Button><Button size="sm" variant="danger" loading={cancelling === platform.id} disabled={busy === platform.id && cancelling !== platform.id} aria-label={`Cancel ${platform.name} connection`} onClick={() => cancelConnection(platform.id)}>Cancel</Button></> : <Button size="sm" loading={busy === platform.id} onClick={() => perform(platform.id, "connect")}><Icon name="link"/>Connect {platform.name}</Button>}</div>
      </Card>;
    })}</section>}
    <Modal open={Boolean(disconnect)} title={`Disconnect ${titleCase(disconnect ?? "platform")}?`} eyebrow="REMOVE SESSION" onClose={() => setDisconnect(null)} footer={<><Button variant="ghost" onClick={() => setDisconnect(null)}>Cancel</Button><Button variant="danger" loading={Boolean(busy)} onClick={confirmDisconnect}>Disconnect</Button></>}><p>The saved local browser session will be deleted. Job records and application history will not be removed.</p></Modal>
    {toast && <Toast message={toast} onClose={() => setToast("")}/>} 
  </main>;
}
