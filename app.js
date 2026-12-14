/* =========================================================================
   الديوان — منيو شاشة
   كل محتوى القائمة في menu-data.js، وهذا الملف يدير العرض والانتقال فقط.
   الفكرة: شاشة واحدة لكل طبق، بتكبير ناعم للصورة وحركة ظهور متتابعة.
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

  function pad2(value) {
    return String(value).padStart(2, "0");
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

  /* تقسيم العنوان إلى كلمات، كل كلمة تدخل لوحدها بترتيب.
     التقسيم على المسافات فقط، فاتصال الحروف العربية يبقى سليمًا. */
  function splitWords(node) {
    var text = (node.textContent || "").trim();
    if (!text) return node;
    var words = text.split(/\s+/);
    node.textContent = "";
    node.classList.add("split");
    words.forEach(function (word, index) {
      var span = el("span", "w", word);
      span.style.setProperty("--w", String(index));
      node.appendChild(span);
      if (index < words.length - 1) node.appendChild(document.createTextNode(" "));
    });
    return node;
  }

  var MARK_SVG =
    '<svg viewBox="0 0 48 48" aria-hidden="true">' +
    '<circle cx="24" cy="24" r="11.5" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
    '<path d="M24 6.5v35M6.5 24h35" fill="none" stroke="currentColor" stroke-width="1.1" opacity=".38"/>' +
    "</svg>";

  function hideMissingData() {
    document.body.innerHTML =
      '<p style="font-family:system-ui;padding:40px;color:#231B13;font-size:20px">' +
      "ملف البيانات menu-data.js غير موجود أو به خطأ في الصياغة. راجع الملف وأعد تحميل الصفحة." +
      "</p>";
  }

  if (!data || !Array.isArray(data.sections) || data.sections.length === 0) {
    hideMissingData();
    return;
  }

  /* ---------------- عناصر الصفحة ---------------- */

  var deck = document.getElementById("deck");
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
  var brandName = restaurant.name || "الديوان";
  var sections = data.sections;

  var HOLD = {
    cover: 4000,
    chapter: 4500,
    item: clamp(Number(data.rotationSeconds) || 5, 3, 600) * 1000,
    outro: 4000
  };

  var reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var state = { index: 0, paused: false, elapsed: 0, last: 0, hold: HOLD.cover };

  /* ---------------- صورة الغلاف ---------------- */

  function frameTop(sectionTitle, counter) {
    var top = el("div", "frame__top");

    var brand = el("div", "brand");
    var mark = el("span", "brand__mark");
    mark.innerHTML = MARK_SVG;
    brand.appendChild(mark);
    brand.appendChild(el("span", "brand__name", brandName));
    top.appendChild(brand);

    var meta = el("div", "frame__meta");
    if (sectionTitle) meta.appendChild(el("span", "frame__cat", sectionTitle));
    if (counter) {
      var num = el("span", "frame__num", counter);
      num.setAttribute("dir", "ltr");
      meta.appendChild(num);
    }
    top.appendChild(meta);

    return top;
  }

  function makePlate(item) {
    var plate = el("div", "plate");

    var band = el("div", "plate__band");
    band.setAttribute("aria-hidden", "true");
    plate.appendChild(band);

    var ring = el("div", "plate__ring");
    ring.setAttribute("aria-hidden", "true");
    plate.appendChild(ring);

    var photo = el("div", "plate__photo");
    if (item.image) {
      var img = document.createElement("img");
      img.className = "plate__img";
      img.src = item.image;
      img.alt = item.name ? "صورة " + item.name : "";
      img.loading = "eager";
      img.decoding = "async";
      photo.appendChild(img);
    } else {
      plate.classList.add("plate--empty");
      photo.appendChild(el("span", "plate__initial", (item.name || "؟").trim().charAt(0)));
    }
    var sheen = el("span", "plate__sheen");
    sheen.setAttribute("aria-hidden", "true");
    photo.appendChild(sheen);

    plate.appendChild(photo);

    if (item.price != null && item.price !== "") {
      var price = el("div", "price");
      price.appendChild(el("span", "price__label", "فقط"));
      price.appendChild(el("span", "price__value", arabicDigits(item.price)));
      price.appendChild(el("span", "price__cur", currency));
      plate.appendChild(price);
    }

    var sparks = el("div", "plate__sparks");
    sparks.setAttribute("aria-hidden", "true");
    ["a", "b", "c"].forEach(function (key, sparkIndex) {
      var spark = el("span", "plate__spark plate__spark--" + key);
      spark.style.setProperty("--i", String(sparkIndex));
      sparks.appendChild(spark);
    });
    plate.appendChild(sparks);

    return plate;
  }

  /* ---------------- بناء الشرائح ---------------- */

  var slides = [];
  var sectionSlideIndex = [];

  function addSlide(node, hold, meta) {
    var slide = { el: node, hold: hold, kind: meta.kind, section: meta.section };
    node.classList.add("slide", "slide--" + meta.kind);
    deck.appendChild(node);
    slides.push(slide);
    return slide;
  }

  /* الغلاف */
  (function buildCover() {
    var node = el("section", "slide");
    node.style.setProperty("--accent", (sections[0] && sections[0].accent) || "#7C2F2C");
    var frame = el("div", "frame");

    var inner = el("div", "cover");
    var mark = el("div", "cover__mark");
    mark.innerHTML = MARK_SVG;
    inner.appendChild(mark);

    inner.appendChild(el("p", "cover__kicker", "قائمة الطعام"));
    inner.appendChild(splitWords(el("h1", "cover__title", brandName)));

    var bits = [restaurant.tagline, restaurant.city].filter(Boolean);
    if (bits.length) inner.appendChild(el("p", "cover__sub", bits.join(" · ")));

    var names = sections
      .map(function (section) { return section.title; })
      .filter(Boolean);
    if (names.length) {
      var indexRow = el("ul", "cover__index");
      names.forEach(function (name, nameIndex) {
        var li = el("li", null, name);
        li.style.setProperty("--i", String(nameIndex));
        indexRow.appendChild(li);
      });
      inner.appendChild(indexRow);
    }

    if (restaurant.note) inner.appendChild(el("p", "cover__note", restaurant.note));

    frame.appendChild(inner);
    node.appendChild(frame);
    addSlide(node, HOLD.cover, { kind: "cover", section: -1 });
  })();

  /* الأقسام وطبق كل شاشة */
  sections.forEach(function (section, sectionIndex) {
    var items = Array.isArray(section.items) ? section.items : [];
    var accent = section.accent || "#7C2F2C";
    var counter = arabicDigits(pad2(sectionIndex + 1)) + " / " + arabicDigits(pad2(sections.length));

    /* شاشة القسم */
    var chapterNode = el("section", "slide");
    chapterNode.style.setProperty("--accent", accent);
    var chapterFrame = el("div", "frame");
    chapterFrame.appendChild(frameTop(section.title, counter));

    var chapter = el("div", "chapter");

    var chapterHead = el("div", "chapter__head");
    chapterHead.appendChild(el("span", "chapter__index", arabicDigits(pad2(sectionIndex + 1))));
    chapterHead.appendChild(splitWords(el("h2", "chapter__title", section.title || "")));
    if (section.subtitle) chapterHead.appendChild(el("p", "chapter__sub", section.subtitle));
    chapter.appendChild(chapterHead);

    if (items.length) {
      var grid = el("ul", "chapter__grid");
      items.forEach(function (item, rowIndex) {
        var card = el("li", "card");
        card.style.setProperty("--i", String(rowIndex));

        var thumb = el("span", "card__thumb");
        if (item.image) {
          var thumbImg = document.createElement("img");
          thumbImg.src = item.image;
          thumbImg.alt = "";
          thumbImg.loading = "lazy";
          thumb.appendChild(thumbImg);
        }
        card.appendChild(thumb);

        var body = el("span", "card__body");
        body.appendChild(el("span", "card__name", item.name || ""));
        var price = el("span", "card__price");
        price.appendChild(el("span", null, arabicDigits(item.price != null ? item.price : "")));
        price.appendChild(el("span", "card__cur", currency));
        body.appendChild(price);
        card.appendChild(body);

        grid.appendChild(card);
      });
      chapter.appendChild(grid);
    }
    chapterFrame.appendChild(chapter);
    chapterNode.appendChild(chapterFrame);
    addSlide(chapterNode, HOLD.chapter, { kind: "chapter", section: sectionIndex });
    sectionSlideIndex[sectionIndex] = slides.length - 1;

    /* شاشة لكل طبق */
    items.forEach(function (item, itemIndex) {
      var node = el("section", "slide");
      node.style.setProperty("--accent", accent);

      var frame = el("div", "frame");
      frame.appendChild(
        frameTop(
          section.title,
          arabicDigits(pad2(itemIndex + 1)) + " / " + arabicDigits(pad2(items.length))
        )
      );

      var body = el("div", "item");

      var text = el("div", "item__text");
      var name = splitWords(el("h2", "item__name", item.name || ""));
      text.appendChild(name);

      if (item.description) text.appendChild(el("p", "item__desc", item.description));

      if (Array.isArray(item.tags) && item.tags.length) {
        var tags = el("div", "item__tags");
        item.tags.forEach(function (tag, tagIndex) {
          var chip = el("span", "item__tag", tag);
          chip.style.setProperty("--t", String(tagIndex));
          tags.appendChild(chip);
        });
        text.appendChild(tags);
      }

      body.appendChild(text);
      body.appendChild(makePlate(item));
      frame.appendChild(body);
      node.appendChild(frame);

      addSlide(node, HOLD.item, { kind: "item", section: sectionIndex });
    });
  });

  /* الختام */
  (function buildOutro() {
    var node = el("section", "slide");
    var lastSection = sections[sections.length - 1] || {};
    node.style.setProperty("--accent", lastSection.accent || "#7C2F2C");
    var frame = el("div", "frame");
    var inner = el("div", "outro");

    var mark = el("div", "outro__mark");
    mark.innerHTML = MARK_SVG;
    inner.appendChild(mark);
    inner.appendChild(splitWords(el("h2", "outro__title", brandName)));
    var bits = [restaurant.tagline, restaurant.city].filter(Boolean);
    if (bits.length) inner.appendChild(el("p", "outro__sub", bits.join(" · ")));
    if (restaurant.note) inner.appendChild(el("p", "outro__note", restaurant.note));
    inner.appendChild(el("p", "outro__thanks", "شكرًا لزيارتكم"));

    frame.appendChild(inner);
    node.appendChild(frame);
    addSlide(node, HOLD.outro, { kind: "outro", section: -1 });
  })();

  /* ---------------- أزرار الأقسام ---------------- */

  var tabButtons = sections.map(function (section, index) {
    var tab = el("button", "tab", section.title || "");
    tab.type = "button";
    tab.setAttribute("aria-current", "false");
    tab.addEventListener("click", function () {
      goTo(sectionSlideIndex[index], "manual");
    });
    tabsEl.appendChild(tab);
    return tab;
  });

  /* ---------------- الانتقال ---------------- */

  function goTo(index, source) {
    var total = slides.length;
    var next = ((index % total) + total) % total;
    var previous = slides[state.index];

    if (previous && previous.el !== slides[next].el) {
      previous.el.classList.remove("is-active");
      previous.el.classList.add("is-leaving");
      window.setTimeout(function () { previous.el.classList.remove("is-leaving"); }, 800);
    }

    var current = slides[next];
    current.el.classList.remove("is-leaving");
    current.el.style.setProperty("--hold", current.hold + "ms");
    current.el.classList.add("is-active");

    var accent = current.el.style.getPropertyValue("--accent");
    if (accent) root.style.setProperty("--accent", accent.trim());

    state.index = next;
    state.hold = current.hold;
    state.elapsed = 0;
    progressFill.style.width = "0%";

    tabButtons.forEach(function (tab, tabIndex) {
      tab.setAttribute("aria-current", tabIndex === current.section ? "true" : "false");
    });

    if (announcer) {
      var label = current.el.querySelector(".item__name, .chapter__title, .cover__title, .outro__title");
      announcer.textContent = label ? label.textContent : "";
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
    var path = pauseIcon.querySelector("path");
    path.setAttribute("d", paused ? PLAY_PATH : PAUSE_PATH);
    path.setAttribute("fill", paused ? "currentColor" : "none");
    root.classList.toggle("is-paused", paused);
    if (!paused) state.last = performance.now();
  }

  btnPause.addEventListener("click", function () { setPaused(!state.paused); });
  btnPrev.addEventListener("click", function () { goTo(state.index - 1, "manual"); });
  btnNext.addEventListener("click", function () { goTo(state.index + 1, "manual"); });

  /* ---------------- الحلقة الزمنية ---------------- */

  function frame(now) {
    var delta = now - state.last;
    state.last = now;

    if (!state.paused && !document.hidden) {
      state.elapsed += delta;
      if (state.elapsed >= state.hold) {
        goTo(state.index + 1, "auto");
      } else {
        progressFill.style.width = (state.elapsed / state.hold) * 100 + "%";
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
  }

  if (!fullscreenSupported()) btnFs.hidden = true;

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
          if (sectionSlideIndex[target] != null) {
            event.preventDefault();
            goTo(sectionSlideIndex[target], "manual");
          }
        }
    }
  });

  /* ---------------- السحب على الجوال ---------------- */

  var touchStart = null;

  deck.addEventListener("pointerdown", function (event) {
    if (event.pointerType === "mouse") return;
    touchStart = { x: event.clientX, y: event.clientY };
  });

  deck.addEventListener("pointerup", function (event) {
    if (!touchStart) return;
    var dx = event.clientX - touchStart.x;
    var dy = event.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
    goTo(state.index + (dx < 0 ? 1 : -1), "manual");
  });

  /* ---------------- الساعة ---------------- */

  function tickClock() {
    var now = new Date();
    clockEl.textContent =
      arabicDigits(pad2(now.getHours())) + ":" + arabicDigits(pad2(now.getMinutes()));
  }

  /* ---------------- ارتفاع شريط التحكم ---------------- */

  var hud = document.querySelector(".hud");

  function syncHudHeight() {
    if (!hud) return;
    root.style.setProperty("--hud-h", hud.offsetHeight + "px");
  }

  window.addEventListener("resize", syncHudHeight);
  window.addEventListener("orientationchange", syncHudHeight);

  /* ---------------- تقليل الحركة ---------------- */

  function syncMotionPreference() {
    root.classList.toggle("reduce-motion", reduceMotionQuery.matches);
  }

  if (typeof reduceMotionQuery.addEventListener === "function") {
    reduceMotionQuery.addEventListener("change", syncMotionPreference);
  } else if (typeof reduceMotionQuery.addListener === "function") {
    reduceMotionQuery.addListener(syncMotionPreference);
  }

  /* ---------------- تحميل مسبق للصور ---------------- */

  (function preload() {
    sections.forEach(function (section) {
      (section.items || []).forEach(function (item) {
        if (!item.image) return;
        var img = new Image();
        img.src = item.image;
      });
    });
  })();

  /* ---------------- الإقلاع ---------------- */

  syncMotionPreference();
  tickClock();
  window.setInterval(tickClock, 15000);

  /* رابط لشاشة معيّنة: index.html#3 يفتح على الشاشة الرابعة ويقف عندها */
  var hashIndex = parseInt(String(window.location.hash || "").replace(/[^0-9]/g, ""), 10);
  if (!isNaN(hashIndex)) {
    goTo(hashIndex, "manual");
    setPaused(true);
  } else {
    goTo(0, "init");
  }
  state.last = performance.now();
  window.requestAnimationFrame(frame);

  window.requestAnimationFrame(function () {
    document.body.classList.add("is-ready");
    syncHudHeight();
  });
})();
