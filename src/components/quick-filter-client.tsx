"use client";
import { useEffect } from "react";
import { QUICK_FILTER_SCRIPT } from "./quick-filter";

/** Wires up the asset list's instant filter once the page is interactive. */
export function QuickFilter() {
  useEffect(() => {
    // eslint-disable-next-line no-new-func
    new Function(QUICK_FILTER_SCRIPT)();
  }, []);
  return null;
}
