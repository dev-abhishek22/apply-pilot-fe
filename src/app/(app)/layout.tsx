import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="fullscreen-state">Opening workspace…</div>}><AppShell>{children}</AppShell></Suspense>;
}
