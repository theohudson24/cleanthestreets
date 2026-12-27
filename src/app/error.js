"use client";
import { Page } from "@/components/Common";
export default function Error({ reset }) {
  return (
    <Page title="Page unavailable">
      <button onClick={reset}>Try again</button>
    </Page>
  );
}
