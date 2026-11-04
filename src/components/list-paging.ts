/**
 * Pagination and first-column filtering for any server-rendered list (table rows, cards, list items).
 *
 * Markup contract (rendered by <ListTools>):
 *  - root `[data-list]` with translated templates in data-t-* attributes
 *  - items `[data-item]`; the text filtered on is `data-key`, or the first table cell's text
 *  - an item with `data-off` is hidden by another filter on the page (e.g. the asset quick filter)
 *  - `[data-list-filter]` input, `[data-list-reset]` button, `[data-list-size]` select,
 *    `[data-list-count]`, `[data-list-pager]`, `[data-list-empty]`
 * Other filters ask the list to re-apply by dispatching `list:refresh` on document.
 */
export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;
const SIZE_KEY = "rnp:pageSize";

function fill(s: string, vars: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

export function initList(root: HTMLElement): () => void {
  if (root.dataset.ready) return () => {};
  const $ = <E extends Element>(sel: string) => root.querySelector<E>(sel);
  const filter = $<HTMLInputElement>("[data-list-filter]");
  const reset = $<HTMLButtonElement>("[data-list-reset]");
  const sizeSel = $<HTMLSelectElement>("[data-list-size]");
  const count = $<HTMLElement>("[data-list-count]");
  const pager = $<HTMLElement>("[data-list-pager]");
  const empty = $<HTMLElement>("[data-list-empty]");
  const T = root.dataset;
  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-item]"));
  const keys = items.map((el) =>
    (el.dataset.key ?? (el instanceof HTMLTableRowElement ? el.cells[0]?.textContent : el.textContent) ?? "").toLowerCase());

  let page = 1;
  let size: number = DEFAULT_PAGE_SIZE; // 0 = all
  try {
    const saved = localStorage.getItem(SIZE_KEY);
    if (saved === "all") size = 0;
    else if (saved && (PAGE_SIZES as readonly number[]).includes(Number(saved))) size = Number(saved);
  } catch {}
  if (sizeSel) sizeSel.value = size ? String(size) : "all";

  function button(label: string, target: number, opts: { current?: boolean; disabled?: boolean; aria?: string } = {}) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (opts.aria) b.setAttribute("aria-label", opts.aria);
    b.className = `min-w-8 rounded-md border px-2 py-1 text-xs ${opts.current ? "border-orange-600 bg-orange-50 font-semibold text-orange-700" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"} disabled:cursor-default disabled:opacity-40`;
    if (opts.current) b.setAttribute("aria-current", "page");
    b.disabled = !!opts.disabled || !!opts.current;
    b.addEventListener("click", () => { page = target; apply(); scrollIntoView(); });
    return b;
  }

  function scrollIntoView() {
    const top = root.getBoundingClientRect().top;
    if (top < 0) root.scrollIntoView({ block: "start" });
  }

  function renderPager(pages: number) {
    if (!pager) return;
    pager.replaceChildren();
    pager.hidden = pages <= 1;
    if (pages <= 1) return;
    pager.append(button("‹", page - 1, { disabled: page === 1, aria: T.tPrev }));
    const nums = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
    let last = 0;
    [...nums].sort((a, b) => a - b).forEach((n) => {
      if (n - last > 1) {
        const gap = document.createElement("span");
        gap.className = "px-1 text-xs text-zinc-400";
        gap.textContent = "…";
        pager.append(gap);
      }
      pager.append(button(String(n), n, { current: n === page }));
      last = n;
    });
    pager.append(button("›", page + 1, { disabled: page === pages, aria: T.tNext }));
  }

  function apply() {
    const terms = (filter?.value ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const matched: HTMLElement[] = [];
    const external = items.filter((el) => !el.hasAttribute("data-off")).length;
    items.forEach((el, i) => {
      const ok = !el.hasAttribute("data-off") && terms.every((t) => keys[i].includes(t));
      if (ok) matched.push(el);
      el.hidden = true;
    });
    const pages = size ? Math.max(1, Math.ceil(matched.length / size)) : 1;
    page = Math.min(Math.max(1, page), pages);
    const from = size ? (page - 1) * size : 0;
    const to = size ? Math.min(matched.length, from + size) : matched.length;
    for (let i = from; i < to; i++) matched[i].hidden = false;

    if (count) {
      let text = matched.length
        ? fill(T.tRange ?? "", { from: from + 1, to, n: matched.length })
        : T.tNone ?? "";
      if (matched.length < items.length) text += " " + fill(T.tFiltered ?? "", { total: items.length });
      count.textContent = text;
    }
    if (empty) empty.hidden = items.length === 0 || matched.length > 0;
    if (reset) reset.disabled = terms.length === 0 && external === items.length && !hasFormFilter();
    renderPager(pages);
  }

  // The asset page's own filter form counts as "a filter is set" for the reset button.
  function form() {
    return T.resetForm ? (document.getElementById(T.resetForm) as HTMLFormElement | null) : null;
  }
  function hasFormFilter() {
    const f = form();
    return !!f && Array.from(f.elements).some((el) => "value" in el && (el as HTMLInputElement).name && (el as HTMLInputElement).value);
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const onInput = () => { clearTimeout(timer); timer = setTimeout(() => { page = 1; apply(); }, 80); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Enter") e.preventDefault(); };
  const onSize = () => {
    const v = sizeSel?.value ?? "";
    size = v === "all" ? 0 : Number(v) || DEFAULT_PAGE_SIZE;
    try { localStorage.setItem(SIZE_KEY, v); } catch {}
    page = 1;
    apply();
  };
  const onReset = () => {
    if (filter) filter.value = "";
    form()?.reset();
    page = 1;
    apply();
    filter?.focus();
  };
  const onRefresh = () => { page = 1; apply(); };

  filter?.addEventListener("input", onInput);
  filter?.addEventListener("keydown", onKey);
  sizeSel?.addEventListener("change", onSize);
  reset?.addEventListener("click", onReset);
  document.addEventListener("list:refresh", onRefresh);
  root.dataset.ready = "1";
  apply();

  return () => {
    clearTimeout(timer);
    filter?.removeEventListener("input", onInput);
    filter?.removeEventListener("keydown", onKey);
    sizeSel?.removeEventListener("change", onSize);
    reset?.removeEventListener("click", onReset);
    document.removeEventListener("list:refresh", onRefresh);
    delete root.dataset.ready;
  };
}
