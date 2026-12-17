(function () {
  "use strict";

  var SHOWCASE = ".dbd-showcase";
  var TRIGGER = ".dbd-zoom-trigger";
  var IMAGE = "figure img";
  var dialog = null;
  var layout = null;
  var stage = null;
  var figure = null;
  var image = null;
  var caption = null;
  var counter = null;
  var closeButton = null;
  var prevButton = null;
  var nextButton = null;
  var items = [];
  var current = 0;
  var opener = null;
  var activeContainer = null;
  var pointerStart = null;
  var preloaded = {};

  var ICON_CLOSE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICON_PREV = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  var ICON_NEXT = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
  var ICON_ZOOM = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';

  function clean(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function t(source) {
    var i18n = window.YouthseikoI18n;
    return i18n && typeof i18n.translate === "function" ? i18n.translate(source) : source;
  }

  function captionFor(img) {
    var holder = img.closest("figure");
    var node = holder ? holder.querySelector("figcaption") : null;
    var text = node ? clean(node.textContent) : "";
    return text || clean(img.getAttribute("alt"));
  }

  function collect(container) {
    return Array.prototype.slice.call(container.querySelectorAll(IMAGE)).map(function (img) {
      return {
        source: img.currentSrc || img.getAttribute("src") || img.src,
        alt: img.getAttribute("alt") || "",
        caption: captionFor(img),
        width: img.getAttribute("width"),
        height: img.getAttribute("height")
      };
    });
  }

  function preload(source) {
    if (!source || preloaded[source]) return;
    preloaded[source] = true;
    var loader = new Image();
    loader.src = source;
  }

  function buildDialog() {
    if (dialog) return dialog;

    dialog = document.createElement("dialog");
    dialog.className = "dbd-carousel";
    dialog.id = "dbd-carousel";
    dialog.setAttribute("data-no-i18n", "");
    dialog.setAttribute("aria-label", t("Galerie d'images"));

    layout = document.createElement("div");
    layout.className = "dbd-carousel__layout";

    var bar = document.createElement("div");
    bar.className = "dbd-carousel__bar";

    counter = document.createElement("p");
    counter.className = "dbd-carousel__counter";
    counter.setAttribute("aria-live", "polite");
    counter.setAttribute("aria-atomic", "true");

    closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "dbd-carousel__close";
    closeButton.setAttribute("aria-label", t("Fermer l'aperçu"));
    closeButton.innerHTML = ICON_CLOSE;

    bar.appendChild(counter);
    bar.appendChild(closeButton);

    stage = document.createElement("div");
    stage.className = "dbd-carousel__stage";

    prevButton = document.createElement("button");
    prevButton.type = "button";
    prevButton.className = "dbd-carousel__nav dbd-carousel__nav--prev";
    prevButton.setAttribute("aria-label", t("Image précédente"));
    prevButton.innerHTML = ICON_PREV;

    figure = document.createElement("figure");
    figure.className = "dbd-carousel__figure";

    image = document.createElement("img");
    image.className = "dbd-carousel__img";
    image.decoding = "async";
    image.draggable = false;

    caption = document.createElement("figcaption");
    caption.className = "dbd-carousel__caption";

    figure.appendChild(image);
    figure.appendChild(caption);

    nextButton = document.createElement("button");
    nextButton.type = "button";
    nextButton.className = "dbd-carousel__nav dbd-carousel__nav--next";
    nextButton.setAttribute("aria-label", t("Image suivante"));
    nextButton.innerHTML = ICON_NEXT;

    stage.appendChild(prevButton);
    stage.appendChild(figure);
    stage.appendChild(nextButton);

    layout.appendChild(bar);
    layout.appendChild(stage);
    dialog.appendChild(layout);
    document.body.appendChild(dialog);

    closeButton.addEventListener("click", closeDialog);
    prevButton.addEventListener("click", function () { show(current - 1); });
    nextButton.addEventListener("click", function () { show(current + 1); });

    dialog.addEventListener("click", function (event) {
      if (event.target === dialog || event.target === layout || event.target === stage || event.target === figure) {
        closeDialog();
      }
    });
    dialog.addEventListener("keydown", onKeyDown);
    dialog.addEventListener("close", onClosed);

    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointerup", onPointerUp);
    stage.addEventListener("pointercancel", function () { pointerStart = null; });

    return dialog;
  }

  function show(index) {
    if (!items.length) return;
    current = ((index % items.length) + items.length) % items.length;
    var item = items[current];
    var single = items.length < 2;

    figure.classList.remove("is-entering");
    void figure.offsetWidth;

    image.setAttribute("src", item.source);
    image.setAttribute("alt", item.alt);
    if (item.width && item.height) {
      image.setAttribute("width", item.width);
      image.setAttribute("height", item.height);
    } else {
      image.removeAttribute("width");
      image.removeAttribute("height");
    }

    if (item.caption) {
      caption.textContent = item.caption;
      caption.hidden = false;
    } else {
      caption.textContent = "";
      caption.hidden = true;
    }

    counter.textContent = (current + 1) + " / " + items.length;
    prevButton.hidden = single;
    nextButton.hidden = single;
    figure.classList.add("is-entering");

    if (!single) {
      preload(items[(current + 1) % items.length].source);
      preload(items[(current - 1 + items.length) % items.length].source);
    }
  }

  function openDialog() {
    document.body.classList.add("dbd-carousel-open");
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    closeButton.focus();
  }

  function closeDialog() {
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else if (dialog.hasAttribute("open")) {
      dialog.removeAttribute("open");
      onClosed();
    }
  }

  function onClosed() {
    document.body.classList.remove("dbd-carousel-open");
    pointerStart = null;
    image.removeAttribute("src");
    image.removeAttribute("alt");
    items = [];
    current = 0;
    activeContainer = null;
    if (opener && typeof opener.focus === "function") {
      opener.focus({ preventScroll: true });
    }
    opener = null;
  }

  function focusable() {
    return [closeButton, prevButton, nextButton].filter(function (button) {
      return !button.hidden && button.getClientRects().length > 0;
    });
  }

  function onKeyDown(event) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      show(current - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      show(current + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      show(0);
    } else if (event.key === "End") {
      event.preventDefault();
      show(items.length - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeDialog();
    } else if (event.key === "Tab") {
      var buttons = focusable();
      if (!buttons.length) return;
      var first = buttons[0];
      var last = buttons[buttons.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function onPointerDown(event) {
    if (event.pointerType === "mouse" || event.target.closest("button")) return;
    pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event) {
    if (!pointerStart || pointerStart.id !== event.pointerId) return;
    var dx = event.clientX - pointerStart.x;
    var dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy)) return;
    show(current + (dx < 0 ? 1 : -1));
  }

  function openFrom(trigger) {
    if (dialog && dialog.open) return;
    var container = trigger.closest(SHOWCASE);
    if (!container) return;
    var triggers = Array.prototype.slice.call(container.querySelectorAll(TRIGGER));
    var index = triggers.indexOf(trigger);
    var list = collect(container);
    if (index < 0 || !list.length) return;

    items = list;
    opener = trigger;
    activeContainer = container;
    buildDialog();
    show(index);
    openDialog();
  }

  function localizeDialog() {
    if (!dialog) return;
    dialog.setAttribute("aria-label", t("Galerie d'images"));
    closeButton.setAttribute("aria-label", t("Fermer l'aperçu"));
    prevButton.setAttribute("aria-label", t("Image précédente"));
    nextButton.setAttribute("aria-label", t("Image suivante"));
    if (dialog.open && activeContainer) {
      var list = collect(activeContainer);
      if (list.length) {
        items = list;
        show(Math.min(current, list.length - 1));
      }
    }
  }

  function enhance(container) {
    Array.prototype.slice.call(container.querySelectorAll(IMAGE)).forEach(function (img) {
      if (img.closest(TRIGGER) || img.closest(".dbd-carousel")) return;
      var holder = img.closest("figure");
      if (!holder) return;

      var button = document.createElement("button");
      button.type = "button";
      button.className = "dbd-zoom-trigger";

      holder.insertBefore(button, img);
      button.appendChild(img);

      var badge = document.createElement("span");
      badge.className = "dbd-zoom-badge";
      badge.setAttribute("aria-hidden", "true");
      badge.innerHTML = ICON_ZOOM;

      var label = document.createElement("span");
      label.className = "dbd-zoom-label";
      label.textContent = "Agrandir l'image";

      button.appendChild(badge);
      button.appendChild(label);
      button.addEventListener("click", function (event) {
        event.preventDefault();
        openFrom(button);
      });
    });
  }

  function init() {
    Array.prototype.slice.call(document.querySelectorAll(SHOWCASE)).forEach(enhance);
    document.addEventListener("youthseiko:language-change", localizeDialog);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
