/* PQC Readiness Monitor — shell, router, and event wiring. */

(function () {
  var PREFS_KEY = "pqc-monitor-prefs";

  function loadPrefs() {
    var defaults = { density: "comfortable", scoreStyle: "bar", showConfidence: true };
    try {
      var saved = JSON.parse(localStorage.getItem(PREFS_KEY));
      return Object.assign(defaults, saved && typeof saved === "object" ? saved : {});
    } catch (e) { return defaults; }
  }

  var state = {
    active: "home",
    query: "",
    statusFilter: "All",
    instCat: "All",
    vendorStatusFilter: "All",
    vendorType: "All",
    viewoptsOpen: false,
    isMobile: false, // set by detectDevice() before first render
    intel: {
      standards:  { sort: "newest", q: "", page: 1 },
      guidance:   { sort: "newest", q: "", page: 1 },
      sector:     { sort: "newest", q: "", page: 1 },
      vendornews: { sort: "newest", q: "", page: 1 },
    },
    trends: { cohort: "inst", entity: null },
    prefs: loadPrefs(),
  };

  // Device recognition: the dashboard presents the full desktop application on
  // larger screens and a mobile-optimized view on phones/small tablets. Width
  // is the primary signal; a coarse pointer (touch) nudges borderline devices
  // toward the mobile view. Re-evaluated on resize and orientation change.
  var MOBILE_MQ = window.matchMedia("(max-width: 860px)");
  var COARSE_MQ = window.matchMedia("(pointer: coarse)");
  function computeIsMobile() {
    return MOBILE_MQ.matches || (COARSE_MQ.matches && window.innerWidth <= 1024);
  }
  function detectDevice() {
    state.isMobile = computeIsMobile();
    var search = document.getElementById("global-search");
    if (search) search.placeholder = state.isMobile ? "Search…" : "Search institutions…";
    var app = document.querySelector(".app");
    if (app) {
      app.classList.toggle("is-mobile", state.isMobile);
      app.classList.toggle("is-desktop", !state.isMobile);
    }
  }

  var VIEWS = {
    home:         { title: "PQC Readiness Monitor", crumb: "" },
    overview:     { title: "Dashboard", crumb: "Monitor" },
    institutions: { title: "Top 100 Institutions", crumb: "Monitor" },
    vendors:      { title: "Top 100 Third-Party Providers", crumb: "Monitor" },
    standards:    { title: "Standards & Policy", crumb: "Intelligence" },
    guidance:     { title: "Implementation Guidance", crumb: "Intelligence" },
    sector:       { title: "Financial Sector News", crumb: "Intelligence" },
    vendornews:   { title: "Third-Party News", crumb: "Intelligence" },
    trends:       { title: "Readiness Trends", crumb: "Monitor" },
    methodology:  { title: "How We Rate", crumb: "Reference" },
  };

  var NAV_GROUPS = [
    { label: "Monitor", items: [
      ["overview", "Dashboard", "layout-dashboard"],
      ["institutions", "Institutions", "landmark"],
      ["vendors", "Third-Party Providers", "boxes"],
      ["trends", "Trends", "trending-up"],
    ]},
    { label: "Intelligence", items: [
      ["standards", "Standards & Policy", "scale"],
      ["guidance", "Implementation Guidance", "map"],
      ["sector", "Sector News", "newspaper"],
      ["vendornews", "Third-Party News", "rss"],
    ]},
    { label: "Reference", items: [
      ["methodology", "How We Rate", "book-open"],
    ]},
  ];

  /* ---- Shell -------------------------------------------------------------- */
  function navHtml() {
    return NAV_GROUPS.map(function (g) {
      return '<div class="nav-group"><div class="nav-group-label">' + esc(g.label) + '</div>' +
        g.items.map(function (it) {
          var on = state.active === it[0];
          return '<a class="nav-item' + (on ? ' active' : '') + '" href="#' + it[0] + '" data-view="' + it[0] + '"' +
            (on ? ' aria-current="page"' : '') + '>' +
            icon(it[2], 18) + esc(it[1]) + '</a>';
        }).join('') + '</div>';
    }).join('');
  }

  function shellHtml() {
    return '<div class="app">' +
      '<aside class="sidebar">' +
      '<div class="sidebar-head"><a class="logo" href="#" data-view="home" title="Front page">' + logoMark() +
      '<span class="logo-text"><span class="logo-kicker">Emerging Tech Risk</span><span>Financial Sector</span><span>PQC Readiness</span></span>' +
      '</a></div>' +
      '<nav class="sidebar-nav" id="nav"></nav>' +
      '<div class="sidebar-foot">Ratings reviewed ' + esc(pqcFreshness().ratings) + ' · websites checked ' +
      esc(pqcFreshness().tls) + '. Ratings are based on public evidence — see How We Rate.</div>' +
      '</aside>' +
      '<div class="main-col">' +
      '<header class="topbar">' +
      '<button class="nav-toggle" data-action="toggle-nav" aria-label="Open menu" aria-expanded="false">' + icon("menu", 20) + '</button>' +
      '<div class="topbar-titles"><div class="topbar-crumb" id="crumb"></div>' +
      '<div class="topbar-title" id="title"></div></div>' +
      '<span class="asof-chip" title="Ratings are reviewed by researchers; websites are checked automatically every day.">' + icon("calendar", 14, "var(--fg-3)") +
      'Ratings ' + esc(pqcFreshness().ratings) + ' · Websites checked ' + esc(pqcFreshness().tls) + '</span>' +
      '<div class="search-wrap">' + icon("search", 17) +
      '<input class="search-input" id="global-search" type="search" aria-label="Search institutions and third parties" placeholder="Search institutions…"></div>' +
      '</header>' +
      '<div class="print-legal">' + window.legalLinks() + '</div>' +
      prototypeBanner() +
      '<main class="main-scroll" id="main"></main>' +
      '</div>' +
      '<div class="nav-backdrop" data-action="close-nav"></div>' +
      '</div>';
  }

  // Two layouts: the front page (top bar, no sidebar) and the dashboard shell.
  var mounted = null;
  function mount() {
    var mode = state.active === "home" ? "home" : "app";
    var root = document.getElementById("app");
    if (mode === "home") {
      root.innerHTML = renderLanding(window.INSTITUTIONS);
      mounted = "home";
      document.title = "PQC Readiness Monitor — Emerging Tech Risk";
      window.scrollTo(0, 0);
      return;
    }
    if (mounted !== "app") {
      root.innerHTML = shellHtml();
      mounted = "app";
      detectDevice();
    }
    document.title = VIEWS[state.active].title + " — PQC Readiness Monitor";
    renderChrome();
    renderMain();
  }

  function renderChrome() {
    document.getElementById("nav").innerHTML = navHtml();
    var v = VIEWS[state.active];
    document.getElementById("crumb").textContent = v.crumb;
    document.getElementById("title").textContent = v.title;
    var main = document.querySelector(".main-col");
    if (main) main.setAttribute("data-screen-label", v.title);
  }

  function renderMain() {
    if (mounted !== "app") return;
    var main = document.getElementById("main");
    var data = window.INSTITUTIONS;
    var vendorData = window.VENDORS;
    switch (state.active) {
      case "overview": main.innerHTML = renderOverview(data); break;
      case "institutions": main.innerHTML = renderInstitutions(data, {
        query: state.query, statusFilter: state.statusFilter, cat: state.instCat,
        prefs: state.prefs, voOpen: state.viewoptsOpen, isMobile: state.isMobile }); break;
      case "vendors": main.innerHTML = renderVendors(vendorData, {
        query: state.query, statusFilter: state.vendorStatusFilter, type: state.vendorType,
        prefs: state.prefs, voOpen: state.viewoptsOpen, isMobile: state.isMobile }); break;
      case "standards":
      case "guidance":
      case "sector":
      case "vendornews":
        main.innerHTML = renderIntelSection(state.active, state.intel[state.active]);
        break;
      case "trends": main.innerHTML = renderTrends(state.trends); break;
      case "methodology": main.innerHTML = renderMethodology(); break;
    }
    main.insertAdjacentHTML("beforeend", '<footer class="app-foot">' + window.legalLinks() + '</footer>');
    main.scrollTop = 0;
  }

  function setNav(open) {
    var app = document.querySelector(".app");
    if (app) app.classList.toggle("nav-open", open);
    var t = document.querySelector(".nav-toggle");
    if (t) t.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function navigate(view) {
    if (!VIEWS[view]) view = "home";
    state.active = view;
    // Mirror the view in the URL so views are linkable and Back works.
    var hash = view === "home" ? "" : "#" + view;
    if (location.hash !== hash) {
      history.pushState(null, "", hash || location.pathname + location.search);
    }
    state.viewoptsOpen = false;
    setNav(false); // close the mobile menu after choosing a destination
    mount();
  }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs)); } catch (e) { /* private mode */ }
  }

  function findInst(name) {
    return window.INSTITUTIONS.find(function (b) { return b.name === name; });
  }
  function findVendor(name) {
    return window.VENDORS.find(function (v) { return v.name === name; });
  }

  /* ---- Events ------------------------------------------------------------- */
  document.addEventListener("click", function (e) {
    var nav = e.target.closest("[data-view]");
    if (nav) { e.preventDefault(); navigate(nav.getAttribute("data-view")); return; }

    var el = e.target.closest("[data-action]");
    if (!el) return;
    var action = el.getAttribute("data-action");

    switch (action) {
      case "dismiss-banner":
        dismissBanner();
        break;
      case "toggle-nav":
        setNav(!document.querySelector(".app").classList.contains("nav-open"));
        break;
      case "close-nav":
        setNav(false);
        break;
      case "pick-status":
        state.statusFilter = el.getAttribute("data-status");
        navigate("institutions");
        break;
      case "inst-status":
        state.statusFilter = el.getAttribute("data-status");
        renderMain();
        break;
      case "vendor-status":
        state.vendorStatusFilter = el.getAttribute("data-status");
        renderMain();
        break;
      case "open-inst": {
        var b = findInst(el.getAttribute("data-name"));
        if (b) openDrawer(b);
        break;
      }
      case "open-vendor": {
        var v = findVendor(el.getAttribute("data-name"));
        if (v) openDrawer(v);
        break;
      }
      case "close-drawer":
        // Overlay closes only on a direct backdrop click; the × always closes.
        if (el.classList.contains("drawer-overlay") && e.target.closest(".drawer-panel")) return;
        closeDrawer();
        break;
      case "trends-cohort":
        state.trends.cohort = el.getAttribute("data-cohort");
        renderMain();
        break;
      case "intel-page": {
        var psec = el.getAttribute("data-section");
        state.intel[psec].page = parseInt(el.getAttribute("data-page"), 10) || 1;
        updateIntelList(psec);
        var listEl = document.getElementById("intel-list");
        if (listEl) listEl.scrollIntoView({ block: "start", behavior: "smooth" });
        break;
      }
      case "intel-refresh": {
        var sec = el.getAttribute("data-section");
        refreshFeeds(sec, updateIntelView);
        updateIntelStatus(sec); // show the "checking…" status immediately
        el.disabled = true;
        break;
      }
      case "set-pref":
        state.prefs[el.getAttribute("data-pref")] = el.getAttribute("data-value");
        state.viewoptsOpen = true;
        savePrefs();
        renderMain();
        break;
    }
  });

  document.addEventListener("change", function (e) {
    var el = e.target.closest("[data-action]");
    if (!el) return;
    switch (el.getAttribute("data-action")) {
      case "inst-cat":
        state.instCat = el.value;
        renderMain();
        break;
      case "vendor-type":
        state.vendorType = el.value;
        renderMain();
        break;
      case "trends-entity":
        state.trends.entity = el.value;
        renderMain();
        break;
      case "intel-sort": {
        var sec = el.getAttribute("data-section");
        state.intel[sec].sort = el.value;
        state.intel[sec].page = 1; // re-sorting returns to the first page
        updateIntelList(sec);
        break;
      }
      case "toggle-evidence":
        state.prefs.showConfidence = el.checked;
        state.viewoptsOpen = true;
        savePrefs();
        renderMain();
        break;
    }
  });

  // Keep the View popover's open state across re-renders ('toggle' doesn't bubble — capture it).
  document.addEventListener("toggle", function (e) {
    if (e.target.classList && e.target.classList.contains("viewopts")) {
      state.viewoptsOpen = e.target.open;
    }
  }, true);

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isDrawerOpen()) { closeDrawer(); return; }
    // Rows and cards that act as buttons respond to Enter / Space like buttons.
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches('[tabindex="0"][data-action]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  // Live filtering as the reader types in a feed's search box.
  document.addEventListener("input", function (e) {
    var el = e.target.closest('[data-action="intel-search"]');
    if (!el) return;
    var sec = el.getAttribute("data-section");
    state.intel[sec].q = el.value;
    state.intel[sec].page = 1; // filtering returns to the first page
    updateIntelList(sec);
  });

  // Partial updates so feed refresh and typing never steal focus or scroll.
  function updateIntelList(sec) {
    if (state.active !== sec) return;
    var list = document.getElementById("intel-list");
    if (list) list.innerHTML = renderIntelList(sec, state.intel[sec]);
  }
  function updateIntelStatus(sec) {
    if (state.active !== sec) return;
    var status = document.getElementById("feed-status");
    if (!status) return;
    status.textContent = intelStatusText(sec);
    status.className = "feed-status" + (window.FEEDS[sec].status === "loading" ? " loading" : "");
    var btn = document.querySelector('[data-action="intel-refresh"]');
    if (btn) btn.disabled = window.FEEDS[sec].status === "loading";
  }
  function updateIntelView(sec) {
    var main = document.getElementById("main");
    var y = main.scrollTop;
    updateIntelStatus(sec);
    updateIntelList(sec);
    main.scrollTop = y;
  }

  /* ---- Boot ---------------------------------------------------------------- */
  var initial = location.hash.slice(1);
  if (VIEWS[initial]) state.active = initial;
  window.addEventListener("popstate", function () {
    var v = location.hash.slice(1);
    state.active = VIEWS[v] ? v : "home";
    state.viewoptsOpen = false;
    setNav(false);
    mount();
  });
  mount();

  // Re-evaluate the device class on viewport/orientation change and re-render
  // when crossing the desktop/mobile boundary so the layout swaps cleanly.
  function onViewportChange() {
    var was = state.isMobile;
    detectDevice();
    if (state.isMobile !== was) {
      setNav(false);
      renderMain();
    }
  }
  if (MOBILE_MQ.addEventListener) {
    MOBILE_MQ.addEventListener("change", onViewportChange);
    COARSE_MQ.addEventListener("change", onViewportChange);
  } else if (MOBILE_MQ.addListener) {
    MOBILE_MQ.addListener(onViewportChange); // older Safari
    COARSE_MQ.addListener(onViewportChange);
  }
  window.addEventListener("resize", onViewportChange);
  window.addEventListener("orientationchange", onViewportChange);

  // Check every intelligence section's trusted live sources on page load.
  refreshAllFeeds(updateIntelView);

  // Delegated: the dashboard shell (and its search box) is rebuilt when
  // returning from the front page.
  document.addEventListener("input", function (e) {
    if (e.target.id !== "global-search") return;
    state.query = e.target.value;
    if (state.query && state.active !== "institutions" && state.active !== "vendors") {
      navigate("institutions");
    } else {
      renderMain();
    }
  });
})();
