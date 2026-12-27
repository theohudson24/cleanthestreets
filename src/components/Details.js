import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { api, Badge, locationName, date } from "./Common";
import { label, states, categories } from "@/lib/road.mjs";
import { Copy, Check, MapPin } from "lucide-react";
import Image from "next/image";
export default function Details({
  id,
  user,
  success,
  backToMap,
  center,
  setPin,
  changed,
  returnPath,
}) {
  const router = useRouter();
  const [r, set] = useState(),
    [message, tell] = useState(""),
    [edit, setEdit] = useState(false),
    [busy, wait] = useState(false);
  const [version, refresh] = useState(0);
  useEffect(() => {
    let active = true,
      first = true;
    async function load() {
      try {
        const data = await api("/api/reports/" + id);
        if (!active) return;
        set(data);
        setPin(data);
        if (first) center(data);
        first = false;
      } catch (e) {
        if (active) {
          tell(e.message);
          if (first || e.status === 404) {
            set(null);
            setPin(null);
          }
        }
      }
    }
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [id, setPin, center, version]);
  async function mutate(method, body, endpoint = "") {
    if (busy) return;
    wait(true);
    try {
      await api("/api/reports/" + id + endpoint, method, body);
      changed();
      if (method === "DELETE") {
        backToMap();
        return;
      }
      tell("Saved.");
      setEdit(false);
      refresh((x) => x + 1);
    } catch (e) {
      tell(e.message);
    } finally {
      wait(false);
    }
  }
  if (!r || r.id !== id)
    return (
      <div role="status">
        {message || "Loading report…"}
        {message && (
          <button onClick={() => refresh((x) => x + 1)}>Retry</button>
        )}
      </div>
    );
  const share = location.origin + "/issue/" + id;
  async function copy() {
    try {
      await navigator.clipboard.writeText(share);
      tell("Link copied.");
    } catch {
      tell("Copy this link: " + share);
    }
  }
  function observe(type) {
    if (!user) {
      router.push("/signin?redirect=" + encodeURIComponent(returnPath));
      return;
    }
    mutate("POST", { type }, "/observations");
  }
  return (
    <article className="stack">
      {success && (
        <strong className="confirmed">
          <Check />
          Your report is on CleanTheStreets
        </strong>
      )}
      <Badge report={r} />
      <h2>{label(r.issueType)}</h2>
      <strong className="line">
        <MapPin />
        {locationName(r)}
      </strong>
      <p>
        {r.source?.kind === "vehicle" ? "Detected" : "Reported"}{" "}
        {date(r.createdAt)}
        <br />
        {r.publisher}
        {r.externalId && " #" + r.externalId}
      </p>
      {r.description && <p>{r.description}</p>}
      {r.severity && <p>Reported severity {r.severity} / 5</p>}
      {r.pendingRestoration > 0 && (
        <p>Some older photos are awaiting restoration.</p>
      )}
      {r.imageUrls.map((url, i) => (
        <Image
          unoptimized
          width={360}
          height={240}
          className="photo"
          key={url}
          src={url}
          alt={"Road damage, photo " + (i + 1)}
        />
      ))}
      {r.source && (
        <div className="source">
          <strong>
            {r.source.kind === "vehicle" ? "Detection" : "Request"} status ·{" "}
            {r.requestStatus}
          </strong>
          {r.resolution && <p>{r.resolution}</p>}
          {r.sourceUpdated && <p>Source update {date(r.sourceUpdated)}</p>}
          {r.parentId && <p>Parent request #{r.parentId}</p>}
          {r.source.stale && <strong>Stale feed</strong>}
          {r.source.health === "error" && <strong> Latest sync failed</strong>}
          <details>
            <summary>Source & freshness</summary>
            <p>
              {r.source.category}
              <br />
              Published {date(r.source.published)}
              <br />
              Synced {date(r.source.success)}
            </p>
            <a href={r.source.dataset}>Official dataset ↗</a>
          </details>
        </div>
      )}
      <div className="row">
        {success ? (
          <Link prefetch={false} className="button" href={"/issue/" + id}>
            View report
          </Link>
        ) : (
          <button onClick={copy}>
            <Copy />
            Copy link
          </button>
        )}
        <button onClick={backToMap}>Back to map</button>
      </div>
      <div role="status">{message}</div>
      <h3>What did you see?</h3>
      <div className="row">
        {["Still here", "Appears fixed"].map((t) => (
          <button disabled={busy} key={t} onClick={() => observe(t)}>
            {t}
          </button>
        ))}
      </div>
      <small>
        {!user && "Sign in to contribute. "}Observations don’t verify repairs.
      </small>
      {r.observations.map((o, i) => (
        <p key={i}>
          {o.type} · {date(o.observed)}
        </p>
      ))}
      {r.events.length > 0 && (
        <details>
          <summary>Recent activity</summary>
          {r.events.map((e, i) => (
            <p key={i}>
              {states[e.action]?.[0] || e.action} · {date(e.at)} {e.evidence}
            </p>
          ))}
        </details>
      )}
      {r.admin && r.source && (
        <button onClick={() => mutate("PATCH", { hidden: !r.hidden })}>
          {r.hidden ? "Restore" : "Hide"} source report
        </button>
      )}
      {r.canEdit && (
        <>
          <button onClick={() => setEdit(!edit)}>
            {edit ? "Cancel edit" : "Edit report"}
          </button>
          {edit && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const d = Object.fromEntries(new FormData(e.target));
                if (d.severity) d.severity = Number(d.severity);
                else delete d.severity;
                mutate("PATCH", d);
              }}
            >
              {categories[r.issueType] && (
                <label>
                  Category
                  <select name="issueType" defaultValue={r.issueType}>
                    {Object.entries(categories).map(([key, v]) => (
                      <option key={key} value={key}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Location label
                <input
                  name="address"
                  maxLength={200}
                  defaultValue={r.address}
                />
              </label>
              <label>
                Description
                <textarea
                  name="description"
                  maxLength={500}
                  defaultValue={r.description}
                />
              </label>
              <label>
                Severity (1–5)
                <input
                  type="number"
                  name="severity"
                  min="1"
                  max="5"
                  defaultValue={r.severity}
                />
              </label>
              {r.admin && (
                <label>
                  Status
                  <select name="status" defaultValue={r.status}>
                    {["reported", "in_progress", "fixed"].map((k) => (
                      <option key={k} value={k}>
                        {states[k][0]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button disabled={busy} className="primary">
                Save changes
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  if (confirm("Delete this report and its photos?"))
                    mutate("DELETE");
                }}
              >
                Delete report
              </button>
            </form>
          )}
        </>
      )}
    </article>
  );
}
