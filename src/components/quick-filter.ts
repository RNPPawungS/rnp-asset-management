/**
 * Instant filtering for the asset list, as a plain script so it runs before (and without) React.
 * Rows carry their searchable text and ids in data-* attributes; typing or picking a filter
 * hides non-matching rows immediately and keeps the address bar and CSV export link in sync.
 */
export const QUICK_FILTER_SCRIPT = `(function () {
  var form = document.getElementById("asset-filter");
  if (!form || form.dataset.ready) return;
  form.dataset.ready = "1";
  var rows = Array.prototype.slice.call(document.querySelectorAll("tr[data-row]"));
  var exportLink = document.getElementById("export-link");
  var keys = ["status", "category", "location", "holder", "custodian"];
  var timer;

  function val(name) { var el = form.elements[name]; return el ? el.value.trim() : ""; }

  function apply() {
    var terms = val("q").toLowerCase().split(/\\s+/).filter(Boolean);
    var tag = val("tag");
    rows.forEach(function (r) {
      var ok = terms.every(function (t) { return r.dataset.search.indexOf(t) !== -1; }) &&
        keys.every(function (k) { var v = val(k); return !v || r.dataset[k] === v; }) &&
        (!tag || (r.dataset.tag || "").indexOf("," + tag + ",") !== -1);
      // Pagination (list-paging.ts) owns row visibility; mark rows this filter excludes and let it re-apply.
      if (ok) r.removeAttribute("data-off"); else r.setAttribute("data-off", "");
    });
    document.dispatchEvent(new Event("list:refresh"));
    var params = new URLSearchParams();
    ["q", "tag"].concat(keys).forEach(function (k) { if (val(k)) params.set(k, val(k)); });
    var qs = params.toString();
    if (exportLink && exportLink.getAttribute("href").indexOf("/api/export") === 0) exportLink.setAttribute("href", "/api/export?" + qs);
    try { if (location.protocol.indexOf("http") === 0) history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "")); } catch (e) {}
  }

  form.addEventListener("submit", function (e) { e.preventDefault(); apply(); });
  form.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(apply, 80); });
  form.addEventListener("change", apply);
  form.addEventListener("reset", function () { setTimeout(apply, 0); });
  apply();
})();`;
