import { Summary } from "./Common";
import { categories, states } from "@/lib/road.mjs";
export function Filters({ filters, apply, coverage }) {
  return (
    <form
      className="stack"
      key={JSON.stringify(filters)}
      onSubmit={(e) => {
        e.preventDefault();
        apply(Object.fromEntries(new FormData(e.target)));
      }}
    >
      <label>
        Damage type
        <select name="category" defaultValue={filters.category}>
          <option value="">All road damage</option>
          {Object.entries(categories).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        Status
        <select name="status" defaultValue={filters.status}>
          <option value="active">Active & recent</option>
          <option value="all">All, including history</option>
          {Object.entries(states).map(([k, [v]]) => (
            <option value={k} key={k}>
              {v} · all dates
            </option>
          ))}
        </select>
      </label>
      <label>
        Source
        <select name="source" defaultValue={filters.source}>
          <option value="">All sources</option>
          <option value="community">Community</option>
          {coverage.map((s) => (
            <option key={s.key} value={s.key}>
              {s.name}
            </option>
          ))}
          {filters.source &&
            filters.source !== "community" &&
            !coverage.some((s) => s.key === filters.source) && (
              <option value={filters.source}>
                {filters.source} · outside area
              </option>
            )}
        </select>
      </label>
      <button className="primary">Apply filters</button>
      <button type="button" onClick={() => apply({})}>
        Reset filters
      </button>
      <p>
        Active shows reports up to 90 days old or recently confirmed, plus
        possible detections up to 7 days old. Closed requests may still need
        repair.
      </p>
      <div className="legend">
        {Object.entries(states)
          .slice(0, 4)
          .map(([k, [v, g, t]]) => (
            <span className={"badge " + t} key={k}>
              <b>{g}</b>
              {v}
            </span>
          ))}
      </div>
    </form>
  );
}
export function Results({
  data,
  select,
  highlight,
  page,
  changePage,
  filtered,
  shareArea,
}) {
  if (!data) return <p>Waiting for area results…</p>;
  return (
    <>
      <div className="row">
        <p role="status">{data.total.toLocaleString()} reports in view</p>
        <button onClick={shareArea}>Copy map link</button>
      </div>
      {!data.total && (
        <p>
          {filtered && data.available
            ? "No reports match these filters."
            : "No known active reports here. Roads may still be damaged."}
        </p>
      )}
      {!data.coverage.length ? (
        <p>
          No municipal coverage in this area. Community reports are welcome.
        </p>
      ) : (
        <details>
          <summary>City feeds in view ({data.coverage.length})</summary>
          {data.coverage.map((s) => (
            <p key={s.key}>
              {s.name} ·{" "}
              {s.stale
                ? "stale"
                : s.health === "error"
                  ? "refresh failed"
                  : "updated"}{" "}
              {new Date(s.published + "Z").toLocaleDateString()}
            </p>
          ))}
        </details>
      )}
      {data.items.map((r) => (
        <Summary
          r={r}
          key={r.id}
          selected={r.id === highlight}
          onClick={() => select(r)}
        />
      ))}
      {data.total > 30 && (
        <div className="row">
          <button disabled={page <= 1} onClick={() => changePage(page - 1)}>
            Previous
          </button>
          {page} / {Math.ceil(data.total / 30)}
          <button
            disabled={page * 30 >= data.total}
            onClick={() => changePage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
