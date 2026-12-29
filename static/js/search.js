/* Staattinen haku: hakemisto (search-index.json) generoidaan Hugolla
   molemmille kielille erikseen ja ladataan vasta kun hakua käytetään.
   Haku on rajattu sivun kieleen. */
(function () {
  var box = document.querySelector("[data-search]");
  if (!box) return;
  var input = box.querySelector(".site-search-input");
  var results = box.querySelector(".site-search-results");
  var lang = box.getAttribute("data-lang") || "fi";
  var indexUrl = box.getAttribute("data-index-url");
  var index = null;
  var loading = null;
  var active = -1;

  var strings = lang === "fi"
    ? { noResults: function (q) { return "Ei tuloksia haulle \u201C" + q + "\u201D"; },
        loading: "Haetaan\u2026" }
    : { noResults: function (q) { return "No results for \u201C" + q + "\u201D"; },
        loading: "Searching\u2026",
        tryFinnish: "Try the Finnish search" };

  function normalize(s) {
    return (s || "").toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function loadIndex() {
    if (index) return Promise.resolve(index);
    if (!loading) {
      loading = fetch(indexUrl)
        .then(function (r) { return r.json(); })
        .then(function (data) {
          index = data.map(function (p) {
            p._title = normalize(p.title);
            p._desc = normalize(p.description);
            p._section = normalize(p.section);
            p._headings = normalize((p.headings || []).join(" "));
            p._text = normalize(p.text);
            return p;
          });
          return index;
        });
    }
    return loading;
  }

  function score(page, tokens) {
    var total = 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i], s = 0;
      if (page._title.indexOf(t) !== -1) s += 10;
      if (page._title.split(/\s+/).some(function (w) {
        return w.indexOf(t) === 0;
      })) s += 5;
      if (page._headings.indexOf(t) !== -1) s += 5;
      if (page._section.indexOf(t) !== -1) s += 3;
      if (page._desc.indexOf(t) !== -1) s += 2;
      if (page._text.indexOf(t) !== -1) s += 1;
      if (s === 0) return 0;
      total += s;
    }
    return total;
  }

  function esc(s) {
    return (s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;",
               '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function close() {
    results.hidden = true;
    input.setAttribute("aria-expanded", "false");
    active = -1;
  }

  function render(query) {
    var tokens = normalize(query).split(/\s+/).filter(Boolean);
    if (!tokens.length || !index) { close(); return; }
    var hits = index
      .map(function (p) { return { p: p, s: score(p, tokens) }; })
      .filter(function (h) { return h.s > 0; })
      .sort(function (a, b) { return b.s - a.s; })
      .slice(0, 10);
    active = -1;
    if (!hits.length) {
      var html = '<p class="site-search-empty">' +
        esc(strings.noResults(query.trim())) + "</p>";
      if (lang !== "fi") {
        html += '<p class="site-search-empty"><a href="/huuliharppufi/?q=' +
          encodeURIComponent(query.trim()) + '">' +
          esc(strings.tryFinnish) + "</a></p>";
      }
      results.innerHTML = html;
    } else {
      results.innerHTML = hits.map(function (h) {
        return '<a class="site-search-hit" href="' + esc(h.p.url) + '">' +
          '<span class="site-search-hit-title">' + esc(h.p.title) + "</span>" +
          (h.p.section
            ? '<span class="site-search-hit-section">' +
              esc(h.p.section) + "</span>" : "") +
          (h.p.description
            ? '<span class="site-search-hit-desc">' +
              esc(h.p.description) + "</span>" : "") +
          "</a>";
      }).join("");
    }
    results.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  function search() {
    var q = input.value;
    if (!q.trim()) { close(); return; }
    if (!index) {
      results.innerHTML = '<p class="site-search-empty">' +
        esc(strings.loading) + "</p>";
      results.hidden = false;
    }
    loadIndex().then(function () {
      if (input.value === q) render(q);
    }).catch(close);
  }

  input.addEventListener("input", search);
  input.addEventListener("focus", function () {
    loadIndex();
    if (input.value.trim()) search();
  });
  input.addEventListener("keydown", function (e) {
    var hits = results.querySelectorAll(".site-search-hit");
    if (e.key === "Escape") { close(); input.blur(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!hits.length) return;
      e.preventDefault();
      active = e.key === "ArrowDown"
        ? Math.min(active + 1, hits.length - 1)
        : Math.max(active - 1, 0);
      hits.forEach(function (h, i) {
        h.classList.toggle("active", i === active);
      });
      hits[active].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && active >= 0 && hits[active]) {
      e.preventDefault();
      window.location.href = hits[active].getAttribute("href");
    }
  });
  document.addEventListener("click", function (e) {
    if (!box.contains(e.target)) close();
  });

  var q = new URLSearchParams(window.location.search).get("q");
  if (q) { input.value = q; search(); }
})();
