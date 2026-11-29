"use client";

import { useEffect, useState } from "react";
import { API_URL, getApiUrl } from "@/lib/api";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, Toast } from "@/components/ui";

export default function SettingsPage() {
  const [dense, setDense] = useState(false);
  const [apiUrl, setApiUrl] = useState(API_URL);
  const [toast, setToast] = useState("");
  useEffect(() => { const stored = localStorage.getItem("applypilot:dense") === "true"; setDense(stored); setApiUrl(getApiUrl()); document.documentElement.dataset.dense = String(stored); }, []);
  function save() { localStorage.setItem("applypilot:dense", String(dense)); document.documentElement.dataset.dense = String(dense); setToast("Workspace preferences saved"); }
  const queueBackend = process.env.NEXT_PUBLIC_JOB_APPLY_QUEUE_BACKEND ?? "mysql";
  const redis = queueBackend === "redis";
  return <main className="page-shell">
    <header className="page-header"><div><p className="eyebrow">LOCAL CONTROL</p><h1>Workspace settings.</h1><p className="page-lead">Runtime services are controlled with environment variables. Interface preferences stay in this browser.</p></div></header>
    <div className="settings-grid"><section><Card className="form-card"><div className="card-heading"><div><p className="eyebrow">INTERFACE</p><h2>Review preferences</h2></div></div><div className="settings-list"><label><span><strong>Compact job rows</strong><small>Fit more opportunities on screen.</small></span><span className="switch"><input type="checkbox" checked={dense} onChange={(event) => setDense(event.target.checked)}/><span/></span></label></div><div className="form-actions"><Button onClick={save}>Save preferences</Button></div></Card>
      <Card className="form-card"><div className="card-heading"><div><p className="eyebrow">SAFETY</p><h2>Automation policy</h2><p>These controls keep automation outcomes visible.</p></div></div><div className="policy-list"><div><span><Icon name="check"/></span><p><strong>Uncertain outcomes require attention</strong><small>Ambiguous final states are recorded for manual review.</small></p></div><div><span><Icon name="check"/></span><p><strong>CAPTCHAs require you</strong><small>No bypass or anti-bot evasion is attempted.</small></p></div><div><span><Icon name="check"/></span><p><strong>Confirmation before “applied”</strong><small>Clicked submit is not treated as proof.</small></p></div></div></Card></section>
      <aside><Card className="runtime-card"><div className="card-heading"><div><p className="eyebrow">RUNTIME</p><h2>Local services</h2></div></div><dl><div><dt>API</dt><dd><Badge tone="success"><span className="health-dot"/>Configured</Badge><code>{apiUrl}</code></dd></div><div><dt>Queue</dt><dd><Badge tone={redis ? "success" : "neutral"}>{redis ? "Redis" : "MySQL"}</Badge><code>JOB_APPLY_QUEUE_BACKEND={queueBackend}</code></dd></div><div><dt>Redis URL</dt><dd><Badge tone={redis ? "success" : "neutral"}>{redis ? "Required" : "Not used"}</Badge><code>JOB_APPLY_REDIS_URL</code></dd></div><div><dt>Storage</dt><dd><Badge tone="success">Local disk</Badge><code>~/.job-apply-mcp/data</code></dd></div><div><dt>Database</dt><dd><Badge tone="success">Configured</Badge><code>config.json or JOB_APPLY_DATABASE_URL</code></dd></div></dl></Card><Card className="env-card"><span><Icon name="settings"/></span><div><strong>Change runtime configuration</strong><p>Stop the services, edit the Python backend repository&apos;s <code>.env</code>, then restart the backend. Set <code>JOB_APPLY_QUEUE_BACKEND=mysql</code> to turn Redis off.</p></div></Card></aside>
    </div>{toast && <Toast message={toast} onClose={() => setToast("")}/>} 
  </main>;
}
