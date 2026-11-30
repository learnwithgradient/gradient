// Serves a lesson's reading inside the card. The page is fetched from its own
// site and passed through as it is, with two additions: a <base> so its
// links, images, styles and scripts still load from that site, and a small
// script that tells the card how much of the part to read has been scrolled
// through (a page from another site can't be read from outside). Only the
// readings listed in lessonContent.js can be served, and the response is
// sandboxed, so the page's scripts never run as this site, even opened on
// its own.

import { findReading } from "../../../src/engine/lessonContent";

const SANDBOX = "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox";

// Runs inside the reading. Opens it at the part to read, with the space the
// page itself leaves above that heading (not with the heading's first pixel
// at the top), reports as 0 to 1 how far the bottom of the window has come
// through the part (from one anchor to the next, or the page's start and
// end), keeps in-page links (#…) in the page, and passes double-clicks on to
// the card (which can't see them inside the page) so they still toggle
// fullscreen. It also tells the card where it's scrolled to, and goes back
// there when the card asks, so a reading opens where it was left.
function reporterScript(from, to) {
  return `<script>
(function () {
  var from = ${JSON.stringify(from ?? null)};
  var to = ${JSON.stringify(to ?? null)};
  var last = -1;
  var lastY = -1;
  var hasMoved = false;
  // Where the card asked to go back to, held until the reader scrolls
  // themselves, since images and typeset math can still move things.
  var restoreY = null;
  // The space above the start: the gap the page leaves above that heading
  // (its top margin, or the margin of what comes before it), at least 24px.
  // An anchor's id, or else a CSS selector (like "h1" for a post's title).
  function find(where) {
    if (!where) return null;
    var element = document.getElementById(where);
    if (element) return element;
    try {
      return document.querySelector(where);
    } catch (error) {
      return null;
    }
  }
  // The gap the page leaves above an element: its top margin, or the bottom
  // margin of what comes before it.
  function gapAbove(element) {
    var before = element.previousElementSibling;
    return Math.max(
      parseFloat(window.getComputedStyle(element).marginTop) || 0,
      before ? parseFloat(window.getComputedStyle(before).marginBottom) || 0 : 0
    );
  }
  function openAtStart() {
    if (hasMoved) return;
    var element = find(from);
    if (!element) return;
    var gap = Math.max(gapAbove(element), 24);
    window.scrollTo(0, Math.max(0, element.getBoundingClientRect().top + window.scrollY - gap));
  }
  ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (name) {
    window.addEventListener(name, function () { hasMoved = true; restoreY = null; }, { passive: true, capture: true });
  });
  function topOf(where) {
    var element = find(where);
    return element ? element.getBoundingClientRect().top + window.scrollY : null;
  }
  function report() {
    var y = Math.round(window.scrollY);
    if (y !== lastY) {
      lastY = y;
      window.parent.postMessage({ type: "gradient:reading-scroll", scrollY: y }, "*");
    }
    var page = document.documentElement.scrollHeight;
    var start = topOf(from);
    var end = topOf(to);
    if (start === null) start = 0;
    // The part ends where its last line does: above the gap before the next
    // part's heading.
    if (end === null) end = page;
    else end -= gapAbove(find(to));
    end = Math.min(end, page);
    var seen = window.scrollY + window.innerHeight;
    var progress = end > start ? (seen - start) / (end - start) : 1;
    progress = Math.max(0, Math.min(1, progress));
    if (Math.abs(progress - last) < 0.001) return;
    last = progress;
    window.parent.postMessage({ type: "gradient:reading-progress", progress: progress }, "*");
  }
  var queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(function () { queued = false; report(); });
  }
  window.addEventListener("scroll", queue, { passive: true });
  // The card asks it to go back to where it was left.
  window.addEventListener("message", function (event) {
    if (event.source !== window.parent || !event.data || event.data.type !== "gradient:reading-restore") return;
    var y = Number(event.data.scrollY);
    if (!(y > 0)) return;
    hasMoved = true;
    restoreY = y;
    window.scrollTo(0, y);
  });
  window.addEventListener("resize", queue);
  window.addEventListener("load", function () { openAtStart(); queue(); });
  // Images and typeset math can move things after load.
  var checks = 0;
  var timer = window.setInterval(function () {
    if (restoreY !== null && Math.abs(window.scrollY - restoreY) > 1) window.scrollTo(0, restoreY);
    queue();
    if (++checks > 20) window.clearInterval(timer);
  }, 500);
  document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest('a[href^="#"]');
    if (!link) return;
    var target = document.getElementById(decodeURIComponent(link.getAttribute("href").slice(1)));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: "smooth" });
  });
  document.addEventListener("dblclick", function (event) {
    if (event.target.closest && event.target.closest("a, button, input, textarea, select, label, video, audio")) return;
    var selection = window.getSelection && window.getSelection();
    if (selection) selection.removeAllRanges();
    window.parent.postMessage({ type: "gradient:reading-dblclick" }, "*");
  });
  openAtStart();
  queue();
})();
</script>`;
}

export async function GET(request) {
  const id = new URL(request.url).searchParams.get("id");
  const reading = id ? findReading(id) : null;
  // Readings written for the site are shown directly, not through here.
  if (!reading?.page) {
    return new Response("No such reading.", { status: 404 });
  }

  let html;
  try {
    const response = await fetch(reading.page, {
      headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (compatible; Gradient reader)" },
      next: { revalidate: 86400 },
    });
    if (!response.ok) throw new Error(String(response.status));
    html = await response.text();
  } catch {
    return new Response("The reading couldn't be loaded.", { status: 502 });
  }

  // The page is sandboxed, so it has no storage of its own, and just reading
  // localStorage throws. That stops the page's own scripts partway (a Quarto
  // book, say, never gets to hide its contents where a margin caption would
  // overlap them), so before any of them run it gets a stand-in that lasts as
  // long as the page.
  const storage = `<script>(function () {
  function memory() {
    var data = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; },
      clear: function () { data = {}; },
      key: function (i) { return Object.keys(data)[i] || null; },
      get length() { return Object.keys(data).length; }
    };
  }
  ["localStorage", "sessionStorage"].forEach(function (name) {
    try { window[name].getItem("gradient"); }
    catch (error) {
      try { Object.defineProperty(window, name, { value: memory(), configurable: true }); } catch (ignored) {}
    }
  });
})();</script>`;
  const base = `<base href="${reading.page}">${storage}`;
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (head) => `${head}${base}`) : `${base}${html}`;
  // A sandboxed page can't load fonts from its own site unless that site
  // allows any origin, and most don't, so their icon fonts show as empty
  // boxes. Bootstrap's icons (used by Quarto books, like MIT's) come from a
  // copy that does; this only takes effect on pages that use that font.
  const iconFont = `<style>@font-face{font-display:block;font-family:"bootstrap-icons";src:url("https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/fonts/bootstrap-icons.woff2") format("woff2"),url("https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/fonts/bootstrap-icons.woff") format("woff")}</style>`;
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${iconFont}</head>`) : html;
  const script = reporterScript(reading.from, reading.to);
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${script}</body>`) : `${html}${script}`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `${SANDBOX}; frame-ancestors 'self'`,
      "Cache-Control": "s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
