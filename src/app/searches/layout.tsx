import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";

export default function SearchesLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="fullscreen-state">Opening search…</div>}><AppShell>{children}</AppShell></Suspense>;
}
