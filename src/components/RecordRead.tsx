"use client";

import { useEffect, useState } from "react";
import { readLabel } from "@/lib/format";

export function RecordRead({ slug, initial }: { slug: string; initial: number }) {
  const [count, setCount] = useState(initial);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/reads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
    })
      .then((response) => response.json())
      .then((result: { count?: number }) => {
        if (!cancelled && typeof result.count === "number") setCount(result.count);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return <span>{readLabel(count)}</span>;
}
