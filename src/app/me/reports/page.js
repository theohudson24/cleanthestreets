"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, Page, Summary } from "@/components/Common";
export default function History() {
  const [data, set] = useState(),
    [error, tell] = useState(""),
    [page, change] = useState(1);
  useEffect(() => {
    let active = true;
    api("/api/reports?mine=true&page=" + page)
      .then((r) => {
        if (active) set(r);
      })
      .catch((e) => tell(e.message));
    return () => {
      active = false;
    };
  }, [page]);
  return (
    <Page title="My reports">
      {error ? (
        <>
          <p>{error}</p>
          <Link href="/signin?redirect=/me/reports">Sign in</Link>
        </>
      ) : data ? (
        <>
          <p>{data.pagination.total} reports</p>
          {data.items.map((r) => (
            <Summary key={r.id} r={r} />
          ))}
          <div className="row">
            <button disabled={page === 1} onClick={() => change(page - 1)}>
              Previous
            </button>
            {page} / {data.pagination.totalPages}
            <button
              disabled={page === data.pagination.totalPages}
              onClick={() => change(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      ) : (
        "Loading…"
      )}
    </Page>
  );
}
