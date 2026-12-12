"use strict";
/* Daylight — a local-first clipboard time machine.
   Everything lives in localStorage on this device. Nothing is uploaded. */
(function () {
  var ITEMS_KEY = "daylight.items.v1";
  var SETTINGS_KEY = "daylight.settings.v1";
  var OTP_TTL_MS = 10 * 60 * 1000; // one-time codes live for 10 minutes

  /* ---------------- icons ---------------- */
  var I = {
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/></svg>',
    address: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    sensitive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>'
  };
  var KIND_LABEL = { link: "Link", code: "Code or key", address: "Address", sensitive: "Sensitive", text: "Text" };

  /* ---------------- storage ---------------- */
  function loadJSON(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode: memory-only */ }
  }

  var settings = Object.assign({ blur: true, expire: true, retentionDays: 30 }, loadJSON(SETTINGS_KEY, {}));
  if (typeof settings.darkMode !== "boolean") settings.darkMode = document.documentElement.classList.contains("dark");
  var items = loadJSON(ITEMS_KEY, null);

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now() + "-" + Math.floor(Math.random() * 1e9);
  }

  /* ---------------- classification ---------------- */
  var RE = {
    url: /^(https?:\/\/|www\.)\S+/i,
    otp: /^\d[\d\s-]{2,9}\d$/,
    apiKey: /\b(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|AKIA[A-Z0-9]{16}|xox[baprs]-[A-Za-z0-9-]{8,}|AIza[A-Za-z0-9_-]{10,})\b/,
    card: /\b(?:\d[ -]?){13,19}\b/,
    address: /\b\d{1,6}\s+[A-Za-z0-9 .'-]{2,40}?\b(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Highway|Hwy|Parkway|Pkwy|Place|Plaza|Sq|Square)\b\.?/i,
    passwordCtx: /(password|passcode|passphrase|secret|token|api[\s_-]?key|wi-?fi|pin)\b[^:\n]{0,24}[:=]/i,
    zip: /\b\d{5}(?:-\d{4})?\b/
  };

  function classify(raw) {
    var text = String(raw).trim();
    var firstLine = text.split("\n")[0].trim();
    var digits = text.replace(/\D/g, "");
    var isOTP = RE.otp.test(text) && digits.length >= 4 && digits.length <= 8;
    var isApiKey = RE.apiKey.test(text);
    var isCard = RE.card.test(text) && digits.length >= 13 && digits.length <= 19 && !RE.address.test(text);
    var isPasswordCtx = RE.passwordCtx.test(text);
    var isAddress = RE.address.test(text) || (RE.zip.test(text) && /\b\d{1,6}\s+\w+/.test(text));
    var isURL = RE.url.test(firstLine);
    var sensitive = isOTP || isApiKey || isCard || isPasswordCtx;
    var kind = "text";
    if (isURL) kind = "link";
    else if (isOTP || isApiKey || isCard) kind = "code";
    else if (isAddress) kind = "address";
    else if (isPasswordCtx) kind = "sensitive";
    var host = null;
    if (isURL) {
      try { host = new URL(/^https?:\/\//i.test(firstLine) ? firstLine : "https://" + firstLine).hostname.replace(/^www\./, ""); }
      catch (e) { host = firstLine; }
    }
    return { kind: kind, sensitive: sensitive, isOTP: isOTP, host: host };
  }

  function makeItem(text, source, capturedAt) {
    var c = classify(text);
    var at = capturedAt || Date.now();
    return {
      id: uid(),
      text: String(text).trim(),
      kind: c.kind,
      sensitive: c.sensitive,
      isOTP: c.isOTP,
      host: c.host,
      source: source || "Clipboard",
      capturedAt: at,
      expiresAt: c.isOTP ? at + OTP_TTL_MS : null,
      pinned: false
    };
  }

  function seedItems() {
    var now = Date.now(), min = 60000, hr = 60 * min, day = 24 * hr;
    var raw = [
      ["482916", "Messages", now - 8 * min, false],
      ["Wi-Fi — Lamppost_5G\nPassword: sunny-terrace-42", "Notes", now - 26 * min, false],
      ["https://www.nasa.gov/universe/exoplanets/discovering-new-worlds/", "Safari", now - 2.4 * hr, true],
      ["2418 Mission Street, Apt 4B\nSan Francisco, CA 94110", "Mail", now - 5 * hr, false],
      ["UA 1842 · SFO → JFK\nDeparts 7:45 AM · Seat 14A · Gate C3", "Mail", now - 9 * hr, false],
      ["sk-live-9f2Kx7QpL4mZ8vB1nR5tYw", "Terminal", now - 1 * day, false],
      ["Oats\nEggs\nCoffee beans\nDish soap\nLaundry sheets\nBasil", "Notes", now - 1.6 * day, false],
      ["\"The best way to predict the future is to invent it.\" — Alan Kay", "Books", now - 3 * day, false]
    ];
    return raw.map(function (r) {
      var it = makeItem(r[0], r[1], r[2]);
      it.pinned = !!r[3];
      return it;
    });
  }

  if (!Array.isArray(items)) { items = seedItems(); saveJSON(ITEMS_KEY, items); }

  /* ---------------- state ---------------- */
  var filter = "all";
  var query = "";
  var selectedId = items.length ? items.slice().sort(function (a, b) { return b.capturedAt - a.capturedAt; })[0].id : null;
  var revealedId = null;      // sensitive item temporarily unblurred
  var pasteBackIndex = -1;    // index into newest-first stack for "⌘V again"
  var toastTimer = null;
  var clearArmed = false, clearTimer = null;

  /* ---------------- dom refs ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var listEl = $("itemList"), emptyEl = $("emptyState"), emptyTitle = $("emptyTitle"), emptyText = $("emptyText");
  var detailEl = $("detailPane"), searchEl = $("searchInput"), listTitle = $("listTitle"), listSub = $("listSub");

  /* ---------------- helpers ---------------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function relTime(ts) {
    var s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (s < 45) return "just now";
    var m = Math.floor(s / 60); if (m < 60) return m + "m ago";
    var h = Math.floor(m / 60); if (h < 24) return h + "h ago";
    var d = Math.floor(h / 24); if (d < 7) return d + "d ago";
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  function absTime(ts) {
    return new Date(ts).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function isExpired(it) { return settings.expire && it.expiresAt && Date.now() > it.expiresAt; }
  function countdownText(it) {
    if (!it.expiresAt) return "";
    var ms = it.expiresAt - Date.now();
    if (ms <= 0) return "Expired";
    var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    return m > 0 ? "expires in " + m + "m " + String(s % 60).padStart(2, "0") + "s" : "expires in " + s + "s";
  }
  function previewText(it) {
    if (it.kind === "link") return it.host || it.text;
    var line = it.text.split("\n")[0];
    return line.length > 90 ? line.slice(0, 90) + "…" : line;
  }
  function highlight(plain, q) {
    var safe = esc(plain);
    if (!q) return safe;
    var words = q.split(/\s+/).filter(Boolean);
    words.forEach(function (w) {
      var idx = safe.toLowerCase().indexOf(esc(w).toLowerCase());
      if (idx > -1) safe = safe.slice(0, idx) + "<mark>" + safe.slice(idx, idx + esc(w).length) + "</mark>" + safe.slice(idx + esc(w).length);
    });
    return safe;
  }
  function groupLabel(ts) {
    var dayMs = 86400000, now = Date.now();
    var startToday = new Date(); startToday.setHours(0, 0, 0, 0);
    if (ts >= startToday.getTime()) return "Today";
    if (ts >= startToday.getTime() - dayMs) return "Yesterday";
    if (ts >= startToday.getTime() - 7 * dayMs) return "Earlier this week";
    return "Earlier";
  }
  function expiryBar(it) {
    if (!it.expiresAt || !settings.expire || isExpired(it)) return "";
    var total = OTP_TTL_MS, left = Math.max(0, it.expiresAt - Date.now());
    var pct = Math.min(100, Math.round(left / total * 100));
    return '<div class="exp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Time until this code expires"><i style="width:' + pct + '%"></i></div>';
  }
  function isBlurred(it) { return settings.blur && it.sensitive && revealedId !== it.id && !isExpired(it); }
  function prune() {
    var days = Number(settings.retentionDays);
    if (!days || days >= 36500) return;
    var cutoff = Date.now() - days * 86400000;
    var before = items.length;
    items = items.filter(function (it) { return it.pinned || it.capturedAt >= cutoff; });
    if (items.length !== before) save();
  }
  function save() { saveJSON(ITEMS_KEY, items); saveJSON(SETTINGS_KEY, settings); }
  function sortedItems() { return items.slice().sort(function (a, b) { return b.capturedAt - a.capturedAt; }); }
  function passes(it) {
    if (filter === "pinned" && !it.pinned) return false;
    if (filter === "sensitive" && !it.sensitive) return false;
    if (["link", "code", "address", "text"].indexOf(filter) > -1 && it.kind !== filter) return false;
    if (query) {
      var hay = (it.text + " " + (it.host || "") + " " + it.source + " " + KIND_LABEL[it.kind]).toLowerCase();
      var words = query.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) === -1) return false;
    }
    return true;
  }
  function visibleItems() { return sortedItems().filter(passes); }
  function findItem(id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i]; return null; }

  function toast(msg, ms) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, ms || 2600);
  }
  function copyToClipboard(text, doneMsg) {
    function ok() { toast(doneMsg || "Copied to your clipboard"); }
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta); ok();
      } catch (e) { toast("Couldn't reach the clipboard in this browser"); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else fallback();
  }

  /* ---------------- rendering ---------------- */
  function renderCounts() {
    var all = items.length;
    var counts = { all: all, pinned: 0, link: 0, code: 0, address: 0, sensitive: 0, text: 0 };
    items.forEach(function (it) {
      if (it.pinned) counts.pinned++;
      if (it.sensitive) counts.sensitive++;
      if (counts.hasOwnProperty(it.kind)) counts[it.kind]++;
    });
    Object.keys(counts).forEach(function (k) {
      var el = document.querySelector('[data-count="' + k + '"]');
      if (el) el.textContent = counts[k];
    });
    var stat = $("statCount");
    if (stat) stat.textContent = all;
    var sb = $("sbCount");
    if (sb) sb.textContent = all + (all === 1 ? " memory" : " memories");
  }

  function titleForFilter() {
    var map = {
      all: ["Everything you copied", "Searchable forever. Stored nowhere else."],
      pinned: ["Pinned memories", "The copies worth keeping."],
      link: ["Links you copied", "Every page you meant to revisit."],
      code: ["Codes & keys", "One-time codes expire on their own."],
      address: ["Addresses", "Places you copied, ready to paste anywhere."],
      sensitive: ["Sensitive copies", "Blurred by default. Yours alone."],
      text: ["Text & lists", "Paragraphs, receipts, flight details, quotes."]
    };
    var t = map[filter] || map.all;
    listTitle.textContent = query ? "Results for \"" + query + "\"" : t[0];
    listSub.textContent = query ? "Searching your local memory…" : t[1];
  }

  function renderList(freshId) {
    var vis = visibleItems();
    var scrollTop = listEl.scrollTop;
    titleForFilter();

    if (!vis.some(function (it) { return it.id === selectedId; })) {
      selectedId = vis.length ? vis[0].id : null;
    }

    if (!vis.length) {
      listEl.innerHTML = "";
      emptyEl.hidden = false;
      if (items.length === 0) {
        emptyTitle.textContent = "Nothing in daylight yet";
        emptyText.textContent = "Copy something anywhere on your Mac and it will be remembered here — privately.";
      } else if (query) {
        emptyTitle.textContent = "No memory matches \"" + query + "\"";
        emptyText.textContent = "Try a different word — Daylight searches the text, the site, and even the app you copied from.";
      } else {
        emptyTitle.textContent = "Nothing here yet";
        emptyText.textContent = "Copies of this type will appear here automatically.";
      }
    } else {
      emptyEl.hidden = true;
      var htmlOut = "", lastGroup = null;
      vis.forEach(function (it, i) {
        var grp = groupLabel(it.capturedAt);
        if (grp !== lastGroup) { htmlOut += '<div class="group-head">' + grp + "</div>"; lastGroup = grp; }
        var gone = isExpired(it);
        var tags = ['<span class="tag">' + KIND_LABEL[it.kind] + "</span>"];
        if (it.pinned) tags.push('<span class="tag pin">Pinned</span>');
        if (it.sensitive && !gone && it.kind !== "sensitive") tags.push('<span class="tag warn">Sensitive</span>');
        if (gone) tags.push('<span class="tag exp">Expired</span>');
        else if (it.expiresAt && settings.expire) tags.push('<span class="tag warn" data-countdown="' + it.expiresAt + '">' + countdownText(it) + "</span>");
        var blurCls = (isBlurred(it) || gone) ? " blurred" : (it.text.indexOf("\n") > -1 || it.text.length > 60 ? " plain" : "");
        var label = isBlurred(it) || gone ? esc(previewText(it)) : highlight(previewText(it), query);
        var iconKey = (it.kind === "sensitive" || (it.sensitive && it.kind === "text")) ? "sensitive" : it.kind;
        htmlOut += '' +
          '<div class="clip-card' + (it.id === selectedId ? " selected" : "") + (it.id === freshId ? " fresh" : "") + (gone ? " gone" : "") + '" role="option" aria-selected="' + (it.id === selectedId) + '" tabindex="0" data-id="' + it.id + '" style="animation-delay:' + Math.min(i * 40, 400) + 'ms">' +
            '<span class="clip-ico ' + iconKey + '">' + I[iconKey] + "</span>" +
            '<div class="clip-body">' +
              '<div class="clip-preview' + blurCls + '">' + label + "</div>" +
              expiryBar(it) +
              '<div class="clip-meta">' + tags.join("") + '<span class="clip-time">' + relTime(it.capturedAt) + '</span><span class="src-chip"><span class="src-dot ' + esc(it.source) + '">' + esc(it.source.charAt(0)) + "</span>" + esc(it.source) + "</span></div>" +
            "</div>" +
            '<div class="clip-actions">' +
              '<button type="button" class="icon-btn act-copy" data-act="copy" data-id="' + it.id + '" title="Copy again" aria-label="Copy again">' + I.copy + "</button>" +
              '<button type="button" class="icon-btn' + (it.pinned ? " is-pinned" : "") + ' act-pin" data-act="pin" data-id="' + it.id + '" title="' + (it.pinned ? "Unpin" : "Pin") + '" aria-label="' + (it.pinned ? "Unpin" : "Pin") + '">' + I.pin + "</button>" +
            "</div>" +
          "</div>";
      });
      listEl.innerHTML = htmlOut;
    }
    listEl.scrollTop = scrollTop;
    renderDetail();
  }

  function renderDetail() {
    var it = selectedId ? findItem(selectedId) : null;
    if (!it) {
      detailEl.innerHTML =
        '<h2>Memory details</h2><p class="detail-none"><strong>Select a memory</strong> to see exactly what you copied, when, and from which app.</p>' +
        '<div class="detail-actions"><button type="button" class="d-btn primary" id="detailCapture">Capture my clipboard now</button></div>';
      var b = $("detailCapture");
      if (b) b.addEventListener("click", captureRealClipboard);
      return;
    }
    var gone = isExpired(it);
    var rows = [
      ["Type", KIND_LABEL[it.kind] + (it.sensitive ? " · sensitive" : "")],
      ["Copied", absTime(it.capturedAt)],
      ["From", it.source],
      ["Size", it.text.length + " characters"]
    ];
    if (it.host) rows.push(["Site", it.host]);
    if (it.expiresAt) rows.push(["Expires", gone ? "Expired" : (settings.expire ? countdownText(it) : "Kept (auto-expire off)")]);

    var iconKey = (it.kind === "sensitive" || (it.sensitive && it.kind === "text")) ? "sensitive" : it.kind;
    var html = "<h2>Memory details</h2>";
    html += '<div class="detail-kind"><span class="clip-ico ' + iconKey + '">' + I[iconKey] + '</span><div><div class="detail-kind-name">' + KIND_LABEL[it.kind] + '</div><div class="detail-kind-sub">' + (it.sensitive ? "Sensitive · " : "") + relTime(it.capturedAt) + '</div></div><span class="src-chip" style="margin-left:auto"><span class="src-dot ' + esc(it.source) + '">' + esc(it.source.charAt(0)) + "</span>" + esc(it.source) + "</span></div>";
    html += '<div class="detail-preview' + ((isBlurred(it) || gone) ? " blurred" : "") + '">' + esc(it.text) + "</div>";
    if (settings.expire && it.expiresAt && !gone) html += expiryBar(it);
    html += '<dl class="detail-rows">' + rows.map(function (r) {
      return '<div class="detail-row"><dt>' + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>";
    }).join("") + "</dl>";
    html += '<div class="detail-actions">';
    html += '<button type="button" class="d-btn primary" id="dCopy" ' + (gone ? "disabled" : "") + ">" + (gone ? "Expired — gone for good" : "Copy again") + "</button>";
    if (it.kind === "link") {
      var href = /^https?:\/\//i.test(it.text) ? it.text : "https://" + it.text;
      html += '<a class="d-btn" id="dOpen" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" style="text-align:center;text-decoration:none">Open link</a>';
    }
    if (it.sensitive && !gone) {
      html += '<button type="button" class="d-btn" id="dReveal">' + (revealedId === it.id ? "Hide again" : "Reveal sensitive text") + "</button>";
    }
    html += '<button type="button" class="d-btn" id="dPin">' + (it.pinned ? "Unpin" : "Pin to top of mind") + "</button>";
    html += '<button type="button" class="d-btn danger" id="dDelete">Forget this copy</button>';
    html += "</div>";
    html += '<p class="detail-hint">Stored only on this Mac. Press <kbd>⌘V</kbd> again anytime to step back to this copy.</p>';
    detailEl.innerHTML = html;

    var copyBtn = $("dCopy");
    if (copyBtn) copyBtn.addEventListener("click", function () { selectAndCopy(it.id); });
    var revealBtn = $("dReveal");
    if (revealBtn) revealBtn.addEventListener("click", function () {
      revealedId = revealedId === it.id ? null : it.id;
      renderList();
    });
    var pinBtn = $("dPin");
    if (pinBtn) pinBtn.addEventListener("click", function () { togglePin(it.id); });
    var delBtn = $("dDelete");
    if (delBtn) delBtn.addEventListener("click", function () { deleteItem(it.id); });
  }

  function render(freshId) { renderCounts(); renderList(freshId); }

  /* ---------------- actions ---------------- */
  function flashCopied(id) {
    var btn = listEl.querySelector('.act-copy[data-id="' + id + '"]');
    if (!btn) return;
    var prev = btn.innerHTML;
    btn.classList.add("copied");
    btn.innerHTML = I.check;
    btn.setAttribute("aria-label", "Copied");
    setTimeout(function () {
      btn.classList.remove("copied");
      btn.innerHTML = prev;
      btn.setAttribute("aria-label", "Copy again");
    }, 1500);
  }
  function selectAndCopy(id) {
    var it = findItem(id);
    if (!it) return;
    if (isExpired(it)) { toast("That code has expired — Daylight let it go, on purpose."); return; }
    selectedId = id;
    copyToClipboard(it.text, "Copied again — ready to paste");
    renderList();
    flashCopied(id);
  }
  function togglePin(id) {
    var it = findItem(id);
    if (!it) return;
    it.pinned = !it.pinned;
    save(); render();
    toast(it.pinned ? "Pinned. This one stays, whatever your retention." : "Unpinned");
  }
  function deleteItem(id) {
    var it = findItem(id);
    items = items.filter(function (x) { return x.id !== id; });
    if (selectedId === id) selectedId = null;
    if (revealedId === id) revealedId = null;
    save(); render();
    toast("Forgotten. That copy never existed — well, almost.");
    if (it) void it;
  }

  function addItem(text, source) {
    var clean = String(text || "").trim();
    if (!clean) { toast("That clipboard is empty — copy something first."); return null; }
    var existing = null;
    for (var i = 0; i < items.length; i++) if (items[i].text === clean) { existing = items[i]; break; }
    var it;
    if (existing) {
      existing.capturedAt = Date.now();
      if (existing.isOTP) existing.expiresAt = Date.now() + OTP_TTL_MS;
      it = existing;
    } else {
      it = makeItem(clean, source || "Clipboard");
      items.push(it);
    }
    selectedId = it.id;
    revealedId = null;
    pasteBackIndex = -1;
    prune(); save(); render(it.id);
    var label = KIND_LABEL[it.kind];
    toast("Remembered locally — " + label.toLowerCase() + " from " + (it.source) + ".");
    return it;
  }

  /* ⌘V again: step backwards through the stack */
  function pasteAgain(step) {
    var stack = sortedItems().filter(function (it) { return !isExpired(it); });
    if (!stack.length) { toast("Nothing to paste back yet — copy something first."); return; }
    pasteBackIndex += (step || 1);
    if (pasteBackIndex < 0) pasteBackIndex = stack.length - 1;
    if (pasteBackIndex >= stack.length) pasteBackIndex = 0;
    var it = stack[pasteBackIndex];
    selectedId = it.id;
    copyToClipboard(it.text, "");
    renderList();
    var back = pasteBackIndex;
    toast(back === 0
      ? "Pasted your most recent copy."
      : "Pasted a copy from " + back + (back === 1 ? " step" : " steps") + " back — " + relTime(it.capturedAt) + ".");
  }

  function captureRealClipboard() {
    if (!(navigator.clipboard && navigator.clipboard.readText)) {
      toast("This browser blocks clipboard reads — try the simulator chips below instead.");
      return;
    }
    navigator.clipboard.readText().then(function (txt) {
      addItem(txt, "Your clipboard");
    }, function () {
      toast("Clipboard permission was declined. The simulator chips below work without it.");
    });
  }

  /* ---------------- simulator samples ---------------- */
  var simPools = {
    otp: function () { return String(Math.floor(100000 + Math.random() * 900000)); },
    flight: function () {
      var routes = [["SFO", "JFK", "UA 1842"], ["JFK", "LHR", "BA 117"], ["AUS", "ORD", "AA 2041"], ["SJC", "DEN", "UA 977"]];
      var r = routes[Math.floor(Math.random() * routes.length)];
      var seat = Math.floor(4 + Math.random() * 30) + "A";
      return r[2] + " · " + r[0] + " → " + r[1] + "\nDeparts 7:45 AM · Seat " + seat + " · Gate C3";
    },
    address: function () {
      var a = [
        "2418 Mission Street, Apt 4B\nSan Francisco, CA 94110",
        "77 Massachusetts Avenue\nCambridge, MA 02139",
        "1290 Avenue of the Americas\nNew York, NY 10104"
      ];
      return a[Math.floor(Math.random() * a.length)];
    },
    password: function () {
      var words = ["sunny-terrace", "velvet-harbor", "paper-lantern", "cobalt-meadow", "amber-signal"];
      var w = words[Math.floor(Math.random() * words.length)];
      return "Wi-Fi — Lamppost_5G\nPassword: " + w + "-" + Math.floor(10 + Math.random() * 89);
    },
    link: function () {
      var links = [
        "https://www.nasa.gov/universe/exoplanets/discovering-new-worlds/",
        "https://www.theverge.com/tech/21469476/local-first-software-explainer",
        "https://developer.apple.com/design/human-interface-guidelines/"
      ];
      return links[Math.floor(Math.random() * links.length)];
    },
    list: function () {
      var lists = [
        "Oats\nEggs\nCoffee beans\nDish soap\nLaundry sheets\nBasil",
        "Call dentist\nRenew passport\nWater plants\nBook flights\nBackup Mac"
      ];
      return lists[Math.floor(Math.random() * lists.length)];
    }
  };
  var simSources = { otp: "Messages", flight: "Mail", address: "Contacts", password: "Notes", link: "Safari", list: "Reminders" };

  /* ---------------- events ---------------- */
  document.querySelectorAll(".side-item").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".side-item").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      filter = btn.getAttribute("data-filter");
      selectedId = null;
      render();
    });
  });

  searchEl.addEventListener("input", function () {
    query = searchEl.value.trim();
    render();
  });

  listEl.addEventListener("click", function (e) {
    var actBtn = e.target.closest("[data-act]");
    if (actBtn) {
      e.stopPropagation();
      var id = actBtn.getAttribute("data-id");
      if (actBtn.getAttribute("data-act") === "copy") selectAndCopy(id);
      else togglePin(id);
      return;
    }
    var card = e.target.closest(".clip-card");
    if (card) {
      selectedId = card.getAttribute("data-id");
      renderList();
    }
  });
  listEl.addEventListener("dblclick", function (e) {
    var card = e.target.closest(".clip-card");
    if (card) selectAndCopy(card.getAttribute("data-id"));
  });
  listEl.addEventListener("keydown", function (e) {
    var card = e.target.closest(".clip-card");
    if (card && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      selectAndCopy(card.getAttribute("data-id"));
    }
  });

  $("captureBtn").addEventListener("click", captureRealClipboard);
  $("pasteAgainBtn").addEventListener("click", function () { pasteAgain(1); });

  document.querySelectorAll(".sim-chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
      var key = chip.getAttribute("data-sim");
      if (simPools[key]) addItem(simPools[key](), simSources[key] || "Clipboard");
    });
  });

  function bindSwitch(id, key, afterMsg) {
    var el = $(id);
    if (!el) return;
    function paint() {
      var on = !!settings[key];
      el.classList.toggle("on", on);
      el.setAttribute("aria-checked", on ? "true" : "false");
    }
    el.addEventListener("click", function () {
      settings[key] = !settings[key];
      save(); paint(); render();
      if (afterMsg) toast(afterMsg(settings[key]));
    });
    paint();
  }
  bindSwitch("toggleBlur", "blur", function (on) { return on ? "Sensitive items are blurred again." : "Sensitive items are now visible. Careful — screens get shared."; });
  bindSwitch("toggleExpire", "expire", function (on) { return on ? "One-time codes will expire after 10 minutes." : "Codes will be kept until your retention clears them."; });

  var retentionEl = $("retentionSelect");
  retentionEl.value = String(settings.retentionDays);
  retentionEl.addEventListener("change", function () {
    settings.retentionDays = Number(retentionEl.value);
    save(); prune(); render();
    toast(settings.retentionDays >= 36500 ? "History kept forever. It's your memory." : "History will auto-clear after " + settings.retentionDays + " days (pinned items stay).");
  });

  var clearBtn = $("clearBtn");
  clearBtn.addEventListener("click", function () {
    if (!clearArmed) {
      clearArmed = true;
      clearBtn.textContent = "Tap again to erase everything";
      clearTimer = setTimeout(function () {
        clearArmed = false; clearBtn.textContent = "Forget everything";
      }, 3500);
      return;
    }
    clearTimeout(clearTimer);
    clearArmed = false;
    clearBtn.textContent = "Forget everything";
    items = []; selectedId = null; revealedId = null; pasteBackIndex = -1;
    save(); render();
    toast("All forgotten. A clean slate, locally.");
  });

  document.querySelectorAll(".dock-item").forEach(function (btn) {
    var tip = document.createElement("span");
    tip.className = "dock-tip";
    tip.textContent = btn.getAttribute("data-dock");
    btn.appendChild(tip);
    btn.addEventListener("click", function () {
      var name = btn.getAttribute("data-dock");
      var win = $("appWindow");
      if (name === "Daylight") {
        win.classList.remove("closed", "minimized");
        win.scrollIntoView({ behavior: "smooth", block: "center" });
        toast("Daylight is already awake — remembering everything you copy.");
      } else if (name === "Trash") {
        toast("Trash is empty in this demo — forget items with the trash button instead.");
      } else {
        toast(name + " is just a picture here. Daylight is the app remembering what you'd copy from it.");
      }
    });
  });

  /* dock magnification: scale each icon by cursor distance (macOS-style falloff) */
  var dockEl = document.querySelector(".dock");
  if (dockEl && window.matchMedia && matchMedia("(hover:hover)").matches) {
    var dockIcons = dockEl.querySelectorAll(".dock-item");
    dockEl.addEventListener("mousemove", function (e) {
      dockIcons.forEach(function (item) {
        var r = item.getBoundingClientRect();
        var cx = r.left + r.width / 2;
        var d = Math.abs(e.clientX - cx);
        var range = 110;
        var s = d >= range ? 1 : 1 + 0.55 * Math.cos((d / range) * Math.PI / 2);
        item.style.transform = "translateY(" + (-6 * (s - 1) / 0.55).toFixed(1) + "px) scale(" + s.toFixed(3) + ")";
      });
    });
    dockEl.addEventListener("mouseleave", function () {
      dockIcons.forEach(function (item) { item.style.transform = ""; });
    });
  }

  /* traffic lights: close / minimize / zoom actually do something */
  var appWindow = $("appWindow");
  document.querySelectorAll(".t-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var action = btn.getAttribute("data-win");
      if (action === "close") {
        appWindow.classList.add("closed");
        toast("Daylight closed — click its dock icon to bring it back.");
      } else if (action === "minimize") {
        appWindow.classList.toggle("minimized");
        toast(appWindow.classList.contains("minimized") ? "Minimized. Click the dock icon to restore." : "Back from the dock.");
      } else if (action === "zoom") {
        var wide = appWindow.style.getPropertyValue("--win-w") === "min(1400px,calc(100vw - 16px))";
        appWindow.style.setProperty("--win-w", wide ? "" : "min(1400px,calc(100vw - 16px))");
        toast(wide ? "Window back to normal size." : "Zoomed — more room for memories.");
      }
    });
  });

  /* dusk (dark) mode toggle, persisted */
  var themeBtn = $("themeToggle");
  function paintTheme() {
    var dark = document.documentElement.classList.contains("dark");
    if (themeBtn) themeBtn.setAttribute("aria-pressed", dark ? "true" : "false");
  }
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var dark = document.documentElement.classList.toggle("dark");
      settings.darkMode = dark;
      save(); paintTheme();
      toast(dark ? "Dusk mode on — easier on the eyes after dark." : "Daylight mode on — back to the morning look.");
    });
  }
  paintTheme();

  function moveSelection(delta) {
    var vis = visibleItems();
    if (!vis.length) return;
    var idx = vis.findIndex(function (it) { return it.id === selectedId; });
    idx = idx < 0 ? 0 : Math.min(vis.length - 1, Math.max(0, idx + delta));
    selectedId = vis[idx].id;
    renderList();
    var card = listEl.querySelector('[data-id="' + selectedId + '"]');
    if (card) card.scrollIntoView({ block: "nearest" });
  }

  document.addEventListener("keydown", function (e) {
    var mod = e.metaKey || e.ctrlKey;
    var inField = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName || "");
    if (mod && e.key.toLowerCase() === "k") {
      e.preventDefault();
      searchEl.focus(); searchEl.select();
      return;
    }
    if (mod && e.key.toLowerCase() === "v" && !inField) {
      e.preventDefault();
      pasteAgain(e.shiftKey ? -1 : 1);
      return;
    }
    if (inField) {
      if (e.key === "Escape") { searchEl.blur(); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); moveSelection(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); moveSelection(-1); }
  });

  /* ---------------- clock + ticking ---------------- */
  function tickClock() {
    var el = $("menuClock");
    if (!el) return;
    var now = new Date();
    var day = now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    var time = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    el.textContent = day + "  " + time;
  }
  function tickCountdowns() {
    document.querySelectorAll("[data-countdown]").forEach(function (el) {
      var exp = Number(el.getAttribute("data-countdown"));
      var fake = { expiresAt: exp };
      el.textContent = countdownText(fake);
      if (exp - Date.now() <= 0) { render(); }
    });
  }
  tickClock();
  setInterval(tickClock, 1000);
  setInterval(tickCountdowns, 1000);
  setInterval(function () { render(); }, 30000);

  /* ---------------- init ---------------- */
  prune();
  render();
  setTimeout(function () {
    toast("Welcome to Daylight. Mash ⌘V again to time-travel through your copies.");
  }, 700);
})();
