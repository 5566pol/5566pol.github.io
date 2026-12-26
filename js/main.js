(() => {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // =========================================================================
  // 1. Tactical Magnetic Corner-Bracket Cursor + Headline Invert Spotlight
  // =========================================================================
  const cursorReticle = document.getElementById("cursor-reticle");
  const cursorDot = document.getElementById("cursor-dot");
  const cursorInvertSpot = document.getElementById("cursor-invert-spot");
  const INTERACTIVE_SELECTOR = 'a, button, [role="button"], input, select, summary';
  const DARK_TARGET_SELECTOR = ".pill-btn-dark, .nav-cta";
  const TEXT_INVERT_SELECTOR = "[data-cursor-invert]";

  let clearCursorLock = () => {};

  if (finePointer && cursorReticle && cursorDot && cursorInvertSpot) {
    document.documentElement.classList.add("has-custom-cursor");

    const IDLE_SIZE = 28;
    let mouseX = -100;
    let mouseY = -100;
    let retX = -100;
    let retY = -100;
    let retW = IDLE_SIZE;
    let retH = IDLE_SIZE;
    let retAngle = 0;
    let lockAngleTarget = 0;
    let spotX = -100;
    let spotY = -100;

    let visible = false;
    let lockedEl = null;
    let isReturning = false;
    let isTextInvert = false;
    let isPressed = false;
    let lastTs = 0;

    clearCursorLock = () => {
      if (lockedEl) isReturning = true;
      lockedEl = null;
      isTextInvert = false;
      cursorReticle.classList.remove("is-locked");
      cursorDot.classList.remove("is-on-dark");
      cursorInvertSpot.classList.remove("is-visible");
    };

    const hideCursor = () => {
      visible = false;
      isPressed = false;
      isReturning = false;
      clearCursorLock();
      cursorReticle.classList.remove("is-visible");
      cursorDot.classList.remove("is-visible");
    };

    const getLockPadding = (el) => {
      if (el.classList.contains("dot-btn")) return { x: 2, y: 2 };
      if (el.classList.contains("stage-corner-toggle")) return { x: 4, y: 4 };
      if (el.classList.contains("brand-mark")) return { x: 8, y: 3 };
      if (el.classList.contains("nav-link")) return { x: 4, y: 2 };
      if (el.classList.contains("p4-github-link")) return { x: 5, y: 3 };
      if (el.classList.contains("repo-card")) return { x: 6, y: 6 };
      if (el.classList.contains("float-cube")) return { x: 6, y: 6 };
      return { x: 6, y: 5 };
    };

    document.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      mouseX = e.clientX;
      mouseY = e.clientY;

      if (!visible) {
        visible = true;
        retX = mouseX;
        retY = mouseY;
        spotX = mouseX;
        spotY = mouseY;
      }

      // Precision center dot tracks exact mouse tip with zero lag
      cursorDot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;

      const targetEl = e.target instanceof Element ? e.target : null;
      const rawInteractive = targetEl?.closest(INTERACTIVE_SELECTOR) ?? null;
      const interactiveEl = rawInteractive?.classList.contains("repo-card-link")
        ? (rawInteractive.closest(".repo-card") ?? rawInteractive)
        : rawInteractive;
      const hitInvertText = !interactiveEl && Boolean(targetEl?.closest(TEXT_INVERT_SELECTOR));

      // Handle magnetic lock-on transition
      if (interactiveEl && interactiveEl !== lockedEl) {
        lockedEl = interactiveEl;
        isReturning = false;
        // Snap to nearest multiple of 180° so width/height orientation is never swapped and rotation arc is minimal
        lockAngleTarget = Math.round(retAngle / 180) * 180;
        cursorReticle.classList.add("is-locked");
      } else if (!interactiveEl && lockedEl) {
        lockedEl = null;
        isReturning = true;
        cursorReticle.classList.remove("is-locked");
      }

      isTextInvert = hitInvertText;

      cursorDot.classList.toggle("is-on-dark", Boolean(interactiveEl?.matches(DARK_TARGET_SELECTOR)));
      cursorReticle.classList.toggle("is-visible", visible && !isTextInvert);
      cursorDot.classList.toggle("is-visible", visible && !isTextInvert);
      cursorInvertSpot.classList.toggle("is-visible", visible && isTextInvert);

      // Feed normalized screen coordinates to the 3D Minecraft character on Pages 2, 3 & 4!
      if (mcStage && currentPage >= 1) {
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        mcStage.setPointerNormalized(nx, ny);
      }
    }, { passive: true });

    document.addEventListener("pointerdown", () => {
      isPressed = true;
    }, { passive: true });

    document.addEventListener("pointerup", () => {
      isPressed = false;
    }, { passive: true });

    document.addEventListener("mouseleave", hideCursor);
    window.addEventListener("blur", hideCursor);

    const cursorLoop = (ts) => {
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;

      if (visible) {
        // 1. Update magnetic corner-bracket reticle
        let tx = mouseX;
        let ty = mouseY;
        let tw = isPressed ? IDLE_SIZE - 5 : IDLE_SIZE;
        let th = isPressed ? IDLE_SIZE - 5 : IDLE_SIZE;

        if (lockedEl && lockedEl.isConnected) {
          const rect = lockedEl.getBoundingClientRect();
          const pad = getLockPadding(lockedEl);
          const pressShrink = isPressed ? 4 : 0;
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          // Subtle tactile micro-pull toward cursor inside locked target
          const pullX = Math.max(-2.5, Math.min(2.5, (mouseX - cx) * 0.06));
          const pullY = Math.max(-2.5, Math.min(2.5, (mouseY - cy) * 0.08));
          tx = cx + pullX;
          ty = cy + pullY;
          tw = Math.max(20, rect.width + pad.x * 2 - pressShrink);
          th = Math.max(20, rect.height + pad.y * 2 - pressShrink);

          const angleAlpha = reducedMotion ? 1 : 1 - Math.exp(-20 * dt);
          retAngle += (lockAngleTarget - retAngle) * angleAlpha;
        } else {
          // Gentle continuous spin when free-moving (disabled under reduced-motion)
          if (!reducedMotion) {
            retAngle = (retAngle + 44 * dt) % 360;
          } else {
            retAngle = 0;
          }
        }

        if (lockedEl || isReturning) {
          const posAlpha = reducedMotion ? 1 : 1 - Math.exp(-(lockedEl ? 22 : 28) * dt);
          const sizeAlpha = reducedMotion ? 1 : 1 - Math.exp(-22 * dt);
          retX += (tx - retX) * posAlpha;
          retY += (ty - retY) * posAlpha;
          retW += (tw - retW) * sizeAlpha;
          retH += (th - retH) * sizeAlpha;

          if (isReturning && Math.hypot(tx - retX, ty - retY) < 0.8 && Math.abs(tw - retW) < 0.8 && Math.abs(th - retH) < 0.8) {
            retX = tx;
            retY = ty;
            retW = tw;
            retH = th;
            isReturning = false;
          }
        } else {
          // Strictly concentric with center dot during free movement (zero drift even on fast flicks!)
          retX = tx;
          retY = ty;
          const sizeAlpha = reducedMotion ? 1 : 1 - Math.exp(-24 * dt);
          retW += (tw - retW) * sizeAlpha;
          retH += (th - retH) * sizeAlpha;
        }

        cursorReticle.style.width = `${retW.toFixed(1)}px`;
        cursorReticle.style.height = `${retH.toFixed(1)}px`;
        cursorReticle.style.transform =
          `translate3d(${(retX - retW / 2).toFixed(2)}px, ${(retY - retH / 2).toFixed(2)}px, 0) rotate(${retAngle.toFixed(2)}deg)`;

        // 2. Update damped inverted text spotlight
        const spotAlpha = reducedMotion ? 1 : 1 - Math.exp(-(isTextInvert ? 9.5 : 28) * dt);
        spotX += (mouseX - spotX) * spotAlpha;
        spotY += (mouseY - spotY) * spotAlpha;
        cursorInvertSpot.style.transform = `translate3d(${spotX.toFixed(2)}px, ${spotY.toFixed(2)}px, 0)`;
      }

      requestAnimationFrame(cursorLoop);
    };
    requestAnimationFrame(cursorLoop);
  }

  // =========================================================================
  // 2. MiMo-Style Two-Line Typewriter Effect
  // =========================================================================
  const twLine1 = document.getElementById("tw-line1");
  const twLine2 = document.getElementById("tw-line2");
  const twCursor1 = document.getElementById("tw-cursor-1");
  const twCursor2 = document.getElementById("tw-cursor-2");

  const LINE_1_TEXT = "Welcome to 5566pol's Home";
  const LINE_2_PHRASES = [
    "玄机暗藏方寸间，指端风雷破重关。夜半荧屏光似月，代码如雨落千山。",
    "数据洪流炼真金，算法如棋局局新。莫道机房春色晚，云端自有一枝春。",
    "无形妙手织天网，万象归元入此门。莫问仙踪何处觅，星河深处有遗痕。",
  ];

  let twSessionId = 0;

  const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

  async function runTypewriter() {
    const mySession = ++twSessionId;
    if (!twLine1 || !twLine2 || !twCursor1 || !twCursor2) return;

    if (reducedMotion) {
      twLine1.textContent = LINE_1_TEXT;
      twLine2.textContent = LINE_2_PHRASES[0];
      twCursor1.hidden = true;
      twCursor2.hidden = false;
      return;
    }

    twLine1.textContent = "";
    twLine2.textContent = "";
    twCursor1.hidden = false;
    twCursor2.hidden = true;

    await sleep(220);
    if (mySession !== twSessionId) return;

    // Type Line 1 slowly character by character
    const chars1 = Array.from(LINE_1_TEXT);
    for (const ch of chars1) {
      if (mySession !== twSessionId) return;
      twLine1.textContent += ch;
      await sleep(ch === "，" || ch === " " ? 180 : 105);
    }

    await sleep(260);
    if (mySession !== twSessionId) return;

    // Move blinking underscore cursor to Line 2
    twCursor1.hidden = true;
    twCursor2.hidden = false;

    // Type and gently cycle Line 2 phrases
    let phraseIdx = 0;
    while (mySession === twSessionId) {
      const phrase = Array.from(LINE_2_PHRASES[phraseIdx]);
      for (const ch of phrase) {
        if (mySession !== twSessionId) return;
        twLine2.textContent += ch;
        await sleep(ch === "，" ? 220 : 88);
      }

      // Hold the completed sentence for 10 seconds before cycling
      await sleep(10000);
      if (mySession !== twSessionId) return;

      // Gently backspace line 2 before typing next phrase
      while (twLine2.textContent.length > 0) {
        if (mySession !== twSessionId) return;
        twLine2.textContent = twLine2.textContent.slice(0, -1);
        await sleep(38);
      }

      await sleep(280);
      phraseIdx = (phraseIdx + 1) % LINE_2_PHRASES.length;
    }
  }

  runTypewriter();

  // =========================================================================
  // 3. Full-Page Slide Switching (一页一页切换)
  // =========================================================================
  const pagerTrack = document.getElementById("pager-track");
  const slides = Array.from(document.querySelectorAll(".page-slide"));
  const dotBtns = Array.from(document.querySelectorAll(".dot-btn"));
  const navBtns = Array.from(document.querySelectorAll(".nav-link[data-goto-page]"));
  const pageReadout = document.getElementById("page-readout");
  const navCta = document.querySelector(".nav-cta");

  const TOTAL_PAGES = slides.length;
  let currentPage = 0;
  let wheelLockUntil = 0;
  let touchStartY = 0;
  let mcStage = null;
  let holoCard = null;
  let cardDissolver = null;
  let floatingCubes = null;
  let pixelCards = [];

  const layerP2 = document.getElementById("page-2");
  const layerP3 = document.getElementById("page-3");
  const p3Header = document.getElementById("p3-header");
  const p3CardWrap = document.getElementById("p3-card-wrap");
  const p3FloorShadow = document.getElementById("p3-floor-shadow");

  function setP3Revealed(revealed) {
    p3Header?.classList.toggle("is-revealed", revealed);
    p3CardWrap?.classList.toggle("is-revealed", revealed);
    p3FloorShadow?.classList.toggle("is-revealed", revealed);
  }

  function goToPage(index) {
    const next = Math.max(0, Math.min(TOTAL_PAGES - 1, index));
    if (next === currentPage) return;
    const prev = currentPage;
    currentPage = next;
    clearCursorLock();

    // Slot 0 = Page 1; Slot 1 = Shared in-place stage (Page 2 <-> Page 3); Slot 2 = Page 4; Slot 3 = Page 5
    const trackSlot = currentPage === 0 ? 0 : currentPage <= 2 ? 1 : currentPage - 1;
    pagerTrack?.style.setProperty("--track-slot", String(trackSlot));

    dotBtns.forEach((btn, i) => {
      const active = i === currentPage;
      btn.classList.toggle("is-active", active);
      if (active) btn.setAttribute("aria-current", "true");
      else btn.removeAttribute("aria-current");
    });

    navBtns.forEach((btn) => {
      const target = Number(btn.getAttribute("data-goto-page"));
      btn.classList.toggle("is-active", target === currentPage);
    });

    if (pageReadout) {
      const curStr = String(currentPage + 1).padStart(2, "0");
      const totStr = String(TOTAL_PAGES).padStart(2, "0");
      pageReadout.textContent = `${curStr} / ${totStr}`;
    }

    if (navCta) {
      const isLast = currentPage === TOTAL_PAGES - 1;
      navCta.setAttribute("data-goto-page", isLast ? "0" : String(currentPage + 1));
      const label = navCta.querySelector("span:first-child");
      const arrow = navCta.querySelector(".arrow-glyph");
      if (label) label.textContent = isLast ? "回首页" : "下一页";
      if (arrow) arrow.textContent = isLast ? "↑" : "↓";
    }

    // Coordinate Page 2 <-> Page 3 HarmonyOS particle dissolve & Page 3 <-> Page 4 transitions!
    layerP2?.classList.toggle("is-active", currentPage === 1);
    layerP3?.classList.toggle("is-active", currentPage === 2);
    layerP2?.setAttribute("aria-hidden", String(currentPage !== 1));
    layerP3?.setAttribute("aria-hidden", String(currentPage !== 2));

    if (prev === 1 && currentPage === 2) {
      // Page 2 -> Page 3: Dissolve white card into drifting HarmonyOS particles while character vaults out!
      if (!reducedMotion) setP3Revealed(false);
      else setP3Revealed(true);
      cardDissolver?.dissolve();
    } else if (prev === 2 && currentPage === 1) {
      // Page 3 -> Page 2: Fade out Pass Card, swirl particles back to reform white card while character hops back!
      setP3Revealed(false);
      cardDissolver?.reform();
    } else if (prev === 2 && currentPage >= 3) {
      // Page 3 -> Page 4/5: Keep Page 3 visible while sliding up out of frame!
      setP3Revealed(true);
    } else if (prev >= 3 && currentPage === 2) {
      // Page 4/5 -> Page 3: Slide slot 1 back down with Pass Card ready while character leaps back onto Page 3!
      cardDissolver?.setInstant(true);
      setP3Revealed(true);
    } else if (currentPage === 2) {
      // Direct jump Page 1 -> Page 3: reveal Pass Card immediately so direct nav never stalls waiting on vault callback
      cardDissolver?.setInstant(true);
      setP3Revealed(true);
    } else if (currentPage >= 3) {
      // Direct jump Page 1 or Page 2 -> Page 4/5
      if (prev !== 2) setP3Revealed(false);
      cardDissolver?.setInstant(false);
    } else {
      // Settling on Page 1 or jumping to Page 2
      setP3Revealed(false);
      cardDissolver?.setInstant(false);
    }

    holoCard?.setActive(currentPage === 2);
    pixelCards.forEach((card) => card.setVisible(currentPage === 3));
    floatingCubes?.setActive(currentPage === 4);
    mcStage?.setPage(currentPage, prev);
  }

  document.addEventListener("click", (e) => {
    const trigger = e.target?.closest?.("[data-goto-page]");
    if (!trigger) return;
    e.preventDefault();
    const target = Number(trigger.getAttribute("data-goto-page"));
    if (!Number.isNaN(target)) goToPage(target);
  });

  window.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) < 20) return;
    const now = performance.now();
    if (now < wheelLockUntil) return;
    wheelLockUntil = now + 780;
    if (e.deltaY > 0) goToPage(currentPage + 1);
    else goToPage(currentPage - 1);
  }, { passive: true });

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      e.preventDefault();
      goToPage(currentPage + 1);
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
      e.preventDefault();
      goToPage(currentPage - 1);
    }
  });

  let touchStartX = 0;
  let touchIgnoreSwipe = false;

  window.addEventListener("touchstart", (e) => {
    const t0 = e.touches[0];
    touchStartX = t0?.clientX ?? 0;
    touchStartY = t0?.clientY ?? 0;
    const target = e.target instanceof Element ? e.target : null;
    // Do not hijack vertical drag when orbiting the 3D Minecraft avatar
    touchIgnoreSwipe = Boolean(target?.closest?.("#mc-p2-hit, #p3-mc-stage, #mc-p4-hit, #mc-p5-hit"));
  }, { passive: true });

  window.addEventListener("touchend", (e) => {
    if (touchIgnoreSwipe) return;
    const t0 = e.changedTouches[0];
    const endX = t0?.clientX ?? touchStartX;
    const endY = t0?.clientY ?? touchStartY;
    const dx = touchStartX - endX;
    const dy = touchStartY - endY;
    if (Math.abs(dy) > 52 && Math.abs(dy) > Math.abs(dx) * 1.25) {
      if (dy > 0) goToPage(currentPage + 1);
      else goToPage(currentPage - 1);
    }
  }, { passive: true });

  // =========================================================================
  // 4. Silent Bad Apple!! Panoramic Halftone-ASCII Canvas (Butterfly Slot)
  // =========================================================================
  const stageEl = document.getElementById("visual-stage");
  const canvas = document.getElementById("bad-apple-canvas");
  const ctx = canvas?.getContext("2d", { alpha: false });
  const stageToggleBtn = document.getElementById("btn-stage-toggle");
  const stagePauseIcon = stageToggleBtn?.querySelector(".icon-pause");
  const stagePlayIcon = stageToggleBtn?.querySelector(".icon-play");
  const heroTintBtn = document.getElementById("btn-hero-tint");

  // Refined 16-level editorial ASCII ramp (softer halftone texture without harsh '$' stripes)
  const RAMP = Array.from("@#%8&WM*o+=-:·..");

  const TINTS = [
    { key: "sage",   name: "青瓷", bg: "#dde6d6", fg: "#324b2c", faint: "rgba(50, 75, 44, 0.2)" },
    { key: "ink",    name: "水墨", bg: "#f0efe9", fg: "#232528", faint: "rgba(35, 37, 40, 0.14)" },
    { key: "violet", name: "堇紫", bg: "#f2eff7", fg: "#4e3975", faint: "rgba(78, 57, 117, 0.17)" },
  ];

  const ba = {
    ready: false,
    srcW: 90,
    srcH: 30,
    fps: 30,
    frameCount: 0,
    packedFrameBytes: 1350,
    packedFrames: null,
    // Start at frame 55 (t≈1.8s) so Reimu's silhouette is immediately visible on load
    startFrame: 55,
    currentFrame: 55,
    playing: !reducedMotion,
    tintIdx: 0,
    lastStepTs: 0,
    cssW: 960,
    cssH: 420,
    dpr: 1,
    totalCols: 138,
    padCols: 24,
    fontPx: 14,
    charW: 8,
    cellH: 14,
  };

  function resizeStageCanvas() {
    if (!stageEl || !canvas || !ctx) return;
    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(200, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    ba.cssW = w;
    ba.cssH = h;
    ba.dpr = dpr;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Keep a gentle inner inset so dense frames don't get sliced awkwardly at the rounded corners
    const insetX = w < 480 ? 8 : 14;
    const insetY = w < 480 ? 8 : 10;
    const innerW = Math.max(180, w - insetX * 2);
    const innerH = Math.max(120, h - insetY * 2);

    ba.insetX = insetX;
    ba.insetY = insetY;
    ba.cellH = innerH / ba.srcH;
    // Clamp font size by BOTH height and 90-column width so narrow portrait phones show 100% of Bad Apple unclipped!
    const maxFontByHeight = ba.cellH * 0.84;
    const maxFontByWidth = innerW / (ba.srcW * 0.61);
    ba.fontPx = Math.max(4.5, Math.min(maxFontByHeight, maxFontByWidth));
    ctx.font = `400 ${ba.fontPx.toFixed(2)}px 'Cascadia Mono', 'JetBrains Mono', Consolas, monospace`;
    ba.charW = ctx.measureText("M").width || ba.fontPx * 0.6;
    if (ba.charW * ba.srcW > innerW) {
      ba.fontPx = Math.max(4.2, ba.fontPx * (innerW / (ba.charW * ba.srcW)));
      ctx.font = `400 ${ba.fontPx.toFixed(2)}px 'Cascadia Mono', 'JetBrains Mono', Consolas, monospace`;
      ba.charW = ctx.measureText("M").width || ba.fontPx * 0.6;
    }
    ba.totalCols = Math.max(ba.srcW, Math.floor(innerW / ba.charW));
    ba.padCols = Math.max(0, Math.floor((ba.totalCols - ba.srcW) / 2));

    if (ba.ready) renderBadAppleFrame(ba.currentFrame);
  }

  function renderBadAppleFrame(frameIdx) {
    if (!ba.ready || !ctx || !ba.packedFrames) return;
    const idx = ((frameIdx % ba.frameCount) + ba.frameCount) % ba.frameCount;
    ba.currentFrame = idx;

    const tint = TINTS[ba.tintIdx];
    const buf = ba.packedFrames;
    const bytesPerRow = ba.srcW >> 1; // 45
    const base = idx * ba.packedFrameBytes;

    ctx.fillStyle = tint.bg;
    ctx.fillRect(0, 0, ba.cssW, ba.cssH);

    ctx.font = `400 ${ba.fontPx.toFixed(1)}px 'Cascadia Mono', 'JetBrains Mono', Consolas, monospace`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    const offsetX = (ba.cssW - ba.totalCols * ba.charW) / 2;
    const offsetY = (ba.insetY ?? 10) + ba.cellH * 0.5;
    const leftPad = ba.padCols;
    const rightPad = Math.max(0, ba.totalCols - ba.padCols - ba.srcW);

    const faintLines = new Array(ba.srcH);
    const inkLines = new Array(ba.srcH);

    for (let r = 0; r < ba.srcH; r++) {
      const rowBase = base + r * bytesPerRow;
      const leftEdge = buf[rowBase] >> 4;
      const rightEdge = buf[rowBase + bytesPerRow - 1] & 15;

      const leftInkCh = leftEdge >= 14 ? " " : RAMP[leftEdge];
      const leftFaintCh = leftEdge >= 14 ? "·" : " ";
      const rightInkCh = rightEdge >= 14 ? " " : RAMP[rightEdge];
      const rightFaintCh = rightEdge >= 14 ? "·" : " ";

      let inkRow = leftInkCh.repeat(leftPad);
      let faintRow = leftFaintCh.repeat(leftPad);

      for (let bIdx = 0; bIdx < bytesPerRow; bIdx++) {
        const b = buf[rowBase + bIdx];
        const hi = b >> 4;
        const lo = b & 15;
        if (hi >= 14) {
          inkRow += " ";
          faintRow += "·";
        } else {
          inkRow += RAMP[hi];
          faintRow += " ";
        }
        if (lo >= 14) {
          inkRow += " ";
          faintRow += "·";
        } else {
          inkRow += RAMP[lo];
          faintRow += " ";
        }
      }

      inkLines[r] = inkRow + rightInkCh.repeat(rightPad);
      faintLines[r] = faintRow + rightFaintCh.repeat(rightPad);
    }

    // Pass 1: delicate halftone dot backdrop (30 calls)
    ctx.fillStyle = tint.faint;
    for (let r = 0; r < ba.srcH; r++) {
      ctx.fillText(faintLines[r], offsetX, offsetY + r * ba.cellH);
    }

    // Pass 2: crisp silhouette ASCII ink (30 calls)
    ctx.fillStyle = tint.fg;
    for (let r = 0; r < ba.srcH; r++) {
      ctx.fillText(inkLines[r], offsetX, offsetY + r * ba.cellH);
    }
  }

  function updateStageToggleUI() {
    if (stageToggleBtn) {
      stageToggleBtn.classList.toggle("is-paused", !ba.playing);
      stageToggleBtn.setAttribute("aria-label", ba.playing ? "暂停 Bad Apple 动画" : "播放 Bad Apple 动画");
    }
    stagePauseIcon?.toggleAttribute("hidden", !ba.playing);
    stagePlayIcon?.toggleAttribute("hidden", ba.playing);
  }

  updateStageToggleUI();

  stageToggleBtn?.addEventListener("click", () => {
    ba.playing = !ba.playing;
    ba.lastStepTs = performance.now();
    updateStageToggleUI();
  });

  function cycleStageTint() {
    ba.tintIdx = (ba.tintIdx + 1) % TINTS.length;
    const tint = TINTS[ba.tintIdx];
    stageEl?.setAttribute("data-tint", tint.key);
    if (ba.ready) renderBadAppleFrame(ba.currentFrame);
  }

  heroTintBtn?.addEventListener("click", cycleStageTint);

  function stageLoop(ts) {
    if (ba.ready && ba.playing && currentPage === 0) {
      if (!ba.lastStepTs) ba.lastStepTs = ts;
      const elapsed = ts - ba.lastStepTs;
      const frameMs = 1000 / ba.fps;
      if (elapsed >= frameMs) {
        const steps = Math.min(4, Math.floor(elapsed / frameMs));
        ba.lastStepTs += steps * frameMs;
        let next = ba.currentFrame + steps;
        // Loop cleanly back to startFrame once reaching end blackout
        if (next >= ba.frameCount - 20) next = ba.startFrame;
        renderBadAppleFrame(next);
      }
    } else {
      ba.lastStepTs = ts;
    }
    requestAnimationFrame(stageLoop);
  }

  async function initBadAppleSilent() {
    const meta = window.BAD_APPLE_META;
    const b64 = window.BAD_APPLE_B64;
    if (!meta || !b64) return;

    ba.srcW = meta.width;
    ba.srcH = meta.height;
    ba.fps = meta.fps;
    ba.frameCount = meta.frameCount;
    ba.packedFrameBytes = (meta.width * meta.height) >> 1;

    try {
      const binStr = atob(b64);
      const compBytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        compBytes[i] = binStr.charCodeAt(i);
      }
      const ds = new DecompressionStream("deflate-raw");
      const inflated = await new Response(new Blob([compBytes]).stream().pipeThrough(ds)).arrayBuffer();
      const packed = new Uint8Array(inflated);

      const fBytes = ba.packedFrameBytes;
      for (let i = fBytes; i < packed.length; i++) {
        packed[i] ^= packed[i - fBytes];
      }

      ba.packedFrames = packed;
      ba.ready = true;
      ba.currentFrame = reducedMotion ? 240 : ba.startFrame;
      updateStageToggleUI();
      resizeStageCanvas();
      renderBadAppleFrame(ba.currentFrame);
      requestAnimationFrame(stageLoop);
    } catch (err) {
      console.error("Failed to decode Bad Apple frames:", err);
    }
  }

  const ro = new ResizeObserver(() => resizeStageCanvas());
  if (stageEl) ro.observe(stageEl);

  initBadAppleSilent();

  // =========================================================================
  // 5. Page 2 <-> Page 3 HarmonyOS Particle Dissolver & Stars Holo Pass Card
  // =========================================================================
  const dissolveCanvas = document.getElementById("dissolve-canvas");
  const mcCard = document.getElementById("mc-profile-card");
  if (dissolveCanvas && mcCard && typeof window.createCardDissolver === "function") {
    cardDissolver = window.createCardDissolver(dissolveCanvas, mcCard, {
      reducedMotion,
    });
  }

  const holoRoot = document.getElementById("holo-pass-card");
  const flipBackBtn = document.getElementById("btn-flip-back");

  if (holoRoot && typeof window.createHoloPassCard === "function") {
    holoCard = window.createHoloPassCard(holoRoot, {
      preset: "stars",
      reducedMotion,
    });
    flipBackBtn?.addEventListener("click", () => holoCard.flip());
  }

  // =========================================================================
  // 6. Page 4: Three Light-Theme Pixel Cards (Pure Vanilla Port of Pixel_card.txt)
  // =========================================================================
  const p4GridEl = document.getElementById("p4-repo-grid");
  const p4HitEl = document.getElementById("mc-p4-hit");

  if (typeof window.createPixelCard === "function") {
    pixelCards = Array.from(document.querySelectorAll("#p4-repo-grid .pixel-card")).map((el) => {
      const inst = window.createPixelCard(el, { reducedMotion });
      inst.setVisible(false);
      return inst;
    });
  }

  // =========================================================================
  // 7. Page 5: Accessible Email Copy (Invoker Commands + Clipboard Fallback)
  // =========================================================================
  const copyToastEl = document.getElementById("p5-copy-toast");
  const copyTimers = new WeakMap();
  let lastCopyAnnouncement = "";

  function legacyCopyText(text) {
    const previousFocus = document.activeElement;
    const field = Object.assign(document.createElement("textarea"), { value: text });
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
    document.body.append(field);
    field.select();
    try {
      return document.execCommand("copy");
    } finally {
      field.remove();
      previousFocus?.focus?.({ preventScroll: true });
    }
  }

  function reportCopyResult(button, ok, copiedValue) {
    clearTimeout(copyTimers.get(button));
    button.removeAttribute("data-copied");
    button.removeAttribute("data-failed");
    let message = ok ? `已复制邮箱 · ${copiedValue}` : "复制失败，请手动复制邮箱";
    if (message === lastCopyAnnouncement) message += "\u00A0";
    lastCopyAnnouncement = message;

    if (copyToastEl) {
      copyToastEl.textContent = "";
      copyToastEl.classList.remove("is-shown");
    }
    void button.offsetWidth;
    button.setAttribute(ok ? "data-copied" : "data-failed", "");
    requestAnimationFrame(() => {
      if (copyToastEl) {
        copyToastEl.textContent = message;
        copyToastEl.classList.add("is-shown");
      }
    });
    copyTimers.set(
      button,
      window.setTimeout(() => {
        button.removeAttribute("data-copied");
        button.removeAttribute("data-failed");
        if (copyToastEl) {
          copyToastEl.classList.remove("is-shown");
          copyToastEl.textContent = "";
        }
      }, 2200)
    );
  }

  async function handleCopyCommand(button, target) {
    const text = target?.innerText?.trim();
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (!legacyCopyText(text)) {
        throw new Error("Clipboard unavailable");
      }
      reportCopyResult(button, true, text);
    } catch {
      const fallbackOk = legacyCopyText(text);
      reportCopyResult(button, fallbackOk, text);
    }
  }

  if ("CommandEvent" in window) {
    document.addEventListener(
      "command",
      (event) => {
        if (event.command === "--copy" && event.source && event.target) {
          handleCopyCommand(event.source, event.target);
        }
      },
      true
    );
  } else {
    document.addEventListener("click", (event) => {
      if (event.defaultPrevented) return;
      const button = event.target instanceof Element ? event.target.closest('button[command="--copy"]') : null;
      if (!button) return;
      const target = document.getElementById(button.getAttribute("commandfor") || "");
      if (target) handleCopyCommand(button, target);
    });
  }

  // Quiet toast announcement when clicking any of the 10 surrounding AI / dev / gaming voxel blocks
  let stackToastTimer = 0;
  let lastStackAnnouncement = "";
  document.addEventListener("click", (event) => {
    const btn = event.target instanceof Element ? event.target.closest(".float-cube--stack[data-label]") : null;
    if (!btn || !copyToastEl) return;
    const label = btn.getAttribute("data-label");
    if (!label) return;

    clearTimeout(stackToastTimer);
    let msg = `✦ ${label}`;
    if (msg === lastStackAnnouncement) msg += "\u00A0";
    lastStackAnnouncement = msg;

    copyToastEl.textContent = "";
    copyToastEl.classList.remove("is-shown");
    requestAnimationFrame(() => {
      copyToastEl.textContent = msg;
      copyToastEl.classList.add("is-shown");
    });
    stackToastTimer = window.setTimeout(() => {
      copyToastEl.classList.remove("is-shown");
      copyToastEl.textContent = "";
    }, 1800);
  });

  // WebGL Minecraft-Native 3D Pixel-Art Voxel Blocks (single shared canvas on Page 5)
  const p5CubesCanvas = document.getElementById("p5-cubes-canvas");
  const p5OrbitStage = document.getElementById("p5-orbit-stage");
  const floatCubeEls = document.querySelectorAll("#p5-orbit-stage .float-cube");

  if (p5CubesCanvas && p5OrbitStage && typeof window.createFloatingCubes === "function") {
    floatingCubes = window.createFloatingCubes(p5CubesCanvas, p5OrbitStage, floatCubeEls, {
      reducedMotion,
    });
  }

  // =========================================================================
  // 8. Unified Page 2 <-> Page 3 <-> Page 4 <-> Page 5 3D Minecraft Stage
  // =========================================================================
  const mcWorldCanvas = document.getElementById("mc-world-canvas");
  const mcP2Hit = document.getElementById("mc-p2-hit");
  const p3McStage = document.getElementById("p3-mc-stage");
  const p5HitEl = document.getElementById("mc-p5-hit");

  if (mcWorldCanvas && typeof window.createMinecraftStage === "function") {
    mcStage = window.createMinecraftStage(mcWorldCanvas, {
      skinUrl: "images/minecraft-skin.png",
      p2CardEl: mcCard,
      p2HitEl: mcP2Hit,
      p3StageEl: p3McStage,
      p4GridEl,
      p4HitEl,
      p5HitEl,
      reducedMotion,
      onSkinLoaded(imgEl) {
        holoCard?.setSkinPortrait(imgEl);
      },
      onRevealCard() {
        setP3Revealed(true);
      },
      onLandP4() {
        // Send a crisp pixel shockwave radiating outward from the center card rim where she lands!
        if (pixelCards[1]) pixelCards[1].triggerIntro(0, 0.5, 0.0);
        if (pixelCards[0]) pixelCards[0].triggerIntro(95, 0.92, 0.08);
        if (pixelCards[2]) pixelCards[2].triggerIntro(95, 0.08, 0.08);
      },
    });
  }
})();
