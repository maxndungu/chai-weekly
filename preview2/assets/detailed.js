/* Detailed auction report (/auctions/detailed/): tea and price-unit switches shared with grades.js, sale by origin,
   this year against last year, and the table builder. Data: assets/data/origin-sales.json, rows
   [year, sale, date, origin, tea, offered_kg, sold_kg, avg_usc|null], tea P (primary CTC), S (secondary CTC), O (orthodox). */
(function () {
  var host = document.getElementById("detail");
  if (!host) return;
  var S = window.CWD = window.CWD || { unit: "usd", tea: "all" };
  var ORIGINS = [["ALL", "All origins"], ["KE", "Kenya, all"], ["KE-E", "KTDA, east of the Rift"], ["KE-W", "KTDA, west of the Rift"],
    ["KE-ES", "Estates"], ["KE-IN", "Independent factories"], ["UG", "Uganda"], ["RW", "Rwanda"], ["TZ", "Tanzania"], ["BI", "Burundi"], ["OTHER", "Other origins"]];
  var NAME = {}; ORIGINS.forEach(function (o) { NAME[o[0]] = o[1]; });
  var SHORT = { ALL: "All", KE: "Kenya", "KE-E": "KTDA east", "KE-W": "KTDA west", "KE-ES": "Estates", "KE-IN": "Independents",
    UG: "Uganda", RW: "Rwanda", TZ: "Tanzania", BI: "Burundi", OTHER: "Other" };
  var COUNTRY = ["KE", "UG", "RW", "TZ", "BI", "OTHER"];
  var COLS = { kenya: ["KE", "KE-E", "KE-W", "KE-ES", "KE-IN"], countries: ["ALL", "KE", "UG", "RW", "TZ", "BI", "OTHER"] };
  var TEAS = { all: ["P", "S", "O"], ctc: ["P", "S"], P: ["P"], S: ["S"], O: ["O"] };
  var TEA_NAME = { all: "all teas", ctc: "CTC", P: "primary CTC", S: "secondary CTC", O: "orthodox" };
  var FIGS = [["price", "Average price"], ["sold", "Kilos sold"], ["off", "Kilos offered"], ["abs", "Absorption"], ["share", "Share of kilos sold"]];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var day = function (d) { var p = d.split("-"); return +p[2] + " " + MONTHS[+p[1] - 1]; };
  var data = {}, sales = {}, years = [];
  var st = { oYear: null, oSale: null, yYear: null, yOrigin: "KE", yFig: "price", bRows: "year", bFrom: null, bTo: null, bCols: "kenya", bFig: "price", bShow: "value" };
  var csv = {};

  /* figures */
  function agg(y, s, o) {
    var teas = TEAS[S.tea], list = o === "ALL" ? COUNTRY : [o], a = { off: 0, sold: 0, val: 0, n: 0 };
    list.forEach(function (oo) { teas.forEach(function (t) { var r = data[y + "|" + s + "|" + oo + "|" + t]; if (r) { a.off += r[0]; a.sold += r[1]; a.val += r[2]; a.n++; } }); });
    return a.n ? a : null;
  }
  function sum(parts) {
    var a = { off: 0, sold: 0, val: 0, n: 0 };
    parts.forEach(function (p) { if (p) { a.off += p.off; a.sold += p.sold; a.val += p.val; a.n++; } });
    return a.n ? a : null;
  }
  function fig(a, f, all) {
    if (!a) return null;
    if (f === "price") return a.sold ? a.val / a.sold : null;
    if (f === "sold") return a.sold;
    if (f === "off") return a.off;
    if (f === "abs") return a.off ? a.sold / a.off * 100 : null;
    if (f === "share") return all && all.sold ? a.sold / all.sold * 100 : null;
  }

  /* formatting */
  function price(v) { return v == null ? "–" : S.unit === "usd" ? "$" + v.toFixed(2) : Math.round(v * 100) + "¢"; }
  function kg(v) { return v == null ? "–" : v >= 1e6 ? (v / 1e6).toFixed(2) + "M" : v >= 1e4 ? Math.round(v / 1000) + "k" : Math.round(v).toLocaleString("en"); }
  function pct(v) { return v == null ? "–" : Math.round(v) + "%"; }
  function show(v, f) { return f === "price" ? price(v) : f === "abs" || f === "share" ? pct(v) : kg(v); }
  function raw(v, f) { return v == null ? "" : f === "price" ? (S.unit === "usd" ? v.toFixed(3) : (v * 100).toFixed(1)) : f === "abs" || f === "share" ? v.toFixed(1) : Math.round(v); }
  function change(a, b, f, tag) {
    if (a == null || b == null) return tag ? "" : "–";
    var d = a - b, txt, z;
    if (f === "price") { z = Math.round(d * 100) === 0; txt = S.unit === "usd" ? "$" + Math.abs(d).toFixed(2) : Math.abs(Math.round(d * 100)) + "¢"; }
    else if (f === "abs" || f === "share") { z = Math.round(d) === 0; txt = Math.abs(Math.round(d)) + " pts"; }
    else { z = !b || Math.round(d / b * 100) === 0; txt = b ? Math.abs(Math.round(d / b * 100)) + "%" : "–"; }
    var cls = z ? "flat" : d > 0 ? "up" : "down", body = z ? "no change" : (d > 0 ? "▲ " : "▼ ") + txt;
    return tag ? "<" + tag + ' class="' + cls + '">' + body + "</" + tag + ">" : '<span class="' + cls + '">' + body + "</span>";
  }
  function rawChange(a, b, f) {
    if (a == null || b == null) return "";
    return f === "price" ? raw(a - b, f) : f === "abs" || f === "share" ? (a - b).toFixed(1) : b ? ((a - b) / b * 100).toFixed(1) + "%" : "";
  }
  function unitWord(f) { return f === "price" ? (S.unit === "usd" ? "US$ per kg" : "US cents per kg") : f === "abs" || f === "share" ? "%" : "kg"; }

  function fill(sel, items, value) {
    sel.innerHTML = items.map(function (i) { return '<option value="' + i[0] + '"' + (String(i[0]) === String(value) ? " selected" : "") + ">" + esc(i[1]) + "</option>"; }).join("");
  }
  function prevSale(y, s) {
    var l = sales[y], i = l.findIndex(function (x) { return x.sale === s; });
    if (i > 0) return [y, l[i - 1].sale];
    var py = String(+y - 1);
    return sales[py] ? [py, sales[py][sales[py].length - 1].sale] : null;
  }

  /* 1. sale by origin */
  function byOrigin() {
    var y = st.oYear, l = sales[y];
    if (!l.some(function (x) { return x.sale === st.oSale; })) st.oSale = l[l.length - 1].sale;
    fill($("[name=o-sale]"), l.slice().reverse().map(function (x) { return [x.sale, "Sale " + x.sale + " · " + day(x.date)]; }), st.oSale);
    var s = st.oSale, p = prevSale(y, s), ya = sales[+y - 1] && sales[+y - 1].some(function (x) { return x.sale === s; }) ? [String(+y - 1), s] : null;
    var date = l.find(function (x) { return x.sale === s; }).date;
    var h = '<table class="data-table detail-table"><caption>Sale ' + s + ", " + day(date) + " " + y + ", " + TEA_NAME[S.tea] + "</caption><thead><tr><th>Origin</th>" +
      '<th class="num sm-hide">Offered<br>kg</th><th class="num">Sold<br>kg</th><th class="num">Absorp&shy;tion</th><th class="num">Average<br>price</th><th class="num">A year<br>ago</th></tr></thead><tbody>';
    var rows = [["Origin", "Offered kg", "Sold kg", "Absorption %", "Average price " + unitWord("price"), "Price change on sale " + (p ? p[1] + " " + p[0] : "before"), "Price a year ago", "Price change on a year ago"]], any = false;
    ORIGINS.forEach(function (o) {
      var a = agg(y, s, o[0]), b = p && agg(p[0], p[1], o[0]), c = ya && agg(ya[0], ya[1], o[0]);
      var pr = fig(a, "price"), ab = fig(a, "abs"), cp = fig(c, "price");
      if (a) any = true;
      var cls = o[0] === "ALL" ? "grand" : o[0] === "KE" ? "total" : o[0].indexOf("KE-") === 0 ? "sub" : "";
      h += '<tr class="' + cls + '"><th scope="row">' + esc(o[1]) + '</th><td class="num sm-hide">' + kg(a && a.off) + '</td><td class="num">' + kg(a && a.sold) +
        '</td><td class="num">' + pct(ab) + change(ab, fig(b, "abs"), "abs", "small") + '</td><td class="num">' + price(pr) + change(pr, fig(b, "price"), "price", "small") +
        '</td><td class="num">' + price(cp) + change(pr, cp, "price", "small") + "</td></tr>";
      rows.push([o[1], a ? Math.round(a.off) : "", a ? Math.round(a.sold) : "", raw(ab, "abs"), raw(pr, "price"), rawChange(pr, fig(b, "price"), "price"), raw(cp, "price"), rawChange(pr, cp, "price")]);
    });
    $(".origin-table").innerHTML = any ? h + "</tbody></table>" : '<p class="chart-note">No ' + TEA_NAME[S.tea] + " figures for this sale.</p>";
    $(".origin-note").textContent = any ? "Small figures show the change since " + (p ? "sale " + p[1] + (p[0] !== y ? " of " + p[0] : "") : "the sale before") +
      "; the last column compares the average price with sale " + s + " of " + (+y - 1) + "." : "";
    csv.origin = { name: "mombasa-sale-" + s + "-" + y + "-by-origin", rows: rows };
  }

  /* 2. this year against last year */
  function yoy() {
    var y = st.yYear, ly = String(+y - 1), o = st.yOrigin, f = st.yFig;
    var n = Math.max(sales[y].length ? sales[y][sales[y].length - 1].sale : 0, sales[ly] ? sales[ly][sales[ly].length - 1].sale : 0);
    var pts = [], rows = [["Sale", "Date " + y, y + " " + unitWord(f), ly + " " + unitWord(f), "Change"]];
    var lastThis = sales[y][sales[y].length - 1].sale;
    for (var s = 1; s <= n; s++) {
      var a = sales[y].find(function (x) { return x.sale === s; }), b = sales[ly] && sales[ly].find(function (x) { return x.sale === s; });
      var ra = a && agg(y, s, o), rb = b && agg(ly, s, o);
      var all = f === "share" ? [a && agg(y, s, "ALL"), b && agg(ly, s, "ALL")] : [];
      pts.push({ s: s, d: a ? a.date : null, a: fig(ra, f, all[0]), b: fig(rb, f, all[1]), ra: ra, rb: rb });
    }
    var tA = sum(pts.filter(function (p) { return p.s <= lastThis; }).map(function (p) { return p.ra; })),
      tB = sum(pts.filter(function (p) { return p.s <= lastThis; }).map(function (p) { return p.rb; }));
    var ytd = f === "share" ? [fig(tA, f, sum(pts.filter(function (p) { return p.s <= lastThis; }).map(function (p) { return agg(y, p.s, "ALL"); }))),
      fig(tB, f, sum(pts.filter(function (p) { return p.s <= lastThis && sales[ly]; }).map(function (p) { return agg(ly, p.s, "ALL"); })))] : [fig(tA, f), fig(tB, f)];
    var h = '<table class="data-table detail-table yoy"><caption>' + esc(NAME[o]) + ", " + TEA_NAME[S.tea] + ": " + FIGS.find(function (x) { return x[0] === f; })[1].toLowerCase() +
      (f === "price" ? ", " + unitWord(f) : "") + '</caption><thead><tr><th>Sale</th><th class="num">' + y + '</th><th class="num">' + ly + '</th><th class="num">Change</th></tr></thead><tbody>';
    h += '<tr class="total"><th scope="row">Sales 1 to ' + lastThis + '</th><td class="num">' + show(ytd[0], f) + '</td><td class="num">' + show(ytd[1], f) + '</td><td class="num">' + change(ytd[0], ytd[1], f) + "</td></tr>";
    rows.push(["Sales 1 to " + lastThis, "", raw(ytd[0], f), raw(ytd[1], f), rawChange(ytd[0], ytd[1], f)]);
    var shown = 0;
    pts.slice().reverse().forEach(function (p) {
      if (p.a == null && p.b == null) return;
      shown++;
      h += '<tr' + (shown > 12 && !st.yAll ? " hidden" : "") + '><th scope="row">' + p.s + (p.d ? ' <small>' + day(p.d) + "</small>" : "") + '</th><td class="num">' + show(p.a, f) + '</td><td class="num">' + show(p.b, f) + '</td><td class="num">' + change(p.a, p.b, f) + "</td></tr>";
      rows.push([p.s, p.d || "", raw(p.a, f), raw(p.b, f), rawChange(p.a, p.b, f)]);
    });
    $(".yoy-table").innerHTML = h + "</tbody></table>" + (shown > 12 ? '<button type="button" class="more-rows">' + (st.yAll ? "Show the latest 12 sales" : "Show all " + shown + " sales") + "</button>" : "");
    var more = $(".yoy-table .more-rows");
    if (more) more.addEventListener("click", function () { st.yAll = !st.yAll; yoy(); });
    $(".yoy-h").textContent = FIGS.find(function (x) { return x[0] === f; })[1] + ", sale by sale: " + y + " against " + ly;
    chart(pts, f, y, ly);
    csv.yoy = { name: "mombasa-" + o.toLowerCase() + "-" + f + "-" + y + "-against-" + ly, rows: rows };
  }

  function chart(pts, f, y, ly) {
    var W = 720, H = 280, L = 52, R = 56, T = 12, B = 28, fig = $(".yoy-chart");
    var vals = [].concat(pts.map(function (p) { return p.a; }), pts.map(function (p) { return p.b; })).filter(function (v) { return v != null; });
    if (!vals.length) { fig.innerHTML = '<p class="chart-note">No ' + TEA_NAME[S.tea] + " figures for these years.</p>"; return; }
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (f !== "price") lo = 0;
    var span = (hi - lo) || hi || 1, mag = Math.pow(10, Math.floor(Math.log10(span / 4))), step = [1, 2, 2.5, 5, 10].map(function (m) { return m * mag; }).find(function (s) { return span / s <= 6; });
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    var x = function (i) { return L + (pts.length < 2 ? 0 : i * (W - L - R) / (pts.length - 1)); };
    var yy = function (v) { return T + (hi - v) * (H - T - B) / (hi - lo || 1); };
    var svg = "";
    for (var v = lo; v <= hi + step / 1e6; v += step) svg += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy(v) + '" y2="' + yy(v) + '"/><text class="tick" x="' + (L - 6) + '" y="' + (yy(v) + 4) + '" text-anchor="end">' + show(v, f) + "</text>";
    pts.forEach(function (p, i) { if (i === 0 || i === pts.length - 1 || p.s % 10 === 0) svg += '<text class="tick" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + p.s + "</text>"; });
    function line(key, color, dash) {
      var d = "", pen = false;
      pts.forEach(function (p, i) { var v = p[key]; if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + yy(v).toFixed(1); pen = true; });
      return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2"' + (dash ? ' stroke-dasharray="5 4"' : "") + ' stroke-linejoin="round" stroke-linecap="round"/>';
    }
    svg += line("b", "#8a8f87", true) + line("a", "#257de0");
    svg += '<line class="dash-cross" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '" visibility="hidden"/><rect class="hit" x="' + L + '" y="0" width="' + (W - L - R) + '" height="' + H + '" fill="transparent"/>';
    fig.innerHTML = '<div class="dash-legend"><span><i class="k-line" style="border-top-color:#257de0"></i>' + y + '</span><span><i class="k-line" style="border-top-color:#8a8f87;border-top-style:dashed"></i>' + ly +
      '</span></div><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + y + " against " + ly + ', sale by sale">' + svg + '</svg><div class="dash-tip" hidden></div>';
    var el = fig.querySelector("svg"), tip = fig.querySelector(".dash-tip"), cross = el.querySelector(".dash-cross"), hit = el.querySelector(".hit");
    hit.addEventListener("pointermove", function (e) {
      var r = el.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width;
      var i = Math.max(0, Math.min(pts.length - 1, Math.round((px - L) / ((W - L - R) / Math.max(1, pts.length - 1))))), p = pts[i];
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      tip.innerHTML = '<div class="dash-tip-h">Sale ' + p.s + "</div>" +
        '<div class="dash-tip-row"><i class="k-line" style="border-top-color:#257de0"></i>' + y + " <b>" + show(p.a, f) + "</b></div>" +
        '<div class="dash-tip-row"><i class="k-line" style="border-top-color:#8a8f87;border-top-style:dashed"></i>' + ly + " <b>" + show(p.b, f) + "</b></div>";
      tip.hidden = false;
      var left = x(i) * r.width / W; tip.style.left = Math.min(left + 12, r.width - 150) + "px"; tip.style.top = "40px";
    });
    hit.addEventListener("pointerleave", function () { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
  }

  /* 3. build a table */
  function periods() {
    var out = [];
    if (st.bRows === "year") {
      years.forEach(function (y) {
        if (+y < +st.bFrom || +y > +st.bTo) return;
        var py = String(+y - 1), n = sales[y][sales[y].length - 1].sale;
        out.push({ label: y, key: y, list: sales[y].map(function (x) { return [y, x.sale]; }),
          ya: (sales[py] || []).filter(function (x) { return x.sale <= n; }).map(function (x) { return [py, x.sale]; }) });
      });
    } else if (st.bRows === "month") {
      var m = {};
      sales[st.bTo].forEach(function (x) { var k = +x.date.slice(5, 7); (m[k] = m[k] || []).push([st.bTo, x.sale]); });
      var py = String(+st.bTo - 1), pm = {};
      (sales[py] || []).forEach(function (x) { var k = +x.date.slice(5, 7); (pm[k] = pm[k] || []).push([py, x.sale]); });
      Object.keys(m).sort(function (a, b) { return a - b; }).forEach(function (k) { out.push({ label: MONTHS_LONG[k - 1], key: st.bTo + "-" + ("0" + k).slice(-2), list: m[k], ya: pm[k] || [] }); });
    } else {
      sales[st.bTo].forEach(function (x) { out.push({ label: "Sale " + x.sale + " · " + day(x.date), key: x.sale, list: [[st.bTo, x.sale]], ya: [[String(+st.bTo - 1), x.sale]] }); });
    }
    return out;
  }
  function cell(list, o, f) {
    var a = sum(list.map(function (k) { return agg(k[0], k[1], o); }));
    return fig(a, f, f === "share" ? sum(list.map(function (k) { return agg(k[0], k[1], "ALL"); })) : null);
  }
  function build() {
    var rowsBy = st.bRows, cols = COLS[st.bCols], f = st.bFig, mode = st.bShow;
    $(".b-from").hidden = rowsBy !== "year";
    $(".b-to-label").textContent = rowsBy === "year" ? "To" : "Year";
    if (+st.bFrom > +st.bTo) st.bFrom = st.bTo;
    fill($("[name=b-from]"), years.map(function (y) { return [y, y]; }), st.bFrom);
    fill($("[name=b-to]"), years.slice().reverse().map(function (y) { return [y, y]; }), st.bTo);
    var ps = periods(), figName = FIGS.find(function (x) { return x[0] === f; })[1];
    var vals = ps.map(function (p) {
      return cols.map(function (o) {
        if (mode === "yago") return [cell(p.list, o, f), p.ya && p.ya.length ? cell(p.ya.filter(function (k) { return sales[k[0]] && sales[k[0]].some(function (x) { return x.sale === k[1]; }); }), o, f) : null];
        return [cell(p.list, o, f)];
      });
    });
    var head = (rowsBy === "year" ? "Year" : rowsBy === "month" ? "Month" : "Sale");
    var h = '<table class="data-table detail-table build"><caption>' + figName + (f === "price" ? ", " + unitWord(f) : "") + ", " + TEA_NAME[S.tea] +
      (mode === "change" ? ": change on the row above" : mode === "yago" ? ": change on a year earlier" : "") + (rowsBy !== "year" ? ", " + st.bTo : "") +
      "</caption><thead><tr><th>" + head + "</th>" + cols.map(function (o) { return '<th class="num">' + esc(SHORT[o]).replace(" ", "<br>") + "</th>"; }).join("") + "</tr></thead><tbody>";
    var rows = [[head].concat(cols.map(function (o) { return NAME[o]; }))];
    ps.forEach(function (p, i) {
      h += '<tr><th scope="row">' + esc(p.label) + "</th>";
      var line = [p.key];
      cols.forEach(function (o, j) {
        var v = vals[i][j][0], c;
        if (mode === "value") { c = show(v, f); line.push(raw(v, f)); }
        else {
          var b = mode === "change" ? (i ? vals[i - 1][j][0] : null) : vals[i][j][1];
          c = change(v, b, f); line.push(rawChange(v, b, f));
        }
        h += '<td class="num">' + c + "</td>";
      });
      rows.push(line);
      h += "</tr>";
    });
    $(".build-table").innerHTML = h + "</tbody></table>";
    $(".build-note").textContent = (mode === "yago" ? "Each row is compared with the same sale numbers a year earlier. " : "") +
      (f === "off" || f === "sold" ? "Kilos changes are shown in per cent; absorption and shares in points. " : f === "abs" || f === "share" ? "Changes in absorption and shares are in percentage points. " : "") +
      (f === "share" ? "Share of kilos sold is each origin's part of all kilos sold." : "");
    csv.build = { name: "mombasa-" + f + "-by-" + rowsBy + "-" + (rowsBy === "year" ? st.bFrom + "-" + st.bTo : st.bTo), rows: rows };
  }

  function download(key) {
    var c = csv[key]; if (!c) return;
    var text = c.rows.map(function (r) { return r.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + text + "\n"], { type: "text/csv" }));
    a.download = "chai-weekly-" + c.name + (key === "build" || key === "yoy" || key === "origin" ? "-" + S.tea : "") + ".csv";
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }
  window.CWDdownload = function (key, c) { csv[key] = c; download(key); };

  function bar() {
    document.querySelectorAll("#detail-bar [data-tea]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.tea === S.tea); });
    document.querySelectorAll("#detail-bar [data-unit]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.unit === S.unit); });
  }
  function all() { bar(); byOrigin(); yoy(); build(); }

  document.querySelectorAll("#detail-bar [data-tea]").forEach(function (b) { b.addEventListener("click", function () { S.tea = b.dataset.tea; all(); document.dispatchEvent(new Event("cwd:change")); }); });
  document.querySelectorAll("#detail-bar [data-unit]").forEach(function (b) { b.addEventListener("click", function () { S.unit = b.dataset.unit; all(); document.dispatchEvent(new Event("cwd:change")); }); });
  document.querySelectorAll("[data-dl]").forEach(function (b) { if (b.dataset.dl !== "grades") b.addEventListener("click", function () { download(b.dataset.dl); }); });
  bar();

  fetch(host.dataset.src).then(function (r) { return r.json(); }).then(function (rows) {
    rows.forEach(function (r) {
      var y = String(r[0]);
      data[y + "|" + r[1] + "|" + r[3] + "|" + r[4]] = [r[5], r[6], r[7] == null ? 0 : r[6] * r[7] / 100];
      var l = sales[y] || (sales[y] = []);
      if (!l.length || l[l.length - 1].sale !== r[1]) { if (!l.some(function (x) { return x.sale === r[1]; })) l.push({ sale: r[1], date: r[2] }); }
    });
    years = Object.keys(sales).sort();
    Object.keys(sales).forEach(function (y) { sales[y].sort(function (a, b) { return a.sale - b.sale; }); });
    var last = years[years.length - 1];
    st.oYear = st.yYear = st.bTo = last; st.bFrom = years[0];
    fill($("[name=o-year]"), years.slice().reverse().map(function (y) { return [y, y]; }), last);
    fill($("[name=y-year]"), years.slice(1).reverse().map(function (y) { return [y, y]; }), last);
    fill($("[name=y-origin]"), ORIGINS, st.yOrigin);
    fill($("[name=y-fig]"), FIGS, st.yFig);
    fill($("[name=b-fig]"), FIGS, st.bFig);
    $("[name=o-year]").addEventListener("change", function (e) { st.oYear = e.target.value; byOrigin(); });
    $("[name=o-sale]").addEventListener("change", function (e) { st.oSale = +e.target.value; byOrigin(); });
    $("[name=y-year]").addEventListener("change", function (e) { st.yYear = e.target.value; yoy(); });
    $("[name=y-origin]").addEventListener("change", function (e) { st.yOrigin = e.target.value; yoy(); });
    $("[name=y-fig]").addEventListener("change", function (e) { st.yFig = e.target.value; yoy(); });
    ["rows", "from", "to", "cols", "fig", "show"].forEach(function (k) {
      $("[name=b-" + k + "]").addEventListener("change", function (e) { st["b" + k[0].toUpperCase() + k.slice(1)] = e.target.value; build(); });
    });
    all();
  });
})();
