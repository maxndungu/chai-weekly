/* Tea map page, dashboard cards: three figure cards (world, Eastern Africa, Kenya), the regions list beside the map
   and the Eastern Africa table. Figures and the year, measure and choice come from tea-map.js (window.TeaMapAPI);
   everything redraws when the year, the measure or the choice changes. Nothing is estimated: a missing figure stays blank. */
(function () {
  var cards = document.getElementById("tm-cards"), regList = document.getElementById("tm-regions"), eaBox = document.getElementById("tm-ea");
  if (!cards) return;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var VERB = { production: "grown", exports: "exported", imports: "imported", consumption: "drunk" };
  var EA = "eastern-africa";

  function pct(a, b) { return a && b ? Math.round(100 * (a - b) / b) : null; }
  function changeHtml(p) {
    if (p == null) return "<span class='flat'>no figure a year earlier</span>";
    return "<span class='" + (p > 0 ? "up" : p < 0 ? "down" : "flat") + "'>" + (p > 0 ? "▲ " : p < 0 ? "▼ " : "") + (p === 0 ? "no change" : Math.abs(p) + "%") + "</span>";
  }
  function badge(p) {
    if (p == null) return "<span class='ov-badge flat'>No figure</span>";
    return p >= 2 ? "<span class='ov-badge up'>Rising</span>" : p <= -2 ? "<span class='ov-badge down'>Falling</span>" : "<span class='ov-badge flat'>Steady</span>";
  }
  function sumRegion(d, rid, y) {
    var t = 0, n = 0;
    (d.regionById[rid] ? d.regionById[rid].countries : []).forEach(function (c) { var v = (d.by[c.iso3] || {})[y]; if (v) { t += v; n++; } });
    return n ? t : null;
  }

  function render() {
    var A = window.TeaMapAPI; if (!A) return;
    var d = A.data(), st = A.state, y = st.year, py = y - 1, verb = VERB[st.measure] || "grown";
    var w = d.world[y], wp = d.world[py];
    var ea = sumRegion(d, EA, y), eap = sumRegion(d, EA, py);
    var ke = (d.by.KEN || {})[y], kep = (d.by.KEN || {})[py];
    var card = function (label, value, sub, p, btn, go) {
      return "<div class='tm-card'><p class='ov-tl'>" + label + "</p><p class='tm-cv'>" + value + "</p><p class='ov-tc'>" + changeHtml(p) + " <span class='ov-vs'>on " + py + "</span></p>" +
        "<p class='tm-cs'>" + sub + "</p><button type='button' class='tm-cbtn' data-go='" + go + "'>" + btn + " →</button></div>";
    };
    cards.innerHTML =
      card("World, tea " + verb + " in " + y, w ? A.tonnes(w) : "–", w ? "Every country with a figure" : "No world figure for " + y, pct(w, wp), "Open the world", "world") +
      card("Eastern Africa", ea ? A.tonnes(ea) : "–", ea && w ? A.share(ea, w) + " of the world's tea " + verb : "No figure for " + y, pct(ea, eap), "Zoom to Eastern Africa", "region:" + EA) +
      card("Kenya", ke ? A.tonnes(ke) : "–", ke && w ? A.share(ke, w) + " of the world's tea " + verb : "No figure for " + y, pct(ke, kep), "Open Kenya", "country:KEN");

    var u = document.getElementById("tm-regions-u"); if (u) u.textContent = "Tea " + verb + ", " + y;
    regList.innerHTML = d.regions.map(function (rg) {
      var v = sumRegion(d, rg.id, y), pv = sumRegion(d, rg.id, py); if (!v) return "";
      return "<li" + (st.region === rg.id ? " class='on'" : "") + "><button type='button' data-go='region:" + rg.id + "'><span class='ov-ln'><b>" + esc(rg.name) + "</b><small>" + (w ? A.share(v, w) + " of the world" : "") +
        "</small></span><span class='ov-lv'><b>" + A.tonnes(v) + "</b><small>" + changeHtml(pct(v, pv)) + "</small></span>" + badge(pct(v, pv)) + "</button></li>";
    }).join("");

    var h4 = document.getElementById("tm-ea-h"); if (h4) h4.textContent = "Eastern Africa, country by country, " + y;
    var rows = (d.regionById[EA] ? d.regionById[EA].countries : []).filter(function (c) { return !c.to || c.to >= y; })
      .map(function (c) { return { iso: c.iso3, n: d.names[c.iso3] || c.iso3, v: (d.by[c.iso3] || {})[y], p: (d.by[c.iso3] || {})[py] }; })
      .filter(function (r) { return r.v || r.p; })
      .sort(function (a, b) { return a.n.localeCompare(b.n); });
    eaBox.innerHTML = "<table class='ov-table tm-table'><thead><tr><th>Country</th><th class='num'>Tea " + verb + "</th><th class='num'>Change on " + py + "</th><th class='num sm-hide'>Share of world</th><th>Status</th></tr></thead><tbody>" +
      rows.map(function (r) {
        var p = pct(r.v, r.p);
        return "<tr data-go='country:" + r.iso + "' tabindex='0'" + (st.country === r.iso ? " class='on'" : "") + "><th scope='row'>" + esc(r.n) + "</th><td class='num'>" + (r.v ? A.tonnes(r.v) : "–") +
          "</td><td class='num'>" + (r.v ? changeHtml(p) : "–") + "</td><td class='num sm-hide'>" + (r.v && w ? A.share(r.v, w) : "–") + "</td><td>" + (r.v ? badge(p) : "<span class='ov-badge flat'>No figure</span>") + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  function go(code) {
    var A = window.TeaMapAPI; if (!A || !code) return;
    var k = code.split(":");
    if (k[0] === "world") A.pickWorld(); else if (k[0] === "region") A.pickRegion(k[1]); else if (k[0] === "country") A.pickCountry(k[1]);
    var t = document.getElementById(k[0] === "country" ? "tm-panel" : "tm-map-card");
    if (t && t.getBoundingClientRect().top < 0 || (t && t.getBoundingClientRect().top > window.innerHeight * 0.6)) t.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  document.addEventListener("click", function (e) { var b = e.target.closest("#tmap [data-go]"); if (b && b.closest("#tm-cards, #tm-regions, #tm-ea")) { e.preventDefault(); go(b.dataset.go); } });
  document.addEventListener("keydown", function (e) { if (e.key === "Enter") { var r = e.target.closest && e.target.closest("#tm-ea tr[data-go]"); if (r) go(r.dataset.go); } });
  var hooked = false;
  document.addEventListener("tm:ready", function () { if (!hooked && window.TeaMapAPI) { hooked = true; window.TeaMapAPI.on(function () { render(); }); } render(); });
})();
