"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LockKeyhole, Store } from "lucide-react";
import { api, setToken } from "../../lib/api";
import CustomerLoginForm from "../../components/CustomerLoginForm";

export default function LoginPage() {
  const router = useRouter();
  const [loginContext, setLoginContext] = useState(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const requestedPath = new URLSearchParams(window.location.search).get("returnTo") || "";
    const isSafePath = requestedPath.startsWith("/") && !requestedPath.startsWith("//") && !requestedPath.includes("\\");
    setLoginContext(isSafePath && (/^\/store\//.test(requestedPath) || /^\/customer\//.test(requestedPath))
      ? "customer"
      : "platform");
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier: username, password, rememberMe }),
        retryOnNetworkError: true
      });
      setToken(result.token);
      router.replace(result.user.role === "super_admin" ? "/super-admin/overview" : "/dashboard");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  if (!loginContext) return <main className="login-page"><p className="screen-message">Loading sign in…</p></main>;
  if (loginContext === "customer") return <CustomerLoginForm />;

  return <main className="login-page">
    <Image className="login-brand-logo" src="/vendora-brand-logo.png" alt="Vendora — Global Multi-Vendor SaaS Platform" width={512} height={256} priority />
    <section className="login-card">
      <div className="login-icon"><LockKeyhole size={21} /></div>
      <h1>Welcome back</h1>
      <p>Sign in to your secure workspace.</p>
      <form onSubmit={submit}>
        <label>Username<input type="text" autoComplete="username" autoCapitalize="none" required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter your username" /></label>
        <label>Password<span className="login-password-control"><input id="platform-login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /><button className="customer-password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-controls="platform-login-password" aria-pressed={showPassword}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
        <label className="remember-me-option"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} /> Remember me</label>
        {error && <div className="inline-error">{error}</div>}
        <button className="button primary full-width" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <div className="login-note"><Store size={15} /> One sign-in automatically opens your platform or company dashboard.</div>
      <p className="register-signin-link">First-time setup? <Link href="/register">Register Super Admin</Link></p>
    </section>
  </main>;
}
