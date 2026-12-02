/* Detailed auction report: side menu. One section shows at a time (or all of them); the period bar stays on top.
   The menu is built from the page's .detail-sec sections, grouped as below. Hidden sections (no data) are left out. */
(function () {
  var nav = document.getElementById("report-nav"), main = document.querySelector(".report-main");
  if (!nav || !main) return;
  var GROUPS = [["This week", ["market-notes", "by-origin", "price-moves"]], ["Trends", ["year-on-year", "year-to-date", "primary-secondary", "absorption"]],
    ["Prices", ["price-bands", "detailed", "price-range", "shilling"]], ["Who buys", ["buyers"]]];
  var NAMES = { "market-notes": "Market notes", "by-origin": "Sale by origin", "price-moves": "Price moves", "year-on-year": "This year vs last", "year-to-date": "Year to date",
    "primary-secondary": "Primary and secondary", absorption: "Absorption", "price-bands": "Price bands", detailed: "Grade prices", "price-range": "Lowest and highest", shilling: "Shilling", buyers: "Buyers" };
  var secs = {}; document.querySelectorAll(".detail-sec").forEach(function (s) { secs[s.id] = s; });
  var order = [], current = null, all = false;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  function avail(id) { return secs[id] && !secs[id].hidden; }
  function build() {
    order = [];
    var h = '<button type="button" class="rn-toggle" aria-expanded="false"><span class="rn-burger" aria-hidden="true"></span><span class="rn-now"></span></button><div class="rn-list">';
    GROUPS.forEach(function (g) {
      var items = g[1].filter(avail);
      if (!items.length) return;
      h += '<p class="rn-group">' + esc(g[0]) + "</p><ul>";
      items.forEach(function (id) { order.push(id); h += '<li><a href="#' + id + '" data-sec="' + id + '">' + esc(NAMES[id] || id) + "</a></li>"; });
      h += "</ul>";
    });
    h += '<p class="rn-group">View</p><ul><li><a href="#all" data-sec="all">All sections on one page</a></li></ul></div>';
    nav.innerHTML = h;
    nav.querySelector(".rn-toggle").addEventListener("click", function () { var o = nav.classList.toggle("open"); this.setAttribute("aria-expanded", o); });
    nav.querySelectorAll("[data-sec]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); show(a.dataset.sec, true); }); });
  }
  function show(id, user) {
    all = id === "all";
    if (!all && !avail(id)) id = order[0];
    current = all ? current || order[0] : id;
    Object.keys(secs).forEach(function (k) { secs[k].classList.toggle("is-off", !all && k !== current); });
    main.classList.toggle("show-all", all);
    nav.querySelectorAll("[data-sec]").forEach(function (a) { a.classList.toggle("on", a.dataset.sec === (all ? "all" : current)); a.setAttribute("aria-current", a.classList.contains("on") ? "page" : "false"); });
    nav.querySelector(".rn-now").textContent = all ? "All sections" : NAMES[current];
    nav.classList.remove("open"); nav.querySelector(".rn-toggle").setAttribute("aria-expanded", "false");
    document.querySelectorAll(".rn-pager").forEach(function (p) { p.remove(); });
    if (!all) {
      var i = order.indexOf(current), prev = order[i - 1], next = order[i + 1], pg = document.createElement("div");
      pg.className = "rn-pager";
      pg.innerHTML = (prev ? '<a href="#' + prev + '" data-go="' + prev + '">← ' + esc(NAMES[prev]) + "</a>" : "<span></span>") + (next ? '<a href="#' + next + '" data-go="' + next + '">' + esc(NAMES[next]) + " →</a>" : "");
      secs[current].appendChild(pg);
      pg.querySelectorAll("[data-go]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); show(a.dataset.go, true); }); });
    }
    if (user) {
      try { history.replaceState(null, "", "#" + (all ? "all" : current)); } catch (e) {}
      var top = main.getBoundingClientRect().top + window.scrollY - 8;
      if (window.scrollY > top) window.scrollTo(0, top);
    }
  }
  build();
  show((location.hash || "").slice(1) || "market-notes");
  // the shilling section appears once it has data
  document.addEventListener("cwd:change", function () { setTimeout(function () { var n = Object.keys(secs).filter(avail).length; if (n !== order.length) { build(); show(all ? "all" : current); } }, 0); });
  window.addEventListener("beforeprint", function () { main.classList.add("printing"); });
  window.addEventListener("afterprint", function () { main.classList.remove("printing"); });
})();
