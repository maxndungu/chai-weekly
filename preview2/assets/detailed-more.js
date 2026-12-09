/* Detailed auction report (/auctions/detailed/), more sections: year to date, primary against secondary grades,
   absorption by group and grade, price bands, lowest and highest prices, the shilling against the dollar, the seasonal view
   (prices against the same weeks of the 5 years before), Kenyan factory groups side by side, and unsold teas by grade and origin.
   Tea and price-unit switches and the period filter come from detailed.js (window.CWD, CWD.period, event "cwd:change").
   Also writes the market notes and the price move grid.
   Data: assets/data/origin-sales.json [year, sale, date, origin, tea, offered_kg, sold_kg, avg_usc|null];
         assets/data/price-bands.json  [year, sale, date, origin, band, offered_kg, sold_kg, avg_usc|null] (primary CTC);
         assets/data/grades/<year>.json [sale, date, origin, grade, sold_kg, avg_usc|null, offered_kg, min_usc, max_usc];
         assets/data/kes-usd.json      [date, shillings per US dollar];
         assets/data/buyers/<year>.json {buyers: [names], dates: {sale: date}, rows: [sale, origin, grade, buyer, kg, value US cents]}. */
(function () {
  var host = document.getElementById("detail-more");
  if (!host) return;
  var S = window.CWD = window.CWD || { unit: "usd", tea: "all" };
  var ORIGINS = [["ALL", "All origins"], ["KE", "Kenya, all"], ["KE-E", "KTDA, east of the Rift"], ["KE-W", "KTDA, west of the Rift"],
    ["KE-ES", "Estates"], ["KE-IN", "Independent factories"], ["UG", "Uganda"], ["RW", "Rwanda"], ["TZ", "Tanzania"], ["BI", "Burundi"], ["OTHER", "Other origins"]];
  var NAME = {}; ORIGINS.forEach(function (o) { NAME[o[0]] = o[1]; });
  var COUNTRY = ["KE", "UG", "RW", "TZ", "BI", "OTHER"];
  var TEAS = { all: ["P", "S", "O"], ctc: ["P", "S"], P: ["P"], S: ["S"], O: ["O"] };
  var TEA_NAME = { all: "all teas", ctc: "CTC", P: "primary CTC", S: "secondary CTC", O: "orthodox" };
  var PRIMARY = ["BP1", "PF1", "PD", "DUST1"], SECONDARY = ["BP", "PF", "DUST", "FNGS1", "FNGS", "BMF"];
  var BANDS = [["A", "$3.00 and over", "#8e6bd1"], ["B", "$2.50 to $2.99", "#2a6fdb"], ["C", "$2.00 to $2.49", "#2ca25f"], ["D", "$1.50 to $1.99", "#f2c12e"], ["E", "Under $1.50", "#f28e2b"]];
  var GROUP_LINES = [["KE-E", "#257de0"], ["KE-W", "#f47230"], ["KE-ES", "#00b894"], ["KE-IN", "#f2a600"]];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var day = function (d) { var p = d.split("-"); return +p[2] + " " + MONTHS[+p[1] - 1]; };
  var data = {}, sales = {}, years = [], bands = {}, bandsIn = false, gradeCache = {}, fx = [], csv = {};
  var st = { mOrigin: "KE", bOrigin: "KE", rOrigin: "KE", mAll: false, gSet: "P", sOrigin: "KE", sGrade: "P", kFig: "price", uoOrigin: "KE" };
  var P = function () { return S.period; };
  var cmpLabel = function () { return P().cmp ? P().cmp.label : null; };

  /* formatting */
  function price(v) { return v == null ? "–" : S.unit === "usd" ? "$" + v.toFixed(2) : Math.round(v * 100) + "¢"; }
  function kg(v) { return v == null ? "–" : v >= 1e6 ? (v / 1e6).toFixed(2) + "M" : v >= 1e4 ? Math.round(v / 1000) + "k" : Math.round(v).toLocaleString("en"); }
  function pct(v) { return v == null ? "–" : Math.round(v) + "%"; }
  function rawp(v) { return v == null ? "" : S.unit === "usd" ? v.toFixed(3) : (v * 100).toFixed(1); }
  function unitWord() { return S.unit === "usd" ? "US$ per kg" : "US cents per kg"; }
  function change(a, b, f, tag) {
    tag = tag || "small";
    if (a == null || b == null) return "";
    var d = a - b, txt, z;
    if (f === "price") { z = Math.round(d * 100) === 0; txt = S.unit === "usd" ? "$" + Math.abs(d).toFixed(2) : Math.abs(Math.round(d * 100)) + "¢"; }
    else if (f === "pts") { z = Math.round(d) === 0; txt = Math.abs(Math.round(d)) + " pts"; }
    else { z = !b || Math.round(d / b * 100) === 0; txt = b ? Math.abs(Math.round(d / b * 100)) + "%" : ""; }
    return "<" + tag + ' class="' + (z ? "flat" : d > 0 ? "up" : "down") + '">' + (z ? "no change" : (d > 0 ? "▲ " : "▼ ") + txt) + "</" + tag + ">";
  }
  function fill(sel, items, value) {
    sel.innerHTML = items.map(function (i) { return '<option value="' + i[0] + '"' + (String(i[0]) === String(value) ? " selected" : "") + ">" + esc(i[1]) + "</option>"; }).join("");
  }
  function saleOptions(y) { return (sales[y] || []).slice().reverse().map(function (x) { return [x.sale, "Sale " + x.sale + " · " + day(x.date)]; }); }
  function lastSale(y) { var l = sales[y]; return l && l.length ? l[l.length - 1].sale : 0; }
  function hasSale(y, s) { return (sales[y] || []).some(function (x) { return x.sale === s; }); }

  /* origin figures (same rules as detailed.js) */
  function agg(y, s, o, teas) {
    var list = o === "ALL" ? COUNTRY : [o], a = { off: 0, sold: 0, val: 0, n: 0 };
    list.forEach(function (oo) { teas.forEach(function (t) { var r = data[y + "|" + s + "|" + oo + "|" + t]; if (r) { a.off += r[0]; a.sold += r[1]; a.val += r[2]; a.n++; } }); });
    return a.n ? a : null;
  }
  function sum(parts) {
    var a = { off: 0, sold: 0, val: 0, n: 0 };
    parts.forEach(function (p) { if (p) { a.off += p.off; a.sold += p.sold; a.val += p.val; a.n++; } });
    return a.n ? a : null;
  }
  function aggP(pairs, o, teas) { return pairs ? sum(pairs.map(function (p) { return agg(p[0], p[1], o, teas); })) : null; }
  var avg = function (a) { return a && a.sold ? a.val / a.sold : null; };
  var abs = function (a) { return a && a.off ? a.sold / a.off * 100 : null; };

  function download(key) {
    var c = csv[key]; if (!c) return;
    if (window.CWDdownload) { window.CWDdownload(key, c); return; }
  }

  /* simple line chart: series [{name, color, dash, pts:[{x label, v}]}] */
  function lineChart(el, labels, series, fmt, opts) {
    opts = opts || {};
    var W = 720, H = 260, L = 52, R = 20, T = 12, B = 28;
    var vals = [];
    series.forEach(function (s) { s.v.forEach(function (v) { if (v != null) vals.push(v); }); });
    if (!vals.length) { el.innerHTML = '<p class="chart-note">No figures to chart.</p>'; return; }
    var lo = opts.zero ? 0 : Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (opts.max != null) hi = Math.max(hi, opts.max);
    var span = (hi - lo) || hi || 1, mag = Math.pow(10, Math.floor(Math.log10(span / 4))), step = [1, 2, 2.5, 5, 10].map(function (m) { return m * mag; }).find(function (s) { return span / s <= 6; });
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    var n = labels.length, x = function (i) { return L + (n < 2 ? 0 : i * (W - L - R) / (n - 1)); };
    var y = function (v) { return T + (hi - v) * (H - T - B) / (hi - lo || 1); };
    var svg = "";
    for (var v = lo; v <= hi + step / 1e6; v += step) svg += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="tick" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + fmt(v) + "</text>";
    var every = Math.max(1, Math.ceil(n / 8));
    labels.forEach(function (l, i) { if (i === 0 || i === n - 1 || (i % every === 0 && n - 1 - i >= every / 2)) svg += '<text class="tick" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(l.short) + "</text>"; });
    series.forEach(function (s) {
      var d = "", pen = false;
      s.v.forEach(function (v, i) { if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); pen = true; });
      svg += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2"' + (s.dash ? ' stroke-dasharray="5 4"' : "") + ' stroke-linejoin="round" stroke-linecap="round"/>';
    });
    svg += '<line class="dash-cross" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '" visibility="hidden"/><rect class="hit" x="' + L + '" y="0" width="' + (W - L - R) + '" height="' + H + '" fill="transparent"/>';
    var key = function (s) { return '<i class="k-line" style="border-top-color:' + s.color + (s.dash ? ";border-top-style:dashed" : "") + '"></i>'; };
    el.innerHTML = '<div class="dash-legend">' + series.map(function (s) { return "<span>" + key(s) + esc(s.name) + "</span>"; }).join("") +
      '</div><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(opts.label || "Chart") + '">' + svg + '</svg><div class="dash-tip" hidden></div>';
    var svgEl = el.querySelector("svg"), tip = el.querySelector(".dash-tip"), cross = svgEl.querySelector(".dash-cross"), hit = svgEl.querySelector(".hit");
    hit.addEventListener("pointermove", function (e) {
      var r = svgEl.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width;
      var i = Math.max(0, Math.min(n - 1, Math.round((px - L) / ((W - L - R) / Math.max(1, n - 1)))));
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      tip.innerHTML = '<div class="dash-tip-h">' + esc(labels[i].long) + "</div>" + series.map(function (s) {
        return '<div class="dash-tip-row">' + key(s) + esc(s.name) + " <b>" + (s.v[i] == null ? "–" : fmt(s.v[i])) + "</b></div>"; }).join("");
      tip.hidden = false;
      var left = x(i) * r.width / W; tip.style.left = Math.min(left + 12, r.width - 170) + "px"; tip.style.top = "40px";
    });
    hit.addEventListener("pointerleave", function () { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
  }

  var COL = { ALL: "#4e79a7", KE: "#2a6fdb", UG: "#f28e2b", RW: "#2ca25f", TZ: "#e15759", BI: "#8e6bd1", OTHER: "#8a8f87", "KE-E": "#2a6fdb", "KE-W": "#f28e2b", "KE-ES": "#2ca25f", "KE-IN": "#f2c12e" };
  var GRADE_COL = { BP1: "#2a6fdb", PF1: "#f28e2b", PD: "#2ca25f", DUST1: "#e15759", BP: "#8e6bd1", PF: "#17a2b8", DUST: "#f2c12e", FNGS1: "#e377c2", FNGS: "#9c6b4e", BMF: "#8a8f87", X: "#b07aa1", O: "#4e79a7" };
  var SHORT = { ALL: "All", KE: "Kenya", "KE-E": "KTDA east", "KE-W": "KTDA west", "KE-ES": "Estates", "KE-IN": "Independents", UG: "Uganda", RW: "Rwanda", TZ: "Tanzania", BI: "Burundi", OTHER: "Other" };
  function kgTxt(v) { return v >= 1e6 ? (v / 1e6).toFixed(2) + " m kg" : v >= 1e3 ? Math.round(v / 1e3).toLocaleString("en") + " thousand kg" : Math.round(v) + " kg"; }
  function donut(sel, o) { var el = $(sel); if (el && window.CWPie) window.CWPie.donut(el, o); }

  /* 1. year to date */
  function ytd() {
    var y = P().y, ly = String(+y - 1), n = P().last, teas = TEAS[S.tea];
    var list = sales[y].filter(function (x) { return x.sale <= n; }).map(function (x) { return x.sale; }), prev = (sales[ly] || []).filter(function (x) { return x.sale <= n; }).map(function (x) { return x.sale; });
    var h = '<table class="data-table detail-table"><caption>Sales 1 to ' + n + " of " + y + " against the same sales of " + ly + ", " + TEA_NAME[S.tea] +
      '</caption><thead><tr><th>Origin</th><th class="num">Sold<br>kg</th><th class="num sm-hide">' + ly + '<br>kg</th><th class="num">Average<br>price</th><th class="num sm-hide">' + ly +
      '<br>price</th><th class="num">Absorp&shy;tion</th><th class="num sm-hide">' + ly + "</th></tr></thead><tbody>";
    var rows = [["Origin", "Sold kg " + y, "Sold kg " + ly, "Change %", "Average price " + y + " " + unitWord(), "Average price " + ly, "Absorption % " + y, "Absorption % " + ly]], any = false;
    ORIGINS.forEach(function (o) {
      var a = sum(list.map(function (s) { return agg(y, s, o[0], teas); })), b = sum(prev.map(function (s) { return agg(ly, s, o[0], teas); }));
      if (!a && !b) return;
      any = true;
      var cls = o[0] === "ALL" ? "grand" : o[0] === "KE" ? "total" : o[0].indexOf("KE-") === 0 ? "sub" : "";
      h += '<tr class="' + cls + '"><th scope="row">' + esc(o[1]) + '</th><td class="num">' + kg(a && a.sold) + change(a && a.sold, b && b.sold, "kg") +
        '</td><td class="num sm-hide">' + kg(b && b.sold) + '</td><td class="num">' + price(avg(a)) + change(avg(a), avg(b), "price") +
        '</td><td class="num sm-hide">' + price(avg(b)) + '</td><td class="num">' + pct(abs(a)) + change(abs(a), abs(b), "pts") + '</td><td class="num sm-hide">' + pct(abs(b)) + "</td></tr>";
      rows.push([o[1], a ? Math.round(a.sold) : "", b ? Math.round(b.sold) : "", a && b && b.sold ? ((a.sold - b.sold) / b.sold * 100).toFixed(1) : "",
        rawp(avg(a)), rawp(avg(b)), abs(a) == null ? "" : abs(a).toFixed(1), abs(b) == null ? "" : abs(b).toFixed(1)]);
    });
    $(".ytd-table").innerHTML = any ? h + "</tbody></table>" : '<p class="chart-note">No ' + TEA_NAME[S.tea] + " figures for this year.</p>";
    csv.ytd = { name: "mombasa-year-to-date-" + y + "-" + S.tea, rows: rows };
    var ytdOf = function (o) { var a = sum(list.map(function (s) { return agg(y, s, o, teas); })); return a ? a.sold : 0; }, tAll = ytdOf("ALL"), tKe = ytdOf("KE");
    $(".ytd-pies").innerHTML = '<div class="pie-slot pie-y1"></div><div class="pie-slot pie-y2"></div>';
    donut(".pie-y1", { title: "Kilos sold by origin, year to date", fmt: kgTxt, centre: kgTxt(tAll).replace(" kg", ""), sub: "kg sold", note: "Sales 1 to " + n + ", " + y + ", " + TEA_NAME[S.tea],
      slices: ["KE", "UG", "RW", "TZ", "BI", "OTHER"].map(function (o) { return { label: SHORT[o], value: ytdOf(o), color: COL[o] }; }) });
    donut(".pie-y2", { title: "Kenya by factory group, year to date", fmt: kgTxt, centre: kgTxt(tKe).replace(" kg", ""), sub: "kg sold", note: "Sales 1 to " + n + ", " + y + ", " + TEA_NAME[S.tea],
      slices: ["KE-E", "KE-W", "KE-ES", "KE-IN"].map(function (o) { return { label: SHORT[o], value: ytdOf(o), color: COL[o] }; }) });
  }

  /* 2. primary against secondary grades */
  function mainSec() {
    var per = P(), y = per.y, o = st.mOrigin, ser = per.series, cmp = per.cmp;
    var rows = [["Sale", "Date", "Primary CTC " + unitWord(), "Secondary CTC " + unitWord(), "Secondary as % of primary", "Secondary share of CTC kg sold %"]];
    function line(p, s) {
      var pp = avg(p), sp = avg(s), all = (p ? p.sold : 0) + (s ? s.sold : 0);
      return { p: pp, s: sp, ratio: pp && sp ? sp / pp * 100 : null, share: all ? (s ? s.sold : 0) / all * 100 : null };
    }
    var tot = line(aggP(per.list, o, ["P"]), aggP(per.list, o, ["S"])), totC = cmp ? line(aggP(cmp.list, o, ["P"]), aggP(cmp.list, o, ["S"])) : {};
    var totLabel = per.single ? "Sale " + per.last : per.mode === "month" ? per.label.replace(/ \d{4}$/, "") : per.mode === "last" ? "Last " + per.n + " sales" : "Sales " + per.list[0][1] + " to " + per.last;
    var h = '<table class="data-table detail-table"><caption>' + esc(NAME[o]) + ", " + esc(per.label) + ': primary and secondary CTC grades</caption><thead><tr><th>Sale</th><th class="num">Primary</th><th class="num">Secondary</th>' +
      '<th class="num">Secondary<br>vs primary</th><th class="num">Secondary<br>share of kg</th></tr></thead><tbody>';
    h += '<tr class="total"><th scope="row">' + totLabel + '</th><td class="num">' + price(tot.p) + change(tot.p, totC.p, "price") + '</td><td class="num">' + price(tot.s) + change(tot.s, totC.s, "price") +
      '</td><td class="num">' + pct(tot.ratio) + change(tot.ratio, totC.ratio, "pts") + '</td><td class="num">' + pct(tot.share) + change(tot.share, totC.share, "pts") + "</td></tr>";
    rows.push([totLabel, "", rawp(tot.p), rawp(tot.s), tot.ratio == null ? "" : tot.ratio.toFixed(1), tot.share == null ? "" : tot.share.toFixed(1)]);
    var shown = 0, dateOf = function (pr) { var x = (sales[pr[0]] || []).find(function (x) { return x.sale === pr[1]; }); return x ? x.date : ""; };
    ser.slice().reverse().forEach(function (pr) {
      var l = line(agg(pr[0], pr[1], o, ["P"]), agg(pr[0], pr[1], o, ["S"]));
      if (l.p == null && l.s == null) return;
      shown++;
      h += "<tr" + (shown > 12 && !st.mAll ? " hidden" : "") + '><th scope="row">' + pr[1] + " <small>" + day(dateOf(pr)) + '</small></th><td class="num">' + price(l.p) + '</td><td class="num">' + price(l.s) +
        '</td><td class="num">' + pct(l.ratio) + '</td><td class="num">' + pct(l.share) + "</td></tr>";
      rows.push([pr[1], dateOf(pr), rawp(l.p), rawp(l.s), l.ratio == null ? "" : l.ratio.toFixed(1), l.share == null ? "" : l.share.toFixed(1)]);
    });
    $(".ms-table").innerHTML = h + "</tbody></table>" + (shown > 12 ? '<button type="button" class="more-rows">' + (st.mAll ? "Show the latest 12 sales" : "Show all " + shown + " sales") + "</button>" : "");
    var more = $(".ms-table .more-rows");
    if (more) more.addEventListener("click", function () { st.mAll = !st.mAll; mainSec(); });
    var labels = ser.map(function (pr) { return { short: String(pr[1]), long: "Sale " + pr[1] + ", " + day(dateOf(pr)) }; });
    lineChart($(".ms-chart"), labels, [
      { name: "Primary", color: "#2a6fdb", v: ser.map(function (pr) { return avg(agg(pr[0], pr[1], o, ["P"])); }) },
      { name: "Secondary", color: "#f28e2b", v: ser.map(function (pr) { return avg(agg(pr[0], pr[1], o, ["S"])); }) }], price, { label: "Primary and secondary CTC prices, sale by sale" });
    $(".ms-note").textContent = cmp ? "Small figures in the first row show the change on " + cmp.label + "." : "";
    csv.ms = { name: "mombasa-" + o.toLowerCase() + "-primary-secondary-" + slug(per.label), rows: rows };
  }
  var slug = function (t) { return t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); };
  var dateOfPair = function (pr) { var x = (sales[pr[0]] || []).find(function (x) { return x.sale === pr[1]; }); return x ? x.date : ""; };

  /* grade figures over a list of [year, sale] */
  function loadMany(pairs) {
    var ys = [];
    pairs.forEach(function (p) { if (ys.indexOf(p[0]) < 0) ys.push(p[0]); });
    return Promise.all(ys.map(function (y) { return loadGrades(y).catch(function () { return []; }); })).then(function (r) {
      var map = {};
      ys.forEach(function (y, i) { r[i].forEach(function (s) { map[y + "|" + s.sale] = s; }); });
      return function (y, s) { return map[y + "|" + s]; };
    });
  }
  function gAgg(look, pairs, o, grades) {
    if (!pairs) return null;
    var list = o === "ALL" ? COUNTRY : [o], a = { kg: 0, val: 0, off: 0, lo: null, hi: null, n: 0 };
    pairs.forEach(function (p) {
      var s = look(p[0], p[1]); if (!s) return;
      list.forEach(function (oo) { grades.forEach(function (g) {
        var c = s.p[oo + "|" + g]; if (!c) return;
        a.n++; a.off += c.off || 0;
        if (c.usc != null && c.kg) { a.kg += c.kg; a.val += c.kg * c.usc / 100; }
        if (c.lo != null) a.lo = a.lo == null ? c.lo : Math.min(a.lo, c.lo);
        if (c.hi != null) a.hi = a.hi == null ? c.hi : Math.max(a.hi, c.hi);
      }); });
    });
    return a.n ? a : null;
  }
  var gAvg = function (a) { return a && a.kg ? a.val / a.kg : null; };

  /* 3. absorption by group and grade */
  var AB_ROWS = ["KE", "KE-E", "KE-W", "KE-ES", "KE-IN", "UG", "RW", "BI", "TZ"];
  function absorption() {
    var per = P(), ser = per.series, cmp = per.cmp;
    var labels = ser.map(function (pr) { return { short: String(pr[1]), long: "Sale " + pr[1] + ", " + day(dateOfPair(pr)) }; });
    lineChart($(".ab-chart"), labels, GROUP_LINES.map(function (g) {
      return { name: NAME[g[0]].replace("KTDA, ", "KTDA ").replace(" of the Rift", "").replace("Independent factories", "Independents"), color: g[1],
        v: ser.map(function (pr) { return abs(agg(pr[0], pr[1], g[0], TEAS[S.tea])); }) };
    }), function (v) { return Math.round(v) + "%"; }, { zero: true, max: 100, label: "Absorption by Kenyan group, sale by sale, " + TEA_NAME[S.tea] });
    loadMany(per.list.concat(cmp ? cmp.list : [])).then(function (look) {
      function cell(pairs, o, grades) { var a = gAgg(look, pairs, o, grades); return a && a.off ? a.kg / a.off * 100 : null; }
      var cols = PRIMARY.map(function (g) { return [g, [g]]; }).concat([["Secondary", SECONDARY], ["All CTC", PRIMARY.concat(SECONDARY)]]);
      var h = '<table class="data-table detail-table ab"><caption>Absorption, ' + esc(per.label) + (cmp ? ", against " + esc(cmp.label) : "") + "</caption><thead><tr><th>Origin</th>" +
        cols.map(function (c, i) { return '<th class="num' + (i === 4 ? " sm-hide" : "") + '">' + esc(c[0]).replace(" ", "<br>") + "</th>"; }).join("") + "</tr></thead><tbody>";
      var rows = [["Origin"].concat(cols.map(function (c) { return c[0] + " %"; })).concat(cols.map(function (c) { return c[0] + " " + (cmp ? cmp.label : "before") + " %"; }))];
      AB_ROWS.forEach(function (o) {
        var a = cols.map(function (c) { return cell(per.list, o, c[1]); }), b = cols.map(function (c) { return cmp ? cell(cmp.list, o, c[1]) : null; });
        if (a.every(function (v) { return v == null; })) return;
        h += '<tr class="' + (o === "KE" ? "total" : o.indexOf("KE-") === 0 ? "sub" : "") + '"><th scope="row">' + esc(NAME[o]) + "</th>" +
          a.map(function (v, i) { return '<td class="num' + (i === 4 ? " sm-hide" : "") + '">' + pct(v) + change(v, b[i], "pts") + "</td>"; }).join("") + "</tr>";
        rows.push([NAME[o]].concat(a.map(function (v) { return v == null ? "" : v.toFixed(1); })).concat(b.map(function (v) { return v == null ? "" : v.toFixed(1); })));
      });
      $(".ab-table").innerHTML = h + "</tbody></table>";
      csv.ab = { name: "mombasa-absorption-by-grade-" + slug(per.label), rows: rows };
    });
  }

  /* 4. price bands */
  var BAND_ORIGINS = ORIGINS.filter(function (o) { return ["TZ", "OTHER"].indexOf(o[0]) < 0; });
  function band(y, s, o, b) {
    var list = o === "ALL" ? COUNTRY : [o], a = { off: 0, sold: 0, val: 0, n: 0 };
    list.forEach(function (oo) { var r = bands[y + "|" + s + "|" + oo + "|" + b]; if (r) { a.off += r[0]; a.sold += r[1]; a.val += r[2]; a.n++; } });
    return a.n ? a : null;
  }
  function bandP(pairs, o, b) { return pairs ? sum(pairs.map(function (p) { return band(p[0], p[1], o, b); })) : null; }
  function priceBands() {
    var per = P(), o = st.bOrigin, cmp = per.cmp, box = $(".pb-table");
    if (!bandsIn) { box.innerHTML = '<p class="chart-note rl-wait">Loading price bands…</p>'; return; }
    var by = per.series.filter(function (pr) { return BANDS.some(function (b) { return band(pr[0], pr[1], "ALL", b[0]); }); });
    var cells = BANDS.map(function (b) { return bandP(per.list, o, b[0]); }), total = sum(cells);
    if (!total) { box.innerHTML = '<p class="chart-note">No price band figures for ' + esc(per.label) + ".</p>"; $(".pb-chart").innerHTML = ""; $(".pb-pie").innerHTML = ""; $(".pb-note").textContent = ""; return; }
    var prevC = cmp ? BANDS.map(function (b) { return bandP(cmp.list, o, b[0]); }) : null, prevT = prevC ? sum(prevC) : null;
    var h = '<table class="data-table detail-table"><caption>' + esc(NAME[o]) + ", " + esc(per.label) + ', primary CTC</caption><thead><tr><th>Price band</th><th class="num sm-hide">Offered<br>kg</th>' +
      '<th class="num sm-hide">Sold<br>kg</th><th class="num">Share of<br>kg sold</th><th class="num">Absorp&shy;tion</th><th class="num">Average<br>price</th></tr></thead><tbody>';
    var rows = [["Price band", "Offered kg", "Sold kg", "Share of kg sold %", "Absorption %", "Average price " + unitWord(), "Share " + (cmp ? cmp.label : "before") + " %", "Absorption " + (cmp ? cmp.label : "before") + " %"]];
    BANDS.forEach(function (b, i) {
      var a = cells[i], c = prevC ? prevC[i] : null, sh = a && total.sold ? a.sold / total.sold * 100 : null, shc = c && prevT && prevT.sold ? c.sold / prevT.sold * 100 : null;
      h += '<tr><th scope="row"><i class="pb-key" style="background:' + b[2] + '"></i>' + esc(b[1]) + '</th><td class="num sm-hide">' + kg(a && a.off) + '</td><td class="num sm-hide">' + kg(a && a.sold) +
        '</td><td class="num">' + pct(sh) + change(sh, prevT ? shc || 0 : null, "pts") + '</td><td class="num">' + pct(abs(a)) + change(abs(a), abs(c), "pts") + '</td><td class="num">' + price(avg(a)) + "</td></tr>";
      rows.push([b[1], a ? Math.round(a.off) : "", a ? Math.round(a.sold) : "", sh == null ? "" : sh.toFixed(1), abs(a) == null ? "" : abs(a).toFixed(1), rawp(avg(a)), shc == null ? "" : shc.toFixed(1), abs(c) == null ? "" : abs(c).toFixed(1)]);
    });
    h += '<tr class="total"><th scope="row">All primary CTC</th><td class="num sm-hide">' + kg(total.off) + '</td><td class="num sm-hide">' + kg(total.sold) + '</td><td class="num">100%</td><td class="num">' +
      pct(abs(total)) + change(abs(total), abs(prevT), "pts") + '</td><td class="num">' + price(avg(total)) + "</td></tr>";
    box.innerHTML = h + "</tbody></table>";
    $(".pb-note").textContent = cmp ? "Small figures compare with " + cmp.label + "." : "";
    csv.pb = { name: "mombasa-price-bands-" + o.toLowerCase() + "-" + slug(per.label), rows: rows };
    donut(".pb-pie", { title: "Kilos sold by price band", fmt: kgTxt, centre: kgTxt(total.sold).replace(" kg", ""), sub: "kg sold", note: NAME[o] + ", " + per.label + ", primary CTC",
      slices: BANDS.map(function (b, i) { return { label: b[1], value: cells[i] ? cells[i].sold : 0, color: b[2] }; }) });
    var picked = per.list.map(function (pr) { return pr[1]; });
    stacked(by.map(function (pr) {
      var c = BANDS.map(function (b) { return band(pr[0], pr[1], o, b[0]); }), t = sum(c);
      return { label: pr[1], y: pr[0], long: "Sale " + pr[1] + ", " + day(dateOfPair(pr)), v: c.map(function (a) { return a && t && t.sold ? a.sold / t.sold * 100 : 0; }) };
    }), per.single ? picked : []);
  }
  function stacked(cols, pick) {
    var W = 720, H = 240, L = 40, R = 8, T = 10, B = 26, el = $(".pb-chart"), n = cols.length, bw = (W - L - R) / n, svg = "";
    [0, 25, 50, 75, 100].forEach(function (v) { var yy = T + (100 - v) * (H - T - B) / 100; svg += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/><text class="tick" x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + v + "%</text>"; });
    var every = Math.max(1, Math.ceil(n / 10));
    cols.forEach(function (c, i) {
      var y0 = H - B;
      c.v.forEach(function (v, j) { var hgt = v * (H - T - B) / 100; y0 -= hgt; svg += '<rect x="' + (L + i * bw + 1).toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + hgt.toFixed(1) + '" fill="' + BANDS[j][2] + '"' + (pick.indexOf(c.label) >= 0 || !pick.length ? "" : ' opacity=".8"') + "/>"; });
      if (pick.indexOf(c.label) >= 0) svg += '<rect x="' + (L + i * bw).toFixed(1) + '" y="' + T + '" width="' + bw.toFixed(1) + '" height="' + (H - T - B) + '" fill="none" stroke="#111" stroke-width="1.5"/>';
      if (i === 0 || i === n - 1 || i % every === 0) svg += '<text class="tick" x="' + (L + i * bw + bw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + c.label + "</text>";
    });
    svg += '<rect class="hit" x="' + L + '" y="0" width="' + (W - L - R) + '" height="' + H + '" fill="transparent"/>';
    el.innerHTML = '<div class="dash-legend">' + BANDS.map(function (b) { return '<span><i class="pb-key" style="background:' + b[2] + '"></i>' + esc(b[1]) + "</span>"; }).join("") +
      '</div><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Share of primary CTC kilos sold in each price band, sale by sale">' + svg + '</svg><div class="dash-tip" hidden></div>';
    var svgEl = el.querySelector("svg"), tip = el.querySelector(".dash-tip"), hit = svgEl.querySelector(".hit");
    hit.addEventListener("pointermove", function (e) {
      var r = svgEl.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, i = Math.max(0, Math.min(n - 1, Math.floor((px - L) / bw))), c = cols[i];
      tip.innerHTML = '<div class="dash-tip-h">' + esc(c.long) + "</div>" + BANDS.map(function (b, j) { return '<div class="dash-tip-row"><i class="pb-key" style="background:' + b[2] + '"></i>' + esc(b[1]) + " <b>" + Math.round(c.v[j]) + "%</b></div>"; }).join("");
      tip.hidden = false; tip.style.left = Math.min((L + i * bw) * r.width / W + 12, r.width - 180) + "px"; tip.style.top = "30px";
    });
    hit.addEventListener("pointerleave", function () { tip.hidden = true; });
    hit.addEventListener("click", function (e) {
      var r = svgEl.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) * W / r.width - L) / bw)));
      if (S.setSale) S.setSale(cols[i].y, cols[i].label);
    });
  }

  /* 5. lowest and highest prices */
  function loadGrades(y) {
    if (gradeCache[y]) return Promise.resolve(gradeCache[y]);
    return CWLoad.json(host.dataset.grades + y + ".json").then(function (rows) {
      var by = {}, order = [];
      rows.forEach(function (r) {
        var s = by[r[0]] || (by[r[0]] = { sale: r[0], date: r[1], p: {} });
        if (order.indexOf(r[0]) < 0) order.push(r[0]);
        s.p[r[2] + "|" + r[3]] = { kg: r[4], usc: r[5], off: r[6], lo: r[7] == null ? null : r[7], hi: r[8] == null ? null : r[8] };
      });
      order.sort(function (a, b) { return a - b; });
      return (gradeCache[y] = order.map(function (n) { return by[n]; }));
    });
  }
  function range() {
    var per = P(), o = st.rOrigin;
    loadMany(per.list).then(function (look) {
      var h = '<table class="data-table detail-table range"><caption>' + esc(NAME[o]) + ", " + esc(per.label) + ', ' + (S.tea === "P" || S.tea === "S" ? TEA_NAME[S.tea] : "CTC") + ' grades</caption><thead><tr><th>Grade</th><th class="num">Lowest</th>' +
        '<th class="num">Average</th><th class="num">Highest</th><th class="num sm-hide">Sold<br>kg</th><th class="range-bar-h"></th></tr></thead><tbody>';
      var rows = [["Grade", "Lowest " + unitWord(), "Average " + unitWord(), "Highest " + unitWord(), "Sold kg"]], any = false, top = 0, bottom = Infinity;
      var cells = {};
      teaGrades().forEach(function (g) { var c = cells[g] = gAgg(look, per.list, o, [g]); if (c && c.hi != null) { top = Math.max(top, c.hi); bottom = Math.min(bottom, c.lo); } });
      bottom = Math.max(0, Math.floor(bottom / 50) * 50 - 25);
      teaGrades().forEach(function (g) {
        var c = cells[g];
        if (!c || !c.kg || c.lo == null) return;
        any = true;
        var lo = c.lo / 100, hi = c.hi / 100, av = gAvg(c), sc = function (v) { return ((v * 100 - bottom) / (top - bottom || 1) * 96).toFixed(1); };
        h += "<tr" + (g === "BP" ? ' class="split"' : "") + '><th scope="row">' + g + '</th><td class="num">' + price(lo) + '</td><td class="num">' + price(av) + '</td><td class="num">' + price(hi) +
          '</td><td class="num sm-hide">' + kg(c.kg) + '</td><td class="range-bar"><span style="left:' + sc(lo) + "%;width:" + (sc(hi) - sc(lo)).toFixed(1) + '%"></span><b style="left:' + sc(av) + '%"></b></td></tr>';
        rows.push([g, rawp(lo), rawp(av), rawp(hi), Math.round(c.kg)]);
      });
      $(".r-table").innerHTML = any ? h + "</tbody></table>" : '<p class="chart-note">No grade prices for ' + esc(NAME[o]) + " in this period.</p>";
      csv.range = { name: "mombasa-" + o.toLowerCase() + "-price-range-" + slug(per.label), rows: rows };
      var gs = PRIMARY.concat(SECONDARY).map(function (g) { var c = cells[g]; return { label: g, value: c ? c.kg : 0, color: GRADE_COL[g] }; });
      donut(".r-pie", { title: "Kilos sold by grade", fmt: kgTxt, centre: kgTxt(gs.reduce(function (a, x) { return a + x.value; }, 0)).replace(" kg", ""), sub: "kg sold", slices: gs, note: NAME[o] + ", " + per.label + ", CTC" });
    });
  }

  /* 6. shilling against the dollar */
  function shilling() {
    var sec = document.getElementById("shilling");
    if (!fx.length) { sec.hidden = true; return; }
    sec.hidden = false;
    var byYear = {};
    fx.forEach(function (r) { var k = r[0].slice(0, 4); (byYear[k] = byYear[k] || []).push(r); });
    var ys = Object.keys(byYear).sort(), y = byYear[P().y] ? P().y : ys[ys.length - 1];
    var cur = byYear[y] || [], ly = byYear[String(+y - 1)] || [];
    var at = function (list, d) { var md = d.slice(5); var best = null; list.forEach(function (r) { if (r[0].slice(5) <= md) best = r; }); return best; };
    var last = fx[fx.length - 1], ago = at(ly.length ? ly : [], last[0]);
    $(".f-tiles").innerHTML = '<p class="f-now"><b>KES ' + last[1].toFixed(2) + "</b> to the US dollar on " + day(last[0]) + " " + last[0].slice(0, 4) +
      (ago ? '; a year earlier KES ' + ago[1].toFixed(2) + "." : ".") + "</p>";
    var labels = cur.map(function (r) { return { short: day(r[0]).replace(/^\d+ /, ""), long: day(r[0]) + " " + y }; });
    var prevV = cur.map(function (r) { var p = at(ly, r[0]); return p ? p[1] : null; });
    lineChart($(".f-chart"), labels, [{ name: y, color: "#2a6fdb", v: cur.map(function (r) { return r[1]; }) }, { name: String(+y - 1), color: "#f28e2b", dash: true, v: prevV }],
      function (v) { return v.toFixed(v >= 100 ? 0 : 1); }, { label: "Kenya shillings to the US dollar" });
    csv.fx = { name: "kes-per-usd-" + y, rows: [["Date", "KES per US$"]].concat(cur.map(function (r) { return [r[0], r[1]]; })) };
  }

  /* 7. buyers */
  var buyerCache = {};
  /* CTC grades that go with the Tea drop-down (orthodox has no grade split, so it falls back to all CTC grades) */
  function teaGrades() { return S.tea === "P" ? PRIMARY : S.tea === "S" ? SECONDARY : PRIMARY.concat(SECONDARY); }
  var GRADE_SETS = [["all", "All teas"], ["ctc", "All CTC"], ["P", "Primary CTC"], ["S", "Secondary CTC"], ["BP1", "BP1"], ["PF1", "PF1"], ["PD", "PD"], ["DUST1", "DUST1"],
    ["BP", "BP"], ["PF", "PF"], ["DUST", "DUST"], ["FNGS1", "FNGS1"], ["FNGS", "FNGS"], ["BMF", "BMF"], ["O", "Orthodox"]];
  function gradeIn(set, g) {
    if (set === "all") return true;
    if (set === "ctc") return g !== "O";
    if (set === "P") return PRIMARY.indexOf(g) >= 0;
    if (set === "S") return g === "X" || SECONDARY.indexOf(g) >= 0;
    return g === set;
  }
  function loadBuyers(y) {
    if (y in buyerCache) return Promise.resolve(buyerCache[y]);
    return CWLoad.idle().then(function () { return CWLoad.json(host.dataset.buyers + y + ".json", { bg: true }); }).then(function (d) { return (buyerCache[y] = d); }).catch(function () { return (buyerCache[y] = null); });
  }
  function buyerRows(d, pick, o, set) {
    var list = o === "ALL" ? COUNTRY : [o], by = {};
    d.rows.forEach(function (r) {
      if (pick.indexOf(r[0]) < 0 || list.indexOf(r[1]) < 0 || !gradeIn(set, r[2])) return;
      var b = by[r[3]] || (by[r[3]] = { i: r[3], kg: 0, val: 0, sales: {} });
      b.kg += r[4]; b.val += r[5] / 100; b.sales[r[0]] = 1;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.kg - a.kg; });
  }
  function buyers() {
    var per = P(), y = per.y, pick = per.list.filter(function (pr) { return pr[0] === y; }).map(function (pr) { return pr[1]; });
    if (!(y in buyerCache)) $(".u-table").innerHTML = '<p class="chart-note rl-wait">Loading buyers for ' + y + "…</p>";
    loadBuyers(y).then(function (d) {
      var box = $(".u-table");
      if (!d) { box.innerHTML = '<p class="chart-note">No buyer records for ' + y + ".</p>"; return; }
      var sales = per.series.filter(function (pr) { return pr[0] === y; }).map(function (pr) { return pr[1]; }).filter(function (s) { return d.dates[s]; });
      var many = pick.length > 1;
      var list = buyerRows(d, pick, st.uOrigin, st.uGrade), tot = list.reduce(function (a, b) { return { kg: a.kg + b.kg, val: a.val + b.val }; }, { kg: 0, val: 0 });
      var mkt = tot.kg ? tot.val / tot.kg : null, what = per.label + ", " + NAME[st.uOrigin] + ", " + GRADE_SETS.find(function (g) { return g[0] === st.uGrade; })[1];
      if (!list.length) { box.innerHTML = '<p class="chart-note">No purchases for this choice.</p>'; return; }
      var h = '<table class="data-table detail-table buyers"><caption>' + esc(what) + '</caption><thead><tr><th>Buyer</th><th class="num">Kilos<br>bought</th><th class="num">Share</th><th class="num">Average<br>price</th><th class="num sm-hide">Against<br>average</th>' +
        (many ? '<th class="num sm-hide">Sales<br>bought at</th>' : "") + "</tr></thead><tbody>";
      var rows = [["Rank", "Buyer", "Kilos bought", "Share %", "Average price " + unitWord(), "Against the average " + unitWord()].concat(many ? ["Sales bought at"] : [])];
      list.forEach(function (b, k) {
        var p = b.kg ? b.val / b.kg : null, n = Object.keys(b.sales).length;
        h += "<tr" + (k >= 20 && !st.uAll ? " hidden" : "") + '><th scope="row"><small class="rank">' + (k + 1) + "</small> " + esc(d.buyers[b.i]) + '</th><td class="num">' + kg(b.kg) + '</td><td class="num">' + (b.kg / tot.kg * 100).toFixed(1) + '%</td><td class="num">' + price(p) +
          '</td><td class="num sm-hide">' + change(p, mkt, "price", "span") + "</td>" + (many ? '<td class="num sm-hide">' + n + "</td>" : "") + "</tr>";
        rows.push([k + 1, d.buyers[b.i], Math.round(b.kg), (b.kg / tot.kg * 100).toFixed(2), rawp(p), p != null && mkt != null ? rawp(p - mkt) : ""].concat(many ? [n] : []));
      });
      h += '<tr class="total"><th scope="row">All ' + list.length + ' buyers</th><td class="num">' + kg(tot.kg) + '</td><td class="num">100%</td><td class="num">' + price(mkt) + '</td><td class="num sm-hide"></td>' + (many ? '<td class="num sm-hide"></td>' : "") + "</tr>";
      box.innerHTML = h + "</tbody></table>" + (list.length > 20 ? '<button type="button" class="more-rows">' + (st.uAll ? "Show the top 20" : "Show all " + list.length + " buyers") + "</button>" : "");
      var more = $(".u-table .more-rows");
      if (more) more.addEventListener("click", function () { st.uAll = !st.uAll; buyers(); });
      csv.buyers = { name: "mombasa-buyers-" + slug(per.label) + "-" + st.uOrigin.toLowerCase() + "-" + st.uGrade.toLowerCase(), rows: rows };
      // one buyer
      if (st.uBuyer == null || !d.buyers[st.uBuyer] || !list.some(function (b) { return b.i === st.uBuyer; })) st.uBuyer = list[0].i;
      fill($("[name=u-buyer]"), list.map(function (b) { return [b.i, d.buyers[b.i]]; }), st.uBuyer);
      profile(d, y, sales, pick);
    });
  }
  function profile(d, y, sales, pick) {
    var bi = st.uBuyer, byO = {}, byG = {}, bySale = {}, mk = {}, set = st.uGrade, list = st.uOrigin === "ALL" ? COUNTRY : [st.uOrigin];
    var oList = st.uOrigin === "ALL" ? COUNTRY : st.uOrigin === "KE" ? ["KE-E", "KE-W", "KE-ES", "KE-IN"] : [st.uOrigin];
    d.rows.forEach(function (r) {
      if (!gradeIn(set, r[2])) return;
      var inO = list.indexOf(r[1]) >= 0, inSale = pick.indexOf(r[0]) >= 0;
      if (inO) { var m = mk[r[0]] || (mk[r[0]] = [0, 0]); m[0] += r[4]; m[1] += r[5] / 100; }
      if (r[3] !== bi) return;
      if (inSale && oList.indexOf(r[1]) >= 0) byO[r[1]] = (byO[r[1]] || 0) + r[4];
      if (inSale && inO) byG[r[2]] = (byG[r[2]] || 0) + r[4];
      if (inO) { var b = bySale[r[0]] || (bySale[r[0]] = [0, 0]); b[0] += r[4]; b[1] += r[5] / 100; }
    });
    var name = d.buyers[bi], what = P().label;
    donut(".u-pie-o", { title: st.uOrigin === "KE" ? "By Kenyan factory group" : "By origin", fmt: kgTxt, note: name + ", " + what,
      slices: oList.filter(function (o) { return byO[o]; }).map(function (o) { return { label: SHORT[o] || o, value: byO[o], color: COL[o] }; }) });
    donut(".u-pie-g", { title: "By grade", fmt: kgTxt, note: name + ", " + what,
      slices: PRIMARY.concat(SECONDARY, ["X", "O"]).filter(function (g) { return byG[g]; }).map(function (g) { return { label: g === "X" ? "Other CTC" : g === "O" ? "Orthodox" : g, value: byG[g], color: GRADE_COL[g] }; }) });
    var labels = sales.map(function (s) { return { short: String(s), long: "Sale " + s + ", " + day(d.dates[s]) }; });
    lineChart($(".u-chart"), labels, [
      { name: name.length > 28 ? name.slice(0, 26) + "…" : name, color: "#2a6fdb", v: sales.map(function (s) { var b = bySale[s]; return b && b[0] ? b[1] / b[0] : null; }) },
      { name: "All buyers", color: "#f28e2b", dash: true, v: sales.map(function (s) { var m = mk[s]; return m && m[0] ? m[1] / m[0] : null; }) }], price, { label: "Average price paid at each sale" });
  }

  /* 8. price moves: Kenyan group (and other origins) by grade, against the period before */
  var MOVE_ROWS = ["KE", "KE-E", "KE-W", "KE-ES", "KE-IN", "UG", "RW", "BI", "TZ"];
  function moves() {
    var per = P(), cmp = per.cmp, grades = st.gSet === "P" ? PRIMARY : SECONDARY;
    document.querySelectorAll("#price-moves [data-gset]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.gset === st.gSet); });
    var box = $(".mv-table");
    loadMany(per.list.concat(cmp ? cmp.list : [])).then(function (look) {
      var h = '<table class="data-table detail-table moves"><caption>' + esc(per.label) + (cmp ? " against " + esc(cmp.label) : "") + ", " + unitWord() + '</caption><thead><tr><th>Origin</th>' +
        grades.map(function (g) { return '<th class="num">' + g + "</th>"; }).join("") + "</tr></thead><tbody>";
      var rows = [["Origin"].concat(grades.map(function (g) { return g + " " + unitWord(); }), grades.map(function (g) { return g + " change"; }))], any = false;
      MOVE_ROWS.forEach(function (o) {
        var cells = grades.map(function (g) { var a = gAvg(gAgg(look, per.list, o, [g])), b = cmp ? gAvg(gAgg(look, cmp.list, o, [g])) : null; return [a, b]; });
        if (cells.every(function (c) { return c[0] == null; })) return;
        any = true;
        h += '<tr class="' + (o === "KE" ? "total" : o.indexOf("KE-") === 0 ? "sub" : "") + '"><th scope="row">' + esc(SHORT[o] === "Kenya" ? "Kenya, all" : SHORT[o]) + "</th>" + cells.map(function (c) {
          if (c[0] == null) return '<td class="num nil">–</td>';
          if (c[1] == null) return '<td class="num mv"><b>' + price(c[0]) + "</b></td>";
          var d = (c[0] - c[1]) * 100, z = Math.abs(d) < 0.5, k = Math.min(1, Math.abs(d) / 15);
          var bg = z ? "transparent" : d > 0 ? "rgba(44,162,95," + (0.15 + 0.55 * k).toFixed(2) + ")" : "rgba(225,87,89," + (0.15 + 0.55 * k).toFixed(2) + ")";
          var txt = z ? "steady" : (d > 0 ? "+" : "−") + (S.unit === "usd" ? "$" + Math.abs(d / 100).toFixed(2) : Math.abs(Math.round(d)) + "¢");
          return '<td class="num mv" style="background:' + bg + '"><b>' + txt + "</b><small>" + price(c[0]) + "</small></td>";
        }).join("") + "</tr>";
        rows.push([NAME[o]].concat(cells.map(function (c) { return rawp(c[0]); }), cells.map(function (c) { return c[0] != null && c[1] != null ? rawp(c[0] - c[1]) : ""; })));
      });
      box.innerHTML = any ? h + "</tbody></table>" : '<p class="chart-note">No grade prices for this period.</p>';
      $(".mv-note").textContent = cmp ? "Each box shows the change in the average price since " + cmp.label + ", with the price below. Green is dearer, red is cheaper; the stronger the colour, the bigger the move." : "No earlier period to compare with.";
      csv.moves = { name: "mombasa-price-moves-" + st.gSet.toLowerCase() + "-" + slug(per.label), rows: rows };
    });
  }

  /* 9. market notes, written from the figures */
  function notes() {
    var per = P(), cmp = per.cmp, el = $("#market-notes .notes"), ALLT = TEAS[S.tea], teaWord = S.tea === "all" ? "tea" : TEA_NAME[S.tea] + " tea";
    if (!el) return;
    var cents = function (d) { var c = Math.round(Math.abs(d) * 100); return c >= 100 ? "$" + (c / 100).toFixed(2) : c + (c === 1 ? " cent" : " cents"); };
    var move = function (a, b) { if (a == null || b == null) return ""; var d = a - b; return Math.round(Math.abs(d) * 100) === 0 ? "steady" : (d > 0 ? "up " : "down ") + cents(d); };
    var mkg = function (v) { return v >= 1e6 ? (v / 1e6).toFixed(2) + " million kg" : Math.round(v / 1e3).toLocaleString("en") + " thousand kg"; };
    var usd = function (v) { return "$" + v.toFixed(2); };
    var first = per.list[0], when;
    if (per.single) when = "At sale " + per.last + " on " + day(dateOfPair(first)) + " " + per.y;
    else if (per.mode === "month") when = "In " + per.label + " (sales " + first[1] + " to " + per.last + ")";
    else if (per.mode === "last") when = "Over the " + per.label.charAt(0).toLowerCase() + per.label.slice(1);
    else if (per.mode === "year") when = "In " + per.y + (per.y === years[years.length - 1] ? " so far" : "") + " (sales " + first[1] + " to " + per.last + ")";
    else when = "Over sales " + first[1] + " to " + per.last + " of " + per.y;
    var vs = cmp ? (per.mode === "month" || per.mode === "last" ? " in " : " on ") + cmp.label : "", vsP = cmp ? (per.mode === "month" ? " on " : " on ") + cmp.label : "";
    var out = [];
    var all = aggP(per.list, "ALL", ALLT), allC = cmp ? aggP(cmp.list, "ALL", ALLT) : null;
    if (!all) { el.innerHTML = '<p class="chart-note">No figures for this period.</p>'; return; }
    var ab = abs(all), abC = abs(allC), dAb = ab != null && abC != null ? Math.round(ab - abC) : null;
    out.push(when + ", " + mkg(all.sold) + " of " + teaWord + " sold out of " + mkg(all.off) + " offered, so " + Math.round(ab) + "% of the tea on offer found a buyer" +
      (dAb == null ? "" : dAb === 0 ? ", the same share as" + vs : ", " + Math.abs(dAb) + (Math.abs(dAb) === 1 ? " point " : " points ") + (dAb > 0 ? "more than" : "fewer than") + vs) +
      ". The average price was " + usd(avg(all)) + (allC ? (move(avg(all), avg(allC)) === "steady" ? ", unchanged" + vsP : ", " + move(avg(all), avg(allC)) + vsP) : "") + ".");
    var ke = aggP(per.list, "KE", ALLT), keC = cmp ? aggP(cmp.list, "KE", ALLT) : null;
    var groups = ["KE-E", "KE-W", "KE-ES", "KE-IN"].map(function (o) { var a = aggP(per.list, o, ALLT), b = cmp ? aggP(cmp.list, o, ALLT) : null; return { o: o, p: avg(a), d: avg(a) != null && avg(b) != null ? avg(a) - avg(b) : null, ab: abs(a), off: a ? a.off : 0 }; })
      .filter(function (g) { return g.p != null; });
    var gname = { "KE-E": "KTDA factories east of the Rift", "KE-W": "KTDA factories west of the Rift", "KE-ES": "estates", "KE-IN": "independent factories" };
    if (ke && avg(ke) != null) {
      var t = "Kenyan teas averaged " + usd(avg(ke)) + (keC ? " (" + move(avg(ke), avg(keC)) + ")" : "") + ".";
      var withD = groups.filter(function (g) { return g.d != null; });
      if (withD.length > 1) {
        withD.sort(function (a, b) { return b.d - a.d; });
        var hi = withD[0], lo = withD[withD.length - 1];
        t += " Among the factory groups, " + gname[hi.o] + " held up best at " + usd(hi.p) + " (" + move(hi.p, hi.p - hi.d) + "), while " + gname[lo.o] + " " + (lo.d < -0.005 ? "eased most, to " : "made " ) + usd(lo.p) + " (" + move(lo.p, lo.p - lo.d) + ").";
      } else if (groups.length > 1) {
        groups.sort(function (a, b) { return b.p - a.p; });
        t += " " + gname[groups[0].o].charAt(0).toUpperCase() + gname[groups[0].o].slice(1) + " fetched the most, " + usd(groups[0].p) + ", and " + gname[groups[groups.length - 1].o] + " the least, " + usd(groups[groups.length - 1].p) + ".";
      }
      out.push(t);
    }
    var others = [["UG", "Uganda"], ["RW", "Rwanda"], ["BI", "Burundi"], ["TZ", "Tanzania"]].map(function (o) { var a = aggP(per.list, o[0], ALLT), b = cmp ? aggP(cmp.list, o[0], ALLT) : null; return { n: o[1], p: avg(a), b: avg(b) }; })
      .filter(function (o) { return o.p != null; });
    if (others.length) out.push("From the other origins, " + others.map(function (o) { return o.n + " averaged " + usd(o.p) + (o.b != null ? " (" + move(o.p, o.b) + ")" : ""); }).join(", ").replace(/, ([^,]*)$/, " and $1") + ".");
    var abList = groups.filter(function (g) { return g.ab != null && g.off > 50000; });
    if (abList.length > 1) {
      abList.sort(function (a, b) { return b.ab - a.ab; });
      out.push("Absorption among Kenyan teas was highest for " + gname[abList[0].o] + " at " + Math.round(abList[0].ab) + "% and lowest for " + gname[abList[abList.length - 1].o] + " at " + Math.round(abList[abList.length - 1].ab) + "%.");
    }
    var paint = function (extra) { el.innerHTML = out.concat(extra || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join(""); };
    paint();
    var stamp = per.label + "|" + (cmp ? cmp.label : "");
    notes.stamp = stamp;
    /* grade lines first; the buyer line follows once the buyers file is in */
    var write = function (r) {
      if (notes.stamp !== stamp) return;
      var look = r[0], d = r[1], extra = [];
      if (cmp) {
        var mv = (S.tea === "O" ? [] : teaGrades()).map(function (g) {
          var a = gAgg(look, per.list, "KE", [g]), b = gAgg(look, cmp.list, "KE", [g]);
          return { g: g, p: gAvg(a), b: gAvg(b), kg: a ? a.kg : 0 };
        }).filter(function (x) { return x.p != null && x.b != null && x.kg > 20000; });
        if (mv.length > 1) {
          mv.sort(function (a, b) { return (b.p - b.b) - (a.p - a.b); });
          var up = mv[0], dn = mv[mv.length - 1], t;
          if (up.p - up.b >= 0.005 && dn.p - dn.b <= -0.005) t = "Among Kenyan grades, " + up.g + " was firmest, up " + cents(up.p - up.b) + " to " + usd(up.p) + ", and " + dn.g + " eased most, down " + cents(dn.p - dn.b) + " to " + usd(dn.p) + ".";
          else if (up.p - up.b >= 0.005) t = "Every Kenyan grade was firmer or steady, led by " + up.g + ", up " + cents(up.p - up.b) + " to " + usd(up.p) + ".";
          else if (dn.p - dn.b <= -0.005) t = "No Kenyan grade was firmer; " + dn.g + " eased most, down " + cents(dn.p - dn.b) + " to " + usd(dn.p) + ".";
          if (t) extra.push(t);
        }
      }
      if (d) {
        var pick = per.list.filter(function (pr) { return pr[0] === per.y; }).map(function (pr) { return pr[1]; }), b = buyerRows(d, pick, "ALL", S.tea), tot = b.reduce(function (a, x) { return a + x.kg; }, 0);
        if (b.length && tot) extra.push("The largest buyer" + (S.tea === "all" ? "" : " of " + TEA_NAME[S.tea]) + " was " + d.buyers[b[0].i].replace(/\.$/, "") + ", with " + Math.round(b[0].kg / tot * 100) + "% of the kilos bought" +
          (b[1] ? ", followed by " + d.buyers[b[1].i].replace(/\.$/, "") + " with " + Math.round(b[1].kg / tot * 100) + "%" : "") + ".");
      }
      var kept = out.slice(0, 2).concat(extra.slice(0, 1), out.slice(2), extra.slice(1));
      el.innerHTML = kept.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");
    };
    loadMany(per.list.concat(cmp ? cmp.list : [])).then(function (look) {
      write([look, buyerCache[per.y] || null]);
      if (!(per.y in buyerCache)) loadBuyers(per.y).then(function (d) { if (d) write([look, d]); });
    });
  }

  /* 8. seasonal view: each grade's price against its average for the same time of year over the 5 years before */
  var SEASON_YEARS = 5;
  function seasonPairs(pairs, back) {
    var out = [], seen = {};
    pairs.forEach(function (p) {
      var yy = String(+p[0] - back);
      [-1, 0, 1].forEach(function (d) { var s = p[1] + d, k = yy + "|" + s; if (!seen[k] && hasSale(yy, s)) { seen[k] = 1; out.push([yy, s]); } });
    });
    return out;
  }
  function seasonal() {
    var per = P(), o = st.sOrigin, grades = teaGrades();
    var back = [], need = per.list.slice();
    for (var k = 1; k <= SEASON_YEARS; k++) { var l = seasonPairs(per.list, k); if (l.length) { back.push(l); need = need.concat(l); } }
    var ser = per.series, serBack = [];
    for (k = 1; k <= SEASON_YEARS; k++) serBack = serBack.concat(seasonPairs(ser, k));
    loadMany(need.concat(ser, serBack)).then(function (look) {
      var nYears = back.length;
      var h = '<table class="data-table detail-table season"><caption>' + esc(NAME[o]) + ", " + esc(per.label) + ", against the same weeks of the " + (nYears === 1 ? "year" : nYears + " years") + ' before</caption><thead><tr><th>Grade</th><th class="num">This<br>period</th><th class="num">' + nYears + '-year<br>average</th>' +
        '<th class="num">Diff&shy;erence</th><th class="num sm-hide">Lowest<br>year</th><th class="num sm-hide">Highest<br>year</th></tr></thead><tbody>';
      var rows = [["Grade", "This period " + unitWord(), nYears + "-year average " + unitWord(), "Difference", "Difference %", "Lowest year", "Highest year"]], any = false;
      grades.forEach(function (g) {
        var now = gAvg(gAgg(look, per.list, o, [g]));
        var yearly = back.map(function (l) { return gAvg(gAgg(look, l, o, [g])); }).filter(function (v) { return v != null; });
        var base = (function () { var t = { kg: 0, val: 0 }; back.forEach(function (l) { var a = gAgg(look, l, o, [g]); if (a) { t.kg += a.kg; t.val += a.val; } }); return t.kg ? t.val / t.kg : null; })();
        if (now == null && base == null) return;
        any = true;
        var lo = yearly.length ? Math.min.apply(null, yearly) : null, hi = yearly.length ? Math.max.apply(null, yearly) : null;
        var d = now != null && base != null ? now - base : null;
        h += "<tr" + (g === "BP" ? ' class="split"' : "") + '><th scope="row">' + g + '</th><td class="num">' + price(now) + '</td><td class="num">' + price(base) + '</td><td class="num">' +
          (d == null ? "–" : change(now, base, "price", "span") + "<small>" + (base ? (Math.round(d / base * 100) > 0 ? "+" : Math.round(d / base * 100) < 0 ? "−" : "") + Math.abs(Math.round(d / base * 100)) + "%" : "") + "</small>") +
          '</td><td class="num sm-hide">' + price(lo) + '</td><td class="num sm-hide">' + price(hi) + "</td></tr>";
        rows.push([g, rawp(now), rawp(base), d == null ? "" : rawp(d), d == null || !base ? "" : (d / base * 100).toFixed(1), rawp(lo), rawp(hi)]);
      });
      $(".season-table").innerHTML = !nYears ? '<p class="chart-note">There are no earlier years to compare with for this period.</p>' : any ? h + "</tbody></table>" : '<p class="chart-note">No grade figures for ' + esc(NAME[o]) + " in this period.</p>";
      csv.season = { name: "mombasa-seasonal-" + slug(NAME[o]) + "-" + slug(per.label), rows: rows };
      /* chart: one grade (or the primary or secondary set), sale by sale, against its seasonal average */
      var gs = st.sGrade === "P" ? PRIMARY : st.sGrade === "S" ? SECONDARY : [st.sGrade];
      var gName = st.sGrade === "P" ? "Primary grades" : st.sGrade === "S" ? "Secondary grades" : st.sGrade;
      var labels = ser.map(function (pr) { return { short: String(pr[1]), long: "Sale " + pr[1] + ", " + day(dateOfPair(pr)) + " " + pr[0] }; });
      var baseOf = function (pr) {
        var a = { kg: 0, val: 0 };
        for (var k = 1; k <= SEASON_YEARS; k++) { var c = gAgg(look, seasonPairs([pr], k), o, gs); if (c) { a.kg += c.kg; a.val += c.val; } }
        return a.kg ? a.val / a.kg : null;
      };
      var ext = function (pr, f) {
        var v = [];
        for (var k = 1; k <= SEASON_YEARS; k++) { var c = gAvg(gAgg(look, seasonPairs([pr], k), o, gs)); if (c != null) v.push(c); }
        return v.length ? f.apply(null, v) : null;
      };
      $(".season-h").textContent = gName + ", " + NAME[o] + ", sale by sale";
      lineChart($(".season-chart"), labels, [
        { name: "This year", color: "#2a6fdb", v: ser.map(function (pr) { return gAvg(gAgg(look, [pr], o, gs)); }) },
        { name: nYears + "-year average", color: "#173E32", dash: true, v: ser.map(baseOf) },
        { name: "Lowest of " + nYears, color: "#c9c4b4", v: ser.map(function (pr) { return ext(pr, Math.min); }) },
        { name: "Highest of " + nYears, color: "#b98b4b", v: ser.map(function (pr) { return ext(pr, Math.max); }) }
      ], price, { label: gName + " price against the same weeks of earlier years" });
    });
  }

  /* 9. Kenyan factory groups side by side */
  var KG_FIGS = [["price", "Average price"], ["prem", "Against Kenya average"], ["sold", "Kilos sold"], ["share", "Share of Kenyan kilos"], ["abs", "Absorption"]];
  function kgFig(a, ke, f) {
    if (!a) return null;
    if (f === "price") return avg(a);
    if (f === "prem") return avg(a) != null && avg(ke) != null ? avg(a) - avg(ke) : null;
    if (f === "sold") return a.sold;
    if (f === "share") return ke && ke.sold ? a.sold / ke.sold * 100 : null;
    return abs(a);
  }
  function keGroups() {
    var per = P(), cmp = per.cmp, teas = TEAS[S.tea], f = st.kFig, ser = per.series;
    var labels = ser.map(function (pr) { return { short: String(pr[1]), long: "Sale " + pr[1] + ", " + day(dateOfPair(pr)) + " " + pr[0] }; });
    var fmt = f === "price" ? price : f === "prem" ? function (v) { return (v < 0 ? "−" : v > 0 ? "+" : "") + price(Math.abs(v)); } : f === "sold" ? kg : function (v) { return Math.round(v) + "%"; };
    var series = GROUP_LINES.map(function (g) {
      return { name: SHORT[g[0]], color: g[1], v: ser.map(function (pr) { return kgFig(agg(pr[0], pr[1], g[0], teas), agg(pr[0], pr[1], "KE", teas), f); }) };
    });
    if (f === "price" || f === "abs") series.push({ name: "Kenya, all", color: "#173E32", dash: true, v: ser.map(function (pr) { var a = agg(pr[0], pr[1], "KE", teas); return f === "price" ? avg(a) : abs(a); }) });
    $(".kg-h").textContent = KG_FIGS.find(function (x) { return x[0] === f; })[1] + ", " + TEA_NAME[S.tea] + ", sale by sale";
    lineChart($(".kg-chart"), labels, series, fmt, { zero: f === "sold" || f === "share" || f === "abs", max: f === "abs" ? 100 : null, label: "Kenyan factory groups, sale by sale" });
    var ke = aggP(per.list, "KE", teas), keB = cmp ? aggP(cmp.list, "KE", teas) : null;
    var h = '<table class="data-table detail-table kgroups"><caption>' + esc(per.label) + ", " + TEA_NAME[S.tea] + (cmp ? ", changes on " + esc(cmp.label) : "") +
      '</caption><thead><tr><th>Group</th><th class="num">Sold<br>kg</th><th class="num">Share of<br>Kenya</th><th class="num">Average<br>price</th><th class="num">Against<br>Kenya avg</th><th class="num">Absorp&shy;tion</th></tr></thead><tbody>';
    var rows = [["Group", "Sold kg", "Offered kg", "Share of Kenyan kg %", "Average price " + unitWord(), "Against Kenya average " + unitWord(), "Absorption %", "Average price " + (cmp ? cmp.label : "before"), "Absorption % " + (cmp ? cmp.label : "before")]], any = false;
    GROUP_LINES.map(function (g) { return g[0]; }).concat(["KE"]).forEach(function (o) {
      var a = aggP(per.list, o, teas), b = cmp ? aggP(cmp.list, o, teas) : null;
      if (!a) return;
      any = true;
      var prem = kgFig(a, ke, "prem"), premB = b ? kgFig(b, keB, "prem") : null;
      h += '<tr class="' + (o === "KE" ? "total" : "") + '"><th scope="row">' + esc(NAME[o]) + '</th><td class="num">' + kg(a.sold) + change(a.sold, b && b.sold, "kg") +
        '</td><td class="num">' + (o === "KE" ? "100%" : pct(kgFig(a, ke, "share")) + change(kgFig(a, ke, "share"), b ? kgFig(b, keB, "share") : null, "pts")) +
        '</td><td class="num">' + price(avg(a)) + change(avg(a), avg(b), "price") +
        '</td><td class="num">' + (o === "KE" ? "–" : prem == null ? "–" : (prem < 0 ? "−" : "+") + price(Math.abs(prem)) + change(prem, premB, "price")) +
        '</td><td class="num">' + pct(abs(a)) + change(abs(a), abs(b), "pts") + "</td></tr>";
      rows.push([NAME[o], Math.round(a.sold), Math.round(a.off), ke && ke.sold ? (a.sold / ke.sold * 100).toFixed(1) : "", rawp(avg(a)), o === "KE" ? "" : rawp(prem), abs(a) == null ? "" : abs(a).toFixed(1), rawp(avg(b)), abs(b) == null ? "" : abs(b).toFixed(1)]);
    });
    $(".kg-table").innerHTML = any ? h + "</tbody></table>" : '<p class="chart-note">No ' + TEA_NAME[S.tea] + " figures for Kenyan factories in this period.</p>";
    csv.kgroups = { name: "mombasa-kenya-groups-" + S.tea + "-" + slug(per.label), rows: rows };
  }

  /* 10. unsold teas by grade and origin */
  var UNSOLD_ORIGINS = ["KE-E", "KE-W", "KE-ES", "KE-IN", "UG", "RW", "TZ", "BI"];
  function worse(a, b) { /* change in unsold share, where a rise is bad news */
    if (a == null || b == null) return "";
    var d = Math.round(a - b);
    return '<small class="' + (d === 0 ? "flat" : d > 0 ? "down" : "up") + '">' + (d === 0 ? "no change" : (d > 0 ? "▲ " : "▼ ") + Math.abs(d) + " pts") + "</small>";
  }
  function unsold() {
    var per = P(), cmp = per.cmp, o = st.uoOrigin, grades = teaGrades();
    loadMany(per.list.concat(cmp ? cmp.list : [])).then(function (look) {
      var un = function (pairs, oo, gs) { var a = gAgg(look, pairs, oo, gs); return a && a.off ? { off: a.off, left: Math.max(0, a.off - a.kg), pc: Math.max(0, a.off - a.kg) / a.off * 100 } : null; };
      var tot = un(per.list, o, grades);
      var h = '<table class="data-table detail-table unsold"><caption>' + esc(NAME[o]) + ", " + esc(per.label) + (cmp ? ", changes on " + esc(cmp.label) : "") +
        '</caption><thead><tr><th>Grade</th><th class="num">Offered<br>kg</th><th class="num">Unsold<br>kg</th><th class="num">Unsold<br>share</th><th class="num sm-hide">Share of all<br>unsold kg</th></tr></thead><tbody>';
      var rows = [["Grade", "Offered kg", "Unsold kg", "Unsold %", "Unsold % " + (cmp ? cmp.label : "before"), "Share of all unsold kg %"]], any = false;
      grades.forEach(function (g) {
        var a = un(per.list, o, [g]), b = cmp ? un(cmp.list, o, [g]) : null;
        if (!a) return;
        any = true;
        h += "<tr" + (g === "BP" ? ' class="split"' : "") + '><th scope="row">' + g + '</th><td class="num">' + kg(a.off) + '</td><td class="num">' + kg(a.left) + '</td><td class="num">' + pct(a.pc) + worse(a.pc, b && b.pc) +
          '</td><td class="num sm-hide">' + (tot && tot.left ? pct(a.left / tot.left * 100) : "–") + "</td></tr>";
        rows.push([g, Math.round(a.off), Math.round(a.left), a.pc.toFixed(1), b ? b.pc.toFixed(1) : "", tot && tot.left ? (a.left / tot.left * 100).toFixed(1) : ""]);
      });
      if (tot) {
        var tb = cmp ? un(cmp.list, o, grades) : null;
        h += '<tr class="grand"><th scope="row">All grades shown</th><td class="num">' + kg(tot.off) + '</td><td class="num">' + kg(tot.left) + '</td><td class="num">' + pct(tot.pc) + worse(tot.pc, tb && tb.pc) + '</td><td class="num sm-hide">100%</td></tr>';
        rows.push(["All grades shown", Math.round(tot.off), Math.round(tot.left), tot.pc.toFixed(1), tb ? tb.pc.toFixed(1) : "", "100"]);
      }
      $(".un-table").innerHTML = any ? h + "</tbody></table>" : '<p class="chart-note">No grade figures for ' + esc(NAME[o]) + " in this period.</p>";
      csv.unsold = { name: "mombasa-unsold-" + slug(NAME[o]) + "-" + slug(per.label), rows: rows };
      /* grid: unsold share for every grade and origin, shaded; and the largest unsold lots of tea */
      var g2 = '<table class="data-table detail-table un-grid"><caption>Unsold share of kilos offered, ' + esc(per.label) + '</caption><thead><tr><th>Origin</th>' +
        grades.map(function (g) { return '<th class="num">' + g + "</th>"; }).join("") + "</tr></thead><tbody>", top = [];
      UNSOLD_ORIGINS.forEach(function (oo) {
        var cells = grades.map(function (g) { return un(per.list, oo, [g]); });
        if (cells.every(function (c) { return !c; })) return;
        g2 += '<tr><th scope="row">' + esc(SHORT[oo]) + "</th>" + cells.map(function (c, i) {
          if (!c) return '<td class="num"></td>';
          if (c.left > 0) top.push({ o: oo, g: grades[i], c: c });
          var a = Math.min(0.85, c.pc / 60);
          return '<td class="num un-cell' + (a > 0.45 ? " hot" : "") + '" style="background:rgba(196,72,58,' + a.toFixed(2) + ')" title="' + esc(SHORT[oo] + " " + grades[i] + ": " + kg(c.left) + " of " + kg(c.off) + " kg unsold") + '">' + pct(c.pc) + "</td>";
        }).join("") + "</tr>";
      });
      $(".un-grid-wrap").innerHTML = g2 + "</tbody></table>";
      top.sort(function (a, b) { return b.c.left - a.c.left; });
      $(".un-top").innerHTML = top.length ? "<b>Most kilos left unsold:</b> " + top.slice(0, 5).map(function (t) { return esc(SHORT[t.o] + " " + t.g) + " " + kg(t.c.left) + " kg (" + pct(t.c.pc) + ")"; }).join(" · ") : "Every grade shown sold in full.";
    });
  }

  function all() { if (!S.period) return; notes(); moves(); ytd(); mainSec(); absorption(); priceBands(); range(); buyers(); shilling(); seasonal(); keGroups(); unsold(); }

  document.querySelectorAll("[data-dl]").forEach(function (b) { if (["ytd", "ms", "ab", "pb", "range", "buyers", "fx", "moves", "season", "kgroups", "unsold"].indexOf(b.dataset.dl) >= 0) b.addEventListener("click", function () { download(b.dataset.dl); }); });
  var lastTea = S.tea;
  function syncTea() {
    if (S.tea === lastTea) return;
    lastTea = S.tea;
    if (S.tea === "P" || S.tea === "S") st.gSet = S.tea;
    st.uGrade = S.tea; var ug = $("[name=u-grade]"); if (ug) ug.value = S.tea;
  }
  document.addEventListener("cwd:change", function () { syncTea(); if (years.length) all(); });

  Promise.all([
    CWLoad.json(host.dataset.src),
    CWLoad.json(host.dataset.fx).catch(function () { return []; })
  ]).then(function (res) {
    res[0].forEach(function (r) {
      var y = String(r[0]);
      data[y + "|" + r[1] + "|" + r[3] + "|" + r[4]] = [r[5], r[6], r[7] == null ? 0 : r[6] * r[7] / 100];
      var l = sales[y] || (sales[y] = []);
      if (!l.some(function (x) { return x.sale === r[1]; })) l.push({ sale: r[1], date: r[2] });
    });
    fx = res[1].filter(function (r) { return r && r[1]; }).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
    years = Object.keys(sales).sort();
    years.forEach(function (y) { sales[y].sort(function (a, b) { return a.sale - b.sale; }); });
    fill($("[name=m-origin]"), ORIGINS.filter(function (o) { return o[0] !== "OTHER"; }), st.mOrigin);
    fill($("[name=pb-origin]"), BAND_ORIGINS, st.bOrigin);
    fill($("[name=r-origin]"), ORIGINS.filter(function (o) { return o[0] !== "ALL"; }), st.rOrigin);
    var on = function (name, fn) { $("[name=" + name + "]").addEventListener("change", function (e) { fn(e.target.value); }); };
    on("m-origin", function (v) { st.mOrigin = v; mainSec(); });
    on("pb-origin", function (v) { st.bOrigin = v; priceBands(); });
    on("r-origin", function (v) { st.rOrigin = v; range(); });
    fill($("[name=s-origin]"), ORIGINS.filter(function (o) { return o[0] !== "OTHER"; }), st.sOrigin);
    fill($("[name=s-grade]"), [["P", "Primary grades"], ["S", "Secondary grades"]].concat(PRIMARY.concat(SECONDARY).map(function (g) { return [g, g]; })), st.sGrade);
    fill($("[name=k-fig]"), KG_FIGS, st.kFig);
    fill($("[name=uo-origin]"), ORIGINS.filter(function (o) { return o[0] !== "OTHER"; }), st.uoOrigin);
    on("s-origin", function (v) { st.sOrigin = v; seasonal(); }); on("s-grade", function (v) { st.sGrade = v; seasonal(); });
    on("k-fig", function (v) { st.kFig = v; keGroups(); }); on("uo-origin", function (v) { st.uoOrigin = v; unsold(); });
    st.uOrigin = "ALL"; st.uGrade = "all";
    fill($("[name=u-origin]"), ORIGINS, "ALL"); fill($("[name=u-grade]"), GRADE_SETS, "all");
    on("u-origin", function (v) { st.uOrigin = v; buyers(); }); on("u-grade", function (v) { st.uGrade = v; buyers(); });
    on("u-buyer", function (v) { st.uBuyer = +v; var per = P(); loadBuyers(per.y).then(function (d) { profile(d, per.y, per.series.filter(function (pr) { return pr[0] === per.y; }).map(function (pr) { return pr[1]; }).filter(function (s) { return d.dates[s]; }), per.list.filter(function (pr) { return pr[0] === per.y; }).map(function (pr) { return pr[1]; })); }); });
    document.querySelectorAll("#price-moves [data-gset]").forEach(function (b) { b.addEventListener("click", function () { st.gSet = b.dataset.gset; moves(); }); });
    var cp = $("#market-notes .copy-notes");
    if (cp) cp.addEventListener("click", function () {
      var t = Array.prototype.map.call(document.querySelectorAll("#market-notes .notes p"), function (p) { return p.textContent; }).join("\n\n");
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { cp.textContent = "Copied"; setTimeout(function () { cp.textContent = "Copy text"; }, 1500); });
    });
    all();
    /* price bands are a big file and only one section uses them, so they load once the report is showing */
    CWLoad.idle().then(function () { return CWLoad.json(host.dataset.bands, { bg: true }); }).catch(function () { return []; }).then(function (rows) {
      rows.forEach(function (r) { bands[r[0] + "|" + r[1] + "|" + r[3] + "|" + r[4]] = [r[5], r[6], r[7] == null ? 0 : r[6] * r[7] / 100]; });
      bandsIn = true; priceBands();
    });
  });
})();
