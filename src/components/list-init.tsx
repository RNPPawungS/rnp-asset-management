"use client";
import { useEffect } from "react";
import { initList } from "./list-paging";

/** Wires up pagination and the first-column filter of the list with this id once the page is interactive. */
export function ListInit({ id }: { id: string }) {
  useEffect(() => {
    const el = document.getElementById(id);
    return el ? initList(el) : undefined;
  }, [id]);
  return null;
}
