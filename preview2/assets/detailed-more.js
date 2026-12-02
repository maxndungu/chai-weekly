/* Detailed auction report (/auctions/detailed/), more sections: year to date, primary against secondary grades,
   absorption by group and grade, price bands, lowest and highest prices, and the shilling against the dollar.
   Tea and price-unit switches come from detailed.js (window.CWD, event "cwd:change").
   Data: assets/data/origin-sales.json [year, sale, date, origin, tea, offered_kg, sold_kg, avg_usc|null];
         assets/data/price-bands.json  [year, sale, date, origin, band, offered_kg, sold_kg, avg_usc|null] (primary CTC);
         assets/data/grades/<year>.json [sale, date, origin, grade, sold_kg, avg_usc|null, offered_kg, min_usc, max_usc];
         assets/data/kes-usd.json      [date, shillings per US dollar]. */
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
  var BANDS = [["A", "$3.00 and over", "#173E32"], ["B", "$2.50 to $2.99", "#2f7a5c"], ["C", "$2.00 to $2.49", "#6aa784"], ["D", "$1.50 to $1.99", "#b9d3a6"], ["E", "Under $1.50", "#e3cf9c"]];
  var GROUP_LINES = [["KE-E", "#257de0"], ["KE-W", "#f47230"], ["KE-ES", "#00b894"], ["KE-IN", "#f2a600"]];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var day = function (d) { var p = d.split("-"); return +p[2] + " " + MONTHS[+p[1] - 1]; };
  var data = {}, sales = {}, years = [], bands = {}, gradeCache = {}, fx = [], csv = {};
  var st = { tYear: null, mYear: null, mOrigin: "KE", aYear: null, bYear: null, bSale: null, bOrigin: "KE", rYear: null, rSale: null, rOrigin: "KE", mAll: false };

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

  /* 1. year to date */
  function ytd() {
    var y = st.tYear, ly = String(+y - 1), n = lastSale(y), teas = TEAS[S.tea];
    var list = sales[y].map(function (x) { return x.sale; }), prev = (sales[ly] || []).filter(function (x) { return x.sale <= n; }).map(function (x) { return x.sale; });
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
  }

  /* 2. primary against secondary grades */
  function mainSec() {
    var y = st.mYear, o = st.mOrigin, ly = String(+y - 1), n = lastSale(y);
    var rowsOut = [], rows = [["Sale", "Date", "Primary CTC " + unitWord(), "Secondary CTC " + unitWord(), "Secondary as % of primary", "Secondary share of CTC kg sold %"]];
    function line(p, s) {
      var pp = avg(p), sp = avg(s), all = (p ? p.sold : 0) + (s ? s.sold : 0);
      return { p: pp, s: sp, ratio: pp && sp ? sp / pp * 100 : null, share: all ? (s ? s.sold : 0) / all * 100 : null };
    }
    var ys = sum(sales[y].map(function (x) { return agg(y, x.sale, o, ["P"]); })), yss = sum(sales[y].map(function (x) { return agg(y, x.sale, o, ["S"]); }));
    var prev = (sales[ly] || []).filter(function (x) { return x.sale <= n; });
    var tot = line(ys, yss), totLy = line(sum(prev.map(function (x) { return agg(ly, x.sale, o, ["P"]); })), sum(prev.map(function (x) { return agg(ly, x.sale, o, ["S"]); })));
    var h = '<table class="data-table detail-table"><caption>' + esc(NAME[o]) + ", " + y + ': primary and secondary CTC grades</caption><thead><tr><th>Sale</th><th class="num">Primary</th><th class="num">Secondary</th>' +
      '<th class="num">Secondary<br>vs primary</th><th class="num">Secondary<br>share of kg</th></tr></thead><tbody>';
    h += '<tr class="total"><th scope="row">Sales 1 to ' + n + '</th><td class="num">' + price(tot.p) + change(tot.p, totLy.p, "price") + '</td><td class="num">' + price(tot.s) + change(tot.s, totLy.s, "price") +
      '</td><td class="num">' + pct(tot.ratio) + change(tot.ratio, totLy.ratio, "pts") + '</td><td class="num">' + pct(tot.share) + change(tot.share, totLy.share, "pts") + "</td></tr>";
    rows.push(["Sales 1 to " + n, "", rawp(tot.p), rawp(tot.s), tot.ratio == null ? "" : tot.ratio.toFixed(1), tot.share == null ? "" : tot.share.toFixed(1)]);
    var shown = 0;
    sales[y].slice().reverse().forEach(function (x) {
      var l = line(agg(y, x.sale, o, ["P"]), agg(y, x.sale, o, ["S"]));
      if (l.p == null && l.s == null) return;
      shown++;
      h += "<tr" + (shown > 12 && !st.mAll ? " hidden" : "") + '><th scope="row">' + x.sale + " <small>" + day(x.date) + '</small></th><td class="num">' + price(l.p) + '</td><td class="num">' + price(l.s) +
        '</td><td class="num">' + pct(l.ratio) + '</td><td class="num">' + pct(l.share) + "</td></tr>";
      rows.push([x.sale, x.date, rawp(l.p), rawp(l.s), l.ratio == null ? "" : l.ratio.toFixed(1), l.share == null ? "" : l.share.toFixed(1)]);
      rowsOut.push(x);
    });
    $(".ms-table").innerHTML = h + "</tbody></table>" + (shown > 12 ? '<button type="button" class="more-rows">' + (st.mAll ? "Show the latest 12 sales" : "Show all " + shown + " sales") + "</button>" : "");
    var more = $(".ms-table .more-rows");
    if (more) more.addEventListener("click", function () { st.mAll = !st.mAll; mainSec(); });
    var labels = sales[y].map(function (x) { return { short: String(x.sale), long: "Sale " + x.sale + ", " + day(x.date) }; });
    lineChart($(".ms-chart"), labels, [
      { name: "Primary", color: "#173E32", v: sales[y].map(function (x) { return avg(agg(y, x.sale, o, ["P"])); }) },
      { name: "Secondary", color: "#B98B4B", v: sales[y].map(function (x) { return avg(agg(y, x.sale, o, ["S"])); }) }], price, { label: "Primary and secondary CTC prices, sale by sale" });
    csv.ms = { name: "mombasa-" + o.toLowerCase() + "-primary-secondary-" + y, rows: rows };
  }

  /* 3. absorption by group and grade */
  var AB_ROWS = ["KE", "KE-E", "KE-W", "KE-ES", "KE-IN", "UG", "RW", "BI", "TZ"];
  function absorption() {
    var y = st.aYear, ly = String(+y - 1), n = lastSale(y);
    var labels = sales[y].map(function (x) { return { short: String(x.sale), long: "Sale " + x.sale + ", " + day(x.date) }; });
    lineChart($(".ab-chart"), labels, GROUP_LINES.map(function (g) {
      return { name: NAME[g[0]].replace("KTDA, ", "KTDA ").replace(" of the Rift", "").replace("Independent factories", "Independents"), color: g[1],
        v: sales[y].map(function (x) { return abs(agg(y, x.sale, g[0], ["P", "S"])); }) };
    }), function (v) { return Math.round(v) + "%"; }, { zero: true, max: 100, label: "Absorption by Kenyan group, sale by sale" });
    Promise.all([loadGrades(y), sales[ly] ? loadGrades(ly) : Promise.resolve([])]).then(function (r) {
      var cur = r[0], prev = r[1].filter(function (s) { return s.sale <= n; });
      function cell(list, o, grades) {
        var off = 0, sold = 0;
        list.forEach(function (s) { grades.forEach(function (g) { var c = s.p[o + "|" + g]; if (c) { off += c.off; sold += c.kg; } }); });
        return off ? sold / off * 100 : null;
      }
      var cols = PRIMARY.map(function (g) { return [g, [g]]; }).concat([["Secondary", SECONDARY], ["All CTC", PRIMARY.concat(SECONDARY)]]);
      var h = '<table class="data-table detail-table ab"><caption>Absorption, sales 1 to ' + n + " of " + y + ", against the same sales of " + ly + "</caption><thead><tr><th>Origin</th>" +
        cols.map(function (c, i) { return '<th class="num' + (i === 4 ? " sm-hide" : "") + '">' + esc(c[0]).replace(" ", "<br>") + "</th>"; }).join("") + "</tr></thead><tbody>";
      var rows = [["Origin"].concat(cols.map(function (c) { return c[0] + " " + y + " %"; })).concat(cols.map(function (c) { return c[0] + " " + ly + " %"; }))];
      AB_ROWS.forEach(function (o) {
        var a = cols.map(function (c) { return cell(cur, o, c[1]); }), b = cols.map(function (c) { return cell(prev, o, c[1]); });
        if (a.every(function (v) { return v == null; })) return;
        h += '<tr class="' + (o === "KE" ? "total" : o.indexOf("KE-") === 0 ? "sub" : "") + '"><th scope="row">' + esc(NAME[o]) + "</th>" +
          a.map(function (v, i) { return '<td class="num' + (i === 4 ? " sm-hide" : "") + '">' + pct(v) + change(v, b[i], "pts") + "</td>"; }).join("") + "</tr>";
        rows.push([NAME[o]].concat(a.map(function (v) { return v == null ? "" : v.toFixed(1); })).concat(b.map(function (v) { return v == null ? "" : v.toFixed(1); })));
      });
      $(".ab-table").innerHTML = h + "</tbody></table>";
      csv.ab = { name: "mombasa-absorption-by-grade-" + y, rows: rows };
    });
  }

  /* 4. price bands */
  var BAND_ORIGINS = ORIGINS.filter(function (o) { return ["TZ", "OTHER"].indexOf(o[0]) < 0; });
  function band(y, s, o, b) {
    var list = o === "ALL" ? COUNTRY : [o], a = { off: 0, sold: 0, val: 0, n: 0 };
    list.forEach(function (oo) { var r = bands[y + "|" + s + "|" + oo + "|" + b]; if (r) { a.off += r[0]; a.sold += r[1]; a.val += r[2]; a.n++; } });
    return a.n ? a : null;
  }
  function priceBands() {
    var y = st.bYear, o = st.bOrigin, by = (sales[y] || []).filter(function (x) { return BANDS.some(function (b) { return band(y, x.sale, "ALL", b[0]); }); });
    var box = $(".pb-table");
    if (!by.length) { box.innerHTML = '<p class="chart-note">No price band figures for ' + y + ".</p>"; $(".pb-chart").innerHTML = ""; return; }
    if (!by.some(function (x) { return x.sale === st.bSale; })) st.bSale = by[by.length - 1].sale;
    fill($("[name=pb-sale]"), by.slice().reverse().map(function (x) { return [x.sale, "Sale " + x.sale + " · " + day(x.date)]; }), st.bSale);
    var s = st.bSale, ya = hasSale(String(+y - 1), s) ? String(+y - 1) : null;
    var cells = BANDS.map(function (b) { return band(y, s, o, b[0]); }), total = sum(cells);
    var ago = ya ? sum(BANDS.map(function (b) { return band(ya, s, o, b[0]); })) : null;
    var date = by.find(function (x) { return x.sale === s; }).date;
    var h = '<table class="data-table detail-table"><caption>' + esc(NAME[o]) + ", sale " + s + ", " + day(date) + " " + y + ', primary CTC</caption><thead><tr><th>Price band</th><th class="num sm-hide">Offered<br>kg</th>' +
      '<th class="num sm-hide">Sold<br>kg</th><th class="num">Share of<br>kg sold</th><th class="num">Absorp&shy;tion</th><th class="num">Average<br>price</th></tr></thead><tbody>';
    var rows = [["Price band", "Offered kg", "Sold kg", "Share of kg sold %", "Absorption %", "Average price " + unitWord(), "Share a year ago %", "Absorption a year ago %"]];
    BANDS.forEach(function (b, i) {
      var a = cells[i], c = ya ? band(ya, s, o, b[0]) : null, sh = a && total && total.sold ? a.sold / total.sold * 100 : null, shc = c && ago && ago.sold ? c.sold / ago.sold * 100 : null;
      h += '<tr><th scope="row"><i class="pb-key" style="background:' + b[2] + '"></i>' + esc(b[1]) + '</th><td class="num sm-hide">' + kg(a && a.off) + '</td><td class="num sm-hide">' + kg(a && a.sold) +
        '</td><td class="num">' + pct(sh) + change(sh, ya ? shc || 0 : null, "pts") + '</td><td class="num">' + pct(abs(a)) + change(abs(a), abs(c), "pts") + '</td><td class="num">' + price(avg(a)) + "</td></tr>";
      rows.push([b[1], a ? Math.round(a.off) : "", a ? Math.round(a.sold) : "", sh == null ? "" : sh.toFixed(1), abs(a) == null ? "" : abs(a).toFixed(1), rawp(avg(a)), shc == null ? "" : shc.toFixed(1), abs(c) == null ? "" : abs(c).toFixed(1)]);
    });
    h += '<tr class="total"><th scope="row">All primary CTC</th><td class="num sm-hide">' + kg(total && total.off) + '</td><td class="num sm-hide">' + kg(total && total.sold) + '</td><td class="num">100%</td><td class="num">' +
      pct(abs(total)) + change(abs(total), abs(ago), "pts") + '</td><td class="num">' + price(avg(total)) + "</td></tr>";
    box.innerHTML = h + "</tbody></table>";
    $(".pb-note").textContent = ya ? "Small figures compare with sale " + s + " of " + ya + "." : "";
    csv.pb = { name: "mombasa-price-bands-" + o.toLowerCase() + "-sale-" + s + "-" + y, rows: rows };
    stacked(by.map(function (x) {
      var c = BANDS.map(function (b) { return band(y, x.sale, o, b[0]); }), t = sum(c);
      return { label: x.sale, long: "Sale " + x.sale + ", " + day(x.date), v: c.map(function (a) { return a && t && t.sold ? a.sold / t.sold * 100 : 0; }) };
    }), s);
  }
  function stacked(cols, pick) {
    var W = 720, H = 240, L = 40, R = 8, T = 10, B = 26, el = $(".pb-chart"), n = cols.length, bw = (W - L - R) / n, svg = "";
    [0, 25, 50, 75, 100].forEach(function (v) { var yy = T + (100 - v) * (H - T - B) / 100; svg += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/><text class="tick" x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + v + "%</text>"; });
    var every = Math.max(1, Math.ceil(n / 10));
    cols.forEach(function (c, i) {
      var y0 = H - B;
      c.v.forEach(function (v, j) { var hgt = v * (H - T - B) / 100; y0 -= hgt; svg += '<rect x="' + (L + i * bw + 1).toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + hgt.toFixed(1) + '" fill="' + BANDS[j][2] + '"' + (c.label === pick ? "" : ' opacity=".8"') + "/>"; });
      if (c.label === pick) svg += '<rect x="' + (L + i * bw).toFixed(1) + '" y="' + T + '" width="' + bw.toFixed(1) + '" height="' + (H - T - B) + '" fill="none" stroke="#111" stroke-width="1.5"/>';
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
      st.bSale = cols[i].label; priceBands();
    });
  }

  /* 5. lowest and highest prices */
  function loadGrades(y) {
    if (gradeCache[y]) return Promise.resolve(gradeCache[y]);
    return fetch(host.dataset.grades + y + ".json").then(function (r) { return r.json(); }).then(function (rows) {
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
    var y = st.rYear, o = st.rOrigin;
    loadGrades(y).then(function (list) {
      if (!list.length) return;
      if (!list.some(function (x) { return x.sale === st.rSale; })) st.rSale = list[list.length - 1].sale;
      fill($("[name=r-sale]"), list.slice().reverse().map(function (x) { return [x.sale, "Sale " + x.sale + " · " + day(x.date)]; }), st.rSale);
      var s = list.find(function (x) { return x.sale === st.rSale; });
      var h = '<table class="data-table detail-table range"><caption>' + esc(NAME[o]) + ", sale " + s.sale + ", " + day(s.date) + " " + y + ', CTC grades</caption><thead><tr><th>Grade</th><th class="num">Lowest</th>' +
        '<th class="num">Average</th><th class="num">Highest</th><th class="num sm-hide">Sold<br>kg</th><th class="range-bar-h"></th></tr></thead><tbody>';
      var rows = [["Grade", "Lowest " + unitWord(), "Average " + unitWord(), "Highest " + unitWord(), "Sold kg"]], any = false, top = 0, bottom = Infinity;
      PRIMARY.concat(SECONDARY).forEach(function (g) { var c = s.p[o + "|" + g]; if (c && c.hi != null) { top = Math.max(top, c.hi); bottom = Math.min(bottom, c.lo); } });
      bottom = Math.max(0, Math.floor(bottom / 50) * 50 - 25);
      PRIMARY.concat(SECONDARY).forEach(function (g) {
        var c = s.p[o + "|" + g];
        if (!c || c.usc == null || c.lo == null) return;
        any = true;
        var lo = c.lo / 100, hi = c.hi / 100, av = c.usc / 100, sc = function (v) { return ((v * 100 - bottom) / (top - bottom || 1) * 96).toFixed(1); };
        h += "<tr" + (g === "BP" ? ' class="split"' : "") + '><th scope="row">' + g + '</th><td class="num">' + price(lo) + '</td><td class="num">' + price(av) + '</td><td class="num">' + price(hi) +
          '</td><td class="num sm-hide">' + kg(c.kg) + '</td><td class="range-bar"><span style="left:' + sc(lo) + "%;width:" + (sc(hi) - sc(lo)).toFixed(1) + '%"></span><b style="left:' + sc(av) + '%"></b></td></tr>';
        rows.push([g, rawp(lo), rawp(av), rawp(hi), Math.round(c.kg)]);
      });
      $(".r-table").innerHTML = any ? h + "</tbody></table>" : '<p class="chart-note">No grade prices for ' + esc(NAME[o]) + " at this sale.</p>";
      csv.range = { name: "mombasa-" + o.toLowerCase() + "-price-range-sale-" + s.sale + "-" + y, rows: rows };
    });
  }

  /* 6. shilling against the dollar */
  function shilling() {
    var sec = document.getElementById("shilling");
    if (!fx.length) { sec.hidden = true; return; }
    sec.hidden = false;
    var y = st.fYear || fx[fx.length - 1][0].slice(0, 4), byYear = {};
    fx.forEach(function (r) { var k = r[0].slice(0, 4); (byYear[k] = byYear[k] || []).push(r); });
    var ys = Object.keys(byYear).sort();
    fill($("[name=f-year]"), ys.slice().reverse().map(function (k) { return [k, k]; }), y);
    var cur = byYear[y] || [], ly = byYear[String(+y - 1)] || [];
    var at = function (list, d) { var md = d.slice(5); var best = null; list.forEach(function (r) { if (r[0].slice(5) <= md) best = r; }); return best; };
    var last = fx[fx.length - 1], ago = at(ly.length ? ly : [], last[0]);
    $(".f-tiles").innerHTML = '<p class="f-now"><b>KES ' + last[1].toFixed(2) + "</b> to the US dollar on " + day(last[0]) + " " + last[0].slice(0, 4) +
      (ago ? '; a year earlier KES ' + ago[1].toFixed(2) + "." : ".") + "</p>";
    var labels = cur.map(function (r) { return { short: day(r[0]).replace(/^\d+ /, ""), long: day(r[0]) + " " + y }; });
    var prevV = cur.map(function (r) { var p = at(ly, r[0]); return p ? p[1] : null; });
    lineChart($(".f-chart"), labels, [{ name: y, color: "#173E32", v: cur.map(function (r) { return r[1]; }) }, { name: String(+y - 1), color: "#8a8f87", dash: true, v: prevV }],
      function (v) { return v.toFixed(v >= 100 ? 0 : 1); }, { label: "Kenya shillings to the US dollar" });
    csv.fx = { name: "kes-per-usd-" + y, rows: [["Date", "KES per US$"]].concat(cur.map(function (r) { return [r[0], r[1]]; })) };
  }

  function all() { ytd(); mainSec(); absorption(); priceBands(); range(); shilling(); }

  document.querySelectorAll("[data-dl]").forEach(function (b) { if (["ytd", "ms", "ab", "pb", "range", "fx"].indexOf(b.dataset.dl) >= 0) b.addEventListener("click", function () { download(b.dataset.dl); }); });
  document.addEventListener("cwd:change", function () { if (years.length) all(); });

  Promise.all([
    fetch(host.dataset.src).then(function (r) { return r.json(); }),
    fetch(host.dataset.bands).then(function (r) { return r.json(); }).catch(function () { return []; }),
    fetch(host.dataset.fx).then(function (r) { return r.json(); }).catch(function () { return []; })
  ]).then(function (res) {
    res[0].forEach(function (r) {
      var y = String(r[0]);
      data[y + "|" + r[1] + "|" + r[3] + "|" + r[4]] = [r[5], r[6], r[7] == null ? 0 : r[6] * r[7] / 100];
      var l = sales[y] || (sales[y] = []);
      if (!l.some(function (x) { return x.sale === r[1]; })) l.push({ sale: r[1], date: r[2] });
    });
    res[1].forEach(function (r) { bands[r[0] + "|" + r[1] + "|" + r[3] + "|" + r[4]] = [r[5], r[6], r[7] == null ? 0 : r[6] * r[7] / 100]; });
    fx = res[2].filter(function (r) { return r && r[1]; }).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
    years = Object.keys(sales).sort();
    years.forEach(function (y) { sales[y].sort(function (a, b) { return a.sale - b.sale; }); });
    var last = years[years.length - 1];
    st.tYear = st.mYear = st.aYear = st.bYear = st.rYear = last;
    var yearOpts = years.slice().reverse().map(function (y) { return [y, y]; });
    fill($("[name=t-year]"), years.slice(1).reverse().map(function (y) { return [y, y]; }), last);
    fill($("[name=m-year]"), yearOpts, last); fill($("[name=a-year]"), years.slice(1).reverse().map(function (y) { return [y, y]; }), last);
    fill($("[name=pb-year]"), yearOpts, last); fill($("[name=r-year]"), yearOpts, last);
    fill($("[name=m-origin]"), ORIGINS.filter(function (o) { return o[0] !== "OTHER"; }), st.mOrigin);
    fill($("[name=pb-origin]"), BAND_ORIGINS, st.bOrigin);
    fill($("[name=r-origin]"), ORIGINS.filter(function (o) { return o[0] !== "ALL"; }), st.rOrigin);
    var on = function (name, fn) { $("[name=" + name + "]").addEventListener("change", function (e) { fn(e.target.value); }); };
    on("t-year", function (v) { st.tYear = v; ytd(); });
    on("m-year", function (v) { st.mYear = v; mainSec(); }); on("m-origin", function (v) { st.mOrigin = v; mainSec(); });
    on("a-year", function (v) { st.aYear = v; absorption(); });
    on("pb-year", function (v) { st.bYear = v; priceBands(); }); on("pb-sale", function (v) { st.bSale = +v; priceBands(); }); on("pb-origin", function (v) { st.bOrigin = v; priceBands(); });
    on("r-year", function (v) { st.rYear = v; range(); }); on("r-sale", function (v) { st.rSale = +v; range(); }); on("r-origin", function (v) { st.rOrigin = v; range(); });
    on("f-year", function (v) { st.fYear = v; shilling(); });
    all();
  });
})();
