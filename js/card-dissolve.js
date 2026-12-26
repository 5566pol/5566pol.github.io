(() => {
  "use strict";

  // =========================================================================
  // Ultra-Fine High-Density HarmonyOS Card Particle Dissolve & Reform Engine
  // ~13,000+ micro-grains (0.75px - 1.65px) stored in flat Float32Arrays and
  // rendered via color x alpha batched paths for silky 60/120fps performance.
  // =========================================================================

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const smoothstep = (e0, e1, x) => {
    const k = clamp((x - e0) / (e1 - e0), 0, 1);
    return k * k * (3 - 2 * k);
  };

  // 5 refined gallery palettes matching the card's white body, border, tags, typography & steel-blue accent
  const PALETTE_RGB = [
    "255, 255, 255", // 0: crisp frosted white highlight
    "196, 193, 184", // 1: warm alabaster paper mist
    "146, 150, 160", // 2: subtle silver-gray border & tag dust
    "44, 47, 56",    // 3: fine charcoal typography ink
    "96, 126, 158",  // 4: delicate steel-blue micro shimmer
  ];

  // 5 quantized alpha tiers per color => at most 25 batched fill() calls per frame for 31,000+ grains!
  const ALPHA_TIERS = [0.22, 0.42, 0.62, 0.80, 0.96];
  const BUCKET_COUNT = PALETTE_RGB.length * ALPHA_TIERS.length;
  const BUCKET_STYLES = [];
  for (let c = 0; c < PALETTE_RGB.length; c++) {
    for (let a = 0; a < ALPHA_TIERS.length; a++) {
      BUCKET_STYLES.push(`rgba(${PALETTE_RGB[c]}, ${ALPHA_TIERS[a]})`);
    }
  }

  function createCardDissolver(canvas, cardEl, options = {}) {
    const ctx = canvas?.getContext("2d");
    const reducedMotion = Boolean(options.reducedMotion);

    let dpr = 1;
    let vw = window.innerWidth || 1280;
    let vh = window.innerHeight || 800;

    // Flat typed arrays for zero-GC 120fps updates
    let count = 0;
    let pHx = null;
    let pHy = null;
    let pDiag = null;
    let pDriftX = null;
    let pDriftY = null;
    let pSwirlAmp = null;
    let pSwirlFreq = null;
    let pPhase = null;
    let pLife = null;
    let pSize = null;
    let pBaseAlpha = null;
    let pColorIdx = null;

    // Reusable per-bucket coordinate scratch arrays (avoids per-frame allocations)
    const bucketX = Array.from({ length: BUCKET_COUNT }, () => []);
    const bucketY = Array.from({ length: BUCKET_COUNT }, () => []);
    const bucketS = Array.from({ length: BUCKET_COUNT }, () => []);

    let mode = "idle"; // "idle" | "dissolve" | "reform"
    let elapsed = 0;
    let raf = 0;
    let lastTs = 0;
    let onFinish = null;

    const SWEEP_DUR = 0.52;
    const DISSOLVE_TOTAL = 1.24;
    const REFORM_TOTAL = 1.02;

    function resize() {
      if (!canvas || !ctx) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      vw = Math.max(320, window.innerWidth);
      vh = Math.max(320, window.innerHeight);
      const w = Math.round(vw * dpr);
      const h = Math.round(vh * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    window.addEventListener("resize", resize);
    resize();

    function buildParticlesFromCard() {
      const rect = cardEl.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        count = 0;
        return;
      }

      const textRects = [];
      const tagRects = [];
      cardEl.querySelectorAll(".mc-kicker, .mc-heading, .mc-bio").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) textRects.push(r);
      });
      cardEl.querySelectorAll(".mc-tags li").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) tagRects.push(r);
      });

      const hitAny = (x, y, rects) => {
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
        }
        return false;
      };

      // Maintain consistent ~3.5px x 3.3px micro-grain spacing across desktop (~31k grains) and compact mobile (~11k grains, locked 60fps!)
      const cols = Math.max(88, Math.min(280, Math.round(rect.width / 3.5)));
      const rows = Math.max(60, Math.min(112, Math.round(rect.height / 3.3)));
      const maxN = cols * rows;
      const stepX = rect.width / cols;
      const stepY = rect.height / rows;

      pHx = new Float32Array(maxN);
      pHy = new Float32Array(maxN);
      pDiag = new Float32Array(maxN);
      pDriftX = new Float32Array(maxN);
      pDriftY = new Float32Array(maxN);
      pSwirlAmp = new Float32Array(maxN);
      pSwirlFreq = new Float32Array(maxN);
      pPhase = new Float32Array(maxN);
      pLife = new Float32Array(maxN);
      pSize = new Float32Array(maxN);
      pBaseAlpha = new Float32Array(maxN);
      pColorIdx = new Uint8Array(maxN);

      let idx = 0;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hx = rect.left + (c + 0.5 + (Math.random() - 0.5) * 0.95) * stepX;
          const hy = rect.top + (r + 0.5 + (Math.random() - 0.5) * 0.95) * stepY;

          const nx = (hx - rect.left) / rect.width;
          const ny = (hy - rect.top) / rect.height;

          // Organic wispy diagonal wave coordinate with multi-scale edge turbulence
          const ripple = Math.sin(ny * 11.0 + nx * 4.5) * 0.032 + (Math.random() - 0.5) * 0.11;
          const diag = clamp(nx * 0.72 + ny * 0.28 + ripple, 0, 1);

          const nearBorder = nx < 0.014 || nx > 0.986 || ny < 0.035 || ny > 0.965;
          const inText = hitAny(hx, hy, textRects);
          const inTag = hitAny(hx, hy, tagRects);

          // Two physical strata: 65% lush fine mist, 35% slightly fuller frosted/ink grains
          const isFineMist = Math.random() < 0.65;

          let colorIdx;
          let size;
          let baseAlpha;
          if (inText && Math.random() < 0.55) {
            colorIdx = Math.random() < 0.65 ? 3 : 2;
            size = isFineMist ? (1.35 + Math.random() * 0.75) : (1.85 + Math.random() * 0.85);
            baseAlpha = 0.72 + Math.random() * 0.26;
          } else if (inTag && Math.random() < 0.65) {
            colorIdx = Math.random() < 0.5 ? 2 : 1;
            size = 1.45 + Math.random() * 0.95;
            baseAlpha = 0.74 + Math.random() * 0.24;
          } else if (nearBorder) {
            colorIdx = Math.random() < 0.58 ? 2 : 0;
            size = 1.45 + Math.random() * 0.9;
            baseAlpha = 0.82 + Math.random() * 0.18;
          } else {
            const roll = Math.random();
            if (roll < 0.20) colorIdx = 0;
            else if (roll < 0.60) colorIdx = 1;
            else if (roll < 0.88) colorIdx = 2;
            else colorIdx = 4; // subtle steel-blue micro sparkle
            size = isFineMist ? (1.35 + Math.random() * 0.72) : (1.85 + Math.random() * 0.9);
            baseAlpha = isFineMist ? (0.60 + Math.random() * 0.32) : (0.76 + Math.random() * 0.24);
          }

          // Silky HarmonyOS breeze: fine mist rides further and curls higher, heavier grains trail closer
          const windScale = isFineMist ? 1.15 : 0.72;
          const driftX = (58 + Math.random() * 175 + nx * 38) * windScale;
          const driftY = (-(36 + Math.random() * 135) + (Math.random() - 0.5) * 46) * windScale;

          pHx[idx] = hx;
          pHy[idx] = hy;
          pDiag[idx] = diag;
          pDriftX[idx] = driftX;
          pDriftY[idx] = driftY;
          pSwirlAmp[idx] = (8 + Math.random() * 24) * windScale;
          pSwirlFreq[idx] = 2.8 + Math.random() * 3.8;
          pPhase[idx] = Math.random() * Math.PI * 2;
          pLife[idx] = isFineMist ? (0.50 + Math.random() * 0.38) : (0.40 + Math.random() * 0.30);
          pSize[idx] = size;
          pBaseAlpha[idx] = baseAlpha;
          pColorIdx[idx] = colorIdx;
          idx++;
        }
      }

      count = idx;
    }

    function clearCanvas() {
      if (!ctx) return;
      ctx.clearRect(0, 0, vw, vh);
    }

    function stopLoop() {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    }

    function flushBuckets() {
      for (let b = 0; b < BUCKET_COUNT; b++) {
        const xs = bucketX[b];
        const len = xs.length;
        if (len === 0) continue;
        const ys = bucketY[b];
        const ss = bucketS[b];

        ctx.fillStyle = BUCKET_STYLES[b];
        ctx.beginPath();
        for (let i = 0; i < len; i++) {
          const s = ss[i];
          ctx.rect(xs[i] - s * 0.5, ys[i] - s * 0.5, s, s);
        }
        ctx.fill();

        xs.length = 0;
        ys.length = 0;
        ss.length = 0;
      }
    }

    function pushParticle(i, progress) {
      const alphaIn = smoothstep(0.0, 0.07, progress);
      const alphaOut = 1 - smoothstep(0.28, 1.0, progress);
      const alpha = pBaseAlpha[i] * alphaIn * alphaOut;
      if (alpha < 0.06) return;

      const inv = 1 - progress;
      const ease = 1 - inv * inv * Math.sqrt(inv); // silky 2.5-power breeze deceleration
      const swirl = Math.sin(progress * pSwirlFreq[i] + pPhase[i]) * pSwirlAmp[i] * progress;
      const x = pHx[i] + pDriftX[i] * ease + swirl * 0.45;
      const y = pHy[i] + pDriftY[i] * ease + swirl;
      const sz = Math.max(0.85, pSize[i] * (1 - progress * 0.40));

      // Map alpha [0.06..1.0] into 5 quantized tiers [0..4]
      const aTier = Math.min(4, Math.floor(alpha * 5));
      const bIdx = pColorIdx[i] * 5 + aTier;
      bucketX[bIdx].push(x);
      bucketY[bIdx].push(y);
      bucketS[bIdx].push(sz);
    }

    function tick(ts) {
      raf = 0;
      if (mode === "idle") return;

      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      elapsed += dt;

      clearCanvas();

      if (mode === "dissolve") {
        const sweepP = clamp(elapsed / SWEEP_DUR, 0, 1);
        cardEl.style.setProperty("--dissolve-p", sweepP.toFixed(4));

        const waveSpan = SWEEP_DUR * 0.88;
        for (let i = 0; i < count; i++) {
          const releaseT = pDiag[i] * waveSpan;
          if (elapsed < releaseT) continue;
          const localP = (elapsed - releaseT) / pLife[i];
          if (localP >= 1) continue;
          pushParticle(i, localP);
        }
        flushBuckets();

        if (elapsed >= DISSOLVE_TOTAL) {
          mode = "idle";
          clearCanvas();
          cardEl.classList.remove("is-dissolving");
          cardEl.classList.add("is-dissolved");
          const cb = onFinish;
          onFinish = null;
          cb?.();
          return;
        }
      } else if (mode === "reform") {
        const sweepStart = 0.24;
        const sweepP = 1 - clamp((elapsed - sweepStart) / (REFORM_TOTAL - sweepStart), 0, 1);
        cardEl.style.setProperty("--dissolve-p", sweepP.toFixed(4));

        const arriveSpan = REFORM_TOTAL - 0.42;
        for (let i = 0; i < count; i++) {
          const arriveT = 0.36 + (1 - pDiag[i]) * arriveSpan;
          const dur = pLife[i] * 0.92;
          const startT = arriveT - dur;
          if (elapsed < startT || elapsed > arriveT) continue;
          const progress = clamp((arriveT - elapsed) / dur, 0, 1);
          pushParticle(i, progress);
        }
        flushBuckets();

        if (elapsed >= REFORM_TOTAL) {
          mode = "idle";
          clearCanvas();
          cardEl.style.removeProperty("--dissolve-p");
          cardEl.classList.remove("is-dissolving", "is-dissolved", "is-reforming");
          const cb = onFinish;
          onFinish = null;
          cb?.();
          return;
        }
      }

      raf = requestAnimationFrame(tick);
    }

    function dissolve(doneCb) {
      stopLoop();
      onFinish = doneCb || null;
      if (reducedMotion || !ctx) {
        cardEl.classList.add("is-dissolved");
        onFinish?.();
        onFinish = null;
        return;
      }

      resize();
      cardEl.classList.remove("is-dissolved", "is-reforming");
      cardEl.style.setProperty("--dissolve-p", "0");
      buildParticlesFromCard();
      cardEl.classList.add("is-dissolving");

      mode = "dissolve";
      elapsed = 0;
      lastTs = performance.now();
      raf = requestAnimationFrame(tick);
    }

    function reform(doneCb) {
      stopLoop();
      onFinish = doneCb || null;
      if (reducedMotion || !ctx) {
        cardEl.classList.remove("is-dissolved", "is-dissolving", "is-reforming");
        cardEl.style.removeProperty("--dissolve-p");
        onFinish?.();
        onFinish = null;
        return;
      }

      resize();
      cardEl.classList.remove("is-dissolved", "is-dissolving");
      cardEl.style.setProperty("--dissolve-p", "1");
      cardEl.classList.add("is-reforming");
      buildParticlesFromCard();

      mode = "reform";
      elapsed = 0;
      lastTs = performance.now();
      raf = requestAnimationFrame(tick);
    }

    function setInstant(dissolved) {
      stopLoop();
      mode = "idle";
      onFinish = null;
      clearCanvas();
      cardEl.classList.remove("is-dissolving", "is-reforming");
      if (dissolved) {
        cardEl.classList.add("is-dissolved");
        cardEl.style.setProperty("--dissolve-p", "1");
      } else {
        cardEl.classList.remove("is-dissolved");
        cardEl.style.removeProperty("--dissolve-p");
      }
    }

    return { dissolve, reform, setInstant };
  }

  window.createCardDissolver = createCardDissolver;
})();
