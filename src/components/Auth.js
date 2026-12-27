"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, Page } from "./Common";
import { safeReturn } from "@/lib/road.mjs";
export default function Auth({ signup, destination, registered }) {
  const [error, tell] = useState(""),
    [busy, wait] = useState(false);
  const router = useRouter();
  const path = safeReturn(destination),
    label = signup ? "Create account" : "Sign in";
  async function submit(e) {
    e.preventDefault();
    wait(true);
    tell("");
    try {
      await api(
        "/api/auth/" + (signup ? "signup" : "signin"),
        "POST",
        Object.fromEntries(new FormData(e.target)),
      );
      router.replace(
        signup
          ? "/signin?registered=1&redirect=" + encodeURIComponent(path)
          : path,
      );
      router.refresh();
    } catch (e) {
      tell(e.message);
      wait(false);
    }
  }
  return (
    <Page title={label}>
      {registered && (
        <p role="status">
          Sign in to continue. If you already have an account, use your existing
          password.
        </p>
      )}
      {path.startsWith("/report") && (
        <p>
          Return to your report after signing in. Check the pin before
          publishing.
        </p>
      )}
      <form className="stack" onSubmit={submit}>
        {signup && (
          <label>
            Display name
            <input
              required
              minLength={2}
              maxLength={60}
              name="displayName"
              autoComplete="nickname"
            />
          </label>
        )}
        <label>
          Email
          <input type="email" required name="email" autoComplete="email" />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            minLength={8}
            maxLength={128}
            name="password"
            autoComplete={signup ? "new-password" : "current-password"}
          />
        </label>
        {signup && (
          <small>
            Use at least 8 characters with upper and lower case, a number and a
            symbol.
          </small>
        )}
        <p role="alert" className="danger">
          {error}
        </p>
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : label}
        </button>
      </form>
      <Link
        href={
          (signup ? "/signin" : "/signup") +
          "?redirect=" +
          encodeURIComponent(path)
        }
      >
        {signup ? "Already registered? Sign in" : "Create account"}
      </Link>
    </Page>
  );
}
