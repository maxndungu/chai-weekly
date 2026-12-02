/* Detailed auction report: average price by grade and origin at each Mombasa sale, or against the market (all origins).
   Tea and price-unit switches and the period come from detailed.js (window.CWD, CWD.period); a period of several sales is
   shown as kilo-weighted averages over those sales.
   Data: assets/data/grades/<year>.json, rows [sale, date, origin, grade, sold_kg, avg_usc|null, offered_kg]. */
(function () {
  var root = document.getElementById("grades");
  if (!root) return;
  var base = root.dataset.base, years = root.dataset.years.split(",").sort();
  var ORIGINS = [["KE", "Kenya, all"], ["KE-E", "KTDA, east of the Rift"], ["KE-W", "KTDA, west of the Rift"],
    ["KE-ES", "Estates"], ["KE-IN", "Independent factories"], ["UG", "Uganda"], ["RW", "Rwanda"], ["TZ", "Tanzania"], ["BI", "Burundi"], ["OTHER", "Other origins"]];
  var SHORT = { "KE-E": "KTDA east", "KE-W": "KTDA west", "KE-ES": "Estates", "KE-IN": "Independents", UG: "Uganda", RW: "Rwanda" };
  var LINES = [["KE-E", "#257de0"], ["KE-W", "#f47230"], ["KE-ES", "#00b894"], ["KE-IN", "#f2a600"], ["UG", "#ee7fac"], ["RW", "#008a17"]];
  var SETS = { main: ["BP1", "PF1", "PD", "DUST1"], other: ["BP", "PF", "DUST", "FNGS1", "FNGS", "BMF"] };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var COUNTRY = ["KE", "UG", "RW", "TZ", "BI", "OTHER"], CWD = window.CWD = window.CWD || { unit: "usd", tea: "all" };
  var cache = {}, state = { set: "main", grade: "PF1", show: "price" }, csvRows = null;
  var $ = function (s) { return root.querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var day = function (d) { var p = d.split("-"); return +p[2] + " " + MONTHS[+p[1] - 1]; };
  var usd = function (c) { return CWD.unit === "usc" ? Math.round(c) + "¢" : "$" + (c / 100).toFixed(2); };
  var diff = function (d) { return CWD.unit === "usc" ? Math.abs(Math.round(d)) + "¢" : "$" + Math.abs(d / 100).toFixed(2); };
  var rawp = function (c) { return c == null ? "" : CWD.unit === "usc" ? c.toFixed(1) : (c / 100).toFixed(3); };
  function market(s, g) {
    var k = 0, v = 0;
    COUNTRY.forEach(function (o) { var c = s.p[o + "|" + g]; if (c && c.usc != null && c.kg) { k += c.kg; v += c.kg * c.usc; } });
    return k ? v / k : null;
  }
  var kg = function (k) { return k >= 1e6 ? (k / 1e6).toFixed(2) + "M kg" : Math.round(k / 1000) + "k kg"; };

  function load(y) {
    if (cache[y]) return Promise.resolve(cache[y]);
    return fetch(base + y + ".json").then(function (r) { return r.json(); }).then(function (rows) {
      var sales = {}, order = [];
      rows.forEach(function (r) {
        var s = sales[r[0]] || (sales[r[0]] = { sale: r[0], date: r[1], p: {} });
        if (order.indexOf(r[0]) < 0) order.push(r[0]);
        s.p[r[2] + "|" + r[3]] = { kg: r[4], usc: r[5], off: r[6] };
      });
      order.sort(function (a, b) { return a - b; });
      return (cache[y] = order.map(function (n) { return sales[n]; }));
    });
  }

  function fillSelect(sel, items, value) {
    sel.innerHTML = items.map(function (i) { return '<option value="' + i[0] + '"' + (String(i[0]) === String(value) ? " selected" : "") + ">" + esc(i[1]) + "</option>"; }).join("");
  }

  /* one sale-like object {p} from several sales: kilo-weighted average prices */
  function merge(list) {
    if (!list.length) return null;
    var p = {};
    list.forEach(function (s) { Object.keys(s.p).forEach(function (k) {
      var c = s.p[k], a = p[k] || (p[k] = { kg: 0, off: 0, v: 0, pk: 0 });
      a.kg += c.kg || 0; a.off += c.off || 0;
      if (c.usc != null && c.kg) { a.v += c.usc * c.kg; a.pk += c.kg; }
    }); });
    Object.keys(p).forEach(function (k) { var a = p[k]; a.usc = a.pk ? a.v / a.pk : null; });
    return { p: p };
  }
  function table(s, prev, per) {
    var grades = SETS[state.set];
    var mkt = state.show === "mkt", mk = {}, unit = CWD.unit === "usc" ? "US cents per kg" : "US$ per kg";
    grades.forEach(function (g) { mk[g] = market(s, g); });
    var h = '<table class="data-table grade-table"><caption>' + esc(per.label) + (mkt ? ": average price above or below the market for each grade, " : ": average price, ") + unit + "</caption><thead><tr><th>Origin</th>" +
      grades.map(function (g) { return "<th>" + g + "</th>"; }).join("") + "</tr></thead><tbody>";
    var rows = [["Origin"].concat(grades.map(function (g) { return g + (mkt ? " against market" : "") + " " + unit; }))];
    h += '<tr class="grand"><th scope="row">Market, all origins</th>' + grades.map(function (g) { return mk[g] == null ? '<td class="nil">–</td>' : "<td>" + usd(mk[g]) + "</td>"; }).join("") + "</tr>";
    rows.push(["Market, all origins"].concat(grades.map(function (g) { return rawp(mk[g]); })));
    ORIGINS.forEach(function (o) {
      var line = [o[1]];
      var cells = grades.map(function (g) {
        var c = s.p[o[0] + "|" + g], p = prev && prev.p[o[0] + "|" + g];
        if (!c || c.usc == null) { line.push(""); return '<td class="nil">–</td>'; }
        var tip = kg(c.kg) + " sold of " + kg(c.off) + " offered, average " + usd(c.usc);
        if (mkt) {
          var m = mk[g], d = m == null ? null : c.usc - m;
          line.push(d == null ? "" : rawp(d));
          if (d == null) return '<td class="nil">–</td>';
          var z = Math.round(d) === 0;
          return '<td title="' + tip + '"><span class="' + (z ? "flat" : d > 0 ? "up" : "down") + '">' + (z ? "at market" : (d > 0 ? "+" : "−") + diff(d)) + "</span></td>";
        }
        line.push(rawp(c.usc));
        var ch = "";
        if (p && p.usc != null) {
          var dd = c.usc - p.usc;
          ch = Math.round(dd) === 0 ? '<small class="flat">no change</small>' : '<small class="' + (dd > 0 ? "up" : "down") + '">' + (dd > 0 ? "▲ " : "▼ ") + diff(dd) + "</small>";
        }
        return '<td title="' + tip + '">' + usd(c.usc) + ch + "</td>";
      }).join("");
      rows.push(line);
      h += '<tr class="' + (o[0] === "KE" ? "total" : o[0].indexOf("KE-") === 0 ? "sub" : "") + '"><th scope="row">' + esc(o[1]) + "</th>" + cells + "</tr>";
    });
    $(".grade-table-wrap").innerHTML = h + "</tbody></table>";
    csvRows = { name: "mombasa-" + per.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-grades-" + state.set + (mkt ? "-against-market" : ""), rows: rows };
    $(".grade-table-note").textContent = (CWD.tea === "O" ? "Grade prices cover CTC teas only. " : "") + (mkt ? "Market is the average price of the grade across all origins" + (per.single ? " at this sale" : " in this period") + ", weighted by kilos sold. " :
      prev ? "Arrows show the change on " + per.cmp.label + ". " : "") + "Hover a price for the kilos sold and offered.";
  }

  function chart(sales) {
    var W = 720, H = 300, L = 44, R = 92, T = 12, B = 28, g = state.grade;
    var pts = LINES.map(function (l) { return { o: l[0], c: l[1], v: sales.map(function (s) { var c = s.p[l[0] + "|" + g]; return c && c.usc != null ? c.usc : null; }) }; });
    var all = [].concat.apply([], pts.map(function (p) { return p.v; })).filter(function (v) { return v != null; });
    if (!all.length) { $(".grade-chart").innerHTML = '<p class="chart-note">No ' + g + " sold in this period.</p>"; return; }
    var lo = Math.floor(Math.min.apply(null, all) / 25) * 25, hi = Math.ceil(Math.max.apply(null, all) / 25) * 25;
    var x = function (i) { return L + (sales.length < 2 ? 0 : i * (W - L - R) / (sales.length - 1)); };
    var y = function (v) { return T + (hi - v) * (H - T - B) / (hi - lo || 1); };
    var step = (hi - lo) > 200 ? 50 : 25, svg = "";
    for (var v = lo; v <= hi; v += step) svg += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="tick" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + usd(v) + "</text>";
    sales.forEach(function (s, i) { if (i === 0 || i === sales.length - 1 || i % 8 === 0) svg += '<text class="tick" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + s.sale + "</text>"; });
    var labels = [];
    pts.forEach(function (p) {
      var d = "", pen = false;
      p.v.forEach(function (v, i) { if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); pen = true; });
      svg += '<path d="' + d + '" fill="none" stroke="' + p.c + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      for (var i = p.v.length - 1; i >= 0; i--) if (p.v[i] != null) { labels.push({ y: y(p.v[i]), t: SHORT[p.o], c: p.c }); break; }
    });
    labels.sort(function (a, b) { return a.y - b.y; });
    for (var k = 1; k < labels.length; k++) if (labels[k].y - labels[k - 1].y < 14) labels[k].y = labels[k - 1].y + 14;
    labels.forEach(function (l) { svg += '<text class="tick strong dash-halo" x="' + (W - R + 8) + '" y="' + (l.y + 4) + '">' + l.t + "</text>"; });
    svg += '<line class="dash-cross" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '" visibility="hidden"/><rect class="hit" x="' + L + '" y="0" width="' + (W - L - R) + '" height="' + H + '" fill="transparent"/>';
    var fig = $(".grade-chart");
    fig.innerHTML = '<div class="dash-legend">' + LINES.map(function (l) { return '<span><i class="k-line" style="border-top-color:' + l[1] + '"></i>' + SHORT[l[0]] + "</span>"; }).join("") +
      '</div><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + g + ' average price at each sale by origin">' + svg + '</svg><div class="dash-tip" hidden></div>';
    var el = fig.querySelector("svg"), tip = fig.querySelector(".dash-tip"), cross = el.querySelector(".dash-cross");
    el.querySelector(".hit").addEventListener("pointermove", function (e) {
      var r = el.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width;
      var i = Math.max(0, Math.min(sales.length - 1, Math.round((px - L) / ((W - L - R) / Math.max(1, sales.length - 1)))));
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      tip.innerHTML = '<div class="dash-tip-h">Sale ' + sales[i].sale + ", " + day(sales[i].date) + "</div>" + pts.map(function (p) {
        return '<div class="dash-tip-row"><i class="k-line" style="border-top-color:' + p.c + '"></i>' + SHORT[p.o] + " <b>" + (p.v[i] == null ? "–" : usd(p.v[i])) + "</b></div>"; }).join("");
      tip.hidden = false;
      var left = x(i) * r.width / W; tip.style.left = Math.min(left + 12, r.width - 170) + "px"; tip.style.top = "40px";
    });
    el.querySelector(".hit").addEventListener("pointerleave", function () { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
  }

  function draw() {
    var per = CWD.period;
    if (!per) return;
    var pairs = per.list.concat(per.series, per.cmp ? per.cmp.list : []), ys = [];
    pairs.forEach(function (p) { if (ys.indexOf(p[0]) < 0) ys.push(p[0]); });
    ys = ys.filter(function (y) { return years.indexOf(y) >= 0; });
    Promise.all(ys.map(load)).then(function (r) {
      var map = {};
      ys.forEach(function (y, i) { r[i].forEach(function (s) { map[y + "|" + s.sale] = s; }); });
      var pick = function (list) { return list.map(function (p) { return map[p[0] + "|" + p[1]]; }).filter(Boolean); };
      root.querySelectorAll("[data-set]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.set === state.set); });
      root.querySelectorAll("[data-show]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.show === state.show); });
      var cur = pick(per.list);
      if (!cur.length) { $(".grade-table-wrap").innerHTML = '<p class="chart-note">No grade prices for ' + esc(per.label) + ".</p>"; $(".grade-chart").innerHTML = ""; return; }
      table(merge(cur), per.cmp ? merge(pick(per.cmp.list)) : null, per);
      var ser = pick(per.series);
      $(".grade-chart-h").textContent = state.grade + ", sale by sale" + (ser.length ? ": sales " + ser[0].sale + " to " + ser[ser.length - 1].sale + " of " + per.y : "");
      chart(ser);
    });
  }

  fillSelect($("[name=g-grade]"), SETS.main.concat(SETS.other).map(function (g) { return [g, g]; }), state.grade);
  $("[name=g-grade]").addEventListener("change", function (e) { state.grade = e.target.value; draw(); });
  root.querySelectorAll("[data-set]").forEach(function (b) { b.addEventListener("click", function () { state.set = b.dataset.set; draw(); }); });
  root.querySelectorAll("[data-show]").forEach(function (b) { b.addEventListener("click", function () { state.show = b.dataset.show; draw(); }); });
  root.querySelector("[data-dl=grades]").addEventListener("click", function () { if (csvRows && window.CWDdownload) window.CWDdownload("grades", csvRows); });
  document.addEventListener("cwd:change", function () {
    if (CWD.tea === "P") state.set = "main"; else if (CWD.tea === "S") state.set = "other";
    if (state.set === "main" && SETS.main.indexOf(state.grade) < 0) state.grade = "PF1";
    if (state.set === "other" && SETS.other.indexOf(state.grade) < 0) state.grade = "BP";
    $("[name=g-grade]").value = state.grade;
    draw();
  });
  draw();
})();
