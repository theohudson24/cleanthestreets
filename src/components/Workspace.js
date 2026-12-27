"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Plus,
  List,
  SlidersHorizontal,
  X,
  ArrowLeft,
  Info,
} from "lucide-react";
import { Brand, Account, useAccount } from "./Common";
import Search from "./Search";
import { Filters, Results } from "./Results";
import Link from "next/link";
const Details = dynamic(() => import("./Details"), {
  loading: () => <p role="status">Loading report…</p>,
});
const ReportForm = dynamic(() => import("./ReportForm"), {
  loading: () => <p role="status">Opening form…</p>,
});
import { categories, states } from "@/lib/road.mjs";
const Map = dynamic(() => import("./Map"), {
  ssr: false,
  loading: () => (
    <div className="loading" role="status">
      Loading road map…
    </div>
  ),
});
const overview = { lat: 38.8, lng: -97, zoom: 4 };
function useArea(bounds, filters, page, revision) {
  const [result, set] = useState({});
  const started = useRef(false);
  useEffect(() => {
    if (!bounds) return;
    let controller;
    const refresh = async () => {
      if (document.hidden) return;
      started.current = true;
      controller?.abort();
      const request = new AbortController();
      controller = request;
      set((prev) => ({ ...prev, busy: true, error: null }));
      try {
        const r = await fetch(
          "/api/map?" + new URLSearchParams({ ...bounds, ...filters, page }),
          { signal: request.signal, cache: "no-store" },
        );
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!request.signal.aborted) set({ data });
      } catch {
        if (!request.signal.aborted)
          set((prev) => ({
            ...prev,
            busy: false,
            error: "Reports unavailable.",
          }));
      }
    };
    const timer = setTimeout(refresh, started.current ? 110 : 0),
      interval = setInterval(refresh, 60000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      clearTimeout(timer);
      clearInterval(interval);
      controller?.abort();
    };
  }, [bounds, filters, page, revision]);
  return result;
}
export default function Workspace({ initial, compose = false }) {
  const user = useAccount(),
    trigger = useRef(),
    sheet = useRef(),
    listButton = useRef(),
    geo = useRef(0);
  const [panel, setPanel] = useState(
    compose
      ? "report"
      : Number(initial.selected || initial.success) > 0
        ? "detail"
        : initial.list
          ? "list"
          : "",
  );
  const [selected, setSelected] = useState(
    Number(initial.selected || initial.success) || null,
  );
  const [published, setPublished] = useState(Number(initial.success) || null);
  const [highlight, setHighlight] = useState(selected);
  const [point, setPoint] = useState(null),
    [message, setMessage] = useState("");
  const [filters, setFilters] = useState(() => {
    const f = {};
    if (Object.hasOwn(categories, initial.category))
      f.category = initial.category;
    if (initial.status === "all" || Object.hasOwn(states, initial.status))
      f.status = initial.status;
    if (/^[a-z]{2,20}$/.test(initial.source || "")) f.source = initial.source;
    return f;
  });
  const [camera, setCamera] = useState(() =>
    Math.abs(Number(initial.lat)) <= 85 && Math.abs(Number(initial.lng)) <= 180
      ? {
          lat: +initial.lat,
          lng: +initial.lng,
          zoom: Math.max(3, Math.min(19, parseInt(initial.zoom) || 12)),
        }
      : overview,
  );
  const [bounds, setArea] = useState(),
    [page, setPage] = useState(1),
    [revision, refresh] = useState(0);
  const [back, setBack] = useState("");
  const [view, setView] = useState(null);
  const previous = useRef(null),
    viewRef = useRef(null);
  const onView = useCallback((view) => {
    viewRef.current = view;
    setView(view);
  }, []);
  const activeView = () =>
    camera.private || reporting ? camera : viewRef.current || camera;
  const { data, error, busy } = useArea(bounds, filters, page, revision);
  const reporting = panel === "report";
  const filtered = Object.keys(filters).length > 0;
  useEffect(() => {
    if (data && data.total <= (page - 1) * 30 && page > 1)
      queueMicrotask(() => setPage(1));
  }, [page, data]);
  const setBounds = useCallback((b) => {
    setArea((old) => (JSON.stringify(old) === JSON.stringify(b) ? old : b));
  }, []);
  useEffect(() => {
    if (panel) {
      sheet.current?.focus();
      sheet.current?.scrollTo(0, 0);
    }
  }, [panel, selected, page]);
  function url(next, reportId, view = camera, f = filters) {
    const q = new URLSearchParams(f);
    if (view !== overview && !view.private && next !== "report") {
      q.set("lat", view.lat.toFixed(3));
      q.set("lng", view.lng.toFixed(3));
      q.set("zoom", view.zoom);
    }
    if (next === "detail") q.set("selected", reportId);
    if (next === "list") q.set("list", "1");
    return (next === "report" ? "/report" : "/") + (q.size ? "?" + q : "");
  }
  function open(next, id = null, view = activeView(), f = filters) {
    if (!panel) trigger.current = document.activeElement;
    geo.current++;
    setMessage("");
    setPanel(next);
    if (next === "list" && back !== "list") setPage(1);
    setSelected(id);
    const destination = url(next, id, view, f);
    if (
      next &&
      next !== "filters" &&
      next !== panel &&
      panel !== "report" &&
      panel !== "detail"
    ) {
      history.replaceState(
        { cts: true },
        "",
        url(panel, selected, activeView()),
      );
      history.pushState({ cts: true }, "", destination);
    } else history.replaceState({ cts: true }, "", destination);
    if (!next)
      requestAnimationFrame(() => {
        (trigger.current?.isConnected
          ? trigger.current
          : listButton.current
        )?.focus();
      });
  }
  useEffect(() => {
    function restoreHistory(event) {
      if (!event.state?.cts) return;
      const params = new URLSearchParams(location.search);
      const id = Number(params.get("selected"));
      const next = {};
      if (Object.hasOwn(categories, params.get("category")))
        next.category = params.get("category");
      if (
        params.get("status") === "all" ||
        Object.hasOwn(states, params.get("status"))
      )
        next.status = params.get("status");
      if (/^[a-z]{2,20}$/.test(params.get("source") || ""))
        next.source = params.get("source");
      geo.current++;
      setFilters(next);
      setPage(1);
      setBack("");
      setSelected(id || null);
      setPanel(
        location.pathname === "/report"
          ? "report"
          : id
            ? "detail"
            : params.has("list")
              ? "list"
              : "",
      );
      if (
        params.has("lat") &&
        params.has("lng") &&
        Math.abs(+params.get("lat")) <= 85 &&
        Math.abs(+params.get("lng")) <= 180
      )
        setCamera({
          lat: +params.get("lat"),
          lng: +params.get("lng"),
          zoom: Math.min(19, Math.max(3, Number(params.get("zoom")) || 4)),
        });
      else setCamera(overview);
    }
    window.addEventListener("popstate", restoreHistory);
    return () => window.removeEventListener("popstate", restoreHistory);
  }, []);
  function close() {
    if (panel === "detail" && back && previous.current) {
      setCamera(previous.current);
      open(back, null, previous.current);
    } else open("");
    setBack("");
  }
  function select(r) {
    previous.current = activeView();
    setHighlight(r.id);
    setBack(panel === "list" || panel === "report" ? panel : "");
    const view = { lat: r.latitude, lng: r.longitude, zoom: 17 };
    setCamera(view);
    open("detail", r.id, view);
  }
  const centerReport = useCallback((r) => {
    setCamera((prev) =>
      prev.lat === r.latitude && prev.lng === r.longitude
        ? prev
        : { lat: r.latitude, lng: r.longitude, zoom: 17 },
    );
  }, []);
  async function pick({ lat, lng, accuracy, name }) {
    const token = ++geo.current;
    const geoCheck = await import("@/lib/geography.mjs").catch(() => null);
    if (token !== geo.current) return;
    if (!geoCheck?.validUS(lat, lng)) {
      setMessage("Select a location on a US road.");
      return;
    }
    setPoint({ lat, lng, accuracy, name });
    setMessage("");
  }
  function choose(place) {
    geo.current++;
    setCamera(place);
    if (reporting) {
      pick({ ...place, name: place.zoom >= 17 ? place.name : undefined });
      setMessage("Check the pin and adjust it on the map.");
    } else {
      open("", null, place);
      setPoint(null);
    }
  }
  function locate() {
    if (!navigator.geolocation) {
      setMessage("Location unavailable. Try search.");
      return;
    }
    const token = ++geo.current;
    setMessage("Finding your location…");
    function fail() {
      if (token === geo.current)
        setMessage("Location unavailable. Search or choose a pin instead.");
    }
    const timer = setTimeout(() => {
      fail();
      if (token === geo.current) geo.current++;
    }, 11000);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        clearTimeout(timer);
        if (token !== geo.current) return;
        const p = {
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: Math.round(coords.accuracy),
          zoom: 16,
          private: true,
        };
        const geoCheck = await import("@/lib/geography.mjs").catch(() => null);
        if (token !== geo.current) return;
        if (!geoCheck?.validUS(p.lat, p.lng)) {
          fail();
          return;
        }
        setCamera(p);
        setPoint(p);
        setMessage(
          "Accurate to about " + p.accuracy + " m. Check the position.",
        );
      },
      () => {
        clearTimeout(timer);
        fail();
      },
      { timeout: 10000, maximumAge: 30000, enableHighAccuracy: true },
    );
  }
  function move(r) {
    const view = {
      lat: r.latitude,
      lng: r.longitude,
      zoom: Math.min(19, bounds.zoom + 3),
    };
    setCamera(view);
    if (bounds.zoom === 19) open("list", null, view);
  }
  function apply(f) {
    const next = Object.fromEntries(
      Object.entries(f).filter(([, v]) => v && v !== "active"),
    );
    setPage(1);
    setFilters(next);
    open("", null, activeView(), next);
  }
  const markers = data?.pins || [];
  const [detailPin, setDetailPin] = useState(null);
  const showDetail = selected && detailPin?.id === selected;
  const pins =
    showDetail && !markers.some((r) => r.id === selected)
      ? [...markers, detailPin]
      : markers;
  const title = {
    filters: "Filters",
    list: "Area reports",
    report: "Report road damage",
    detail: "Report details",
  }[panel];
  const notice =
    message ||
    error ||
    (data?.coverage.some((s) => s.stale || s.health === "error")
      ? "Some city feeds are delayed. See list."
      : data && !data.total
        ? filtered && data.available
          ? "No matching reports."
          : data.coverage.length
            ? "No known active reports."
            : "Community only · No known reports."
        : "");
  function shareArea() {
    if (!view) return;
    const href =
      location.origin +
      url("", null, {
        ...view,
        lat: +view.lat.toFixed(3),
        lng: +view.lng.toFixed(3),
      });
    navigator.clipboard
      ?.writeText(href)
      .then(() => setMessage("Map link copied."))
      .catch(() => setMessage(href));
    if (!navigator.clipboard) setMessage(href);
  }
  const openList = () => {
    setPage(1);
    open("list");
  };
  return (
    <main
      className={"workspace " + (panel ? "expanded " : "") + panel}
      onKeyDown={(e) => {
        if (e.key === "Escape" && panel) close();
      }}
    >
      {!panel && (
        <h1 className="sr-only">Find and report road damage across the US</h1>
      )}
      <header>
        <Brand />
        <Search choose={choose} />
        <button
          className={"filters button " + (filtered ? "accent" : "")}
          aria-label="Filters"
          aria-expanded={panel === "filters"}
          onClick={() => (panel === "filters" ? close() : open("filters"))}
        >
          <SlidersHorizontal />
          <span>Filters</span>
          {filtered && " •"}
        </button>
        {!panel && (
          <button
            className="primary report-action"
            onClick={() => open("report")}
          >
            <Plus />
            Report road damage
          </button>
        )}
        <Account user={user} />
      </header>
      <div className="surface">
        <section className="canvas" aria-label="Road surface damage map">
          {!panel && (
            <button className="list-btn" ref={listButton} onClick={openList}>
              <List />
              View list{" "}
              <strong>
                {data?.total.toLocaleString() ?? (busy ? "…" : "–")}
              </strong>
            </button>
          )}
          <Map
            bounds={bounds}
            overview={camera === overview}
            {...{
              onView,
              camera,
              setBounds,
              pins,
              selected,
              select,
              move,
              pick,
              reporting,
              locate,
              openList,
            }}
            point={reporting || (point?.accuracy && !selected) ? point : null}
          />
          {notice && (
            <div className="notice" role="status">
              {notice}
              {error ? (
                <button onClick={() => refresh((x) => x + 1)}>Retry</button>
              ) : message ? (
                <button aria-label="Dismiss" onClick={() => setMessage("")}>
                  <X />
                </button>
              ) : null}
            </div>
          )}
          {!panel && (
            <Link prefetch={false} className="about" href="/about">
              <Info />
              About the data
            </Link>
          )}
          {!panel && (
            <div className="key">
              {["reported", "in_progress", "possible"].map((k) => (
                <span className={"badge " + states[k][2]} key={k}>
                  <b>{states[k][1]}</b>
                  {states[k][0]}
                </span>
              ))}
            </div>
          )}
          <div className="attribution">
            <a href="https://www.openstreetmap.org/copyright">
              © OpenStreetMap contributors
            </a>
          </div>
        </section>
        {panel && (
          <section
            className="sheet"
            tabIndex={-1}
            aria-label={title}
            ref={sheet}
          >
            <div className="sheet-top">
              <h1>{title}</h1>
              <button
                aria-label={panel === "detail" && back ? "Back" : "Close"}
                onClick={close}
              >
                {panel === "detail" && back ? <ArrowLeft /> : <X />}
              </button>
            </div>
            <div className="inner">
              {panel === "list" && (
                <Results
                  {...{ data, select, highlight, page, filtered }}
                  changePage={setPage}
                  shareArea={shareArea}
                />
              )}
              {panel === "filters" && (
                <Filters
                  {...{ filters, apply }}
                  coverage={data?.coverage || []}
                />
              )}
              {selected && (
                <Details
                  id={selected}
                  user={user}
                  success={published === selected}
                  backToMap={() => open("")}
                  center={centerReport}
                  setPin={setDetailPin}
                  changed={() => refresh((x) => x + 1)}
                  returnPath={url("detail", selected)}
                />
              )}
              {reporting && (
                <ReportForm
                  {...{ point, setPoint, select, locate, user }}
                  published={(r) => {
                    setPublished(r.id);
                    setBack("");
                    setPoint(null);
                    const view = {
                      lat: r.latitude,
                      lng: r.longitude,
                      zoom: 17,
                    };
                    setCamera(view);
                    open("detail", r.id, view);
                    refresh((x) => x + 1);
                  }}
                  restore={setCamera}
                  close={() => {
                    setPoint(null);
                    open("");
                  }}
                  returnPath={url("report")}
                />
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
