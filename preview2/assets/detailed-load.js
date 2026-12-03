/* Detailed auction report: shared data loader with a progress bar.
   CWLoad.json(url, {bg}) fetches a JSON file once (later calls share the same request) and counts its bytes.
   The first files (not marked bg) fill the big "Loading auction figures" panel; once they are in, the report shows.
   Files fetched later (other years, buyers, price bands) show a thin bar under the top bar instead.
   CWLoad.idle() resolves when the first files are in, so heavy extras wait until the report is on screen. */
(function () {
  var box = document.getElementById("report-loading"), main = document.querySelector(".report-main");
  var strip = document.getElementById("report-loading-more");
  var cache = {}, jobs = [], first = true, idleFns = [], timer = null;
  function est(j) { return Math.max(j.total || 0, j.got * 1.1, 1); }
  function paint() {
    var list = jobs.filter(function (j) { return first ? !j.bg : true; }), got = 0, tot = 0;
    list.forEach(function (j) { got += j.done ? est(j) : Math.min(j.got, est(j) * 0.97); tot += est(j); });
    var p = tot ? Math.max(2, Math.min(100, Math.round(got / tot * 100))) : 2;
    var el = first ? box : strip;
    if (!el) return;
    el.querySelector(".rl-fill").style.width = p + "%";
    var n = el.querySelector(".rl-pct"); if (n) n.textContent = p + "%";
    el.setAttribute("aria-valuenow", p);
  }
  function check() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      var open = jobs.filter(function (j) { return !j.done && (first ? !j.bg : true); });
      if (open.length) return;
      if (first) {
        first = false;
        jobs = jobs.filter(function (j) { return !j.done; });
        if (box) { box.classList.add("rl-out"); setTimeout(function () { box.hidden = true; }, 400); }
        if (main) main.classList.remove("is-loading");
        idleFns.splice(0).forEach(function (f) { f(); });
        if (jobs.some(function (j) { return !j.done; }) && strip) { strip.hidden = false; paint(); return; }
      }
      if (strip) strip.hidden = true;
      jobs = jobs.filter(function (j) { return !j.done; });
    }, 120);
  }
  function json(url, o) {
    o = o || {};
    if (cache[url]) return cache[url];
    var j = { got: 0, total: 0, done: false, bg: !!o.bg };
    jobs.push(j);
    if (!first && strip) { strip.hidden = false; }
    paint();
    return (cache[url] = fetch(url).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      var len = +r.headers.get("Content-Length") || 0, enc = r.headers.get("Content-Encoding");
      /* compressed files arrive several times larger than their Content-Length once unpacked */
      j.total = len ? (enc && enc !== "identity" ? len * 6 : len) : 400000;
      if (!r.body || !window.TextDecoder) return r.text();
      var rd = r.body.getReader(), dec = new TextDecoder(), parts = [];
      return (function pump() {
        return rd.read().then(function (c) {
          if (c.done) { parts.push(dec.decode()); return parts.join(""); }
          j.got += c.value.length; parts.push(dec.decode(c.value, { stream: true })); paint();
          return pump();
        });
      })();
    }).then(function (t) { return JSON.parse(t); }).then(function (d) {
      j.done = true; paint(); check(); return d;
    }, function (e) {
      j.done = true; delete cache[url]; paint(); check(); throw e;
    }));
  }
  function idle() { return first ? new Promise(function (res) { idleFns.push(res); }) : Promise.resolve(); }
  window.CWLoad = { json: json, idle: idle };
  if (main) main.classList.add("is-loading");
})();
