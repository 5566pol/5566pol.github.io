(() => {
  "use strict";

  // =========================================================================
  // Vanilla WebGL2 Holographic Trading Card Engine (ported from Holo_Card.txt)
  // Zero framework dependencies + procedural HD ACG Pass artwork (file:// safe)
  // =========================================================================

  const PRESETS = ["stars", "shards", "cosmos", "bursts", "gold", "rainbow", "swirl", "glitter"];
  const SHADER_PRESET_MAP = {
    bursts: 0,
    stars: 1,
    shards: 2,
    cosmos: 3,
    rainbow: 4,
    swirl: 5,
    glitter: 6,
    gold: 7,
  };

  const PERSPECTIVE = 1100;

  const VERTEX_SRC = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

  const FRAGMENT_SRC = `#version 300 es
precision highp float;

uniform sampler2D uArt;
uniform vec2 uSize;
uniform float uAspect;
uniform vec2 uTilt;
uniform vec2 uLight;
uniform float uDistance;
uniform int uPreset;
uniform float uIntensity;
uniform float uScale;
uniform float uEdge;
uniform float uFrame;
uniform float uRadius;
uniform float uGlare;
uniform vec3 uFoil;
uniform float uReady;

out vec4 outColor;

const float TAU = 6.28318530718;

struct Foil {
  float mask;
  float angle;
  float jitter;
  vec2 facet;
};

float hash(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec2 hash2(vec2 p) {
  return vec2(hash(p), hash(p + 17.31));
}

vec3 hue(float t) {
  t = abs(fract(t * 0.5) * 2.0 - 1.0);
  vec3 c = mix(vec3(0.1, 0.25, 1.0), vec3(0.0, 0.85, 1.0), smoothstep(0.0, 0.25, t));
  c = mix(c, vec3(0.25, 1.0, 0.2), smoothstep(0.25, 0.45, t));
  c = mix(c, vec3(1.0, 0.92, 0.05), smoothstep(0.45, 0.65, t));
  c = mix(c, vec3(1.0, 0.45, 0.05), smoothstep(0.65, 0.85, t));
  return mix(c, vec3(0.95, 0.12, 0.3), smoothstep(0.85, 1.0, t));
}

Foil bursts(vec2 p) {
  vec2 q = mat2(0.7071068, 0.7071068, -0.7071068, 0.7071068) * (p - vec2(0.5, 0.5 * uAspect)) / (0.283 / uScale);
  vec2 d = fract(q) - 0.5;
  float u = length(d) / 0.49;
  float angle = atan(d.y, d.x);
  if (u < 0.12) {
    float ring = min(floor(u / 0.045 + 0.5), 2.0);
    float count = max(1.0, ring * 6.0);
    float spot = (floor(angle / TAU * count) + 0.5) / count * TAU;
    vec2 dotP = vec2(cos(spot), sin(spot)) * ring * 0.045;
    float m = smoothstep(0.024, 0.012, length(d / 0.49 - dotP));
    return Foil(m, angle, 0.5, vec2(0.0));
  }
  bool inner = u < 0.66;
  float slot = angle / TAU * (inner ? 56.0 : 72.0);
  bool shifted = mod(floor(slot), 2.0) > 0.5;
  vec2 band = inner ? (shifted ? vec2(0.45, 0.61) : vec2(0.33, 0.49)) : (shifted ? vec2(0.84, 0.99) : vec2(0.7, 0.85));
  float across = abs(u - (band.x + band.y) * 0.5) / ((band.y - band.x) * 0.5);
  float along = abs(fract(slot) - 0.5) * 2.0;
  float width = inner ? 0.72 : 0.6;
  float m = smoothstep(1.0, 0.78, across) * smoothstep(width, width - 0.2, along);
  return Foil(m, angle, 0.5, vec2(0.0));
}

Foil stars(vec2 p) {
  Foil best = Foil(0.0, 0.0, 0.0, vec2(0.0));
  vec2 g = p / (0.08 / uScale);
  vec2 base = floor(g);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = base + vec2(float(i), float(j));
      float pick = hash(id + 1.3);
      vec2 d = g - (id + 0.5 + (hash2(id) - 0.5) * 0.55);
      float m = smoothstep(0.07, 0.035, length(d));
      if (pick < 0.62) {
        float size = mix(0.16, 0.5, pow(hash(id + 9.0), 1.8));
        float sector = TAU / (pick < 0.3 ? 4.0 : 5.0);
        float k = abs(fract((atan(d.y, d.x) + hash(id + 4.0) * TAU) / sector) - 0.5) * 2.0;
        float edge = size * mix(1.0, 0.36, pow(k, 0.6));
        m = smoothstep(edge, edge * 0.8, length(d));
      }
      if (m > best.mask) best = Foil(m, hash(id + 6.0) * TAU, hash(id + 8.0), (hash2(id + 2.0) - 0.5) * 0.6);
    }
  }
  return best;
}

Foil shards(vec2 p) {
  vec2 g = p * 19.0 * uScale;
  vec2 base = floor(g);
  float best = 9.0;
  float second = 9.0;
  vec2 id = base;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 cell = base + vec2(float(i), float(j));
      float d = length(cell + 0.08 + hash2(cell) * 0.84 - g);
      if (d < best) {
        second = best;
        best = d;
        id = cell;
      } else if (d < second) {
        second = d;
      }
    }
  }
  float crack = smoothstep(0.015, 0.07, second - best);
  float shine = 0.25 + 0.75 * pow(hash(id + 7.7), 2.0);
  return Foil((0.2 + 0.8 * crack) * shine, hash(id + 3.17) * TAU, hash(id + 11.73), (hash2(id + 5.0) - 0.5) * 0.5);
}

Foil cosmos(vec2 p) {
  Foil best = Foil(0.0, 0.0, 0.0, vec2(0.0));
  vec2 g = p / (0.16 / uScale);
  vec2 base = floor(g);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = base + vec2(float(i), float(j));
      vec2 d = g - (id + 0.5 + (hash2(id) - 0.5) * 0.7);
      float size = mix(0.16, 0.52, hash(id + 2.0));
      float r = length(d);
      float m = max(smoothstep(0.05, 0.0, abs(r - size)), smoothstep(size, size - 0.04, r) * 0.22);
      if (m > best.mask) best = Foil(m, hash(id + 6.0) * TAU + atan(d.y, d.x) * 0.5, hash(id + 1.0), (hash2(id + 4.0) - 0.5) * 0.5);
    }
  }
  vec2 fine = p / (0.035 / uScale);
  vec2 cell = floor(fine);
  float dots = smoothstep(0.2, 0.1, length(fine - cell - 0.5 - (hash2(cell + 9.0) - 0.5) * 0.6)) * step(0.55, hash(cell + 2.0));
  if (dots > best.mask) best = Foil(dots, hash(cell) * TAU, hash(cell + 3.0), (hash2(cell + 7.0) - 0.5) * 0.6);
  return best;
}

Foil rainbow(vec2 p) {
  return Foil(0.86 + 0.14 * hash(floor(p * 700.0 * uScale)), 0.2, 0.5, vec2(0.0));
}

Foil swirl(vec2 p) {
  vec2 d = p - vec2(0.5, 0.42 * uAspect);
  float angle = atan(d.y, d.x);
  float rays = 0.55 + 0.45 * smoothstep(0.3, 0.7, abs(fract(angle / TAU * 60.0 * uScale) - 0.5) * 2.0);
  return Foil(rays, angle, length(d), vec2(0.0));
}

Foil glitter(vec2 p) {
  vec2 g = p * 72.0 * uScale;
  vec2 cell = floor(g);
  float size = mix(0.18, 0.4, hash(cell + 3.0));
  float m = smoothstep(size, size * 0.55, length(fract(g) - 0.5 - (hash2(cell) - 0.5) * 0.5)) * step(0.25, hash(cell + 5.0));
  return Foil(m, hash(cell + 7.0) * TAU, hash(cell + 9.0), (hash2(cell + 11.0) - 0.5) * 0.9);
}

Foil gold(vec2 p) {
  Foil flake = glitter(p * 0.8);
  if (flake.mask > 0.5) return flake;
  float etch = 0.55 + 0.45 * smoothstep(0.2, 0.8, abs(fract((p.x * 0.6 + p.y) * 140.0 * uScale) - 0.5) * 2.0);
  return Foil(etch, 0.9, 0.4, vec2(0.0));
}

vec3 sparkles(vec2 p, vec3 halfway, vec2 sweep, float awake) {
  vec2 g = p * 62.0;
  vec2 cell = floor(g);
  vec2 d = fract(g) - 0.5 - (hash2(cell) - 0.5) * 0.36;
  float spin = hash(cell + 3.0) * TAU;
  d = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * d;
  vec2 a = abs(d);
  float hexagon = max(a.x * 0.866 + a.y * 0.5, a.y);
  float size = mix(0.22, 0.38, hash(cell + 2.0));
  float piece = smoothstep(size, size - 0.07, hexagon) * step(0.42, hash(cell + 4.0));
  vec3 facet = normalize(vec3((hash2(cell + 6.0) - 0.5) * 0.9, 1.0));
  float flash = pow(max(dot(facet, halfway), 0.0), 6.0);
  vec3 tint = hue(dot(sweep, vec2(cos(spin), sin(spin))) * 1.2 + dot(sweep, vec2(0.8, 0.6)) * 0.8 + hash(cell + 8.0) * 0.5);
  vec3 color = piece * tint * (0.3 + 1.6 * flash) * awake;
  vec2 fine = p * 210.0;
  vec2 speckCell = floor(fine);
  float speck = smoothstep(0.24, 0.0, length(fract(fine) - 0.5 - (hash2(speckCell) - 0.5) * 0.5)) * step(0.72, hash(speckCell + 1.0));
  float speckFlash = pow(max(dot(normalize(vec3((hash2(speckCell + 2.0) - 0.5) * 0.9, 1.0)), halfway), 0.0), 10.0);
  return color + vec3(1.2) * speck * speckFlash * (1.0 - piece);
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x / uSize.x, 1.0 - gl_FragCoord.y / uSize.y);
  vec2 p = vec2(uv.x, uv.y * uAspect);
  vec2 center = vec2(0.5, 0.5 * uAspect);
  vec2 q = abs(p - center) - center + uRadius;
  float outside = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float pixel = 1.0 / uSize.x;
  float alpha = clamp(0.5 - outside / pixel, 0.0, 1.0);
  vec4 sampled = texture(uArt, uv);
  if (uReady > 0.5) alpha *= sampled.a;
  if (alpha <= 0.0) {
    outColor = vec4(0.0);
    return;
  }
  vec3 art = uReady > 0.5 ? pow(sampled.rgb, vec3(2.2)) : vec3(0.12);

  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cos(uTilt.x), sin(uTilt.x), 0.0, -sin(uTilt.x), cos(uTilt.x));
  mat3 ry = mat3(cos(uTilt.y), 0.0, -sin(uTilt.y), 0.0, 1.0, 0.0, sin(uTilt.y), 0.0, cos(uTilt.y));
  mat3 turn = rx * ry;
  vec3 world = turn * vec3(p - center, 0.0);
  vec3 view = normalize(transpose(turn) * (vec3(0.0, 0.0, uDistance) - world));
  vec3 lamp = vec3((uLight - 0.5) * vec2(1.1, 1.1 * uAspect), 0.9);
  vec3 light = normalize(transpose(turn) * (lamp - world));
  vec3 halfway = normalize(light + view);
  vec2 sweep = light.xy + view.xy;
  float sheen = pow(max(halfway.z, 0.0), 10.0);
  float shine = pow(max(halfway.z, 0.0), 80.0);
  float frame = 1.0 - smoothstep(uFrame - pixel, uFrame + pixel, -outside);

  Foil f;
  if (uPreset == 0) f = bursts(p);
  else if (uPreset == 1) f = stars(p);
  else if (uPreset == 2) f = shards(p);
  else if (uPreset == 3) f = cosmos(p);
  else if (uPreset == 4) f = rainbow(p);
  else if (uPreset == 5) f = swirl(p);
  else if (uPreset == 6) f = glitter(p);
  else f = gold(p);

  vec3 metal = uPreset == 7 ? vec3(1.0, 0.74, 0.38) * dot(uFoil, vec3(0.3333)) * 1.15 : uFoil;
  vec4 look = uPreset == 0 ? vec4(0.25, 1.9, 0.12, 1.0)
    : uPreset == 1 ? vec4(0.6, 1.4, 0.3, 1.0)
    : uPreset == 2 ? vec4(0.9, 0.9, 0.6, 0.5)
    : uPreset == 3 ? vec4(0.7, 1.2, 0.35, 0.85)
    : uPreset == 4 ? vec4(0.0, 2.2, 0.0, 0.45)
    : uPreset == 5 ? vec4(1.6, 0.3, 0.0, 0.4)
    : uPreset == 6 ? vec4(0.9, 1.0, 0.6, 1.0)
    : vec4(0.3, 1.0, 0.2, 0.95);
  vec2 dir = vec2(cos(f.angle), sin(f.angle));
  float phase = dot(sweep, dir) * look.x + dot(sweep, vec2(0.8, 0.6)) * look.y + f.jitter * look.z;
  float spoke = 1.0;
  if (uPreset == 5) {
    float facing = dot(normalize(sweep + 0.0001), dir);
    phase = f.jitter * 2.4 + facing * 0.6 + length(sweep) * 0.8;
    spoke = 0.3 + 0.7 * smoothstep(0.25, 0.95, abs(facing));
  }
  vec3 tint = hue(phase);
  if (uPreset == 7) tint = mix(tint, metal, 0.65);
  float glint = pow(max(dot(normalize(vec3(f.facet, 1.0)), halfway), 0.0), 24.0) * step(0.001, length(f.facet));
  bool layered = uPreset == 2 || uPreset == 4 || uPreset == 5 || uPreset == 7;
  vec3 foil = (layered ? tint : mix(tint, vec3(1.0), 0.12)) * (1.15 + 0.3 * sheen) + metal * glint * 1.2;
  float tilted = smoothstep(0.02, 0.21, length(sin(uTilt)));
  float awake = mix(0.26, 1.0, tilted);
  float strength = uIntensity * f.mask * (1.0 - frame) * awake;
  float band = uPreset == 5 ? spoke : layered ? 0.25 + 0.75 * smoothstep(0.3, 0.95, 0.5 + 0.5 * cos(phase * TAU * 0.5 + 1.3)) : 1.0;
  vec3 color = layered
    ? 1.0 - (1.0 - art) * (1.0 - clamp(foil * look.w * band * strength, 0.0, 1.0))
    : mix(art, foil, clamp(strength * look.w, 0.0, 1.0));
  color += sparkles(p, halfway, sweep, mix(0.55, 1.0, tilted)) * uEdge * frame;
  color += uFoil * sheen * 0.12 * frame;
  color += vec3(sheen * 0.07 + shine * 0.3) * uGlare;
  color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
  outColor = vec4(color * alpha, alpha);
}
`;

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return sh;
    gl.deleteShader(sh);
    return null;
  }

  // Generate crisp 630x880 HD ACG Collector Pass front card texture on an offscreen canvas.
  // Embeds the user's Minecraft character portrait + Violet Evergarden / Bocchi the Rock STARRY aesthetic!
  function buildDefaultPassArtCanvas(skinImage) {
    const c = document.createElement("canvas");
    c.width = 630;
    c.height = 880;
    const g = c.getContext("2d");
    if (!g) return c;

    // 1. Metallic silver-slate outer trading-card frame
    const outerGrad = g.createLinearGradient(0, 0, 630, 880);
    outerGrad.addColorStop(0, "#d7dce5");
    outerGrad.addColorStop(0.45, "#eef1f6");
    outerGrad.addColorStop(0.8, "#c9d2df");
    outerGrad.addColorStop(1, "#dde3ec");
    g.fillStyle = outerGrad;
    g.fillRect(0, 0, 630, 880);

    // 2. Inner deep indigo-slate ACG card body (lets holographic foil shine dramatically!)
    const pad = 26;
    const iw = 630 - pad * 2;
    const ih = 880 - pad * 2;
    const r = 22;

    const roundRect = (x, y, w, h, rad) => {
      g.beginPath();
      g.moveTo(x + rad, y);
      g.arcTo(x + w, y, x + w, y + h, rad);
      g.arcTo(x + w, y + h, x, y + h, rad);
      g.arcTo(x, y + h, x, y, rad);
      g.arcTo(x, y, x + w, y, rad);
      g.closePath();
    };

    g.save();
    roundRect(pad, pad, iw, ih, r);
    g.clip();

    const bgGrad = g.createLinearGradient(pad, pad, pad + iw, pad + ih);
    bgGrad.addColorStop(0, "#1d2638");
    bgGrad.addColorStop(0.42, "#2c405c");
    bgGrad.addColorStop(0.75, "#1b2436");
    bgGrad.addColorStop(1, "#141926");
    g.fillStyle = bgGrad;
    g.fillRect(pad, pad, iw, ih);

    // Subtle diagonal technical grid & Japanese radial spell-circle geometry
    g.strokeStyle = "rgba(255, 255, 255, 0.08)";
    g.lineWidth = 1.5;
    for (let x = pad; x < pad + iw; x += 28) {
      g.beginPath();
      g.moveTo(x, pad);
      g.lineTo(x, pad + ih);
      g.stroke();
    }
    for (let y = pad; y < pad + ih; y += 28) {
      g.beginPath();
      g.moveTo(pad, y);
      g.lineTo(pad + iw, y);
      g.stroke();
    }

    // Glowing constellation & starlight rings behind portrait
    const cx = 315;
    const cy = 355;
    const halo = g.createRadialGradient(cx, cy, 30, cx, cy, 240);
    halo.addColorStop(0, "rgba(186, 224, 255, 0.48)");
    halo.addColorStop(0.55, "rgba(120, 174, 232, 0.16)");
    halo.addColorStop(1, "rgba(20, 26, 40, 0)");
    g.fillStyle = halo;
    g.fillRect(pad, pad, iw, 540);

    // Magic geometric rings
    g.strokeStyle = "rgba(226, 240, 255, 0.34)";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, 178, 0, Math.PI * 2);
    g.stroke();

    g.setLineDash([7, 7]);
    g.strokeStyle = "rgba(226, 240, 255, 0.24)";
    g.beginPath();
    g.arc(cx, cy, 152, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);

    // 8-point star filigree
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = "rgba(235, 245, 255, 0.22)";
    g.lineWidth = 1.6;
    for (let i = 0; i < 2; i++) {
      g.rotate(i * (Math.PI / 4));
      g.strokeRect(-114, -114, 228, 228);
    }
    g.restore();

    // Header Bar: SR Badge + Pass Title + Serial No.
    g.fillStyle = "rgba(255, 255, 255, 0.14)";
    roundRect(54, 52, 74, 34, 17);
    g.fill();
    g.strokeStyle = "rgba(255, 255, 255, 0.45)";
    g.lineWidth = 1.5;
    g.stroke();

    g.fillStyle = "#f4f7fc";
    g.font = "700 18px 'Cascadia Mono', Consolas, monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("SR", 91, 70);

    g.textAlign = "left";
    g.fillStyle = "rgba(232, 240, 252, 0.9)";
    g.font = "600 16px 'Cascadia Mono', Consolas, monospace";
    g.fillText("STARRY · ACG PASS", 142, 70);

    g.textAlign = "right";
    g.fillStyle = "rgba(216, 230, 248, 0.72)";
    g.font = "500 15px 'Cascadia Mono', Consolas, monospace";
    g.fillText("NO. 2026-001", 574, 70);

    // Subtle corner viewfinder ticks matching the site's cursor language!
    g.strokeStyle = "rgba(232, 242, 255, 0.55)";
    g.lineWidth = 2.5;
    const drawCorner = (x, y, dx, dy) => {
      g.beginPath();
      g.moveTo(x, y + dy * 18);
      g.lineTo(x, y);
      g.lineTo(x + dx * 18, y);
      g.stroke();
    };
    drawCorner(56, 114, 1, 1);
    drawCorner(574, 114, -1, 1);
    drawCorner(56, 560, 1, -1);
    drawCorner(574, 560, -1, -1);

    // Portrait Art Frame: Render crisp pixel-art bust directly from minecraft-skin.png!
    if (skinImage && skinImage.naturalWidth >= 64) {
      g.save();
      g.imageSmoothingEnabled = false;

      // Soft drop shadow behind pixel bust
      g.shadowColor = "rgba(8, 12, 24, 0.55)";
      g.shadowBlur = 24;
      g.shadowOffsetY = 14;

      // Head base (8x8 at 8,8) + Hat/Hair overlay (8x8 at 40,8)
      const headSize = 188;
      const hx = cx - headSize / 2;
      const hy = 212;

      // Torso + Slim Arms below head
      const pxScale = headSize / 8; // 23.5px per skin pixel
      const ty = hy + headSize - 4;
      const torsoW = 8 * pxScale;
      const torsoH = 10 * pxScale;
      const armW = 3 * pxScale;

      // Torso inner & jacket overlay
      g.drawImage(skinImage, 20, 20, 8, 10, cx - torsoW / 2, ty, torsoW, torsoH);
      g.drawImage(skinImage, 20, 36, 8, 10, cx - torsoW / 2 - 4, ty - 2, torsoW + 8, torsoH + 4);

      // Left & Right Slim Arms (3px wide) + Sleeves
      g.drawImage(skinImage, 44, 20, 3, 10, cx - torsoW / 2 - armW + 1, ty, armW, torsoH);
      g.drawImage(skinImage, 44, 36, 3, 10, cx - torsoW / 2 - armW - 2, ty - 2, armW + 5, torsoH + 4);
      g.drawImage(skinImage, 36, 52, 3, 10, cx + torsoW / 2 - 1, ty, armW, torsoH);
      g.drawImage(skinImage, 52, 52, 3, 10, cx + torsoW / 2 - 3, ty - 2, armW + 5, torsoH + 4);

      // Head inner & 2nd-layer floating hood/hair bangs
      g.drawImage(skinImage, 8, 8, 8, 8, hx, hy, headSize, headSize);
      const hatPad = 11;
      g.drawImage(skinImage, 40, 8, 8, 8, hx - hatPad, hy - hatPad, headSize + hatPad * 2, headSize + hatPad * 2);

      g.restore();
    }

    // Bottom Scrim + Typography Plaque
    const scrim = g.createLinearGradient(0, 490, 0, 854);
    scrim.addColorStop(0, "rgba(18, 24, 38, 0)");
    scrim.addColorStop(0.28, "rgba(18, 24, 38, 0.86)");
    scrim.addColorStop(1, "rgba(13, 17, 28, 0.98)");
    g.fillStyle = scrim;
    g.fillRect(pad, 490, iw, 370);

    // Thin violet-amethyst accent bar (echoing Violet Evergarden + Bocchi pink-violet!)
    g.fillStyle = "#b794f4";
    roundRect(56, 608, 36, 5, 2.5);
    g.fill();

    // Name & Subtitle
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.fillStyle = "#f7f9fc";
    g.font = "600 42px 'Cascadia Mono', 'PingFang SC', 'Microsoft YaHei UI', sans-serif";
    g.fillText("5566pol", 56, 668);
    const nameWidth = g.measureText("5566pol").width;

    g.fillStyle = "rgba(216, 229, 246, 0.82)";
    g.font = "400 21px 'Cascadia Mono', 'PingFang SC', Consolas, monospace";
    g.fillText("Violet // 自动手记码农", Math.round(56 + nameWidth + 16), 664);

    // Divider line
    g.strokeStyle = "rgba(255, 255, 255, 0.16)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(56, 694);
    g.lineTo(574, 694);
    g.stroke();

    // Two sleek stat columns
    g.fillStyle = "rgba(185, 206, 232, 0.68)";
    g.font = "500 14px 'Cascadia Mono', Consolas, monospace";
    g.fillText("FAVORITES / 主推", 56, 728);
    g.fillText("RARITY / 稀有度", 390, 728);

    g.fillStyle = "#f2f6fb";
    g.font = "500 20px 'PingFang SC', 'Microsoft YaHei UI', sans-serif";
    g.fillText("紫罗兰永恒花园 · 孤独摇滚", 56, 760);

    g.fillStyle = "#ffd97d";
    g.font = "600 22px 'Cascadia Mono', Consolas, sans-serif";
    g.fillText("★ x114514", 390, 760);

    // Bottom flip hint footer + Starry seal square
    g.fillStyle = "rgba(214, 230, 250, 0.86)";
    g.font = "600 20px 'Cascadia Mono', 'PingFang SC', 'Microsoft YaHei UI', sans-serif";
    g.fillText("CLICK TO FLIP · 点击翻面查看档案背面", 56, 821);

    // Mini violet Star seal at bottom-right
    g.strokeStyle = "#b794f4";
    g.lineWidth = 2.5;
    roundRect(530, 792, 42, 42, 6);
    g.stroke();
    g.fillStyle = "#b794f4";
    g.font = "700 22px 'Noto Serif SC', 'Songti SC', serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("星", 551, 814);

    g.restore();

    // Crisp inner rim outline
    roundRect(pad, pad, iw, ih, r);
    g.strokeStyle = "rgba(255, 255, 255, 0.45)";
    g.lineWidth = 2;
    g.stroke();

    return c;
  }

  function createHoloPassCard(rootEl, options = {}) {
    const rotor = rootEl.querySelector(".holo-card__rotor");
    const shadowEl = rootEl.querySelector(".holo-card__shadow");
    const canvas = rootEl.querySelector(".holo-card__canvas");
    const fallbackImg = rootEl.querySelector(".holo-card__fallback");
    if (!rotor || !canvas) return null;

    const reduce = Boolean(options.reducedMotion);
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
    });

    let program = null;
    let texture = null;
    let buffer = null;
    const uniforms = {};
    let textureReady = false;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SRC);
      if (vs && fs) {
        program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.bindAttribLocation(program, 0, "position");
        gl.linkProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          gl.deleteProgram(program);
          program = null;
        }
      }
      if (program) {
        buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));

        for (const name of [
          "uArt", "uSize", "uAspect", "uTilt", "uLight", "uDistance",
          "uPreset", "uIntensity", "uScale", "uEdge", "uFrame",
          "uRadius", "uGlare", "uFoil", "uReady",
        ]) {
          uniforms[name] = gl.getUniformLocation(program, name);
        }
      }
    }

    const settings = {
      presetName: options.preset || "stars",
      intensity: 0.72,
      scale: 1.0,
      edgeSparkle: 0.82,
      frame: 0.042,
      glare: 0.48,
      foil: [0.78, 0.83, 0.90],
      radius: 16,
      tiltMax: 15,
      hoverScale: 1.035,
      idle: true,
    };

    const pointer = { x: 0.5, y: 0.5, inside: false };
    const state = {
      active: false,
      flipped: false,
      tiltX: 0,
      tiltY: 0,
      tiltVX: 0,
      tiltVY: 0,
      lightX: 0.36,
      lightY: 0.26,
      lightVX: 0,
      lightVY: 0,
      lift: 1,
      liftV: 0,
      turn: 0,
      turnV: 0,
      clock: 1.2,
    };

    let raf = 0;
    let last = 0;

    function uploadSourceToTexture(sourceEl) {
      if (fallbackImg && sourceEl instanceof HTMLCanvasElement) {
        try {
          fallbackImg.src = sourceEl.toDataURL("image/png");
        } catch {}
      } else if (fallbackImg && sourceEl instanceof HTMLImageElement) {
        fallbackImg.src = sourceEl.src;
      }

      if (!gl || !program || !texture) return;
      try {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceEl);
        gl.generateMipmap(gl.TEXTURE_2D);
        textureReady = true;
        rootEl.setAttribute("data-ready", "");
        draw();
        wake();
      } catch {
        textureReady = false;
      }
    }

    function draw() {
      if (!gl || !program) return;
      const w = canvas.width;
      const h = canvas.height;
      if (!w || !h) return;

      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(uniforms.uArt, 0);
      gl.uniform2f(uniforms.uSize, w, h);
      gl.uniform1f(uniforms.uAspect, h / w);
      gl.uniform2f(uniforms.uTilt, (state.tiltX * Math.PI) / 180, ((state.tiltY + state.turn) * Math.PI) / 180);
      gl.uniform2f(uniforms.uLight, state.lightX, state.lightY);
      gl.uniform1f(uniforms.uDistance, PERSPECTIVE / Math.max(1, canvas.clientWidth));
      gl.uniform1i(uniforms.uPreset, SHADER_PRESET_MAP[settings.presetName] ?? 1);
      gl.uniform1f(uniforms.uIntensity, settings.intensity);
      gl.uniform1f(uniforms.uScale, settings.scale);
      gl.uniform1f(uniforms.uEdge, settings.edgeSparkle);
      gl.uniform1f(uniforms.uFrame, settings.frame);
      gl.uniform1f(uniforms.uRadius, settings.radius / Math.max(1, canvas.clientWidth));
      gl.uniform1f(uniforms.uGlare, settings.glare);
      gl.uniform3f(uniforms.uFoil, settings.foil[0], settings.foil[1], settings.foil[2]);
      gl.uniform1f(uniforms.uReady, textureReady ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function spring(val, vel, target, stiffness, damping, dt) {
      const nextVel = vel + ((target - val) * stiffness - vel * damping) * dt;
      return [val + nextVel * dt, nextVel];
    }

    function tick(now) {
      raf = 0;
      if (!state.active) return;

      const dt = Math.min(1 / 30, Math.max(1 / 240, (now - last) / 1000));
      last = now;

      let targetX = 0;
      let targetY = 0;
      let lightX = 0.36;
      let lightY = 0.26;
      let lift = 1;
      const drifting = settings.idle && !reduce && !pointer.inside;

      if (pointer.inside && !reduce) {
        targetX = (0.5 - pointer.y) * 2 * settings.tiltMax;
        targetY = (pointer.x - 0.5) * 2 * settings.tiltMax;
        lightX = pointer.x;
        lightY = pointer.y;
        lift = settings.hoverScale;
      } else if (drifting) {
        state.clock += dt;
        const t = state.clock;
        targetX = Math.sin(t * 0.72) * settings.tiltMax * 0.32;
        targetY = Math.sin(t * 0.54 + 1.2) * settings.tiltMax * 0.44;
        lightX = 0.5 + Math.sin(t * 0.42) * 0.42;
        lightY = 0.38 + Math.sin(t * 0.34 + 0.6) * 0.3;
      }

      const steps = Math.ceil(dt / (1 / 240));
      const h = dt / steps;
      const turnTarget = state.flipped ? 180 : 0;

      for (let i = 0; i < steps; i++) {
        [state.tiltX, state.tiltVX] = spring(state.tiltX, state.tiltVX, targetX, 150, 16, h);
        [state.tiltY, state.tiltVY] = spring(state.tiltY, state.tiltVY, targetY, 150, 16, h);
        [state.lightX, state.lightVX] = spring(state.lightX, state.lightVX, lightX, 220, 30, h);
        [state.lightY, state.lightVY] = spring(state.lightY, state.lightVY, lightY, 220, 30, h);
        [state.lift, state.liftV] = spring(state.lift, state.liftV, lift, 300, 28, h);
        [state.turn, state.turnV] = reduce
          ? [turnTarget, 0]
          : spring(state.turn, state.turnV, turnTarget, 165, 19, h);
      }

      rotor.style.transform =
        `perspective(${PERSPECTIVE}px) scale(${state.lift.toFixed(4)}) rotateX(${state.tiltX.toFixed(3)}deg) rotateY(${(state.tiltY + state.turn).toFixed(3)}deg)`;

      if (shadowEl) {
        shadowEl.style.transform =
          `translate(${(-state.tiltY * 0.7).toFixed(2)}px, ${(state.tiltX * 0.7).toFixed(2)}px) scale(${(0.92 + (state.lift - 1) * 1.4).toFixed(3)})`;
      }

      if (Math.cos(((state.tiltY + state.turn) * Math.PI) / 180) > -0.05) {
        draw();
      }

      raf = requestAnimationFrame(tick);
    }

    function wake() {
      if (raf || !state.active) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      draw();
    }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    // Pointer tilt & click-to-flip handlers
    const trackPointer = (e) => {
      if (e.pointerType === "touch" && e.type === "pointermove" && !e.buttons) return;
      const rect = rootEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      pointer.y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
      pointer.inside = true;
      wake();
    };

    const leavePointer = () => {
      pointer.inside = false;
      wake();
    };

    const toggleFlip = () => {
      state.flipped = !state.flipped;
      rootEl.setAttribute("aria-pressed", String(state.flipped));
      wake();
    };

    rootEl.addEventListener("pointerenter", trackPointer);
    rootEl.addEventListener("pointermove", trackPointer);
    rootEl.addEventListener("pointerleave", leavePointer);
    rootEl.addEventListener("pointercancel", leavePointer);

    rootEl.addEventListener("click", (e) => {
      // Allow interactive links/buttons on the back of the card to work without accidentally flipping
      if (e.target instanceof Element && e.target.closest("a, button")) return;
      toggleFlip();
    });

    rootEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        if (e.target instanceof Element && e.target.closest("a, button")) return;
        e.preventDefault();
        if (!e.repeat) toggleFlip();
      }
    });

    // Build default HD ACG Pass art (refreshing once skin loads so her portrait appears inside!)
    uploadSourceToTexture(buildDefaultPassArtCanvas(null));

    function setSkinPortrait(imgEl) {
      uploadSourceToTexture(buildDefaultPassArtCanvas(imgEl));
    }

    function setCustomImageFile(file) {
      if (!file) return;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        // Draw centered cover crop onto 630x880 canvas so card aspect stays crisp
        const c = document.createElement("canvas");
        c.width = 630;
        c.height = 880;
        const g = c.getContext("2d");
        if (g) {
          const srcRatio = img.naturalWidth / img.naturalHeight;
          const dstRatio = c.width / c.height;
          let sw = img.naturalWidth;
          let sh = img.naturalHeight;
          let sx = 0;
          let sy = 0;
          if (srcRatio > dstRatio) {
            sw = sh * dstRatio;
            sx = (img.naturalWidth - sw) / 2;
          } else {
            sh = sw / dstRatio;
            sy = (img.naturalHeight - sh) / 2;
          }
          g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
          uploadSourceToTexture(c);
        }
        URL.revokeObjectURL(url);
      };
      img.src = url;
    }

    return {
      PRESETS,
      setActive(isActive) {
        state.active = Boolean(isActive);
        if (state.active) {
          resize();
          draw();
          wake();
        }
      },
      setPreset(name) {
        if (name in SHADER_PRESET_MAP) {
          settings.presetName = name;
          draw();
          wake();
        }
      },
      flip: toggleFlip,
      setSkinPortrait,
      setCustomImageFile,
    };
  }

  window.createHoloPassCard = createHoloPassCard;
})();
