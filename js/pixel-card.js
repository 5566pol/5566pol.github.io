(() => {
  "use strict";

  // =========================================================================
  // Pure Vanilla JS Port of React Bits PixelCard (Pixel_card.txt)
  // Supports pointer-originated pixel wave, continuous twinkle, spring cursor
  // spotlight, radial glow, click pulse shockwave, and staggered landing ripple.
  // =========================================================================

  const VARIANTS = {
    default: {
      gap: 6,
      speed: 35,
      colors: {
        dark: ["#f8fafc", "#f1f5f9", "#cbd5e1"],
        light: ["#18181b", "#52525b", "#a1a1aa"],
      },
      glow: { dark: "#cbd5e1", light: "#71717a" },
    },
    sage: {
      gap: 6,
      speed: 34,
      colors: {
        dark: ["#bbf7d0", "#6ee7b7", "#34d399"],
        light: ["#2f5742", "#4e8a6b", "#92bfa7"],
      },
      glow: { dark: "#34d399", light: "#3f7a5c" },
    },
    violet: {
      gap: 6,
      speed: 38,
      colors: {
        dark: ["#e9d5ff", "#c084fc", "#9333ea"],
        light: ["#4d3875", "#765cb0", "#b29ee0"],
      },
      glow: { dark: "#a855f7", light: "#6852a3" },
    },
    blue: {
      gap: 6,
      speed: 32,
      colors: {
        dark: ["#e0f2fe", "#7dd3fc", "#0ea5e9"],
        light: ["#1c426e", "#2d6bb0", "#76a9de"],
      },
      glow: { dark: "#0ea5e9", light: "#2563eb" },
    },
    yellow: {
      gap: 5,
      speed: 24,
      colors: {
        dark: ["#fef08a", "#fde047", "#eab308"],
        light: ["#713f12", "#a16207", "#ca8a04"],
      },
      glow: { dark: "#eab308", light: "#ca8a04" },
    },
    pink: {
      gap: 6,
      speed: 65,
      colors: {
        dark: ["#fecdd3", "#fda4af", "#e11d48"],
        light: ["#831843", "#be123c", "#e11d48"],
      },
      glow: { dark: "#e11d48", light: "#be123c" },
    },
  };

  const SHAPES = { square: 0, circle: 1, diamond: 2 };
  const APPEAR = 0.26;
  const EXIT = 0.22;

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  const smoothstep = (edge0, edge1, value) => {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const easeOutBack = (t) => {
    const c = 1.9;
    const u = t - 1;
    return 1 + (c + 1) * u * u * u + c * u * u;
  };

  const toList = (value) =>
    (Array.isArray(value) ? value : String(value ?? "").split(","))
      .map((color) => color.trim())
      .filter(Boolean);

  const toRgb = (() => {
    let probeCtx = null;
    return (color) => {
      if (!probeCtx) {
        const c = document.createElement("canvas");
        c.width = 1;
        c.height = 1;
        probeCtx = c.getContext("2d", { willReadFrequently: true });
      }
      if (!probeCtx) return [113, 113, 122];
      probeCtx.clearRect(0, 0, 1, 1);
      probeCtx.fillStyle = "#fff";
      probeCtx.fillStyle = color;
      probeCtx.fillRect(0, 0, 1, 1);
      const [r, g, b] = probeCtx.getImageData(0, 0, 1, 1).data;
      return [r, g, b];
    };
  })();

  function createPixelCard(container, options = {}) {
    const canvas = container.querySelector(".pixel-card-canvas");
    if (!canvas) {
      return {
        triggerIntro() {},
        triggerPulse() {},
        setVisible() {},
        destroy() {},
      };
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return {
        triggerIntro() {},
        triggerPulse() {},
        setVisible() {},
        destroy() {},
      };
    }

    const reduce =
      options.reducedMotion ??
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

    const tone = (options.theme || container.dataset.theme || "light") === "dark" ? "dark" : "light";
    const variantName = options.variant || container.dataset.variant || "default";
    const preset = VARIANTS[variantName] || VARIANTS.default;
    const customColors = options.colors ? toList(options.colors) : null;

    const settings = {
      colors: customColors && customColors.length ? customColors : preset.colors[tone],
      gap: Math.max(2, Number(options.gap ?? container.dataset.gap ?? preset.gap) || preset.gap),
      speed: clamp(Number(options.speed ?? preset.speed) || 0, 0, 100),
      pixelSize: Math.max(0.5, Number(options.pixelSize ?? 2.4)),
      shape: SHAPES[options.shape || container.dataset.shape || "square"] ?? 0,
      origin: options.origin || "pointer",
      revealDuration: Math.max(50, Number(options.revealDuration ?? 540)),
      spotlight: clamp(Number(options.spotlight ?? 0.55), 0, 1),
      glow: clamp(Number(options.glow ?? 0.42), 0, 1),
      glowColor: toRgb(options.glowColor || preset.glow[tone]),
      opacity: clamp(Number(options.opacity ?? 0.62), 0, 1),
      fade: clamp(Number(options.fade ?? 0.34), 0, 1),
      clickPulse: options.clickPulse !== false,
    };

    const state = {
      alive: true,
      raf: 0,
      last: 0,
      time: 0,
      visible: true,
      width: 0,
      height: 0,
      ratio: 1,
      key: "",
      count: 0,
      x: new Float32Array(0),
      y: new Float32Array(0),
      tint: new Uint8Array(0),
      size: new Float32Array(0),
      phase: new Float32Array(0),
      rate: new Float32Array(0),
      jitter: new Float32Array(0),
      presence: new Float32Array(0),
      delay: new Float32Array(0),
      mask: new Float32Array(0),
      maskKey: "",
      active: false,
      changedAt: 0,
      originX: 0,
      originY: 0,
      maxDistance: 1,
      pointerX: 0,
      pointerY: 0,
      spotX: 0,
      spotY: 0,
      spotVX: 0,
      spotVY: 0,
      spotPower: 0,
      hovering: false,
      pulses: [],
      dt: 1 / 60,
      releaseAt: -1,
      introAt: -1,
      introOrigin: null,
    };

    function schedule() {
      const span = settings.revealDuration / 1000;
      let far = 1;
      for (let i = 0; i < state.count; i++) {
        far = Math.max(far, Math.hypot(state.x[i] - state.originX, state.y[i] - state.originY));
      }
      state.maxDistance = far;
      for (let i = 0; i < state.count; i++) {
        const distance = Math.hypot(state.x[i] - state.originX, state.y[i] - state.originY) / far;
        state.delay[i] = state.active
          ? distance * span * 0.82 + state.jitter[i] * span * 0.18
          : (1 - distance) * span * 0.45 + state.jitter[i] * span * 0.1;
      }
    }

    function build() {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const key = `${width}|${height}|${ratio}|${settings.gap}|${settings.pixelSize}`;
      if (key === state.key) return;
      state.key = key;
      state.width = width;
      state.height = height;
      state.ratio = ratio;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);

      const columns = Math.floor((width - 1) / settings.gap) + 1;
      const rows = Math.floor((height - 1) / settings.gap) + 1;
      const offsetX = (width - (columns - 1) * settings.gap) / 2;
      const offsetY = (height - (rows - 1) * settings.gap) / 2;
      const count = columns * rows;
      const previous = state.presence;
      state.count = count;
      state.x = new Float32Array(count);
      state.y = new Float32Array(count);
      state.tint = new Uint8Array(count);
      state.size = new Float32Array(count);
      state.phase = new Float32Array(count);
      state.rate = new Float32Array(count);
      state.jitter = new Float32Array(count);
      state.presence = new Float32Array(count);
      state.delay = new Float32Array(count);

      let i = 0;
      for (let column = 0; column < columns; column++) {
        for (let row = 0; row < rows; row++) {
          state.x[i] = offsetX + column * settings.gap;
          state.y[i] = offsetY + row * settings.gap;
          state.tint[i] = Math.floor(Math.random() * settings.colors.length);
          state.size[i] = settings.pixelSize * (0.28 + Math.random() * 0.72);
          state.phase[i] = Math.random() * Math.PI * 2;
          state.rate[i] = 0.55 + Math.random() * 0.9;
          state.jitter[i] = Math.random();
          if (previous.length) state.presence[i] = previous[Math.min(i, previous.length - 1)];
          i++;
        }
      }
      state.maxDistance = Math.hypot(width, height);
      schedule();
    }

    function setActiveState(value, x, y) {
      if (state.active === value) return;
      state.active = value;
      state.changedAt = state.time;
      if (value) {
        const useCoords = x !== undefined && y !== undefined;
        state.originX = useCoords ? x : state.width / 2;
        state.originY = useCoords ? y : state.height / 2;
      }
      schedule();
      if (value) container.setAttribute("data-active", "");
      else container.removeAttribute("data-active");
      wake();
    }

    function draw() {
      const { width, height, ratio } = state;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const maskKey = `${state.count}|${width}|${height}|${settings.fade}`;
      if (state.maskKey !== maskKey) {
        state.maskKey = maskKey;
        state.mask = new Float32Array(state.count);
        const near = Math.min(width, height) * 0.06;
        const far = Math.min(width, height) * 0.44;
        for (let i = 0; i < state.count; i++) {
          const edge = Math.min(state.x[i], width - state.x[i], state.y[i], height - state.y[i]);
          const t = clamp((edge - near) / (far - near), 0, 1);
          state.mask[i] = 1 - settings.fade * t * t * t * (t * (t * 6 - 15) + 10);
        }
      }

      let presenceSum = 0;
      const elapsed = state.time - state.changedAt;
      const appearStep = state.dt / APPEAR;
      const exitStep = state.dt / EXIT;
      for (let i = 0; i < state.count; i++) {
        const current = state.presence[i];
        const ready = elapsed >= state.delay[i] || reduce;
        const target = state.active ? (ready ? 1 : 0) : ready ? 0 : current;
        if (reduce) state.presence[i] = target;
        else if (target > current) state.presence[i] = Math.min(1, current + appearStep);
        else if (target < current) state.presence[i] = Math.max(0, current - exitStep);
        presenceSum += state.presence[i];
      }
      const presenceAvg = state.count ? presenceSum / state.count : 0;

      if (settings.glow > 0 && presenceAvg > 0.001) {
        const [r, g, b] = settings.glowColor;
        const cx = state.spotPower > 0.01 ? state.spotX : state.originX;
        const cy = state.spotPower > 0.01 ? state.spotY : state.originY;
        const reach = Math.max(width, height) * 0.85;
        const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach);
        const strength = settings.glow * settings.opacity * 0.28 * Math.min(1, presenceAvg * 1.4);
        gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${strength})`);
        gradient.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${strength * 0.35})`);
        gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
      }

      const spotRadius = Math.min(width, height) * 0.38 + 30;
      const spotStrength = settings.spotlight * state.spotPower;
      const pulses = state.pulses;
      const twinkle = reduce ? 0 : smoothstep(0, 100, settings.speed) > 0 ? 1 : 0;
      const frequency = (settings.speed / 35) * 1.35;

      for (let color = 0; color < settings.colors.length; color++) {
        ctx.fillStyle = settings.colors[color];
        for (let i = 0; i < state.count; i++) {
          if (state.tint[i] !== color) continue;
          const presence = state.presence[i];
          if (presence <= 0.002) continue;
          const x = state.x[i];
          const y = state.y[i];
          let size = state.size[i];
          let alpha = 0.48 + presence * 0.38;
          if (twinkle) {
            const wave = Math.sin(state.phase[i] + state.time * frequency * state.rate[i]);
            size *= 0.62 + 0.38 * wave;
            alpha += 0.12 * wave + (state.jitter[i] > 0.92 ? 0.35 * Math.max(0, wave) : 0);
          }
          size *= easeOutBack(presence);
          const flash = presence < 1 && state.active ? Math.sin(presence * Math.PI) : 0;
          size *= 1 + flash * 0.85;
          alpha += flash * 0.55;
          if (spotStrength > 0.001) {
            const near = smoothstep(spotRadius, 0, Math.hypot(x - state.spotX, y - state.spotY));
            size *= 1 + spotStrength * near * near * 2.2;
            alpha += spotStrength * near * 0.42;
          }
          alpha = Math.min(1, alpha) * state.mask[i] * settings.opacity;
          if (alpha <= 0.004) continue;
          for (let p = 0; p < pulses.length; p++) {
            const pulse = pulses[p];
            const band = (Math.hypot(x - pulse.x, y - pulse.y) - pulse.radius) / 26;
            const wave = Math.exp(-band * band) * pulse.power;
            size *= 1 + wave * 1.35;
            alpha = Math.min(1, alpha + wave * 0.48);
          }
          if (size <= 0.05) continue;
          ctx.globalAlpha = alpha;
          if (settings.shape === 1) {
            ctx.beginPath();
            ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (settings.shape === 2) {
            const half = size * 0.62;
            ctx.beginPath();
            ctx.moveTo(x, y - half);
            ctx.lineTo(x + half, y);
            ctx.lineTo(x, y + half);
            ctx.lineTo(x - half, y);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillRect(x - size * 0.5, y - size * 0.5, size, size);
          }
        }
      }
      ctx.globalAlpha = 1;
      return presenceSum;
    }

    function frame(now) {
      state.raf = 0;
      if (!state.alive) return;
      const dt = state.last ? Math.min(0.05, (now - state.last) / 1000) : 1 / 60;
      state.last = now;
      state.dt = dt;
      state.time += dt;
      build();

      if (state.introAt >= 0 && state.time >= state.introAt) {
        state.introAt = -1;
        if (!state.active) {
          const ox = state.introOrigin ? state.introOrigin[0] * state.width : state.width / 2;
          const oy = state.introOrigin ? state.introOrigin[1] * state.height : 0;
          setActiveState(true, ox, oy);
          if (!reduce) {
            state.pulses.push({ x: ox, y: oy, radius: 0, power: 0.9 });
          }
          state.releaseAt = state.time + settings.revealDuration / 1000 + 0.55;
        }
      }

      if (state.releaseAt >= 0 && state.time >= state.releaseAt && !state.hovering) {
        state.releaseAt = -1;
        setActiveState(false);
      }

      const want = state.hovering && !reduce ? 1 : 0;
      state.spotPower += (want - state.spotPower) * (1 - Math.exp(-(want ? 6 : 3) * dt));
      const stiffness = 120;
      const damping = 2 * Math.sqrt(stiffness) * 0.9;
      state.spotVX += (stiffness * (state.pointerX - state.spotX) - damping * state.spotVX) * dt;
      state.spotVY += (stiffness * (state.pointerY - state.spotY) - damping * state.spotVY) * dt;
      state.spotX += state.spotVX * dt;
      state.spotY += state.spotVY * dt;

      const pulseSpeed = state.maxDistance / Math.max(0.35, (settings.revealDuration / 1000) * 0.9);
      state.pulses = state.pulses.filter((pulse) => {
        pulse.radius += pulseSpeed * dt;
        pulse.power = Math.max(0, 1 - pulse.radius / (state.maxDistance + 40));
        return pulse.power > 0;
      });

      const presence = draw();
      const settling =
        state.active ||
        state.introAt >= 0 ||
        presence > 0 ||
        state.pulses.length > 0 ||
        state.spotPower > 0.002 ||
        Math.abs(state.spotVX) + Math.abs(state.spotVY) > 0.5;
      if (settling && state.visible) state.raf = requestAnimationFrame(frame);
      else state.last = 0;
    }

    function wake() {
      if (!state.raf && state.alive && state.visible) state.raf = requestAnimationFrame(frame);
    }

    function localCoords(event) {
      const rect = container.getBoundingClientRect();
      return [event.clientX - rect.left, event.clientY - rect.top];
    }

    function onEnter(event) {
      const [x, y] = localCoords(event);
      state.hovering = event.pointerType !== "touch";
      state.pointerX = x;
      state.pointerY = y;
      if (state.spotPower < 0.01) {
        state.spotX = x;
        state.spotY = y;
        state.spotVX = 0;
        state.spotVY = 0;
      }
      state.releaseAt = -1;
      state.introAt = -1;
      setActiveState(true, settings.origin === "pointer" ? x : state.width / 2, settings.origin === "pointer" ? y : state.height / 2);
      wake();
    }

    function onMove(event) {
      const [x, y] = localCoords(event);
      state.pointerX = x;
      state.pointerY = y;
      wake();
    }

    function onLeave(event) {
      state.hovering = false;
      if (event.pointerType === "touch") state.releaseAt = state.time + 1.0;
      else setActiveState(false);
      wake();
    }

    function onDown(event) {
      const [x, y] = localCoords(event);
      if (!state.active) setActiveState(true, x, y);
      if (settings.clickPulse && !reduce) {
        state.pulses.push({ x, y, radius: 0, power: 1 });
      }
      wake();
    }

    function onFocusIn() {
      state.releaseAt = -1;
      state.introAt = -1;
      setActiveState(true, state.width / 2, state.height / 2);
    }

    function onFocusOut(event) {
      if (container.contains(event.relatedTarget)) return;
      if (!state.hovering) setActiveState(false);
    }

    container.addEventListener("pointerenter", onEnter);
    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerleave", onLeave);
    container.addEventListener("pointerdown", onDown);
    container.addEventListener("focusin", onFocusIn);
    container.addEventListener("focusout", onFocusOut);

    const resizeObserver = new ResizeObserver(() => {
      build();
      wake();
    });
    resizeObserver.observe(container);

    build();
    state.pointerX = state.width / 2;
    state.pointerY = state.height / 2;
    state.spotX = state.pointerX;
    state.spotY = state.pointerY;
    state.originX = state.width / 2;
    state.originY = state.height / 2;

    return {
      // Triggered when the 3D Minecraft character lands on top of the cards!
      triggerIntro(delayMs = 0, normX = 0.5, normY = 0.0) {
        if (reduce) return;
        build();
        state.introOrigin = [normX, normY];
        state.introAt = state.time + Math.max(0, delayMs) / 1000;
        wake();
      },
      triggerPulse(normX = 0.5, normY = 0.0) {
        if (reduce) return;
        build();
        state.pulses.push({ x: normX * state.width, y: normY * state.height, radius: 0, power: 0.85 });
        wake();
      },
      setVisible(v) {
        state.visible = Boolean(v);
        if (state.visible) wake();
      },
      destroy() {
        state.alive = false;
        cancelAnimationFrame(state.raf);
        resizeObserver.disconnect();
        container.removeEventListener("pointerenter", onEnter);
        container.removeEventListener("pointermove", onMove);
        container.removeEventListener("pointerleave", onLeave);
        container.removeEventListener("pointerdown", onDown);
        container.removeEventListener("focusin", onFocusIn);
        container.removeEventListener("focusout", onFocusOut);
      },
    };
  }

  window.createPixelCard = createPixelCard;
})();
