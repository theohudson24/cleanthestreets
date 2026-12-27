"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAccount, api, Page, date } from "@/components/Common";
import { forgetDraft } from "@/components/ReportForm";
function Settings({ password, user }) {
  const [message, tell] = useState(""),
    [busy, wait] = useState(false);
  async function save(e) {
    e.preventDefault();
    wait(true);
    const form = e.target;
    try {
      await api(
        "/api/profile" + (password ? "/password" : ""),
        "PATCH",
        Object.fromEntries(new FormData(form)),
      );
      tell(
        password
          ? "Password changed. Other sessions signed out."
          : "Profile saved.",
      );
      if (password) form.reset();
    } catch (e) {
      tell(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <form className="stack" onSubmit={save}>
      {password ? (
        <>
          <h2>Change password</h2>
          <label>
            Current password
            <input
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            New password
            <input
              name="newPassword"
              type="password"
              minLength={8}
              autoComplete="new-password"
              required
            />
          </label>
          <small>
            Use 8 or more characters including upper and lower case, number and
            symbol.
          </small>
        </>
      ) : (
        <>
          <label>
            Display name
            <input
              name="displayName"
              required
              defaultValue={user.displayName}
              minLength={2}
              maxLength={60}
            />
          </label>
          <label>
            Location
            <input
              name="location"
              defaultValue={user.location}
              maxLength={120}
            />
          </label>
          <label>
            Bio
            <textarea name="bio" defaultValue={user.bio} maxLength={280} />
          </label>
          <label>
            Avatar URL
            <input
              type="url"
              name="avatarUrl"
              defaultValue={user.avatarUrl}
              placeholder="https://"
            />
          </label>
        </>
      )}
      <span role="status">{message}</span>
      <button disabled={busy} className={password ? "" : "primary"}>
        {password ? "Change password" : "Save profile"}
      </button>
    </form>
  );
}
export default function Profile() {
  const router = useRouter();
  const user = useAccount(),
    [error, tell] = useState("");
  return (
    <Page title="Profile & settings" account={user ?? null}>
      {user ? (
        <>
          <p>
            {user.email} · Member since {date(user.createdAt)}
          </p>
          <div className="row">
            <Link className="button" href="/me/reports">
              My reports
            </Link>
            <button
              onClick={async () => {
                try {
                  await api("/api/auth/signout", "POST");
                  forgetDraft();
                  router.replace("/");
                  router.refresh();
                } catch (e) {
                  tell(e.message);
                }
              }}
            >
              Sign out
            </button>
          </div>
          <p role="alert">{error}</p>
          <Settings user={user} />
          <Settings password user={user} />
        </>
      ) : user === null ? (
        <Link href="/signin?redirect=/profile">Sign in to see settings</Link>
      ) : (
        "Loading…"
      )}
    </Page>
  );
}
