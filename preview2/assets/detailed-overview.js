/* Detailed auction report: the Overview section. A headline for the chosen period, a row of figure tiles,
   offered and sold sale by sale, average price by origin, a table of origins with status badges, absorption
   for the Kenyan factory groups, and a short pointer to the section worth reading next.
   Uses the figures and formatting from detailed.js (window.CWD.api) and redraws on "cwd:change". */
(function () {
  var sec = document.getElementById("overview"), box = sec && sec.querySelector(".ov");
  if (!box) return;
  var S = window.CWD = window.CWD || {};
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var COL = { KE: "#2a6fdb", UG: "#f28e2b", RW: "#2ca25f", TZ: "#e15759", BI: "#8e6bd1", OTHER: "#8a8f87", "KE-E": "#2a6fdb", "KE-W": "#f28e2b", "KE-ES": "#2ca25f", "KE-IN": "#d4a514" };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function go(id) { var a = document.querySelector('#report-nav [data-sec="' + id + '"]'); if (a) a.click(); }
  function where(P) {
    if (P.mode === "sale") return "sale " + P.last;
    if (P.mode === "month") return P.label;
    if (P.mode === "year") return P.y;
    if (P.mode === "last") return "the last " + P.n + " sales";
    return P.label.replace(/^Sales/, "sales").replace(/, \d{4}$/, "");
  }
  function words(v) { return v >= 1e6 ? (v / 1e6).toFixed(2) + " million kg" : Math.round(v / 1e3).toLocaleString("en") + " thousand kg"; }
  function centsMove(d) {
    var c = Math.round(Math.abs(d) * 100);
    return S.unit === "usd" && c >= 100 ? "$" + Math.abs(d).toFixed(2) : c + (c === 1 ? " cent" : " cents");
  }
  function spark(vals) {
    var v = vals.filter(function (x) { return x != null; });
    if (v.length < 2) return "";
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), W = 120, H = 30, n = vals.length, d = "", pen = false, lx = 0, ly = 0;
    vals.forEach(function (x, i) {
      if (x == null) { pen = false; return; }
      lx = (i * W / Math.max(1, n - 1)); ly = 3 + (hi - x) * (H - 6) / ((hi - lo) || 1);
      d += (pen ? "L" : "M") + lx.toFixed(1) + " " + ly.toFixed(1); pen = true;
    });
    return '<svg class="ov-spark" viewBox="-3 0 ' + (W + 6) + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + '"/><circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="2.6"/></svg>';
  }
  function badge(kind, text) { return '<span class="ov-badge ' + kind + '">' + esc(text) + "</span>"; }

  function render() {
    var A = S.api, P = S.period;
    if (!A || !P) return;
    var cmp = P.cmp && P.cmp.list, cmpLabel = P.cmp ? P.cmp.label : null;
    var a = A.aggP(P.list, "ALL"), b = A.aggP(cmp, "ALL");
    var tea = A.TEA_NAME[S.tea];
    var h = '<header class="ov-head"><p class="ov-eyebrow">' + esc(P.label) + " · " + esc(tea) + "</p><h3 class=\"ov-title\">Where " + esc(where(P)) + " stands</h3>";
    if (!a) { box.innerHTML = h + '<p class="ov-sub">No ' + esc(tea) + " figures for this period. Choose another period or tea above.</p></header>"; return; }
    var pr = A.fig(a, "price"), pb = A.fig(b, "price"), ab = A.fig(a, "abs");
    var sub = words(a.sold) + " sold out of " + words(a.off) + " offered, so " + Math.round(ab) + "% found a buyer. The average price was " + A.price(pr);
    if (pb != null && pr != null) { var d = pr - pb; sub += Math.round(d * 100) === 0 ? ", unchanged on " + cmpLabel : ", " + (d > 0 ? "up " : "down ") + centsMove(d) + " on " + cmpLabel; }
    h += '<p class="ov-sub">' + esc(sub) + ".</p></header>";

    /* tiles */
    var series = P.series.slice(-13), per = series.map(function (p) { return A.aggP([p], "ALL"); }), perKe = series.map(function (p) { return A.aggP([p], "KE"); });
    var ke = A.aggP(P.list, "KE"), keb = A.aggP(cmp, "KE");
    var vs = cmpLabel ? "on " + cmpLabel : "";
    var tiles = [
      ["Kilos offered", A.kg(a.off), A.change(a.off, b && b.off, "off"), per.map(function (x) { return A.fig(x, "off"); })],
      ["Kilos sold", A.kg(a.sold), A.change(a.sold, b && b.sold, "sold"), per.map(function (x) { return A.fig(x, "sold"); })],
      ["Absorption", A.pct(ab), A.change(ab, A.fig(b, "abs"), "abs"), per.map(function (x) { return A.fig(x, "abs"); })],
      ["Average price", A.price(pr), A.change(pr, pb, "price"), per.map(function (x) { return A.fig(x, "price"); })],
      ["Kenya average", A.price(A.fig(ke, "price")), A.change(A.fig(ke, "price"), A.fig(keb, "price"), "price"), perKe.map(function (x) { return A.fig(x, "price"); })]
    ];
    h += '<div class="ov-tiles">' + tiles.map(function (t) {
      return '<div class="ov-tile"><p class="ov-tl">' + esc(t[0]) + '</p><p class="ov-tv">' + t[1] + '</p><p class="ov-tc">' + (cmpLabel && t[2] !== "–" ? t[2] + ' <span class="ov-vs">' + esc(vs) + "</span>" : '<span class="ov-vs">' + (cmpLabel ? "No figure for " + esc(cmpLabel) : "&nbsp;") + "</span>") + "</p>" + spark(t[3]) + "</div>";
    }).join("") + "</div>";

    /* offered and sold, sale by sale */
    var bars = P.series.slice(P.mode === "sale" ? -26 : -52), inP = {}, sl = A.sales;
    P.list.forEach(function (p) { inP[p[0] + "|" + p[1]] = 1; });
    var bv = bars.map(function (p) { var x = A.aggP([p], "ALL"); var row = (sl[p[0]] || []).find(function (r) { return r.sale === p[1]; }); return { p: p, off: x ? x.off : 0, sold: x ? x.sold : 0, date: row ? row.date : "" }; });
    var max = Math.max.apply(null, bv.map(function (x) { return x.off; }).concat([1])), narrow = window.innerWidth < 560, W = narrow ? 360 : 640, H = narrow ? 210 : 270, L = narrow ? 34 : 44, B = 24, T = 8, bw = (W - L) / Math.max(bv.length, 1);
    var mag = Math.pow(10, Math.floor(Math.log10(max))), step = [1, 2, 2.5, 5, 10].map(function (m) { return m * mag / 4; }).find(function (s) { return max / s <= 5; }) || mag;
    var top = Math.ceil(max / step) * step, yy = function (v) { return T + (top - v) * (H - T - B) / top; }, svg = "";
    for (var v = 0; v <= top + step / 1e6; v += step) svg += '<line class="grid" x1="' + L + '" x2="' + W + '" y1="' + yy(v) + '" y2="' + yy(v) + '"/><text class="tick" x="' + (L - 6) + '" y="' + (yy(v) + 4) + '" text-anchor="end">' + (v / 1e6).toFixed(v && step < 1e6 ? 1 : 0) + "M</text>";
    bv.forEach(function (x, i) {
      var x0 = L + i * bw + bw * 0.18, w = bw * 0.64, on = inP[x.p[0] + "|" + x.p[1]] ? " on" : "";
      var tip = "Sale " + x.p[1] + (x.p[0] !== P.y ? " of " + x.p[0] : "") + (x.date ? ", " + (+x.date.slice(8)) + " " + MONTHS[+x.date.slice(5, 7) - 1] : "") + ": " + A.kg(x.off) + " kg offered, " + A.kg(x.sold) + " kg sold";
      svg += '<g class="ov-bar' + on + '"><title>' + esc(tip) + '</title><rect class="off" x="' + x0.toFixed(1) + '" y="' + yy(x.off).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (yy(0) - yy(x.off)).toFixed(1) + '" rx="2"/>' +
        '<rect class="sold" x="' + x0.toFixed(1) + '" y="' + yy(x.sold).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (yy(0) - yy(x.sold)).toFixed(1) + '" rx="2"/></g>';
      var ev = narrow ? 6 : 4; if (i === bv.length - 1 || (!narrow && bv.length <= 13) || (i % ev === 0 && bv.length - 1 - i >= ev / 2)) svg += '<text class="tick" x="' + (x0 + w / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + x.p[1] + "</text>";
    });
    var chart = '<section class="ov-card ov-wide"><header class="ov-card-h"><h4>Offered and sold, sale by sale</h4><span class="ov-legend"><i class="k-off"></i>Offered<i class="k-sold"></i>Sold</span></header>' +
      '<svg class="ov-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Kilos offered and sold at each sale">' + svg + "</svg>" +
      '<p class="ov-foot">Sale numbers along the bottom. Darker bars are the period chosen above.</p></section>';

    /* average price by origin */
    var ORIG = ["KE", "UG", "RW", "TZ", "BI", "OTHER"], list = "";
    ORIG.forEach(function (o) {
      var x = A.aggP(P.list, o), y = A.aggP(cmp, o); if (!x || !x.sold) return;
      list += '<li><i style="background:' + COL[o] + '"></i><span class="ov-ln"><b>' + esc(A.NAME[o].replace(", all", "")) + "</b><small>" + A.kg(x.sold) + ' kg sold</small></span><span class="ov-lv"><b>' + A.price(A.fig(x, "price")) + "</b>" + A.change(A.fig(x, "price"), A.fig(y, "price"), "price", "small") + "</span></li>";
    });
    var origins = '<section class="ov-card"><header class="ov-card-h"><h4>Average price by origin</h4><span class="ov-unit">' + (S.unit === "usd" ? "US$/kg" : "US¢/kg") + "</span></header>" +
      '<ul class="ov-list">' + list + '</ul><p class="ov-more"><a href="#by-origin" data-go="by-origin">Sale by origin →</a></p></section>';

    /* status table */
    var ROWS = ["KE-E", "KE-W", "KE-ES", "KE-IN", "UG", "RW", "TZ", "BI"], tr = "", moves = [];
    ROWS.forEach(function (o) {
      var x = A.aggP(P.list, o), y = A.aggP(cmp, o); if (!x || !x.sold) return;
      var p1 = A.fig(x, "price"), p0 = A.fig(y, "price"), a1 = A.fig(x, "abs"), bs = [];
      if (p0) { var r = (p1 - p0) / p0; if (r >= 0.03) bs.push(badge("up", "Firmer")); else if (r <= -0.03) bs.push(badge("down", "Easier")); moves.push({ o: o, d: p1 - p0, r: r, p: p1 }); }
      if (a1 != null && a1 < 80) bs.push(badge("warn", "Slow selling"));
      if (!bs.length) bs.push(badge("flat", "Steady"));
      tr += '<tr><th scope="row"><i style="background:' + COL[o] + '"></i>' + esc(A.SHORT[o]) + '</th><td class="num sm-hide">' + A.price(p1) + '</td><td class="num">' + (p0 != null ? A.change(p1, p0, "price") : "–") +
        '</td><td class="num sm-hide">' + A.pct(a1) + '</td><td class="ov-st">' + bs.join(" ") + "</td></tr>";
    });
    var table = '<section class="ov-card ov-wide"><header class="ov-card-h"><h4>Worth a second look</h4><span class="ov-unit">' + (cmpLabel ? "against " + esc(cmpLabel) : "") + "</span></header>" +
      '<div class="ov-tw"><table class="ov-table"><thead><tr><th>Origin</th><th class="num sm-hide">Average</th><th class="num">Change</th><th class="num sm-hide">Absorption</th><th>Status</th></tr></thead><tbody>' + tr + "</tbody></table></div>" +
      '<p class="ov-foot">Firmer or easier: the average price moved 3% or more. Slow selling: under 80% of the kilos offered sold.</p></section>';

    /* absorption by Kenyan group */
    var bars2 = "";
    ["KE-E", "KE-W", "KE-ES", "KE-IN"].forEach(function (o) {
      var x = A.aggP(P.list, o); if (!x || !x.off) return;
      var v = x.sold / x.off * 100;
      bars2 += '<li><p><b>' + esc(A.SHORT[o]) + "</b><span>" + Math.round(v) + '%</span></p><div class="ov-track"><div style="width:' + Math.min(100, v).toFixed(1) + "%;background:" + COL[o] + '"></div></div><small>' + A.kg(x.sold) + " of " + A.kg(x.off) + " kg sold</small></li>";
    });
    var groups = '<section class="ov-card"><header class="ov-card-h"><h4>Absorption by Kenyan group</h4></header><ul class="ov-prog">' + (bars2 || '<li><small>No Kenyan figures for this choice.</small></li>') +
      '</ul><p class="ov-more"><a href="#ke-groups" data-go="ke-groups">Kenyan groups →</a></p></section>';

    /* worth a look */
    var tip = "";
    if (moves.length) {
      moves.sort(function (m, n) { return Math.abs(n.d) - Math.abs(m.d); });
      var m = moves[0];
      if (Math.round(m.d * 100) !== 0) tip = A.NAME[m.o] + " teas averaged " + A.price(m.p) + ", " + (m.d > 0 ? "up " : "down ") + centsMove(m.d) + " on " + cmpLabel + ", the largest price move of the origins above.";
    }
    if (!tip) tip = moves.length ? "Prices held close to " + cmpLabel + " across the origins." : "There are no " + tea + " figures for " + (cmpLabel || "the period before") + " to compare with. The sections below show this period on its own.";
    var gradeOk = S.tea !== "O";
    var note = '<aside class="ov-call"><div class="ov-call-ic" aria-hidden="true">i</div><div><p class="ov-call-h">Worth a look</p><p>' + esc(tip) + '</p><p class="ov-call-btns">' +
      (gradeOk ? '<button type="button" class="chip ov-go-main" data-go="price-moves">See price moves by grade</button>' : '<button type="button" class="chip ov-go-main" data-go="year-on-year">This year against last</button>') +
      '<button type="button" class="chip" data-go="market-notes">Read the market notes</button></p></div></aside>';

    box.innerHTML = h + '<div class="ov-grid">' + chart + origins + table + groups + "</div>" + note;
    box.querySelectorAll("[data-go]").forEach(function (el) { el.addEventListener("click", function (e) { e.preventDefault(); go(el.dataset.go); }); });
  }
  document.addEventListener("cwd:change", function () { setTimeout(render, 0); });
})();
