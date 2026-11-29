"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, authApi } from "@/lib/api";
import { Icon } from "@/components/icons";
import { Button, Field } from "@/components/ui";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    setLoading(true);
    try {
      if (mode === "signup") await authApi.signup({ name, email, password });
      else await authApi.login({ email, password, remember_me: rememberMe });
      router.push("/dashboard");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Unable to continue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-ambient auth-ambient-one"/><div className="auth-ambient auth-ambient-two"/>
      <section className="auth-card">
        <div className="auth-brand"><span className="brand-mark"><i/><i/><i/></span><span><strong>ApplyPilot</strong><small>Private local workspace</small></span></div>
        <div className="auth-heading">
          <p className="eyebrow">{mode === "signup" ? "FIRST-TIME SETUP" : "WELCOME BACK"}</p>
          <h1>{mode === "signup" ? "Create your owner account" : "Pick up where you left off"}</h1>
          <p>{mode === "signup" ? "One account, stored locally. Additional signups close automatically." : "Sign in to review matches and application progress."}</p>
        </div>
        <form className="auth-form" onSubmit={submit}>
          {mode === "signup" && <Field label="Your name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required placeholder="Abhishek Srivastava"/></Field>}
          <Field label="Email address"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="you@example.com"/></Field>
          <Field label="Password" hint={mode === "signup" ? "At least 8 characters. Stored as a secure hash." : undefined}><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} required placeholder="••••••••••••"/></Field>
          {mode === "login" && <label className="check-line"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)}/>Remember me for 7 days</label>}
          {error && <div className="form-alert"><Icon name="warning"/>{error}</div>}
          <Button type="submit" size="lg" loading={loading}>{mode === "signup" ? "Create workspace" : "Sign in"}<Icon name="arrow"/></Button>
        </form>
        <p className="auth-switch">{mode === "signup" ? "Already set up?" : "Setting this up for the first time?"} <Link href={mode === "signup" ? "/login" : "/signup"}>{mode === "signup" ? "Sign in" : "Create owner account"}</Link></p>
        <div className="privacy-note"><span className="health-dot"/><span>Bound to localhost. Your resumes and sessions stay on this machine.</span></div>
      </section>
      <aside className="auth-story">
        <p className="eyebrow">YOUR APPLICATION COCKPIT</p>
        <h2>Search broadly.<br/>Apply deliberately.</h2>
        <div className="auth-proof">
          <div><Icon name="spark"/><span><strong>Explainable matches</strong><small>See skills, experience gaps and every warning.</small></span></div>
          <div><Icon name="briefcase"/><span><strong>One calm queue</strong><small>Recommended, review and manual jobs stay separate.</small></span></div>
          <div><Icon name="send"/><span><strong>Auditable applying</strong><small>Only confirmed submissions count as applied.</small></span></div>
        </div>
      </aside>
    </div>
  );
}
