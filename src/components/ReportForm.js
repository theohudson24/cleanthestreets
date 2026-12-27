import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { validUS } from "@/lib/geography.mjs";
import { categories } from "@/lib/road.mjs";
import { api, Summary } from "./Common";
import { LocateFixed, MapPin, X } from "lucide-react";
const draftKey = "cts-draft";
const empty = { issueType: "pothole", description: "", severity: "" };
const retained = new Map();
let expiry;
export function forgetDraft() {
  clearTimeout(expiry);
  retained.clear();
  try {
    sessionStorage.removeItem(draftKey);
  } catch {}
}
function Nearby({ point, type, select }) {
  const [matches, set] = useState([]),
    [hidden, hide] = useState(false);
  const { lat, lng } = point;
  useEffect(() => {
    const radius = Number(process.env.NEXT_PUBLIC_NEARBY_METERS || 45);
    const y = radius / 111320,
      x = y / Math.cos((lat * Math.PI) / 180);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          south: lat - y,
          west: Math.max(-180, lng - x),
          north: lat + y,
          east: Math.min(180, lng + x),
          zoom: 19,
          category: type,
        });
        const response = await fetch("/api/map?" + params, {
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        set(
          data.items
            .filter(
              (r) =>
                Math.hypot((lat - r.latitude) / y, (lng - r.longitude) / x) <=
                  1 &&
                r.days <= Number(process.env.NEXT_PUBLIC_NEARBY_DAYS || 90),
            )
            .slice(0, 3),
        );
      } catch {
        if (!controller.signal.aborted) set(null);
      }
    }, 300);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [lat, lng, type]);
  if (matches === null) return <small>Couldn’t check nearby reports.</small>;
  if (hidden || !matches.length) return null;
  return (
    <section>
      <strong>Possible match · View existing</strong>
      {matches.map((r) => (
        <Summary key={r.id} r={r} onClick={() => select(r)} />
      ))}
      <button type="button" onClick={() => hide(true)}>
        Report a different issue
      </button>
    </section>
  );
}
export default function ReportForm({
  point,
  setPoint,
  select,
  restore,
  close,
  locate,
  user,
  returnPath,
  published,
}) {
  const [draft, set] = useState(empty),
    [files, setFiles] = useState([]),
    [ready, init] = useState(false);
  const [busy, wait] = useState(""),
    [message, tell] = useState("");
  const router = useRouter();
  const lock = useRef(false),
    error = useRef();
  useEffect(() => {
    if (user === undefined) return;
    queueMicrotask(() => {
      let saved;
      try {
        saved = JSON.parse(sessionStorage.getItem(draftKey));
      } catch {}
      if (
        saved?.expires > Date.now() &&
        (!saved.owner || saved.owner === user?.id) &&
        saved.draft?.submissionId &&
        Object.hasOwn(categories, saved.draft.issueType) &&
        (!saved.point || validUS(saved.point.lat, saved.point.lng))
      ) {
        set(saved.draft);
        if (saved.point) {
          setPoint(saved.point);
          restore({ ...saved.point, zoom: 17, private: true });
        }
        const current = retained.get(saved.draft.submissionId);
        if (current) setFiles(current);
        else if (saved.files)
          tell(
            "Please reselect your photos after signing in or continue without them.",
          );
      } else {
        forgetDraft();
        set({ ...empty, submissionId: crypto.randomUUID() });
      }
      init(true);
    });
  }, [restore, setPoint, user]);
  useEffect(() => {
    if (!ready) return;
    clearTimeout(expiry);
    expiry = setTimeout(forgetDraft, 3600000);
    retained.set(draft.submissionId, files);
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          draft,
          owner: user?.id,
          point,
          files: files.length,
          expires: Date.now() + 3600000,
        }),
      );
    } catch {
      queueMicrotask(() =>
        tell(
          "Browser storage unavailable. Keep this tab open and sign in separately.",
        ),
      );
    }
  }, [draft, point, files, ready, user]);
  function field(name) {
    return {
      value: draft[name],
      onChange: (e) => set({ ...draft, [name]: e.target.value }),
    };
  }
  function fail(text) {
    tell(text);
    requestAnimationFrame(() => error.current?.focus());
  }
  async function submit(e) {
    e.preventDefault();
    if (lock.current || !ready) return;
    if (!point || !validUS(point.lat, point.lng))
      return fail("Choose a US road location on the map or use search.");
    lock.current = true;
    wait("Checking account…");
    tell("");
    const signIn = () =>
      router.push("/signin?redirect=" + encodeURIComponent(returnPath));
    try {
      const account = (await api("/api/auth/session")).user;
      if (!account) return signIn();
      if (user?.id && user.id !== account.id)
        throw Error("Account changed. Sign back in to continue this draft.");
      const images = [];
      for (const [index, item] of files.entries()) {
        wait("Uploading photo " + (index + 1) + " of " + files.length + "…");
        if (!item.id || item.owner !== account.id) {
          const { id } = await api("/api/uploads", "POST", item.file);
          item.id = id;
          item.owner = account.id;
        }
        images.push(item.id);
      }
      wait("Saving report…");
      const result = await api("/api/reports", "POST", {
        ...draft,
        severity: draft.severity ? Number(draft.severity) : null,
        latitude: point.lat,
        longitude: point.lng,
        address: point.name,
        images,
      });
      forgetDraft();
      published(result);
    } catch (e) {
      if (e.status === 401) return signIn();
      if (e.status === 400 && e.message.includes("Photo expired"))
        files.forEach((f) => delete f.id);
      fail(e.message);
      lock.current = false;
      wait("");
    }
  }
  return (
    <form onSubmit={submit} className="stack">
      <strong className="line">
        <MapPin />
        {point
          ? point.lat.toFixed(5) + ", " + point.lng.toFixed(5)
          : "Choose the damage location"}
      </strong>
      <p>
        Search above or tap the map. Drag the pin to adjust.
        {point?.accuracy ? " GPS ±" + point.accuracy + " m." : ""}
      </p>
      <button type="button" onClick={locate}>
        <LocateFixed />
        Use my location
      </button>
      {point && (
        <details>
          <summary>Adjust pin with keyboard</summary>
          <div className="row">
            {[
              ["North", 1, 0],
              ["South", -1, 0],
              ["East", 0, 1],
              ["West", 0, -1],
            ].map(([direction, y, x]) => (
              <button
                type="button"
                key={direction}
                onClick={() => {
                  const p = {
                    lat: point.lat + y * 0.00005,
                    lng:
                      point.lng +
                      (x * 0.00005) / Math.cos((point.lat * Math.PI) / 180),
                  };
                  if (validUS(p.lat, p.lng)) {
                    setPoint(p);
                    restore({ ...p, zoom: 18, private: true });
                  }
                }}
              >
                {direction}
              </button>
            ))}
          </div>
          <small>Move about 5 metres per step.</small>
        </details>
      )}
      <label>
        Damage type
        <select {...field("issueType")}>
          {Object.entries(categories).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {point && (
        <Nearby
          point={point}
          type={draft.issueType}
          select={select}
          key={[point.lat, point.lng, draft.issueType].join()}
        />
      )}
      <label>
        Severity (optional)
        <select {...field("severity")}>
          <option value="">Not sure</option>
          {[
            "Minor wear",
            "Shallow damage",
            "Noticeable impact",
            "Deep or wide",
            "Major collapse",
          ].map((v, i) => (
            <option key={v} value={i + 1}>
              {i + 1} · {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        Details (optional)
        <textarea
          rows={2}
          placeholder="Lane, direction or a nearby landmark"
          maxLength={500}
          {...field("description")}
        />
      </label>
      <label>
        Photos (optional)
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const items = Array.from(e.target.files);
            e.target.value = "";
            if (
              files.length + items.length > 5 ||
              items.some(
                (f) =>
                  !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
                  f.size > 5242880,
              )
            )
              return fail("Use up to 5 JPG, PNG or WebP photos, 5 MB each.");
            setFiles([...files, ...items.map((file) => ({ file }))]);
            tell("");
          }}
        />
      </label>
      {files.map(({ file }, i) => (
        <button
          key={i}
          type="button"
          disabled={!!busy}
          onClick={() => setFiles(files.filter((_, j) => j !== i))}
        >
          <X />
          Remove {file.name}
        </button>
      ))}
      <small>
        Up to five JPG, PNG or WebP images, 5 MB each. Avoid faces, plates and
        private information. Drafts expire after an hour. Photos may need
        reselecting after sign-in.
      </small>
      <p>
        Only report when safely stopped. For immediate danger or collapse, call
        911 when safe.
      </p>
      <div role="alert" className="danger" ref={error} tabIndex={-1}>
        {message}
      </div>
      <button className="primary" disabled={!!busy || !ready}>
        {busy || (user ? "Publish report" : "Sign in to publish")}
      </button>
      {!user && (
        <Link href={"/signup?redirect=" + encodeURIComponent(returnPath)}>
          Create account to publish
        </Link>
      )}
      <button
        type="button"
        disabled={!!busy}
        onClick={() => {
          forgetDraft();
          close();
        }}
      >
        Discard draft
      </button>
    </form>
  );
}
