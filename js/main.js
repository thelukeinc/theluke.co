/**
 * main.js — interaction controller for Luke Inc
 * ---------------------------------------------------------------------------
 * The site is a static page with one scroll-driven set piece and two small
 * contact utilities. Everything here is plain, dependency-free JavaScript
 * wrapped in an IIFE so nothing leaks into the global scope.
 *
 * What this file does
 *   1. Clones the headline twice so CSS can animate lime/mint glitch ghosts.
 *   2. Drives the intro "unfold": across the intro's scroll runway the grey
 *      sheet fades to ink, the headline rows slide in, the status/aside/cue
 *      fade at their own beats, and two state classes switch the glitch CSS:
 *        .is-grey      → bottom-edge glitch on the still-blank grey page
 *        .is-unfolded  → the hero's full glitch show once fully unfolded
 *   3. Applies a light parallax offset to elements marked with [data-speed].
 *   4. Reveals [data-reveal] blocks the first time they scroll into view.
 *   5. Turns the contact form into a validated, pre-filled mailto: hand-off
 *      (no backend), trimming whitespace-only answers before checking. A
 *      mailto form action covers visitors without JavaScript.
 *   6. Wires the "Copy" button next to the email address (Clipboard API with
 *      a legacy fallback and a screen-reader status announcement).
 *   7. Plays a one-off glitch title card when the page first loads.
 *
 * Motion preferences
 *   With `prefers-reduced-motion: reduce` the page boots straight into its
 *   unfolded, static state: no scroll runway, no glitch classes, no parallax,
 *   no load-in card and reveal blocks are shown immediately. If the preference
 *   changes while the page is open, the layout re-measures and repaints in place.
 *
 * License: MIT — see LICENSE and README.md.
 */

(() => {
  "use strict";

  /**
   * Drop boot-only enhancement classes (and any half-built card) so the
   * static no-JS styles in css/style.css (section 16) take over instead of
   * leaving the hero or contact intro hidden. Safe to call more than once.
   * Uses plain DOM lookups so it still works if a top-level error fires
   * before the cached references below are set up.
   */
  const failOpenToStaticPage = () => {
    const bootCard = document.querySelector(".boot");
    if (bootCard) bootCard.remove();

    document.documentElement.classList.remove("js", "is-booting");

    const stage = document.querySelector(".intro__stage");
    if (stage) stage.classList.remove("is-unfolded", "is-grey");

    const nav = document.querySelector(".nav");
    if (nav) nav.classList.remove("is-hidden");

    // Clear any inline scroll-state styles already painted before the error
    // (opacity on the aside/status/index, transforms on the headline/ghost,
    // the sheet colour) so the static no-JS rules are not overridden.
    document
      .querySelectorAll(
        ".intro__sheet, .intro__glow, .intro__title, .intro__line-inner, " +
          ".intro__top, .intro__aside, .intro__cue, .intro__index, " +
          ".progress__bar, [data-speed]"
      )
      .forEach((element) => {
        element.removeAttribute("style");
      });
  };

  // While main.js is starting up, an uncaught top-level error (for example a
  // missing browser API before the boot try/catch) fails open to the static
  // page. The listener is removed once boot completes successfully.
  window.addEventListener("error", failOpenToStaticPage);

  /* -------------------------------------------------------------------------
   * Pure helpers
   * ---------------------------------------------------------------------- */

  /** Return the first element matching `selector` within `scope`. */
  const select = (selector, scope = document) => scope.querySelector(selector);

  /** Return every element matching `selector` within `scope`, as an array. */
  const selectAll = (selector, scope = document) =>
    [...scope.querySelectorAll(selector)];

  /** Clamp `value` to the inclusive range [min, max]. */
  const clamp = (value, min = 0, max = 1) =>
    Math.min(max, Math.max(min, value));

  /**
   * Smoothstep interpolation: returns 0 below `edgeStart`, 1 above `edgeEnd`,
   * and an S-curve ease between the two.
   */
  const smoothstep = (edgeStart, edgeEnd, value) => {
    const t = clamp((value - edgeStart) / (edgeEnd - edgeStart));
    return t * t * (3 - 2 * t);
  };

  /** Ease-out cubic: quick start, gentle settle. `progress` runs 0 → 1. */
  const easeOutCubic = (progress) => 1 - Math.pow(1 - progress, 3);

  /**
   * Blend two RGB channel arrays (e.g. [r, g, b]) by `amount` (0 → 1) and
   * return a CSS `rgb(...)` colour string.
   */
  const mixColor = (fromRgb, toRgb, amount) =>
    `rgb(${fromRgb
      .map((channel, index) =>
        Math.round(channel + (toRgb[index] - channel) * amount)
      )
      .join(", ")})`;

  /* -------------------------------------------------------------------------
   * Constants & intro timeline
   * ---------------------------------------------------------------------- */

  /** Page colours the grey sheet blends between while unfolding. */
  const GREY_RGB = [167, 166, 161];
  const INK_RGB = [17, 17, 16];

  /**
   * Beats of the intro unfold, expressed as scroll progress from 0 (top of the
   * grey page) to 1 (end of the intro's scroll runway). Each pair is
   * [start, end] for smoothstep easing. Tweak these to retime the unfold.
   */
  const TIMELINE = {
    darken: [0.06, 0.36], // grey sheet blends into dark ink
    statusReveal: [0.36, 0.56], // "Online" status fades in
    asideReveal: [0.46, 0.66], // tagline + "Start a project" fade in
    cueFadeOut: [0.18, 0.3], // "Scroll to unfold" cue fades away
    indexReveal: [0.25, 0.42], // "01 / 02" counter fades in
    headlineRows: [
      // one entry per .intro__line, top to bottom
      { appear: 0.18, settle: 0.42 }, // "Always"
      { appear: 0.23, settle: 0.47 }, // "Thinking...."
    ],
    unfoldedAt: 0.9, // ≥ this → .is-unfolded on .intro__stage (hero glitch show)
    greyUntil: 0.24, // < this → .is-grey on .intro__stage (bottom-edge glitch)
  };

  /** Suffixes for the two ghost headline copies (lime "a", mint "b"). */
  const GLITCH_VARIANTS = ["a", "b"];

  /**
   * Load-in title card timing. `fadeMs` is slightly longer than the 0.55s CSS
   * opacity transition so the card is never removed mid-fade. `skipFadeMs`
   * matches the faster 0.25s fade used when a visitor interacts.
   */
  const LOAD_IN_TIMING = { holdMs: 2400, fadeMs: 650, skipFadeMs: 300 };

  /* -------------------------------------------------------------------------
   * Reduced-motion preference & cached DOM references
   * ---------------------------------------------------------------------- */

  const reducedMotionQuery = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );
  let prefersReducedMotion = reducedMotionQuery.matches;

  const introSection = select("#intro");
  const introStage = select(".intro__stage");
  const sheetLayer = select(".intro__sheet");
  const glowLayer = select(".intro__glow");
  const headline = select(".intro__title");
  const headlineLines = selectAll(".intro__line-inner"); // original rows only
  const statusRow = select(".intro__top");
  const asideBlock = select(".intro__aside");
  const scrollCue = select(".intro__cue");
  const sectionIndex = select(".intro__index");
  const progressBar = select(".progress__bar");
  const siteNav = select(".nav");

  /** Elements with [data-speed], measured once per layout pass. */
  const parallaxItems = selectAll("[data-speed]").map((element) => ({
    element,
    speed: parseFloat(element.dataset.speed) || 0,
    top: 0,
    height: 0,
  }));

  /* -------------------------------------------------------------------------
   * Scroll-state bookkeeping
   * ---------------------------------------------------------------------- */

  let introTopOffset = 0; // document Y of #intro's top edge
  let scrollRunway = 1; // px scrolled between grey page (0) and unfolded (1)
  let maxScrollableY = 1; // px of total scrollable document height
  let lastScrollY = window.scrollY;
  let updateQueued = false;

  /* -------------------------------------------------------------------------
   * Headline glitch ghosts
   * ---------------------------------------------------------------------- */

  /**
   * Clone the two headline rows twice inside `.intro__title` so CSS can slice
   * and offset them as lime/mint ghosts when unfolded. Clones are decorative
   * (aria-hidden) and inherit no scripts or ids.
   */
  function createHeadlineGlitchClones() {
    if (!headline) return;

    GLITCH_VARIANTS.forEach((variant) => {
      const ghostLayer = document.createElement("span");
      ghostLayer.className = `intro__glitch intro__glitch--${variant}`;
      ghostLayer.setAttribute("aria-hidden", "true");

      headlineLines.forEach((line) => {
        const headlineRow = line.closest(".intro__line");
        if (headlineRow) ghostLayer.append(headlineRow.cloneNode(true));
      });

      headline.append(ghostLayer);
    });
  }

  /* -------------------------------------------------------------------------
   * Layout measurement & painting
   * ---------------------------------------------------------------------- */

  /**
   * Measure everything that depends on layout, fonts or viewport size, then
   * repaint. Runs once on boot and again on resize or a reduced-motion change.
   */
  function measureLayout() {
    // A failed boot fails open to the static no-JS page; stop driving its
    // scroll styles so late font/resize callbacks cannot re-hide content.
    if (!document.documentElement.classList.contains("js")) return;

    const scrollY = window.scrollY;

    // Clear parallax transforms first so measurements are untransformed.
    parallaxItems.forEach((item) => {
      item.element.style.transform = "none";
    });

    const stageHeight = introStage.offsetHeight;
    introTopOffset = introSection.getBoundingClientRect().top + scrollY;
    scrollRunway = Math.max(1, introSection.offsetHeight - stageHeight);
    maxScrollableY = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );

    parallaxItems.forEach((item) => {
      const rect = item.element.getBoundingClientRect();
      item.top = rect.top + scrollY;
      item.height = rect.height;
    });

    renderScrollState();
  }

  /**
   * Paint the page for the current scroll position: progress bar, nav retreat,
   * unfold progress, headline/aside/status/cue/index reveals, glitch state
   * classes and parallax offsets. Called via scheduleUpdate() on scroll.
   */
  function renderScrollState() {
    if (!document.documentElement.classList.contains("js")) return;

    const scrollY = window.scrollY;

    progressBar.style.transform = `scaleX(${clamp(
      scrollY / maxScrollableY
    )})`;

    // The nav tucks away while reading downwards, and returns near the top,
    // on any upward scroll, or while one of its links holds keyboard focus.
    if (!siteNav.contains(document.activeElement)) {
      if (scrollY < 80 || scrollY < lastScrollY - 4) {
        siteNav.classList.remove("is-hidden");
      } else if (scrollY > lastScrollY + 4) {
        siteNav.classList.add("is-hidden");
      }
    }
    lastScrollY = scrollY;

    // ---- Unfold progress: 0 = blank grey page, 1 = unfolded hero ----
    const unfoldProgress = prefersReducedMotion
      ? 1
      : clamp((scrollY - introTopOffset) / scrollRunway);
    const darkness = smoothstep(...TIMELINE.darken, unfoldProgress);

    sheetLayer.style.backgroundColor = mixColor(
      GREY_RGB,
      INK_RGB,
      darkness
    );
    glowLayer.style.opacity = String(1 - darkness * 0.92);

    // Headline rows rise and fade in one after another (CSS reads --lp).
    headlineLines.forEach((line, index) => {
      const timing =
        TIMELINE.headlineRows[index] ??
        TIMELINE.headlineRows[TIMELINE.headlineRows.length - 1];
      const rowProgress = prefersReducedMotion
        ? 1
        : easeOutCubic(
            clamp(
              (unfoldProgress - timing.appear) / (timing.settle - timing.appear)
            )
          );
      line.style.setProperty("--lp", rowProgress.toFixed(4));
    });

    const statusProgress = prefersReducedMotion
      ? 1
      : smoothstep(...TIMELINE.statusReveal, unfoldProgress);
    statusRow.style.opacity = statusProgress.toFixed(3);
    statusRow.style.transform = `translateY(${((1 - statusProgress) * 12).toFixed(2)}px)`;

    const asideProgress = prefersReducedMotion
      ? 1
      : smoothstep(...TIMELINE.asideReveal, unfoldProgress);
    asideBlock.style.opacity = asideProgress.toFixed(3);
    asideBlock.style.transform = `translateY(${((1 - asideProgress) * 16).toFixed(2)}px)`;

    scrollCue.style.opacity = prefersReducedMotion
      ? "0"
      : (1 - smoothstep(...TIMELINE.cueFadeOut, unfoldProgress)).toFixed(3);
    sectionIndex.style.opacity = prefersReducedMotion
      ? "1"
      : smoothstep(...TIMELINE.indexReveal, unfoldProgress).toFixed(3);
    headline.style.transform = prefersReducedMotion
      ? "none"
      : `translate3d(0, ${(-unfoldProgress * 3).toFixed(2)}vh, 0)`;

    // ---- State classes consumed by the glitch styles in css/style.css ----
    // .is-unfolded → hero glitch show (ghost slices, bars, scanlines, dots)
    // .is-grey     → bottom-edge glitch while the page is still blank grey
    introStage.classList.toggle(
      "is-unfolded",
      !prefersReducedMotion && unfoldProgress > TIMELINE.unfoldedAt
    );
    introStage.classList.toggle(
      "is-grey",
      !prefersReducedMotion && unfoldProgress < TIMELINE.greyUntil
    );

    if (prefersReducedMotion) return;

    // ---- Gentle vertical parallax (the faint "Hello" ghost in contact) ----
    parallaxItems.forEach((item) => {
      const viewportCenter = scrollY + window.innerHeight / 2;
      const elementCenter = item.top + item.height / 2;
      const offset = (elementCenter - viewportCenter) * item.speed;
      item.element.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
    });
  }

  /** Queue one renderScrollState() call for the next animation frame. */
  function scheduleUpdate() {
    if (updateQueued) return;
    updateQueued = true;
    requestAnimationFrame(() => {
      updateQueued = false;
      renderScrollState();
    });
  }

  /* -------------------------------------------------------------------------
   * Scroll-reveal blocks
   * ---------------------------------------------------------------------- */

  /**
   * Add .is-in to each [data-reveal] block the first time it enters the
   * viewport. Without IntersectionObserver, or with reduced motion, blocks
   * are marked visible immediately.
   */
  function initRevealAnimations() {
    const revealElements = selectAll("[data-reveal]");

    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
      revealElements.forEach((element) => element.classList.add("is-in"));
      return;
    }

    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          revealObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" }
    );

    revealElements.forEach((element) => revealObserver.observe(element));
  }

  /* -------------------------------------------------------------------------
   * Load-in title card
   * ---------------------------------------------------------------------- */

  /**
   * Build and play a one-off glitch card on first arrival: a grey overlay with
   * the headline (hidden for the first fraction of a second) snapping into
   * view, then fading back to the blank page. Skipped for reduced motion, deep
   * links and restored scroll positions. Any scroll, key press or pointer
   * drops the title immediately so it cannot linger over the unfolding hero;
   * the card itself absorbs pointer input while it is up, so a click can only
   * dismiss the card and never activates a link hidden underneath it.
   *
   * The inline head script's .is-booting class, plus the CSS rules in
   * style.css (section 17), keep the real hero headline hidden for the whole
   * load-in window until this card has been removed (or skipped at boot).
   */
  function initLoadIn() {
    const shouldSkipLoadIn =
      !headline ||
      prefersReducedMotion ||
      Boolean(window.location.hash) ||
      window.scrollY > 2;

    if (shouldSkipLoadIn) {
      document.documentElement.classList.remove("is-booting");
      return;
    }

    const card = document.createElement("div");
    card.className = "boot";
    card.setAttribute("aria-hidden", "true");

    const scanlines = document.createElement("div");
    scanlines.className = "boot__scanlines";

    const scanBand = document.createElement("div");
    scanBand.className = "boot__scan";

    const glitchBars = document.createElement("div");
    glitchBars.className = "boot__bars";
    for (let index = 0; index < 3; index += 1) {
      glitchBars.append(document.createElement("span"));
    }

    // Copy only the inner markup into a plain div: the card is decorative, so
    // it must not add a second <h1> to the document outline.
    const title = document.createElement("div");
    title.className = "intro__title boot__title";
    title.innerHTML = headline.innerHTML;

    card.append(scanlines, scanBand, glitchBars, title);
    document.body.append(card);

    const dismissEvents = [
      "scroll",
      "wheel",
      "touchstart",
      "pointerdown",
      "keydown",
    ];
    let dismissalTimer = 0;
    let removalTimer = 0;
    let hasStartedLeaving = false;
    let hasSkipped = false;

    /** Remove the card and every listener/timer that kept it alive. */
    const removeCard = () => {
      window.clearTimeout(dismissalTimer);
      window.clearTimeout(removalTimer);
      dismissEvents.forEach((eventName) => {
        window.removeEventListener(eventName, skipCard);
      });
      document.documentElement.classList.remove("is-booting");
      card.remove();
    };

    /**
     * Start the hand-off. A normal hand-off fades everything together; an
     * interaction (`skipped`) also hides the title and glitch layers at once
     * and uses the faster veil fade, so the card's headline can never overlap
     * the unfolded hero when the visitor scrolls immediately.
     */
    const startLeaving = (skipped) => {
      if (!card.isConnected) return;

      if (!hasStartedLeaving) {
        hasStartedLeaving = true;
        window.clearTimeout(dismissalTimer);
        card.classList.add("is-leaving");
      }

      if (skipped && !hasSkipped) {
        hasSkipped = true;
        window.clearTimeout(removalTimer);
        card.classList.add("is-skipped");
        removalTimer = window.setTimeout(removeCard, LOAD_IN_TIMING.skipFadeMs);
      } else if (!hasSkipped) {
        removalTimer = window.setTimeout(removeCard, LOAD_IN_TIMING.fadeMs);
      }
    };

    /** Normal timed hand-off after the card has held for its full beat. */
    const dismissCard = () => startLeaving(false);

    /** Immediate hand-off triggered by scrolling, a key press or a pointer. */
    const skipCard = () => startLeaving(true);

    dismissEvents.forEach((eventName) => {
      window.addEventListener(eventName, skipCard, { passive: true });
    });

    // Hold the settled headline through its glitch beats, then hand over to
    // the blank grey page (or let an interaction dismiss it sooner).
    dismissalTimer = window.setTimeout(dismissCard, LOAD_IN_TIMING.holdMs);
  }

  /* -------------------------------------------------------------------------
   * Contact form (mailto hand-off, no backend)
   * ---------------------------------------------------------------------- */

  /**
   * On submit, trim the fields, let the browser validate them, then compose a
   * pre-filled email (subject + body) and open it in the visitor's default
   * mail app. Trimming before reportValidity() stops whitespace-only input
   * from passing `required` and producing an empty name or message.
   */
  function initContactForm() {
    const form = select(".contact__form");
    const statusMessage = select(".contact__form-status");
    if (!form) return;

    const fields = [...form.querySelectorAll("input, textarea")];

    // A stale "Opening your email app…" note shouldn't linger while editing.
    form.addEventListener("input", () => {
      statusMessage.textContent = "";
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      fields.forEach((field) => {
        field.value = field.value.trim();
      });
      if (!form.reportValidity()) return;

      const formData = new FormData(form);
      const name = String(formData.get("name") || "");
      const email = String(formData.get("email") || "");
      const project = String(formData.get("project") || "");

      const subject = encodeURIComponent(`Project enquiry — ${name}`);
      const body = encodeURIComponent(`${project}\n\n— ${name}\n${email}`);

      statusMessage.textContent = "Opening your email app…";
      window.location.href = `mailto:hello@theluke.co?subject=${subject}&body=${body}`;
    });
  }

  /* -------------------------------------------------------------------------
   * Copy-email button
   * ---------------------------------------------------------------------- */

  /**
   * Copy `text` using the async Clipboard API when it is available and
   * permitted, otherwise fall back to a scratch textarea with execCommand
   * (for insecure origins or older browsers). Returns true when a copy was
   * reported as successful and restores keyboard focus to `focusTarget`.
   */
  async function copyText(text, focusTarget) {
    if (
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Denied or unavailable in this context: try the legacy path.
      }
    }

    if (typeof document.execCommand !== "function") return false;

    const scratch = document.createElement("textarea");
    scratch.value = text;
    scratch.setAttribute("readonly", "");
    scratch.setAttribute("aria-hidden", "true");
    scratch.tabIndex = -1;
    scratch.style.position = "fixed";
    scratch.style.top = "0";
    scratch.style.left = "-9999px";
    scratch.style.opacity = "0";
    scratch.style.fontSize = "16px";
    document.body.append(scratch);

    let copied = false;
    try {
      scratch.focus({ preventScroll: true });
      scratch.select();
      scratch.setSelectionRange(0, text.length);
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    } finally {
      scratch.remove();
      focusTarget.focus({ preventScroll: true });
    }
    return copied;
  }

  /**
   * Copy the address stored in `data-copy` to the clipboard, briefly confirm
   * the result in the button label and in a visually hidden live region, then
   * restore the original label after two seconds. Rapid repeat clicks use a
   * request token and reset timer so an older click can never overwrite the
   * newest result.
   */
  function initCopyEmailButton() {
    const copyButton = select("[data-copy]");
    if (!copyButton) return;

    const copyStatus = select("[data-copy-status]");
    const originalLabel = copyButton.textContent;
    let resetTimer = 0;
    let latestRequest = 0;

    copyButton.addEventListener("click", async () => {
      const requestId = (latestRequest += 1);
      if (copyStatus) copyStatus.textContent = "";

      const copied = await copyText(copyButton.dataset.copy || "", copyButton);
      if (requestId !== latestRequest) return; // a newer click owns the label

      copyButton.textContent = copied ? "Copied" : "Copy failed";
      if (copyStatus) {
        copyStatus.textContent = copied
          ? "Email address copied to the clipboard."
          : "Couldn’t copy the email address. Copy hello@theluke.co manually.";
      }

      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        copyButton.textContent = originalLabel;
        if (copyStatus) copyStatus.textContent = "";
      }, 2000);
    });
  }

  /* -------------------------------------------------------------------------
   * Boot
   * ---------------------------------------------------------------------- */

  try {
    createHeadlineGlitchClones();

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", () => {
      requestAnimationFrame(measureLayout);
    });

    // Reveal the nav as soon as keyboard focus enters it; otherwise a nav
    // hidden by scrolling down would hold focus off-screen.
    siteNav.addEventListener("focusin", () => {
      siteNav.classList.remove("is-hidden");
    });

    reducedMotionQuery.addEventListener("change", (event) => {
      prefersReducedMotion = event.matches;
      measureLayout();
    });

    initRevealAnimations();
    initContactForm();
    initCopyEmailButton();

    // Measure the page and paint the initial scroll state before the load-in
    // card is appended, so any setup error lands in the fail-open catch below
    // without leaving an orphaned card or its interaction listeners behind.
    measureLayout();
    initLoadIn();

    // Re-measure once web fonts arrive so progress and parallax use final layout.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measureLayout, () => {});
    }

    window.removeEventListener("error", failOpenToStaticPage);
  } catch (error) {
    // Fail open: if a boot step throws (for example on a browser missing a
    // required API), failOpenToStaticPage() drops the enhancement classes and
    // card so the static no-JS fallback is shown instead of hidden content,
    // then rethrow so the failure is still visible in the console.
    failOpenToStaticPage();
    throw error;
  }
})();
