/* Doughnut charts shared by the Auctions page and the detailed report: window.CWPie.
   CWPie.donut(el, { title, slices: [{ label, value, color }], fmt(value) -> text, centre, sub, note })
   draws a doughnut with a legend of each slice's share and value. Slices of 0 are left out. */
(function () {
  var PALETTE = ["#2a6fdb", "#f28e2b", "#2ca25f", "#e15759", "#8e6bd1", "#17a2b8", "#f2c12e", "#e377c2", "#9c6b4e", "#8a8f87", "#4e79a7", "#b07aa1"];
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  function arc(cx, cy, r, ri, a0, a1) {
    var big = a1 - a0 > Math.PI ? 1 : 0, p = function (rr, a) { return (cx + rr * Math.sin(a)).toFixed(2) + " " + (cy - rr * Math.cos(a)).toFixed(2); };
    if (a1 - a0 >= Math.PI * 2 - 1e-6) a1 = a0 + Math.PI * 2 - 1e-4;
    return "M" + p(r, a0) + "A" + r + " " + r + " 0 " + big + " 1 " + p(r, a1) + "L" + p(ri, a1) + "A" + ri + " " + ri + " 0 " + big + " 0 " + p(ri, a0) + "Z";
  }
  function donut(el, o) {
    var slices = (o.slices || []).filter(function (s) { return s.value > 0; });
    var total = slices.reduce(function (a, s) { return a + s.value; }, 0);
    var fmt = o.fmt || function (v) { return String(Math.round(v)); };
    if (!total) { el.innerHTML = '<figure class="pie"><figcaption class="pie-h">' + esc(o.title || "") + '</figcaption><p class="chart-note">No figures for this choice.</p></figure>'; return; }
    var S = 200, c = S / 2, r = 92, ri = 56, a = 0, paths = "";
    slices.forEach(function (s, i) {
      s.color = s.color || PALETTE[i % PALETTE.length];
      var a1 = a + s.value / total * Math.PI * 2;
      paths += '<path d="' + arc(c, c, r, ri, a, a1) + '" fill="' + s.color + '" data-i="' + i + '"><title>' + esc(s.label) + ": " + esc(fmt(s.value)) + " (" + (s.value / total * 100).toFixed(1) + "%)</title></path>";
      a = a1;
    });
    var centre = o.centre != null ? '<text x="' + c + '" y="' + (c + (o.sub ? 2 : 7)) + '" text-anchor="middle" class="pie-c">' + esc(o.centre) + "</text>" +
      (o.sub ? '<text x="' + c + '" y="' + (c + 22) + '" text-anchor="middle" class="pie-s">' + esc(o.sub) + "</text>" : "") : "";
    el.innerHTML = '<figure class="pie' + (slices.length > 5 ? " pie-many" : "") + '"><figcaption class="pie-h">' + esc(o.title || "") + '</figcaption><div class="pie-body"><svg viewBox="0 0 ' + S + " " + S + '" role="img" aria-label="' + esc(o.title || "Pie chart") + '">' + paths + centre +
      '</svg><ul class="pie-legend">' + slices.map(function (s, i) {
        return '<li data-i="' + i + '"><i style="background:' + s.color + '"></i><span>' + esc(s.label) + "</span><b>" + (s.value / total * 100).toFixed(s.value / total < 0.1 || s.value / total > 0.9 ? 1 : 0) + '%</b><small>' + esc(fmt(s.value)) + "</small></li>";
      }).join("") + "</ul></div>" + (o.note ? '<p class="fine pie-note">' + esc(o.note) + "</p>" : "") + "</figure>";
    var fig = el.firstChild;
    var on = function (i) { fig.querySelectorAll("[data-i]").forEach(function (n) { n.classList.toggle("dim", i != null && n.getAttribute("data-i") !== String(i)); }); };
    fig.querySelectorAll("[data-i]").forEach(function (n) {
      n.addEventListener("pointerenter", function () { on(n.getAttribute("data-i")); });
      n.addEventListener("pointerleave", function () { on(null); });
    });
  }
  window.CWPie = { donut: donut, palette: PALETTE };
})();
