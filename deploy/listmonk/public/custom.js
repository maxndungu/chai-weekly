/* Chai Weekly wording for listmonk's public pages. Paste into listmonk: Settings > Appearance > Public > Custom JavaScript. */
(function () {
  var SITE = "https://chaiweekly.co.ke/";
  function run() {
    var page = document.querySelector(".wrap section") || document.querySelector(".wrap");
    if (!page) return;
    var h = page.querySelector("h2");
    var optin = document.querySelector(".optin-form");
    if (optin && h) {                      // the "press to confirm" page
      h.textContent = "One last step";
      var p = h.nextElementSibling;
      if (p && p.tagName === "P") p.textContent = "Press the button to confirm your free subscription to:";
      var b = optin.querySelector("button");
      if (b) b.textContent = "Yes, subscribe me";
    } else if (location.pathname.indexOf("/subscription/optin") === 0 && document.querySelector(".wrap h2") && !optin
               && !document.querySelector(".wrap form")) {   // confirmed: go to the thank-you page on the site
      // "Confirmed" = just confirmed; "No subscriptions" = the link was clicked again after confirming.
      if (/^(confirmed|no subscriptions)$/i.test(h.textContent.trim())) { location.replace(SITE + "subscribe/welcome/"); return; }
    }
    var back = document.createElement("p");
    back.className = "cw-back";
    back.innerHTML = '<a href="' + SITE + '">Go to chaiweekly.co.ke →</a>';
    (document.querySelector(".wrap")).appendChild(back);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
