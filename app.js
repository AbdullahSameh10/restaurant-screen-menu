/* =========================================================================
   الديوان — منيو شاشة
   كل محتوى القائمة في menu-data.js، وهذا الملف يدير العرض والانتقال فقط.
   ========================================================================= */

(function () {
  "use strict";

  var data = window.MENU_DATA;
  var root = document.documentElement;

  /* ---------------- أدوات صغيرة ---------------- */

  function arabicDigits(value) {
    var map = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
    return String(value).replace(/[0-9]/g, function (d) { return map[+d]; });
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function hideMissingData() {
    document.body.innerHTML =
      '<p style="font-family:system-ui;padding:40px;color:#F3E9D8;font-size:20px">' +
      "ملف البيانات menu-data.js غير موجود أو به خطأ في الصياغة. راجع الملف وأعد تحميل الصفحة." +
      "</p>";
  }

  if (!data || !Array.isArray(data.sections) || data.sections.length === 0) {
    hideMissingData();
    return;
  }

  /* ---------------- عناصر الصفحة ---------------- */

  var sectionsWrap = document.getElementById("sections");
  var tabsEl = document.getElementById("tabs");
  var progressFill = document.getElementById("progressFill");
  var btnPrev = document.getElementById("btnPrev");
  var btnNext = document.getElementById("btnNext");
  var btnPause = document.getElementById("btnPause");
  var pauseLabel = document.getElementById("pauseLabel");
  var pauseIcon = document.getElementById("pauseIcon");
  var btnFs = document.getElementById("btnFs");
  var clockEl = document.getElementById("clock");
  var announcer = document.getElementById("announcer");

  var restaurant = data.restaurant || {};
  var currency = restaurant.currency || "ج.م";
  var sections = data.sections;
  var rotationMs = clamp(Number(data.rotationSeconds) || 12, 3, 600) * 1000;

  var reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  var state = {
    index: 0,
    paused: false,
    elapsed: 0,
    last: 0,
    leavingTimer: 0
  };

  /* ---------------- الترويسة ---------------- */

  (function fillBrand() {
    var nameEl = document.getElementById("brandName");
    var subEl = document.getElementById("brandSub");
    var noteEl = document.getElementById("brandNote");
    if (nameEl && restaurant.name) nameEl.textContent = restaurant.name;
    if (subEl) {
      var bits = [restaurant.tagline, restaurant.city].filter(Boolean);
      if (bits.length) subEl.textContent = bits.join(" · ");
    }
    if (noteEl && restaurant.note) noteEl.textContent = restaurant.note;
    if (restaurant.name) document.title = restaurant.name + " — منيو الشاشة";
  })();

  /* ---------------- بناء الأقسام ---------------- */

  var sectionNodes = [];

  sections.forEach(function (section, sectionIndex) {
    var items = Array.isArray(section.items) ? section.items : [];

    var node = el("section", "section");
    node.id = "section-" + sectionIndex;
    node.setAttribute("aria-label", section.title || "قسم");
    node.setAttribute("aria-hidden", "true");

    var head = el("div", "section__head");

    var headMain = el("div", "section__headmain");
    var title = el("h2", "section__title");
    title.appendChild(el("span", null, section.title || ""));
    headMain.appendChild(title);

    if (section.subtitle) {
      headMain.appendChild(el("p", "section__sub", section.subtitle));
    }
    head.appendChild(headMain);

    var count = el(
      "span",
      "section__count",
      arabicDigits(String(sectionIndex + 1).padStart(2, "0")) +
        " / " +
        arabicDigits(String(sections.length).padStart(2, "0"))
    );
    count.setAttribute("dir", "ltr");
    head.appendChild(count);

    node.appendChild(head);
    node.appendChild(el("div", "section__rule"));

    var list = el("ul", "items");
    var columns = items.length > 6 ? 2 : 1;
    if (columns === 1) {
      list.classList.add("items--single");
    } else {
      list.style.setProperty("--rows", String(Math.ceil(items.length / columns)));
    }

    items.forEach(function (item, itemIndex) {
      var li = el("li", "item");
      li.style.setProperty("--i", String(itemIndex));

      var row = el("div", "item__row");
      row.appendChild(el("h3", "item__name", item.name || ""));

      if (Array.isArray(item.tags) && item.tags.length) {
        row.appendChild(el("span", "item__tag", item.tags[0]));
      }

      row.appendChild(el("span", "item__dots"));

      var price = el("span", "item__price");
      price.appendChild(el("span", null, arabicDigits(item.price != null ? item.price : "")));
      price.appendChild(el("span", "item__cur", currency));
      row.appendChild(price);

      li.appendChild(row);

      if (item.description) {
        li.appendChild(el("p", "item__desc", item.description));
      }

      list.appendChild(li);
    });

    node.appendChild(list);
    sectionsWrap.appendChild(node);
    sectionNodes.push(node);
  });

  /* ---------------- أزرار الأقسام ---------------- */

  var tabButtons = sections.map(function (section, index) {
    var tab = el("button", "tab", section.title || "");
    tab.type = "button";
    tab.setAttribute("aria-current", "false");
    tab.addEventListener("click", function () {
      goTo(index, "manual");
    });
    tabsEl.appendChild(tab);
    return tab;
  });

  /* ---------------- الانتقال بين الأقسام ---------------- */

  function goTo(index, source) {
    var total = sections.length;
    var next = ((index % total) + total) % total;

    var current = sectionNodes[state.index];
    var target = sectionNodes[next];

    if (current && current !== target) {
      current.classList.remove("is-active");
      current.classList.add("is-leaving");
      current.setAttribute("aria-hidden", "true");
      window.clearTimeout(state.leavingTimer);
      state.leavingTimer = window.setTimeout(function () {
        current.classList.remove("is-leaving");
      }, 460);
    }

    target.classList.remove("is-leaving");
    target.classList.add("is-active");
    target.setAttribute("aria-hidden", "false");

    state.index = next;
    state.elapsed = 0;
    progressFill.style.width = "0%";

    tabButtons.forEach(function (tab, tabIndex) {
      tab.setAttribute("aria-current", tabIndex === next ? "true" : "false");
    });

    if (announcer) {
      announcer.textContent = "القسم: " + (sections[next].title || "");
    }

    if (source === "manual") state.last = performance.now();
  }

  /* ---------------- الإيقاف والتشغيل ---------------- */

  var PAUSE_PATH = "M9 5v14M15 5v14";
  var PLAY_PATH = "M8 5l11 7-11 7z";

  function setPaused(paused) {
    state.paused = paused;
    btnPause.setAttribute("aria-pressed", paused ? "true" : "false");
    pauseLabel.textContent = paused ? "استئناف الانتقال" : "إيقاف الانتقال";
    pauseIcon.querySelector("path").setAttribute("d", paused ? PLAY_PATH : PAUSE_PATH);
    pauseIcon.querySelector("path").setAttribute("fill", paused ? "currentColor" : "none");
    pauseIcon.querySelector("path").setAttribute("stroke-linecap", paused ? "round" : "round");
    if (!paused) state.last = performance.now();
  }

  btnPause.addEventListener("click", function () {
    setPaused(!state.paused);
  });

  btnPrev.addEventListener("click", function () { goTo(state.index - 1, "manual"); });
  btnNext.addEventListener("click", function () { goTo(state.index + 1, "manual"); });

  /* ---------------- الحلقة الزمنية ---------------- */

  function frame(now) {
    var delta = now - state.last;
    state.last = now;

    if (!state.paused && !document.hidden) {
      state.elapsed += delta;
      if (state.elapsed >= rotationMs) {
        goTo(state.index + 1, "auto");
      } else {
        progressFill.style.width = (state.elapsed / rotationMs) * 100 + "%";
      }
    }

    window.requestAnimationFrame(frame);
  }

  document.addEventListener("visibilitychange", function () {
    state.last = performance.now();
  });

  /* ---------------- ملء الشاشة ---------------- */

  function fullscreenSupported() {
    return !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  }

  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function syncFullscreenButton() {
    var active = isFullscreen();
    btnFs.setAttribute("aria-label", active ? "إنهاء ملء الشاشة" : "ملء الشاشة");
    btnFs.setAttribute("title", active ? "إنهاء ملء الشاشة" : "ملء الشاشة");
    document.body.classList.toggle("is-fullscreen", active);
  }

  if (!fullscreenSupported()) {
    btnFs.hidden = true;
  }

  btnFs.addEventListener("click", function () {
    var target = document.documentElement;
    if (isFullscreen()) {
      (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
    } else {
      var request = target.requestFullscreen || target.webkitRequestFullscreen;
      if (request) {
        var result = request.call(target);
        if (result && typeof result.catch === "function") result.catch(function () {});
      }
    }
  });

  document.addEventListener("fullscreenchange", syncFullscreenButton);
  document.addEventListener("webkitfullscreenchange", syncFullscreenButton);

  /* ---------------- لوحة المفاتيح ---------------- */

  document.addEventListener("keydown", function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    var tag = (event.target && event.target.tagName) || "";
    var onControl = tag === "BUTTON" || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        goTo(state.index + 1, "manual");
        break;
      case "ArrowRight":
        event.preventDefault();
        goTo(state.index - 1, "manual");
        break;
      case " ":
      case "Spacebar":
        if (onControl) return;
        event.preventDefault();
        setPaused(!state.paused);
        break;
      case "f":
      case "F":
        event.preventDefault();
        btnFs.click();
        break;
      default:
        if (/^[1-9]$/.test(event.key)) {
          var target = Number(event.key) - 1;
          if (target < sections.length) {
            event.preventDefault();
            goTo(target, "manual");
          }
        }
    }
  });

  /* ---------------- الساعة ---------------- */

  function tickClock() {
    var now = new Date();
    var hours = String(now.getHours()).padStart(2, "0");
    var minutes = String(now.getMinutes()).padStart(2, "0");
    clockEl.textContent = arabicDigits(hours) + ":" + arabicDigits(minutes);
  }

  /* ---------------- ارتفاع الشريط على الجوال ---------------- */

  var bar = document.querySelector(".bar");

  function syncBarHeight() {
    if (!bar) return;
    var isStacked = window.matchMedia("(max-width: 900px)").matches;
    var height = isStacked ? bar.offsetHeight : 0;
    root.style.setProperty("--bar-h", height + "px");
  }

  window.addEventListener("resize", syncBarHeight);
  window.addEventListener("orientationchange", syncBarHeight);

  /* ---------------- تقليل الحركة ---------------- */

  function syncMotionPreference() {
    root.classList.toggle("reduce-motion", reduceMotionQuery.matches);
  }

  if (typeof reduceMotionQuery.addEventListener === "function") {
    reduceMotionQuery.addEventListener("change", syncMotionPreference);
  } else if (typeof reduceMotionQuery.addListener === "function") {
    reduceMotionQuery.addListener(syncMotionPreference);
  }

  /* ---------------- الإقلاع ---------------- */

  syncMotionPreference();
  syncBarHeight();
  tickClock();
  window.setInterval(tickClock, 15000);

  goTo(0, "init");
  state.last = performance.now();
  window.requestAnimationFrame(frame);

  window.requestAnimationFrame(function () {
    document.body.classList.add("is-ready");
  });
})();
