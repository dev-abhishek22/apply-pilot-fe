"use client";

import { useEffect } from "react";
import { cn } from "@/lib/format";
import { Icon } from "@/components/icons";

export function Button({
  variant = "primary",
  size = "md",
  className,
  loading,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}) {
  return (
    <button
      {...props}
      className={cn("button", `button-${variant}`, `button-${size}`, className)}
      disabled={loading || props.disabled}
    >
      {loading && <span className="spinner spinner-small" />}
      {children}
    </button>
  );
}

export function Badge({ tone = "neutral", children, className }: {
  tone?: "neutral" | "success" | "warning" | "danger" | "accent" | "info";
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={cn("badge", `badge-${tone}`, className)}>{children}</span>;
}

export function Card({ className, children }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("card", className)}>{children}</div>;
}

export function Field({ label, hint, error, children, className }: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("field", className)}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function EmptyState({ icon = "spark", title, copy, action }: {
  icon?: "spark" | "briefcase" | "file" | "search" | "send";
  title: string;
  copy: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} /></span>
      <h3>{title}</h3>
      <p>{copy}</p>
      {action}
    </div>
  );
}

export function LoadingState({ label = "Loading" }: { label?: string }) {
  return <div className="loading-state"><span className="spinner"/><span>{label}</span></div>;
}

export function Pagination({
  page,
  pages,
  total,
  pageSize,
  onPageChange,
  onPageSizeChange,
  label = "items",
  pageSizeOptions = [10, 25, 50, 100],
}: {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  label?: string;
  pageSizeOptions?: number[];
}) {
  if (total <= 0) return null;
  const safePages = Math.max(1, pages);
  const safePage = Math.min(Math.max(1, page), safePages);
  const first = (safePage - 1) * pageSize + 1;
  const last = Math.min(total, safePage * pageSize);
  const sizes = Array.from(new Set([...pageSizeOptions, pageSize])).sort((a, b) => a - b);

  return <nav className="pagination" aria-label={`${label} pagination`}>
    <span className="pagination-summary">Showing <strong>{first}–{last}</strong> of <strong>{total}</strong> {label}</span>
    <div className="pagination-controls">
      <button type="button" onClick={() => onPageChange(1)} disabled={safePage === 1} aria-label="First page">First</button>
      <button type="button" onClick={() => onPageChange(safePage - 1)} disabled={safePage === 1} aria-label="Previous page">Previous</button>
      <span>Page <strong>{safePage}</strong> of <strong>{safePages}</strong></span>
      <button type="button" onClick={() => onPageChange(safePage + 1)} disabled={safePage === safePages} aria-label="Next page">Next</button>
      <button type="button" onClick={() => onPageChange(safePages)} disabled={safePage === safePages} aria-label="Last page">Last</button>
    </div>
    <label className="pagination-size">Per page
      <select value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))}>
        {sizes.map((size) => <option value={size} key={size}>{size}</option>)}
      </select>
    </label>
  </nav>;
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="error-state">
      <span className="empty-icon error-icon"><Icon name="warning" /></span>
      <div><strong>Something needs attention</strong><p>{message}</p></div>
      {retry && <Button variant="secondary" size="sm" onClick={retry}><Icon name="refresh"/> Retry</Button>}
    </div>
  );
}

export function Modal({ open, title, eyebrow, onClose, children, footer }: {
  open: boolean;
  title: string;
  eyebrow?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </section>
    </div>
  );
}

export function Toast({ message, tone = "success", onClose }: {
  message: string;
  tone?: "success" | "error";
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 3200);
    return () => window.clearTimeout(timer);
  }, [onClose]);
  return <div className={cn("toast", tone === "error" && "toast-error")}><Icon name={tone === "error" ? "warning" : "check"}/>{message}</div>;
}
