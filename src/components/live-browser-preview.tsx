"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ApiError, applicationApi } from "@/lib/api";

type PreviewState = "waiting" | "ready" | "unavailable";

export function LiveBrowserPreview({
  batchId,
  browserMode,
}: {
  batchId: number | string;
  browserMode: "Headless" | "Visible";
}) {
  const [previewState, setPreviewState] = useState<PreviewState>("waiting");
  const [previewUrl, setPreviewUrl] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const objectUrl = useRef("");

  useEffect(() => {
    let mounted = true;

    async function updatePreview() {
      try {
        const response = await applicationApi.preview(batchId);
        if (!mounted) return;
        if (response.status === 204) {
          setPreviewState("waiting");
          return;
        }
        const frame = await response.blob();
        if (!mounted || !frame.size || !frame.type.startsWith("image/")) return;
        const nextUrl = URL.createObjectURL(frame);
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = nextUrl;
        setPreviewUrl(nextUrl);
        const capturedHeader = response.headers.get("X-Preview-Captured-At");
        const capturedAt = capturedHeader ? new Date(capturedHeader) : new Date();
        setUpdatedAt(Number.isNaN(capturedAt.getTime()) ? new Date() : capturedAt);
        setPreviewState("ready");
      } catch (reason) {
        if (!mounted) return;
        if (reason instanceof ApiError && (reason.status === 404 || reason.status === 409)) {
          setPreviewState("waiting");
          return;
        }
        setPreviewState("unavailable");
      }
    }

    updatePreview();
    const timer = window.setInterval(updatePreview, 1000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = "";
    };
  }, [batchId]);

  return <section className="live-browser-preview" aria-label="Live browser preview">
    <header>
      <span><i className="status-pulse"/>Browser preview</span>
      <small>{browserMode} · {updatedAt ? `updated ${updatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : "waiting for first frame"}</small>
    </header>
    <div className={`live-browser-frame ${previewState}`}>
      {previewUrl && <Image src={previewUrl} alt="Current application browser viewport" fill unoptimized sizes="(max-width: 760px) 100vw, 1100px"/>}
      {previewState !== "ready" && <div>
        <span className={previewState === "waiting" ? "spinner spinner-small" : "preview-offline-mark"}/>
        <strong>{previewState === "waiting" ? "Waiting for the browser" : "Preview temporarily unavailable"}</strong>
        <small>{previewState === "waiting" ? "The first frame appears after the worker opens the job page." : "The application continues safely; this panel will retry automatically."}</small>
      </div>}
    </div>
    <p>This local preview refreshes every second in both headless and visible modes. It may include information shown on the job site.</p>
  </section>;
}
