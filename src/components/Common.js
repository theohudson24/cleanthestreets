"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { CircleUserRound, ArrowLeft } from "lucide-react";
import { ageState, states, label } from "@/lib/road.mjs";
import { apiFetch } from "@/lib/client/csrf";

export async function api(url, method = "GET", body) {
  const file = typeof File !== "undefined" && body instanceof File;
  const r = await apiFetch(url, {
    cache: "no-store",
    method,
    headers: body && !file ? { "Content-Type": "application/json" } : {},
    body: file ? body : JSON.stringify(body),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data)
    throw Object.assign(Error(data?.error || "Request failed. Please retry."), {
      status: r.status,
    });
  return data;
}
export function useAccount(enabled = true) {
  const [user, setUser] = useState();
  useEffect(() => {
    if (!enabled) return;
    api("/api/auth/session")
      .then((d) => setUser(d.user))
      .catch(() => setUser(null));
  }, [enabled]);
  return user;
}
export function Brand() {
  return (
    <Link className="brand" href="/">
      <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden>
        <rect width="40" height="40" rx="12" fill="var(--green)" />
        <path
          d="M7 33L16 7M33 33L24 7M20 10V14M20 20V29"
          fill="none"
          stroke="white"
          strokeLinecap="round"
          strokeWidth="3"
        />
      </svg>
      CleanTheStreets
    </Link>
  );
}
export function Account({ user }) {
  return (
    <details
      className="account"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.firstChild.focus();
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget))
          e.currentTarget.open = false;
      }}
    >
      <summary>
        <CircleUserRound size={21} />
        {user ? "Account" : "Menu"}
      </summary>
      <nav>
        {user ? (
          <>
            <Link href="/profile">Profile & settings</Link>
            <Link href="/me/reports">My reports</Link>
          </>
        ) : (
          <>
            <Link href="/signin">Sign in</Link>
            <Link href="/signup">Create account</Link>
          </>
        )}
        <Link href="/about">About & data</Link>
        <Link href="/help">Help</Link>
        <Link href="/privacy">Privacy</Link>
      </nav>
    </details>
  );
}
export function Page({ children, title, account }) {
  const current = useAccount(account === undefined);
  const user = account ?? current;
  return (
    <>
      <header>
        <Brand />
        <Account user={user} />
      </header>
      <main className="page">
        <Link className="link" href="/">
          <ArrowLeft size={16} />
          Map
        </Link>
        <h1>{title}</h1>
        {children}
      </main>
    </>
  );
}
export const date = (x) =>
  new Date(x).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export function locationName(r) {
  const street = r.address?.replace(/, USA$/i, "");
  if (street && r.state && street.includes(", " + r.state)) return street;
  if (street && r.city && street.toLowerCase().includes(r.city.toLowerCase()))
    return [street, r.state].filter(Boolean).join(", ");
  return (
    [street, r.city, r.state].filter(Boolean).join(", ") ||
    r.latitude.toFixed(5) + ", " + r.longitude.toFixed(5)
  );
}
export function Badge({ report }) {
  const { state, days } = ageState(report);
  const [text, symbol, tone] = states[state];
  return (
    <span className={"badge " + tone}>
      <b>{symbol}</b>
      {text}
      {state !== report.status ? " · " + states[report.status][0] : ""}
      {days > 30 ? " · " + Math.floor(days) + "d" : ""}
    </span>
  );
}
export function Summary({ r, onClick, selected }) {
  const content = (
    <>
      <Badge report={r} />
      <strong>{label(r.issueType)}</strong>
      <span>{locationName(r)}</span>
      <small>
        {r.publisher} · {date(r.createdAt)}
        {r.stale ? " · Stale feed" : ""}
      </small>
    </>
  );
  return onClick ? (
    <button className="summary" aria-pressed={selected} onClick={onClick}>
      {content}
    </button>
  ) : (
    <Link prefetch={false} href={"/issue/" + r.id} className="summary">
      {content}
    </Link>
  );
}
