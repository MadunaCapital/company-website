// Small, dependency-free interactions: the looping logo video, scroll reveals,
// rolling counters and the nav shadow.
(function () {
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Logo animation: loops continuously; with reduced motion it stays on the
  // finished logo (the poster).
  var video = document.getElementById("heroVideo");
  if (video) {
    if (reduce) {
      video.removeAttribute("loop");
    } else {
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
      // Dissolve the finished logo over the last moments of each loop, so it
      // fades back to blank paper instead of vanishing in one frame.
      var FADE = 0.7;
      var tick = function () {
        var d = video.duration;
        if (d) {
          var left = d - video.currentTime;
          video.style.opacity = left < FADE ? Math.max(0, left / FADE).toFixed(3) : "1";
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  // Nav border once the page scrolls.
  var nav = document.getElementById("nav");
  var onScroll = function () { nav.classList.toggle("scrolled", window.scrollY > 8); };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Rolling counters.
  function runCount(el) {
    var to = parseFloat(el.dataset.to);
    var dec = parseInt(el.dataset.dec || "0", 10);
    var sep = el.dataset.sep === "1";
    var fmt = function (v) {
      var s = v.toFixed(dec);
      return sep ? Number(s).toLocaleString("en-ZA").replace(/ /g, ",") : s;
    };
    if (reduce) { el.textContent = fmt(to); return; }
    var start = null, dur = 1600;
    var step = function (t) {
      if (!start) start = t;
      var k = Math.min(1, (t - start) / dur);
      var eased = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(to * eased);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Scroll reveals + counters, staggered within each group.
  var items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        var sibs = Array.prototype.filter.call(el.parentElement.children, function (c) { return c.classList.contains("reveal"); });
        el.style.transitionDelay = Math.min(sibs.indexOf(el), 5) * 80 + "ms";
        el.classList.add("in");
        el.querySelectorAll(".count").forEach(runCount);
        io.unobserve(el);
      });
    }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add("in"); });
    document.querySelectorAll(".count").forEach(runCount);
  }


  // Email links: phones open their mail app from a mailto link, but many laptops have no mail
  // app set up, so a click there does nothing. On devices with a mouse, offer Gmail, Outlook,
  // the default mail app, or copying the address instead.
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var menu = null;
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  if (fine) {
    document.querySelectorAll('a[href^="mailto:"]').forEach(function (a) {
      a.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var was = menu && menu._for === a;
        closeMenu();
        if (was) return;
        var raw = a.getAttribute("href").slice(7), q = raw.indexOf("?");
        var to = q < 0 ? raw : raw.slice(0, q);
        var subject = "";
        if (q >= 0) { var m = raw.slice(q + 1).match(/(?:^|&)subject=([^&]*)/); if (m) subject = decodeURIComponent(m[1]); }
        var enc = encodeURIComponent;
        var opts = [
          ["Open in Gmail", "https://mail.google.com/mail/?view=cm&fs=1&to=" + enc(to) + (subject ? "&su=" + enc(subject) : "")],
          ["Open in Outlook", "https://outlook.live.com/mail/0/deeplink/compose?to=" + enc(to) + (subject ? "&subject=" + enc(subject) : "")],
          ["Use my mail app", a.getAttribute("href")],
          ["Copy address", null]
        ];
        menu = document.createElement("div");
        menu.className = "mail-menu";
        menu.setAttribute("role", "menu");
        menu._for = a;
        var head = document.createElement("p");
        head.textContent = to;
        menu.appendChild(head);
        opts.forEach(function (o) {
          var b = document.createElement(o[1] ? "a" : "button");
          b.setAttribute("role", "menuitem");
          b.textContent = o[0];
          if (o[1]) {
            b.href = o[1];
            if (o[1].indexOf("http") === 0) { b.target = "_blank"; b.rel = "noopener"; }
            b.addEventListener("click", function () { setTimeout(closeMenu, 0); });
          } else {
            b.type = "button";
            b.addEventListener("click", function (e) {
              e.stopPropagation();
              var done = function () { b.textContent = "Copied"; setTimeout(closeMenu, 900); };
              if (navigator.clipboard) navigator.clipboard.writeText(to).then(done, function () { b.textContent = to; });
              else b.textContent = to;
            });
          }
          menu.appendChild(b);
        });
        document.body.appendChild(menu);
        var r = a.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
        var left = Math.min(window.innerWidth - mw - 12, Math.max(12, r.left));
        var top = r.bottom + 8 + mh > window.innerHeight ? r.top - mh - 8 : r.bottom + 8;
        menu.style.left = left + "px";
        menu.style.top = top + "px";
        var first = menu.querySelector("a,button");
        if (first) first.focus();
      });
    });
    document.addEventListener("click", function (e) { if (menu && !menu.contains(e.target)) closeMenu(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });
    window.addEventListener("scroll", closeMenu, { passive: true });
  }

  var y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();
