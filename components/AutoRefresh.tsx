"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Reloads the page's data after a short wait, used while genres are still being looked up. */
export default function AutoRefresh({ afterMs = 2000 }: { afterMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(() => router.refresh(), afterMs);
    return () => clearTimeout(t);
  }, [router, afterMs]);
  return null;
}
