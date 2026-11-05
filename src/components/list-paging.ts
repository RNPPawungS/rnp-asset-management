/**
 * Pagination plus spreadsheet-style column filters for any server-rendered list.
 *
 * Markup contract (rendered by <ListTools>):
 *  - root `[data-list]` with translated texts in data-t-* attributes
 *  - items `[data-item]`; an item with `data-off` is hidden by another filter on the page
 *  - columns:
 *      tables: every `thead th` with text (and without `data-nofilter`) gets a filter button; a cell's
 *              value is its `data-v`, else its text, and it sorts by `data-s` when given; a cell holding
 *              several values (e.g. tags) lists them in `data-vs`, separated by "|"
 *      other lists: `[data-field="i"]` buttons in the toolbar; item values in `data-f{i}` / `data-s{i}`
 *  - `[data-list-reset]`, `[data-list-size]`, `[data-list-count]`, `[data-list-pager]`, `[data-list-empty]`
 * Each column menu works like a Google Sheets / Excel filter: sort A→Z or Z→A, search the values,
 * tick the values to keep. Other filters ask the list to re-apply by dispatching `list:refresh`.
 */
export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;
// Key renamed when the default changed to 10, so choices saved under the old default of 20 are dropped.
const SIZE_KEY = "rnp:pageSize:v2";
const MAX_VALUES = 500;

type Col = { label: string; btn: HTMLButtonElement; values: string[][]; sorts: string[] };

function fill(s: string, vars: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
const clean = (s: string | null | undefined) => {
  const v = (s ?? "").replace(/\s+/g, " ").trim();
  return v === "-" ? "" : v;
};
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const FUNNEL = '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M1.5 2h13l-5 6.2V13l-3 1.5V8.2z"/></svg>';

export function initList(root: HTMLElement): () => void {
  if (root.dataset.ready) return () => {};
  const $ = <E extends Element>(sel: string) => root.querySelector<E>(sel);
  const reset = $<HTMLButtonElement>("[data-list-reset]");
  const sizeSel = $<HTMLSelectElement>("[data-list-size]");
  const count = $<HTMLElement>("[data-list-count]");
  const pager = $<HTMLElement>("[data-list-pager]");
  const empty = $<HTMLElement>("[data-list-empty]");
  const T = root.dataset;
  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-item]"));
  const added: HTMLElement[] = [];

  // ---- columns -------------------------------------------------------------------------------
  const cols: Col[] = [];
  const table = root.querySelector("table");
  if (table && items[0] instanceof HTMLTableRowElement) {
    Array.from(table.querySelectorAll<HTMLTableCellElement>("thead th")).forEach((th) => {
      const label = clean(th.textContent);
      if (!label || th.hasAttribute("data-nofilter")) return;
      const idx = th.cellIndex;
      const btn = el("button", "ml-1 inline-flex h-5 w-5 items-center justify-center rounded align-middle text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700");
      btn.type = "button";
      btn.innerHTML = FUNNEL;
      btn.setAttribute("aria-label", fill(T.tFilterCol ?? "", { label }));
      btn.title = btn.getAttribute("aria-label")!;
      th.classList.add("whitespace-nowrap");
      th.append(btn);
      added.push(btn);
      const cells = items.map((r) => (r as HTMLTableRowElement).cells[idx]);
      cols.push({
        label, btn,
        values: cells.map((c) => {
          if (c?.dataset.vs !== undefined) {
            const vs = c.dataset.vs.split("|").map(clean).filter(Boolean);
            return vs.length ? vs : [""];
          }
          return [clean(c?.dataset.v ?? c?.textContent)];
        }),
        sorts: cells.map((c) => clean(c?.dataset.s ?? c?.dataset.v ?? c?.textContent)),
      });
    });
  } else {
    root.querySelectorAll<HTMLButtonElement>("[data-field]").forEach((btn) => {
      const i = btn.dataset.field!;
      cols.push({
        label: clean(btn.textContent), btn,
        values: items.map((it) => [clean(it.getAttribute(`data-f${i}`))]),
        sorts: items.map((it) => clean(it.getAttribute(`data-s${i}`) ?? it.getAttribute(`data-f${i}`))),
      });
    });
  }
  const allowed: (Set<string> | null)[] = cols.map(() => null);
  let sort: { col: number; dir: 1 | -1 } | null = null;
  const parents = Array.from(new Set(items.map((it) => it.parentElement!)));
  const original = items.slice();
  const collator = new Intl.Collator(document.documentElement.lang === "en" ? "en" : "th", { numeric: true, sensitivity: "base" });

  // ---- paging --------------------------------------------------------------------------------
  let page = 1;
  let size: number = DEFAULT_PAGE_SIZE; // 0 = all
  try {
    const saved = localStorage.getItem(SIZE_KEY);
    if (saved === "all") size = 0;
    else if (saved && (PAGE_SIZES as readonly number[]).includes(Number(saved))) size = Number(saved);
  } catch {}
  if (sizeSel) sizeSel.value = size ? String(size) : "all";

  function pageButton(label: string, target: number, opts: { current?: boolean; disabled?: boolean; aria?: string } = {}) {
    const b = el("button", `min-w-8 rounded-md border px-2 py-1 text-xs ${opts.current ? "border-orange-600 bg-orange-50 font-semibold text-orange-700" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"} disabled:cursor-default disabled:opacity-40`, label);
    b.type = "button";
    if (opts.aria) b.setAttribute("aria-label", opts.aria);
    if (opts.current) b.setAttribute("aria-current", "page");
    b.disabled = !!opts.disabled || !!opts.current;
    b.addEventListener("click", () => {
      page = target;
      apply();
      if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: "start" });
    });
    return b;
  }

  function renderPager(pages: number) {
    if (!pager) return;
    pager.replaceChildren();
    pager.hidden = pages <= 1;
    if (pages <= 1) return;
    pager.append(pageButton("‹", page - 1, { disabled: page === 1, aria: T.tPrev }));
    const nums = [...new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages))].sort((a, b) => a - b);
    let last = 0;
    for (const n of nums) {
      if (n - last > 1) pager.append(el("span", "px-1 text-xs text-zinc-400", "…"));
      pager.append(pageButton(String(n), n, { current: n === page }));
      last = n;
    }
    pager.append(pageButton("›", page + 1, { disabled: page === pages, aria: T.tNext }));
  }

  // ---- filtering -----------------------------------------------------------------------------
  const idxOf = new Map(items.map((it, i) => [it, i]));
  const passes = (i: number, skip = -1) =>
    !items[i].hasAttribute("data-off") && allowed.every((set, c) => c === skip || !set || cols[c].values[i].some((v) => set.has(v)));

  function apply() {
    // Sorting reorders the DOM; without a sort the server's order comes back.
    const order = sort
      ? original.slice().sort((a, b) => sort!.dir * collator.compare(cols[sort!.col].sorts[idxOf.get(a)!], cols[sort!.col].sorts[idxOf.get(b)!]))
      : original;
    if (parents.length === 1) parents[0].append(...order.filter((it) => it.parentElement === parents[0]));

    const matched = order.filter((it) => passes(idxOf.get(it)!));
    const pages = size ? Math.max(1, Math.ceil(matched.length / size)) : 1;
    page = Math.min(Math.max(1, page), pages);
    const from = size ? (page - 1) * size : 0;
    const to = size ? Math.min(matched.length, from + size) : matched.length;
    // data-match marks every item that passes the filters on any page (used e.g. by label export).
    items.forEach((it) => { it.hidden = true; it.removeAttribute("data-match"); });
    matched.forEach((it) => it.setAttribute("data-match", ""));
    for (let i = from; i < to; i++) matched[i].hidden = false;

    if (count) {
      let text = matched.length ? fill(T.tRange ?? "", { from: from + 1, to, n: matched.length }) : T.tNone ?? "";
      if (matched.length < items.length) text += " " + fill(T.tFiltered ?? "", { total: items.length });
      count.textContent = text;
    }
    if (empty) empty.hidden = items.length === 0 || matched.length > 0;
    cols.forEach((c, i) => {
      const on = !!allowed[i] || sort?.col === i;
      c.btn.classList.toggle("text-orange-600", on);
      c.btn.classList.toggle("bg-orange-100", on);
      c.btn.classList.toggle("text-zinc-400", !on);
      c.btn.dataset.active = on ? "1" : "";
    });
    if (reset) reset.disabled = !allowed.some(Boolean) && !sort && items.every((it) => !it.hasAttribute("data-off")) && !hasFormFilter();
    renderPager(pages);
  }

  function form() {
    return T.resetForm ? (document.getElementById(T.resetForm) as HTMLFormElement | null) : null;
  }
  function hasFormFilter() {
    const f = form();
    return !!f && Array.from(f.elements).some((e) => (e as HTMLInputElement).name && (e as HTMLInputElement).value);
  }

  // ---- column menu ---------------------------------------------------------------------------
  let menu: HTMLDivElement | null = null;
  let menuCol = -1;

  function closeMenu() {
    menu?.remove();
    menu = null;
    menuCol = -1;
  }

  function openMenu(c: number) {
    if (menuCol === c) return closeMenu();
    closeMenu();
    menuCol = c;
    const col = cols[c];
    // Values present among items that pass every other filter, like a spreadsheet does.
    const counts = new Map<string, number>();
    items.forEach((_, i) => { if (passes(i, c)) col.values[i].forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1)); });
    allowed[c]?.forEach((v) => { if (!counts.has(v)) counts.set(v, 0); });
    const values = [...counts.keys()].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : collator.compare(a, b)));
    const checked = new Set(allowed[c] ?? values);

    const m = el("div", "fixed z-50 w-72 max-w-[calc(100vw-16px)] rounded-xl border border-zinc-200 bg-white p-3 text-sm font-normal normal-case tracking-normal text-zinc-700 shadow-xl");
    m.setAttribute("role", "dialog");
    m.setAttribute("aria-label", fill(T.tFilterCol ?? "", { label: col.label }));
    m.append(el("div", "mb-2 truncate text-xs font-semibold text-zinc-500", col.label));

    const sortRow = el("div", "mb-2 grid grid-cols-2 gap-1.5");
    const sortBtn = (text: string, dir: 1 | -1) => {
      const b = el("button", `rounded-md border px-2 py-1.5 text-xs ${sort?.col === c && sort.dir === dir ? "border-orange-600 bg-orange-50 text-orange-700" : "border-zinc-200 hover:bg-zinc-50"}`, text);
      b.type = "button";
      b.addEventListener("click", () => {
        sort = sort?.col === c && sort.dir === dir ? null : { col: c, dir };
        page = 1;
        apply();
        closeMenu();
      });
      return b;
    };
    sortRow.append(sortBtn(T.tSortAsc ?? "A→Z", 1), sortBtn(T.tSortDesc ?? "Z→A", -1));
    m.append(sortRow);

    const search = el("input", "mb-2 block w-full rounded-md border border-zinc-300 px-2 py-1.5 text-xs outline-none focus:border-orange-500");
    search.type = "search";
    search.placeholder = `🔍 ${T.tSearchValues ?? ""}`;
    m.append(search);

    const links = el("div", "mb-1 flex gap-3 text-xs");
    const selAll = el("button", "text-orange-700 hover:underline", T.tSelectAll);
    const selNone = el("button", "text-orange-700 hover:underline", T.tClearAll);
    selAll.type = selNone.type = "button";
    const shownCount = el("span", "ml-auto text-zinc-400");
    links.append(selAll, selNone, shownCount);
    m.append(links);

    const list = el("div", "max-h-60 overflow-y-auto rounded-md border border-zinc-100 py-1");
    m.append(list);
    let rows: { v: string; box: HTMLInputElement; row: HTMLElement }[] = [];
    values.slice(0, MAX_VALUES).forEach((v) => {
      const row = el("label", "flex cursor-pointer items-center gap-2 px-2 py-1 hover:bg-zinc-50");
      const box = el("input", "accent-orange-600");
      box.type = "checkbox";
      box.checked = checked.has(v);
      box.addEventListener("change", () => (box.checked ? checked.add(v) : checked.delete(v)));
      const text = el("span", `min-w-0 flex-1 truncate ${v ? "" : "italic text-zinc-400"}`, v || T.tBlank);
      text.title = v;
      row.append(box, text, el("span", "text-xs text-zinc-400", String(counts.get(v) ?? 0)));
      list.append(row);
      rows.push({ v, box, row });
    });
    if (values.length > MAX_VALUES) list.append(el("div", "px-2 py-1 text-xs text-zinc-400", fill(T.tMore ?? "", { n: values.length - MAX_VALUES })));

    const visible = () => rows.filter((r) => !r.row.hidden);
    const updateShown = () => (shownCount.textContent = search.value ? `${visible().length}/${values.length}` : "");
    search.addEventListener("input", () => {
      const q = search.value.toLowerCase().trim();
      rows.forEach((r) => (r.row.hidden = !!q && !(r.v || T.tBlank || "").toLowerCase().includes(q)));
      updateShown();
    });
    search.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ok.click(); } });
    selAll.addEventListener("click", () => visible().forEach((r) => { r.box.checked = true; checked.add(r.v); }));
    selNone.addEventListener("click", () => visible().forEach((r) => { r.box.checked = false; checked.delete(r.v); }));

    const actions = el("div", "mt-3 flex justify-end gap-2");
    const clearCol = el("button", "mr-auto text-xs text-zinc-500 hover:underline", T.tClearCol);
    const cancel = el("button", "btn-secondary btn-sm", T.tCancel);
    const ok = el("button", "btn-primary btn-sm", T.tOk);
    clearCol.type = cancel.type = ok.type = "button";
    clearCol.addEventListener("click", () => { allowed[c] = null; if (sort?.col === c) sort = null; page = 1; apply(); closeMenu(); });
    cancel.addEventListener("click", closeMenu);
    ok.addEventListener("click", () => {
      // While searching, keep only the ticked values that match the search (as in Excel).
      const keep = new Set((search.value ? visible() : rows).filter((r) => r.box.checked).map((r) => r.v));
      values.slice(MAX_VALUES).forEach((v) => { if (!search.value && checked.has(v)) keep.add(v); });
      allowed[c] = values.every((v) => keep.has(v)) ? null : keep;
      page = 1;
      apply();
      closeMenu();
    });
    actions.append(clearCol, cancel, ok);
    m.append(actions);

    document.body.append(m);
    menu = m;
    position();
    search.focus();
  }

  function position() {
    if (!menu || menuCol < 0) return;
    const r = cols[menuCol].btn.getBoundingClientRect();
    const w = menu.offsetWidth, h = menu.offsetHeight;
    let left = Math.min(r.left, window.innerWidth - w - 8);
    left = Math.max(8, left);
    let top = r.bottom + 4;
    if (top + h > window.innerHeight - 8 && r.top - h - 4 > 8) top = r.top - h - 4;
    menu.style.left = `${left}px`;
    menu.style.top = `${Math.max(8, top)}px`;
  }

  const btnHandlers = cols.map((_, i) => (e: Event) => { e.preventDefault(); e.stopPropagation(); openMenu(i); });
  cols.forEach((c, i) => c.btn.addEventListener("click", btnHandlers[i]));
  const onDocDown = (e: MouseEvent) => {
    if (menu && !menu.contains(e.target as Node) && !cols[menuCol]?.btn.contains(e.target as Node)) closeMenu();
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && menu) { const b = cols[menuCol].btn; closeMenu(); b.focus(); } };
  const onScroll = (e: Event) => { if (menu && !menu.contains(e.target as Node)) position(); };

  // ---- wiring --------------------------------------------------------------------------------
  const onSize = () => {
    const v = sizeSel?.value ?? "";
    size = v === "all" ? 0 : Number(v) || DEFAULT_PAGE_SIZE;
    try { localStorage.setItem(SIZE_KEY, v); } catch {}
    page = 1;
    apply();
  };
  const onReset = () => {
    allowed.fill(null);
    sort = null;
    closeMenu();
    const f = form();
    if (f) {
      f.reset();
      // Filters that arrived through the address bar (e.g. ?holder=3) live in hidden inputs.
      f.querySelectorAll<HTMLInputElement>("input[type=hidden]").forEach((i) => (i.value = ""));
      f.querySelectorAll<HTMLElement>("[data-link-filters]").forEach((e) => (e.hidden = true));
      f.dispatchEvent(new Event("change"));
    }
    page = 1;
    apply();
  };
  const onRefresh = () => { page = 1; apply(); };

  sizeSel?.addEventListener("change", onSize);
  reset?.addEventListener("click", onReset);
  document.addEventListener("list:refresh", onRefresh);
  document.addEventListener("mousedown", onDocDown);
  document.addEventListener("keydown", onKey);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", position);
  root.dataset.ready = "1";
  apply();

  return () => {
    closeMenu();
    cols.forEach((c, i) => c.btn.removeEventListener("click", btnHandlers[i]));
    added.forEach((b) => b.remove());
    sizeSel?.removeEventListener("change", onSize);
    reset?.removeEventListener("click", onReset);
    document.removeEventListener("list:refresh", onRefresh);
    document.removeEventListener("mousedown", onDocDown);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", position);
    delete root.dataset.ready;
  };
}
