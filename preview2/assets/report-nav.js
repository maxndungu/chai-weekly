/* Report side menu (Auctions page; the detailed report on the test copy has its own copy, detailed-nav.js). One section shows at a time (or all of them); the period bar stays on top.
   The menu is built from the page's .detail-sec sections, grouped as below. Hidden sections (no data) are left out. */
(function () {
  var nav = document.getElementById("report-nav"), main = document.querySelector(".report-main");
  if (!nav || !main) return;
  var CFG = window.CW_NAV || null; // another page (the Auctions page) can give its own menu: { groups, names, icons, first }
  var GROUPS = [["At a glance", ["overview"]], ["This week", ["market-notes", "by-origin", "price-moves"]], ["Trends", ["year-on-year", "year-to-date", "seasonal", "ke-groups", "primary-secondary", "absorption", "unsold"]],
    ["Prices", ["price-bands", "detailed", "price-range", "shilling"]], ["Who buys", ["buyers"]]];
  var NAMES = { overview: "Overview", "market-notes": "Market notes", "by-origin": "Sale by origin", "price-moves": "Price moves", "year-on-year": "This year vs last", "year-to-date": "Year to date",
    "primary-secondary": "Primary and secondary", seasonal: "Time of year", "ke-groups": "Kenyan groups", unsold: "Unsold teas", absorption: "Absorption", "price-bands": "Price bands", detailed: "Grade prices", "price-range": "Lowest and highest", shilling: "Shilling", buyers: "Buyers" };
  var I = function (d) { return '<svg class="rn-ic" viewBox="0 0 20 20" aria-hidden="true"><path d="' + d + '"/></svg>'; };
  var ICONS = { overview: "M3 3h6v8H3zM11 3h6v5h-6zM11 10h6v7h-6zM3 13h6v4H3z", "market-notes": "M4 4h12M4 8h12M4 12h8M4 16h10", "by-origin": "M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14M3 10h14M10 3c-3 4-3 10 0 14M10 3c3 4 3 10 0 14",
    "price-moves": "M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z", "year-on-year": "M3 16l4-5 4 3 6-8M3 3v14h14", "year-to-date": "M3 5h14v12H3zM3 9h14M7 3v4M13 3v4",
    "primary-secondary": "M10 3l7 4-7 4-7-4zM3 11l7 4 7-4", absorption: "M4 15a7 7 0 1 1 12 0M10 15l3-5", seasonal: "M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14M10 6v4l3 2", "ke-groups": "M3 17V8M7 17V4M11 17V10M15 17V6", unsold: "M4 6h12l-1 11H5zM8 6V3h4v3M8 10l4 4M12 10l-4 4", "price-bands": "M4 17V9M8 17V5M12 17v-6M16 17V7",
    detailed: "M3 4h14v12H3zM3 8h14M3 12h14M8 4v12", "price-range": "M3 10h14M6 7v6M14 7v6", shilling: "M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14M8 7h4M8 10h4M10 7v6",
    buyers: "M7 9a3 3 0 1 0 0-6a3 3 0 1 0 0 6M2 17c0-3 2-5 5-5s5 2 5 5M13 9a2.5 2.5 0 1 0 0-5M14 12c2 0 4 2 4 5", all: "M3 4h14M3 8h14M3 12h14M3 16h14" };
  if (CFG) { GROUPS = CFG.groups; NAMES = CFG.names; Object.keys(CFG.icons || {}).forEach(function (k) { ICONS[k] = CFG.icons[k]; }); }
  var secs = {}; document.querySelectorAll(".detail-sec").forEach(function (s) { secs[s.id] = s; });
  var order = [], current = null, all = false;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  function avail(id) { return secs[id] && !secs[id].hidden; }
  function build() {
    order = [];
    var h = '<div class="rn-list">';
    GROUPS.forEach(function (g) {
      var items = g[1].filter(avail);
      if (!items.length) return;
      h += '<p class="rn-group">' + esc(g[0]) + "</p><ul>";
      items.forEach(function (id) { order.push(id); h += '<li><a href="#' + id + '" data-sec="' + id + '">' + I(ICONS[id]) + "<span>" + esc(NAMES[id] || id) + "</span></a></li>"; });
      h += "</ul>";
    });
    h += '<ul class="rn-foot"><li><a href="#all" data-sec="all">' + I(ICONS.all) + "<span>Show all sections</span></a></li></ul></div>";
    nav.innerHTML = h;
    nav.querySelectorAll("[data-sec]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); show(a.dataset.sec, true); }); });
  }
  function show(id, user) {
    all = id === "all";
    if (!all && !avail(id)) id = order[0];
    current = all ? current || order[0] : id;
    Object.keys(secs).forEach(function (k) { secs[k].classList.toggle("is-off", !all && k !== current); });
    main.classList.toggle("show-all", all);
    nav.querySelectorAll("[data-sec]").forEach(function (a) { a.classList.toggle("on", a.dataset.sec === (all ? "all" : current)); a.setAttribute("aria-current", a.classList.contains("on") ? "page" : "false"); });
    var on = nav.querySelector("a.on");
    if (on && nav.scrollWidth > nav.clientWidth) { var l = nav.querySelector(".rn-list"); l.scrollLeft = on.offsetLeft - 16; }
    if (!all) { secs[current].classList.remove("rn-in"); void secs[current].offsetWidth; secs[current].classList.add("rn-in"); }
    document.querySelectorAll(".rn-pager").forEach(function (p) { p.remove(); });
    if (!all) {
      var i = order.indexOf(current), prev = order[i - 1], next = order[i + 1], pg = document.createElement("div");
      pg.className = "rn-pager";
      pg.innerHTML = (prev ? '<a href="#' + prev + '" data-go="' + prev + '">← ' + esc(NAMES[prev]) + "</a>" : "<span></span>") + (next ? '<a href="#' + next + '" data-go="' + next + '">' + esc(NAMES[next]) + " →</a>" : "");
      secs[current].appendChild(pg);
      pg.querySelectorAll("[data-go]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); show(a.dataset.go, true); }); });
    }
    if (CFG) setTimeout(function () { window.dispatchEvent(new Event("resize")); }, 0);
    if (user) {
      try { history.replaceState(null, "", "#" + (all ? "all" : current)); } catch (e) {}
      var top = main.getBoundingClientRect().top + window.scrollY - 8;
      if (window.scrollY > top) window.scrollTo(0, top);
    }
  }
  build();
  show((location.hash || "").slice(1) || (CFG && CFG.first) || "overview");
  // the shilling section appears once it has data
  document.addEventListener("cwd:change", function () { setTimeout(function () { var n = Object.keys(secs).filter(avail).length; if (n !== order.length) { build(); show(all ? "all" : current); } }, 0); });
  window.addEventListener("beforeprint", function () { main.classList.add("printing"); document.querySelectorAll("details.how").forEach(function (d) { d.dataset.was = d.open ? "1" : ""; d.open = true; }); });
  window.addEventListener("afterprint", function () { document.querySelectorAll("details.how").forEach(function (d) { d.open = d.dataset.was === "1"; }); });
  window.addEventListener("afterprint", function () { main.classList.remove("printing"); });
})();
