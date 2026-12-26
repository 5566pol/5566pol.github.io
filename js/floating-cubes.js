(() => {
  "use strict";

  // =========================================================================
  // Single-Context WebGL1 Minecraft-Native 3D Pixel-Art Voxel Blocks (Page 5)
  // Renders 17 crisp polygonal 3D voxel cubes (7 primary contact blocks +
  // 10 surrounding AI / Dev / Gaming tech blocks) with 28x28 NEAREST-filtered
  // Minecraft chiseled-quartz block textures & 20x20 pixel-art logos, sharing
  // the exact voxel aesthetic and lighting DNA of the 3D Minecraft character!
  // =========================================================================

  const VS_SRC = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    attribute vec2 aUv;

    uniform mat4 uProjection;
    uniform mat4 uModel;

    varying vec2 vUv;
    varying vec3 vNormal;

    void main() {
      vec4 worldPos = uModel * vec4(aPos, 1.0);
      vUv = aUv;
      vNormal = normalize(mat3(uModel) * aNormal);
      gl_Position = uProjection * worldPos;
    }
  `;

  const FS_SRC = `
    precision mediump float;

    uniform sampler2D uTex;
    uniform vec3 uAccent;
    uniform float uHoverMix;

    varying vec2 vUv;
    varying vec3 vNormal;

    void main() {
      vec4 tex = texture2D(uTex, vUv);
      if (tex.a < 0.1) discard;

      // Exact same directional studio lighting DNA as js/minecraft-avatar.js
      vec3 n = normalize(vNormal);
      vec3 keyDir = normalize(vec3(-0.30, 0.86, 0.56));
      vec3 rimDir = normalize(vec3(0.45, 0.30, -0.75));
      float ndl = max(dot(n, keyDir), 0.0);
      float rim = max(dot(n, rimDir), 0.0);
      float hemi = n.y * 0.5 + 0.5;

      float light = 0.65 + ndl * 0.29 + hemi * 0.10 + rim * 0.04;
      vec3 rgb = tex.rgb * light;

      // Subtle crisp brand-color highlight wash on hover
      rgb = mix(rgb, mix(rgb, uAccent, 0.16) * 1.04, uHoverMix);
      rgb = min(rgb, vec3(1.0));
      gl_FragColor = vec4(rgb, 1.0);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || "Shader compile error");
    }
    return sh;
  }

  function mat4Identity() {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  }

  function mat4Mul(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
      out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
      out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function mat4Translate(x, y, z) {
    const m = mat4Identity();
    m[12] = x; m[13] = y; m[14] = z;
    return m;
  }

  function mat4Scale(s) {
    const m = mat4Identity();
    m[0] = m[5] = m[10] = s;
    return m;
  }

  function mat4RotX(rad) {
    const m = mat4Identity();
    const c = Math.cos(rad), s = Math.sin(rad);
    m[5] = c;  m[6] = s;
    m[9] = -s; m[10] = c;
    return m;
  }

  function mat4RotY(rad) {
    const m = mat4Identity();
    const c = Math.cos(rad), s = Math.sin(rad);
    m[0] = c; m[2] = -s;
    m[8] = s; m[10] = c;
    return m;
  }

  function mat4RotZ(rad) {
    const m = mat4Identity();
    const c = Math.cos(rad), s = Math.sin(rad);
    m[0] = c;  m[1] = s;
    m[4] = -s; m[5] = c;
    return m;
  }

  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    const m = new Float32Array(16);
    m[0] = f / aspect;
    m[5] = f;
    m[10] = (far + near) * nf;
    m[11] = -1;
    m[14] = 2 * far * near * nf;
    return m;
  }

  // Unit voxel cube with 2x2 UV atlas of 28x28 pixel faces (56x56 total):
  //   (0,0) Front (icon face) | (1,0) Top (sunlit chiseled quartz)
  //   (0,1) Side (framed block + inlaid gem) | (1,1) Bottom (shaded stone base)
  function buildVoxelCubeGeometry() {
    const s = 0.5;
    const eps = 0.002;
    const tile = (tx, ty) => [
      tx * 0.5 + eps,
      ty * 0.5 + eps,
      (tx + 1) * 0.5 - eps,
      (ty + 1) * 0.5 - eps,
    ];

    const positions = [];
    const normals = [];
    const uvs = [];

    function pushFace(v0, v1, v2, v3, n, rect) {
      const [u0, vTop, u1, vBot] = rect;
      const verts = [v0, v1, v2, v0, v2, v3];
      const texs = [
        [u0, vTop], [u0, vBot], [u1, vBot],
        [u0, vTop], [u1, vBot], [u1, vTop],
      ];
      for (let i = 0; i < 6; i++) {
        positions.push(verts[i][0], verts[i][1], verts[i][2]);
        normals.push(n[0], n[1], n[2]);
        uvs.push(texs[i][0], texs[i][1]);
      }
    }

    const rFront = tile(0, 0);
    const rTop   = tile(1, 0);
    const rSide  = tile(0, 1);
    const rBot   = tile(1, 1);

    pushFace([-s, s, s], [-s, -s, s], [s, -s, s], [s, s, s], [0, 0, 1], rFront);
    pushFace([s, s, -s], [s, -s, -s], [-s, -s, -s], [-s, s, -s], [0, 0, -1], rSide);
    pushFace([-s, s, -s], [-s, -s, -s], [-s, -s, s], [-s, s, s], [-1, 0, 0], rSide);
    pushFace([s, s, s], [s, -s, s], [s, -s, -s], [s, s, -s], [1, 0, 0], rSide);
    pushFace([-s, s, -s], [-s, s, s], [s, s, s], [s, s, -s], [0, 1, 0], rTop);
    pushFace([-s, -s, s], [-s, -s, -s], [s, -s, -s], [s, -s, s], [0, -1, 0], rBot);

    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      count: positions.length / 3,
    };
  }

  function pxHash(x, y, seed) {
    let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
    n = ((n ^ (n >> 13)) * 1274126177) | 0;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  }

  // Paint an exact hand-crafted 20x20 pixel sprite matrix straight onto the block face
  function paintPixelSprite(g, ox, oy, rows, palette) {
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        const col = palette[ch];
        if (!col) continue;
        g.fillStyle = col;
        g.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }

  // =========================================================================
  // 17 + 1 Icon Descriptors (20x20 crisp pixel-art logos on 28x28 MC blocks)
  // =========================================================================
  const ICONS = {
    // --- 7 Primary Social / Contact Portals (Chiseled Ivory Quartz) ---
    github: {
      seed: 11,
      accentSoft: "#4b5260",
      accentRgb: [0.16, 0.18, 0.22],
      drawIcon(g) {
        g.fillStyle = "#1d2026";
        g.fill(new Path2D("M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"));
      },
    },
    bilibili: {
      seed: 23,
      accentSoft: "#59c6eb",
      accentRgb: [0.00, 0.63, 0.84],
      drawIcon(g) {
        g.fillStyle = "#009fd4";
        g.fill(new Path2D("M17.813 4.653h.854c1.51.054 2.769.578 3.773 1.574 1.004.995 1.524 2.249 1.56 3.76v7.36c-.036 1.51-.556 2.769-1.56 3.773s-2.262 1.524-3.773 1.56H5.333c-1.51-.036-2.769-.556-3.773-1.56S.036 18.858 0 17.347v-7.36c.036-1.511.556-2.765 1.56-3.76 1.004-.996 2.262-1.52 3.773-1.574h.774l-1.174-1.12a1.234 1.234 0 0 1-.373-.906c0-.356.124-.658.373-.907l.027-.027c.267-.249.573-.373.92-.373.347 0 .653.124.92.373L9.653 4.44c.071.071.134.142.187.213h4.267a.836.836 0 0 1 .16-.213l2.853-2.747c.267-.249.573-.373.92-.373.347 0 .662.151.929.4.267.249.391.551.391.907 0 .355-.124.657-.373.906zM5.333 7.24c-.746.018-1.373.276-1.88.773-.506.498-.769 1.13-.786 1.894v7.52c.017.764.28 1.395.786 1.893.507.498 1.134.756 1.88.773h13.334c.746-.017 1.373-.275 1.88-.773.506-.498.769-1.129.786-1.893v-7.52c-.017-.765-.28-1.396-.786-1.894-.507-.497-1.134-.755-1.88-.773zM8 11.107c.373 0 .684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c0-.373.129-.689.386-.947.258-.257.574-.386.947-.386zm8 0c.373 0 .684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c.017-.391.15-.711.4-.96.249-.249.56-.373.933-.373Z"));
      },
    },
    steam: {
      seed: 37,
      accentSoft: "#5c7e9c",
      accentRgb: [0.16, 0.28, 0.40],
      drawIcon(g) {
        g.fillStyle = "#1f3750";
        g.fill(new Path2D("M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z"));
      },
    },
    x: {
      seed: 43,
      accentSoft: "#4d4d54",
      accentRgb: [0.12, 0.12, 0.14],
      drawIcon(g) {
        g.fillStyle = "#161618";
        g.fill(new Path2D("M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"));
      },
    },
    qq: {
      seed: 59,
      accentSoft: "#66d2fa",
      accentRgb: [0.07, 0.72, 0.96],
      drawIcon(g) {
        g.fillStyle = "#12b0ec";
        g.fill(new Path2D("M21.395 15.035a40 40 0 0 0-.803-2.264l-1.079-2.695c.001-.032.014-.562.014-.836C19.526 4.632 17.351 0 12 0S4.474 4.632 4.474 9.241c0 .274.013.804.014.836l-1.08 2.695a39 39 0 0 0-.802 2.264c-1.021 3.283-.69 4.643-.438 4.673.54.065 2.103-2.472 2.103-2.472 0 1.469.756 3.387 2.394 4.771-.611.188-1.352.497-1.642.911-.393.569-.124 1.227.375 1.158 1.805-.248 4.315-.428 5.511-.428.097 0 .193.001.29.001s.193-.001.29-.001c1.196 0 3.706.18 5.511.428.499.069.768-.589.375-1.158-.29-.414-1.031-.723-1.642-.911 1.638-1.384 2.394-3.302 2.394-4.771 0 0 1.563 2.537 2.103 2.472.252-.03.583-1.39-.438-4.673z"));
      },
    },
    douyin: {
      seed: 71,
      accentSoft: "#25d8d2",
      accentRgb: [0.95, 0.20, 0.36],
      drawIcon(g) {
        const p = new Path2D("M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z");
        g.save();
        g.translate(-1.2, -1.0);
        g.fillStyle = "#1fd0ca";
        g.fill(p);
        g.restore();

        g.save();
        g.translate(1.2, 1.0);
        g.fillStyle = "#fe2c55";
        g.fill(p);
        g.restore();

        g.fillStyle = "#18181b";
        g.fill(p);
      },
    },
    mail: {
      seed: 83,
      accentSoft: "#9e8ad4",
      accentRgb: [0.43, 0.34, 0.68],
      drawIcon(g) {
        g.strokeStyle = "#6852a3";
        g.lineWidth = 2.4;
        g.lineCap = "square";
        g.lineJoin = "miter";
        g.stroke(new Path2D("M3 5h18v14H3z"));
        g.stroke(new Path2D("M3.5 6.5 12 13.5l8.5-7"));
      },
    },
    copied: {
      seed: 97,
      accentSoft: "#4ade80",
      accentRgb: [0.10, 0.62, 0.34],
      drawIcon(g) {
        g.strokeStyle = "#15803d";
        g.lineWidth = 3.0;
        g.lineCap = "square";
        g.lineJoin = "miter";
        g.stroke(new Path2D("M4.5 12.5 9.5 17.5 19.5 7"));
      },
    },

    // --- 10 Surrounding AI / Dev / Gaming Tech Blocks (Polished Warm Calcite) ---
    antigravity: {
      seed: 109,
      stack: true,
      accentSoft: "#5fa0ff",
      accentRgb: [0.20, 0.52, 0.98],
      drawIcon(g) {
        // Official Google Antigravity arch (rounded A-arch with flared feet, Google 4-color gradient)
        const grad = g.createLinearGradient(2, 22, 22, 2);
        grad.addColorStop(0.0, "#EA4335");  // Google Red (bottom-left)
        grad.addColorStop(0.34, "#F4B400"); // Google Gold (mid-left)
        grad.addColorStop(0.66, "#0F9D58"); // Google Green (mid-right)
        grad.addColorStop(1.0, "#2979FF");  // Google Blue (apex & right)
        g.fillStyle = grad;
        g.fill(new Path2D(
          "M12 2.2C8.4 2.2 6.0 6.8 4.4 12.5 3.4 16.0 2.0 18.8 1.4 20.6c-.4 1.2.8 2.0 2.0 1.4 2.3-1.2 4.3-3.5 5.8-6.4 1.1-2.1 2.0-3.4 2.8-3.4s1.7 1.3 2.8 3.4c1.5 2.9 3.5 5.2 5.8 6.4 1.2.6 2.4-.2 2.0-1.4-.6-1.8-2.0-4.6-3.0-8.1C18.0 6.8 15.6 2.2 12 2.2Z"
        ));
      },
    },
    gemini: {
      seed: 127,
      stack: true,
      accentSoft: "#7aa7ff",
      accentRgb: [0.26, 0.52, 0.96],
      spritePalette: {
        r: "#EA4335",
        y: "#F4B400",
        g: "#0F9D58",
        b: "#2979FF",
        c: "#60A5FA",
      },
      // Full-bleed 20x20 crisp 4-color Google Gemini concave sparkle
      sprite: [
        ".........bb.........",
        ".........bb.........",
        "........rbbb........",
        "........rbbb........",
        ".......rrbbbb.......",
        ".......rrcbbb.......",
        "......rrrccbbb......",
        "....rrrrcccbbbbb....",
        "..rrrrrrccccbbbbbb..",
        "rrrrrrrrccccbbbbbbbb",
        "yyyyyyyyccccgggggggg",
        "..yyyyyyccccgggggg..",
        "....yyyycccggggg....",
        "......yyyccggg......",
        ".......yycggg.......",
        ".......yygggg.......",
        "........yggg........",
        "........yggg........",
        ".........gg.........",
        ".........gg.........",
      ],
    },
    codex: {
      seed: 139,
      stack: true,
      accentSoft: "#6b85ff",
      accentRgb: [0.28, 0.40, 0.92],
      spritePalette: {
        d: "#1e2952",
        b: "#2e4ab5",
        l: "#4b70f5",
        w: "#ffffff",
      },
      sprite: [
        ".....dddddddddd.....",
        "...ddbbbbbbbbbbdd...",
        "..dbbbbbllllbbbbbd..",
        ".dbbbbllllllllbbbbd.",
        ".dbbbllllllllllbbbd.",
        "dbbbllllllllllllbbbd",
        "dbbllwwllllllllllbbd",
        "dbblllwwlllllllllbbd",
        "dbbllllwwllllllllbbd",
        "dbblllllwwlllllllbbd",
        "dbbllllwwllllllllbbd",
        "dbblllwwlllllllllbbd",
        "dbbllwwllwwwwwlllbbd",
        "dbbblllllwwwwwllbbbd",
        "dbbbllllllllllllbbbd",
        ".dbbbllllllllllbbbd.",
        ".dbbbbllllllllbbbbd.",
        "..dbbbbbllllbbbbbd..",
        "...ddbbbbbbbbbbdd...",
        ".....dddddddddd.....",
      ],
    },
    vscode: {
      seed: 151,
      stack: true,
      accentSoft: "#4ebbf7",
      accentRgb: [0.00, 0.48, 0.80],
      drawIcon(g) {
        // Bold full-frame VS Code 3-plane folded blue ribbon
        g.fillStyle = "#005A9E";
        g.fill(new Path2D("M0.5 7.4 3.8 5.2 18.2 17.6 18.2 23.2 0.5 7.4Z"));
        g.fillStyle = "#007ACC";
        g.fill(new Path2D("M0.5 16.6 18.2 0.8 18.2 6.4 3.8 18.8 0.5 16.6Z"));
        g.fillStyle = "#22A7F2";
        g.fill(new Path2D("M17.0 0.8 23.4 3.6 23.4 20.4 17.0 23.2Z"));
        g.fillStyle = "#0065A9";
        g.fill(new Path2D("M0.5 7.4 6.0 12.0 0.5 16.6 0.5 7.4Z"));
      },
    },
    chatgpt: {
      seed: 167,
      stack: true,
      accentSoft: "#38c9a1",
      accentRgb: [0.06, 0.64, 0.50],
      drawIcon(g) {
        // Official OpenAI / ChatGPT 6-loop hexagonal blossom knot in signature emerald-teal
        g.strokeStyle = "#0e9472";
        g.lineWidth = 2.05;
        g.lineCap = "round";
        g.lineJoin = "round";
        for (let i = 0; i < 6; i++) {
          g.save();
          g.translate(12, 12);
          g.rotate((i * Math.PI) / 3);
          g.beginPath();
          g.moveTo(0, -3.5);
          g.lineTo(0, -8.3);
          g.arc(3.0, -7.2, 3.3, Math.PI, 0.15, false);
          g.lineTo(3.1, -1.8);
          g.stroke();
          g.restore();
        }
      },
    },
    mimo: {
      seed: 179,
      stack: true,
      accentSoft: "#4e535d",
      accentRgb: [0.14, 0.15, 0.18],
      spritePalette: {
        k: "#18181c",
        g: "#2e2e36",
        w: "#ffffff",
      },
      // Exact monochrome squircle matching mimo.mi.com's official favicon (stacked Mi / Mo)
      sprite: [
        "..kkkkkkkkkkkkkkkk..",
        ".kggggggggggggggggk.",
        "kkkkkkkkkkkkkkkkkkkk",
        "kkkkwkkkwkkkwwkkkkkk",
        "kkkkwwkwwkkkkkkkkkkk",
        "kkkkwkwkwkkkwwkkkkkk",
        "kkkkwkkkwkkkwwkkkkkk",
        "kkkkwkkkwkkkwwkkkkkk",
        "kkkkwkkkwkkkwwkkkkkk",
        "kkkkkkkkkkkkkkkkkkkk",
        "kkkkkkkkkkkkkkkkkkkk",
        "kkkkwkkkwkkkkkkkkkkk",
        "kkkkwwkwwkkkwwwkkkkk",
        "kkkkwkwkwkkwkkkwkkkk",
        "kkkkwkkkwkkwkkkwkkkk",
        "kkkkwkkkwkkwkkkwkkkk",
        "kkkkwkkkwkkkwwwkkkkk",
        "kkkkkkkkkkkkkkkkkkkk",
        ".kggggggggggggggggk.",
        "..kkkkkkkkkkkkkkkk..",
      ],
    },
    python: {
      seed: 191,
      stack: true,
      accentSoft: "#5895c7",
      accentRgb: [0.22, 0.46, 0.67],
      spritePalette: {
        b: "#3776AB",
        y: "#EAB308",
        w: "#ffffff",
      },
      // Exact 180-degree symmetric interlocking Python snakes
      sprite: [
        "....................",
        "......bbbbbbbb......",
        ".....bbbbbbbbbb.....",
        ".....bbwbbbbbbb.....",
        ".....bbbbbbbbbb.....",
        "..........bbbbb.....",
        "..bbbbbbbbbbbbb.yy..",
        ".bbbbbbbbbbbbbb.yyy.",
        ".bbbbbbbbbbbbb..yyy.",
        ".bbbbbbbbb.....yyyy.",
        ".bbbb.....yyyyyyyyy.",
        ".bbb..yyyyyyyyyyyyy.",
        ".bbb.yyyyyyyyyyyyyy.",
        "..bb.yyyyyyyyyyyyy..",
        ".....yyyyy..........",
        ".....yyyyyyyyyy.....",
        ".....yyyyyyywyy.....",
        ".....yyyyyyyyyy.....",
        "......yyyyyyyy......",
        "....................",
      ],
    },
    rust: {
      seed: 211,
      stack: true,
      accentSoft: "#e06d55",
      accentRgb: [0.81, 0.26, 0.17],
      spritePalette: {
        k: "#1f2126",
        r: "#CE422B",
      },
      // Classic Rust 12-tooth gear wheel + bold rust-orange serif R
      sprite: [
        ".........kk.........",
        "...kk...kkkk...kk...",
        "..kkkkkkkkkkkkkkkk..",
        "..kkkk........kkkk..",
        ".kkk............kkk.",
        "..kk..rrrrrrr...kk..",
        "..kk..rr....rr..kk..",
        ".kkk..rr....rr..kkk.",
        ".kk...rr....rr...kk.",
        "kkk...rrrrrrr....kkk",
        "kkk...rr...rr....kkk",
        ".kk...rr....rr...kk.",
        ".kkk..rr....rr..kkk.",
        "..kk.rrrr..rrrr.kk..",
        "..kk............kk..",
        ".kkk............kkk.",
        "..kkkk........kkkk..",
        "..kkkkkkkkkkkkkkkk..",
        "...kk...kkkk...kk...",
        ".........kk.........",
      ],
    },
    java: {
      seed: 227,
      stack: true,
      accentSoft: "#f08a24",
      accentRgb: [0.91, 0.44, 0.00],
      spritePalette: {
        o: "#E76F00",
        r: "#F59E0B",
        b: "#3572B0",
        d: "#245385",
        w: "#b8d6f5",
      },
      // Classic Java steaming coffee cup + curved saucer
      sprite: [
        "....................",
        ".........rr.........",
        "........oo..........",
        ".......oo....rr.....",
        ".......oo...oo......",
        "........oo..oo......",
        ".........oo..oo.....",
        "........oo..oo......",
        "....................",
        "....bbbbbbbbbb......",
        "....bbbbbbbbbbbbb...",
        "....bwwbbbbbbb..bb..",
        "....bwwbbbbbbb..bb..",
        ".....bbbbbbbbbbbb...",
        "......dddddddd......",
        "....................",
        "..bbbbbbbbbbbbbb....",
        ".dddddddddddddddd...",
        "....dddddddddd......",
        "....................",
      ],
    },
    rockstar: {
      seed: 241,
      stack: true,
      accentSoft: "#fcaf17",
      accentRgb: [0.95, 0.65, 0.06],
      spritePalette: {
        k: "#141416",
        y: "#FCAF17",
        h: "#FFD052",
        w: "#ffffff",
      },
      // Iconic Rockstar Games golden-amber badge + bold black R + white star
      sprite: [
        "..kkkkkkkkkkkkkkkk..",
        ".kkhhhhhhhhhhhhhhkk.",
        "kkyyyyyyyyyyyyyyyykk",
        "kkykkkkkkkkkyyyyyykk",
        "kkykkkkkkkkkkyyyyykk",
        "kkykkkyyyykkkyyyyykk",
        "kkykkkyyyykkkyyyyykk",
        "kkykkkkkkkkkkyyyyykk",
        "kkykkkkkkkkkyyyyyykk",
        "kkykkkykkkyyyyyyyykk",
        "kkykkkykkkyyykyyyykk",
        "kkykkkykkkyykwkyyykk",
        "kkykkkykkykwwwwwkykk",
        "kkykkkykkyykwwwkyykk",
        "kkyyyyyyyyykwkwkyykk",
        "kkyyyyyyyyykkykkyykk",
        "kkyyyyyyyyyyyyyyyykk",
        "kkyyyyyyyyyyyyyyyykk",
        ".kkyyyyyyyyyyyyyykk.",
        "..kkkkkkkkkkkkkkkk..",
      ],
    },
    android: {
      seed: 257,
      stack: true,
      accentSoft: "#4ee08e",
      accentRgb: [0.20, 0.78, 0.45],
      spritePalette: {
        g: "#34C774",
        d: "#239B56",
        w: "#ffffff",
      },
      // Classic Android green Bugdroid head + antennae + crisp white eyes
      sprite: [
        "....................",
        "....................",
        "....................",
        "....g..........g....",
        ".....g........g.....",
        "......g......g......",
        "......gggggggg......",
        "....gggggggggggg....",
        "...gggggggggggggg...",
        "..gggggggggggggggg..",
        "..ggggwwggggwwgggg..",
        ".gggggwwggggwwggggg.",
        ".gggggggggggggggggg.",
        ".gggggggggggggggggg.",
        ".gggggggggggggggggg.",
        ".dddddddddddddddddd.",
        "....................",
        "....................",
        "....................",
        "....................",
      ],
    },
    minecraft: {
      seed: 269,
      stack: true,
      accentSoft: "#6fd147",
      accentRgb: [0.33, 0.69, 0.21],
      spritePalette: {
        k: "#2a2016",
        l: "#6FD147",
        g: "#52AF32",
        m: "#3D8B24",
        d: "#8B5A2B",
        b: "#6E441E",
        t: "#A87442",
        s: "#7D7D7D",
      },
      // Official Minecraft Grass Block icon (mottled green turf overhang over speckled dirt)
      sprite: [
        "....................",
        ".kkkkkkkkkkkkkkkkkk.",
        ".klllggllgggllggllk.",
        ".kggllggggllgggllgk.",
        ".kggggggggggggggggk.",
        ".kggmmggggggmmggggk.",
        ".kmmbbmmmmggbbmmggk.",
        ".kddbbddmmbbddbbmmk.",
        ".kddtdddbbddtdddddk.",
        ".kddddbbddddbbddtdk.",
        ".kdtdddddsddddddddk.",
        ".kddbbddddtdddbbddk.",
        ".kddddtdddbbddtdddk.",
        ".kbbddddddddddddbbk.",
        ".kddtddbbddddtddddk.",
        ".kddddddddbbddddtdk.",
        ".kddbbddtdddddbbddk.",
        ".kbbddtddddtddddbbk.",
        ".kkkkkkkkkkkkkkkkkk.",
        "....................",
      ],
    },
    kotlin: {
      seed: 281,
      stack: true,
      accentSoft: "#b36bff",
      accentRgb: [0.58, 0.30, 0.96],
      drawIcon(g) {
        // Official modern Kotlin gradient chevron square
        const grad = g.createLinearGradient(1, 23, 23, 1);
        grad.addColorStop(0.0, "#7F52FF");
        grad.addColorStop(0.45, "#C711E1");
        grad.addColorStop(0.78, "#E44857");
        grad.addColorStop(1.0, "#FF8A00");
        g.fillStyle = grad;
        g.fill(new Path2D("M1.2 1.2 H22.8 L11.8 12 L22.8 22.8 H1.2 Z"));
      },
    },
    excel: {
      seed: 293,
      stack: true,
      accentSoft: "#33c481",
      accentRgb: [0.10, 0.56, 0.32],
      spritePalette: {
        d: "#105A32",
        e: "#187D47",
        l: "#25A562",
        m: "#33C481",
        g: "#0D4727",
        w: "#ffffff",
      },
      // Classic Microsoft Excel green spreadsheet sheet + left dark-green X badge
      sprite: [
        "....................",
        ".....eeeeeeegllllll.",
        ".....eeeeeeegllllll.",
        ".....eeeeeeegllllll.",
        ".....eeeeeeegllllll.",
        ".ddddddddddgggggggg.",
        ".ddddddddddgeeeeeeg.",
        ".ddwwddwwddgeeeeeeg.",
        ".dddwwwwdddgeeeeeeg.",
        ".ddddwwddddgggggggg.",
        ".ddddwwddddgmmmmmmg.",
        ".dddwwwwdddgmmmmmmg.",
        ".ddwwddwwddgmmmmmmg.",
        ".ddddddddddgmmmmmmg.",
        ".ddddddddddgggggggg.",
        ".....dddddddgeeeeee.",
        ".....dddddddgeeeeee.",
        ".....dddddddgeeeeee.",
        ".....dddddddgeeeeee.",
        "....................",
      ],
    },
    ubisoft: {
      seed: 307,
      stack: true,
      accentSoft: "#5865f2",
      accentRgb: [0.18, 0.20, 0.28],
      spritePalette: {
        k: "#1B1D22",
      },
      // Iconic Ubisoft spiral vortex with open inner O eye
      sprite: [
        "......kkkkkkkk......",
        "....kkkkkkkkkkkk....",
        "...kkkk......kkkk...",
        "..kkk....kkkk..kkk..",
        ".kkk...kkkkkkkk.kkk.",
        ".kk...kkk....kkk.kk.",
        "kkk..kkk......kk.kkk",
        "kk..kkk..kkkk..k..kk",
        "kk..kk..kk..kk....kk",
        "kk..kk..kk..kk....kk",
        "kk..kk..kk..kk...kkk",
        "kk..kkk..kkkk...kkk.",
        "kkk..kkk.......kkk..",
        ".kk...kkkk...kkkk...",
        ".kkk....kkkkkkkk....",
        "..kkk....kkkkkk.....",
        "...kkkk.............",
        "....kkkkkkkkkk......",
        "......kkkkkk........",
        "....................",
      ],
    },
    liquidbounce: {
      seed: 317,
      stack: true,
      accentSoft: "#38bdf8",
      accentRgb: [0.16, 0.48, 0.96],
      spritePalette: {
        d: "#141824",
        r: "#232B40",
        b: "#2563EB",
        c: "#38BDF8",
        l: "#7DD3FC",
        w: "#ffffff",
      },
      // Iconic LiquidBounce electric-blue water droplet + glossy wave highlight & bounce splash
      sprite: [
        "..rrrrrrrrrrrrrrrr..",
        ".rddddddddddddddddr.",
        "rddddddddccddddddddr",
        "rdddddddccccdddddddr",
        "rddddddccclccddddddr",
        "rddddddccclccddddddr",
        "rdddddccwllcccdddddr",
        "rddddccwwllccccddddr",
        "rddddccwwlcccccddddr",
        "rdddccwwlcccbbccdddr",
        "rdddccwccccbbbbccddr",
        "rdddccwcccbbbbbccddr",
        "rdddccccccbbbbbbcddr",
        "rddddccbbbbbbbbccddr",
        "rdddddccbbbbbbccdddr",
        "rddddddccbbbbccddcdr",
        "rddddddddccccdddwcdr",
        "rddddddddddddddddddr",
        ".rddddddddddddddddr.",
        "..rrrrrrrrrrrrrrrr..",
      ],
    },
  };

  // Paint a crisp 56x56 (2x2 of 28x28 pixel faces) authentic Minecraft chiseled block atlas!
  // Zero blur: direct pixel sprites or hard-quantized 20x20 icons match Minecraft's voxel DNA!
  function buildVoxelAtlasCanvas(iconKey) {
    const def = ICONS[iconKey] || ICONS.github;
    const T = 28; // 28x28 pixels per face (crisp Faithful-style MC pixel block!)
    const ICON_PX = 20;
    const ICON_PAD = (T - ICON_PX) >> 1; // 4px frame around the 20x20 pixel logo

    const c = document.createElement("canvas");
    c.width = T * 2;
    c.height = T * 2;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return c;
    g.imageSmoothingEnabled = false;

    const isCopied = iconKey === "copied";
    const isStack = Boolean(def.stack);
    const baseR = isCopied ? 236 : (isStack ? 243 : 249);
    const baseG = isCopied ? 248 : (isStack ? 239 : 246);
    const baseB = isCopied ? 240 : (isStack ? 229 : 238);

    function paintMinecraftTile(ox, oy, kind) {
      for (let y = 0; y < T; y++) {
        for (let x = 0; x < T; x++) {
          const h = pxHash(x, y, def.seed + ox * 7 + oy * 13);
          const grain = Math.round((h - 0.5) * 10);
          let r = baseR + grain;
          let gr = baseG + grain;
          let b = baseB + grain;

          const isOuterBorder = x === 0 || y === 0 || x === T - 1 || y === T - 1;
          const isInnerGroove =
            ((x === 2 || x === T - 3) && y >= 2 && y <= T - 3) ||
            ((y === 2 || y === T - 3) && x >= 2 && x <= T - 3);

          if (isOuterBorder) {
            if (x === 0 || y === 0) {
              r = Math.min(255, baseR + 6);
              gr = Math.min(255, baseG + 6);
              b = Math.min(255, baseB + 7);
            } else {
              r = baseR - 24;
              gr = baseG - 26;
              b = baseB - 28;
            }
          } else if (kind === "bottom") {
            r -= 16; gr -= 17; b -= 18;
          } else if (kind === "side" && isInnerGroove) {
            r -= 14; gr -= 15; b -= 16;
          } else if (kind === "top") {
            if (isInnerGroove) {
              r -= 10; gr -= 10; b -= 11;
            } else {
              r = Math.min(255, r + 4);
              gr = Math.min(255, gr + 4);
              b = Math.min(255, b + 4);
            }
          } else if (kind === "front") {
            if (x === 1 || y === 1 || x === T - 2 || y === T - 2) {
              r -= 8; gr -= 9; b -= 10;
            } else {
              r = Math.min(255, baseR + 4 + Math.round((h - 0.5) * 4));
              gr = Math.min(255, baseG + 4 + Math.round((h - 0.5) * 4));
              b = Math.min(255, baseB + 4 + Math.round((h - 0.5) * 4));
            }
          }

          g.fillStyle = `rgb(${Math.max(0, Math.min(255, r))},${Math.max(0, Math.min(255, gr))},${Math.max(0, Math.min(255, b))})`;
          g.fillRect(ox + x, oy + y, 1, 1);
        }
      }

      // Platform-colored corner pixel studs on Front & Side faces
      if (kind === "front" || kind === "side") {
        g.fillStyle = def.accentSoft;
        const inset = kind === "front" ? 2 : 3;
        g.fillRect(ox + inset, oy + inset, 1, 1);
        g.fillRect(ox + T - 1 - inset, oy + inset, 1, 1);
        g.fillRect(ox + inset, oy + T - 1 - inset, 1, 1);
        g.fillRect(ox + T - 1 - inset, oy + T - 1 - inset, 1, 1);
      }

      // Tiny 2x2 brand-colored inlaid pixel gem centered on side faces
      if (kind === "side") {
        g.fillStyle = def.accentSoft;
        g.fillRect(ox + (T >> 1) - 1, oy + (T >> 1) - 1, 2, 2);
      }
    }

    paintMinecraftTile(0, 0, "front");
    paintMinecraftTile(T, 0, "top");
    paintMinecraftTile(0, T, "side");
    paintMinecraftTile(T, T, "bottom");

    // Paint the 20x20 pixel logo (hand-crafted sprite OR hard-quantized vector)
    if (def.sprite && def.spritePalette) {
      paintPixelSprite(g, ICON_PAD, ICON_PAD, def.sprite, def.spritePalette);
    } else if (typeof def.drawIcon === "function") {
      const tmp = document.createElement("canvas");
      tmp.width = ICON_PX;
      tmp.height = ICON_PX;
      const tg = tmp.getContext("2d", { willReadFrequently: true });
      if (tg) {
        tg.clearRect(0, 0, ICON_PX, ICON_PX);
        tg.save();
        tg.translate(1.2, 1.2);
        tg.scale((ICON_PX - 2.4) / 24, (ICON_PX - 2.4) / 24);
        def.drawIcon(tg);
        tg.restore();

        const imgData = tg.getImageData(0, 0, ICON_PX, ICON_PX);
        const d = imgData.data;
        for (let py = 0; py < ICON_PX; py++) {
          for (let px = 0; px < ICON_PX; px++) {
            const i = (py * ICON_PX + px) * 4;
            if (d[i + 3] >= 104) {
              g.fillStyle = `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`;
              g.fillRect(ICON_PAD + px, ICON_PAD + py, 1, 1);
            }
          }
        }
      }
    }

    return c;
  }

  function createFloatingCubes(canvas, stageEl, cubeEls, options = {}) {
    const reducedMotion = Boolean(options.reducedMotion);
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      depth: true,
    });

    if (!gl) {
      return {
        setActive() {},
      };
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, VS_SRC));
    gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, FS_SRC));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const loc = {
      aPos: gl.getAttribLocation(prog, "aPos"),
      aNormal: gl.getAttribLocation(prog, "aNormal"),
      aUv: gl.getAttribLocation(prog, "aUv"),
      uProjection: gl.getUniformLocation(prog, "uProjection"),
      uModel: gl.getUniformLocation(prog, "uModel"),
      uTex: gl.getUniformLocation(prog, "uTex"),
      uAccent: gl.getUniformLocation(prog, "uAccent"),
      uHoverMix: gl.getUniformLocation(prog, "uHoverMix"),
    };

    const geo = buildVoxelCubeGeometry();
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.positions, gl.STATIC_DRAW);

    const normBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.normals, gl.STATIC_DRAW);

    const uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.uvs, gl.STATIC_DRAW);

    function createPixelTex(srcCanvas) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    }

    const textures = {};
    for (const key of Object.keys(ICONS)) {
      textures[key] = createPixelTex(buildVoxelAtlasCanvas(key));
    }

    const DEG = Math.PI / 180;
    const items = Array.from(cubeEls).map((el, idx) => {
      const kind = el.dataset.cube || "github";
      const baseRx = (parseFloat(el.dataset.rx) || 16) * DEG;
      const baseRy = (parseFloat(el.dataset.ry) || 20) * DEG;
      const baseRz = (parseFloat(el.dataset.rz) || 0) * DEG;
      const speed = parseFloat(el.dataset.speed) || 0.9;
      const phase = parseFloat(el.dataset.phase) || idx * 1.15;
      const depth = parseFloat(el.dataset.depth) || 1.0; // parallax & float amplitude tier
      const isStack = el.classList.contains("float-cube--stack");

      const item = {
        el,
        kind,
        isStack,
        depth,
        baseRx,
        baseRy,
        baseRz,
        speed,
        phase,
        rx: baseRx,
        ry: baseRy,
        rz: baseRz,
        scale: 1,
        hoverMix: 0,
        hover: false,
        pressed: false,
        pointerX: 0.5,
        pointerY: 0.5,
        copied: false,
        spinOffset: 0,
        flipKick: 0,
        copiedMix: 0,
        homeX: 0,
        homeY: 0,
        w: 96,
        h: 96,
      };

      el.addEventListener("pointerenter", () => {
        item.hover = true;
      });
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        item.pointerX = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        item.pointerY = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      }, { passive: true });
      el.addEventListener("pointerleave", () => {
        item.hover = false;
        item.pressed = false;
      });
      el.addEventListener("pointerdown", () => {
        item.pressed = true;
      });
      el.addEventListener("pointerup", () => {
        item.pressed = false;
      });
      el.addEventListener("focus", () => {
        item.hover = true;
        item.pointerX = 0.5;
        item.pointerY = 0.5;
      });
      el.addEventListener("blur", () => {
        item.hover = false;
      });

      if (isStack) {
        el.addEventListener("click", () => {
          if (!reducedMotion) {
            item.spinOffset -= Math.PI * 2;
            item.flipKick = 0.44;
          }
        });
      }

      return item;
    });

    // Shared 30° FOV matching js/minecraft-avatar.js so all 17 voxel cubes & GIANT MC hero share one unified world!
    const CAM_FOV_RAD = (30 * Math.PI) / 180;
    const CAM_Z = 22.0;
    const WORLD_H = 2 * CAM_Z * Math.tan(CAM_FOV_RAD / 2);

    let active = false;
    let raf = 0;
    let lastTs = 0;
    let time = 0;
    let stageOffsetX = 0;
    let stageOffsetY = 0;
    let canvasW = 0;
    let canvasH = 0;
    let isCompact = false;

    // Gentle 3D camera parallax driven by pointer position across Page 5
    let targetMouseNx = 0;
    let targetMouseNy = 0;
    let curMouseNx = 0;
    let curMouseNy = 0;

    window.addEventListener("pointermove", (e) => {
      if (!active || reducedMotion || e.pointerType === "touch") return;
      targetMouseNx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      targetMouseNy = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    }, { passive: true });

    window.addEventListener("mouseleave", () => {
      targetMouseNx = 0;
      targetMouseNy = 0;
    });

    function syncLayoutMetrics() {
      const stageRect = stageEl.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      if (!stageRect.width || !stageRect.height || !canvasRect.width || !canvasRect.height) return;

      canvasW = canvasRect.width;
      canvasH = canvasRect.height;
      stageOffsetX = stageRect.left - canvasRect.left;
      stageOffsetY = stageRect.top - canvasRect.top;
      isCompact = window.innerWidth <= 860 || (window.innerHeight > window.innerWidth && window.innerWidth / window.innerHeight <= 0.8);

      for (const item of items) {
        item.el.style.transform = "";
        const r = item.el.getBoundingClientRect();
        item.w = r.width || item.w;
        item.h = r.height || item.h;
        item.homeX = r.left - stageRect.left + item.w * 0.5;
        item.homeY = r.top - stageRect.top + item.h * 0.5;
      }
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(240, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const bw = Math.round(w * dpr);
      const bh = Math.round(h * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      syncLayoutMetrics();
    }

    const ro = new ResizeObserver(() => {
      resize();
      if (active) renderFrame(0);
    });
    ro.observe(stageEl);
    ro.observe(canvas);
    window.addEventListener("orientationchange", () => {
      resize();
      if (active) renderFrame(0);
    });
    resize();

    function renderFrame(dt) {
      if (!canvas.width || !canvas.height || !canvasW || !canvasH) return;

      const pSmooth = reducedMotion ? 1 : 1 - Math.exp(-4.2 * dt);
      curMouseNx += (targetMouseNx - curMouseNx) * pSmooth;
      curMouseNy += (targetMouseNy - curMouseNy) * pSmooth;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      const aspect = canvasW / canvasH;
      const worldW = WORLD_H * aspect;
      const pxToWorld = WORLD_H / canvasH;
      const proj = mat4Perspective(CAM_FOV_RAD, aspect, 1.0, 100.0);

      gl.useProgram(prog);
      gl.uniformMatrix4fv(loc.uProjection, false, proj);

      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.enableVertexAttribArray(loc.aNormal);
      gl.vertexAttribPointer(loc.aNormal, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.enableVertexAttribArray(loc.aUv);
      gl.vertexAttribPointer(loc.aUv, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(loc.uTex, 0);

      const smooth = reducedMotion ? 1 : 1 - Math.exp(-9.5 * dt);
      const spinSmooth = reducedMotion ? 1 : 1 - Math.exp(-5.6 * dt);

      for (const item of items) {
        if (!item.w || !item.h) continue;

        const isCopied = item.el.hasAttribute("data-copied");
        if (isCopied && !item.copied) {
          item.copied = true;
          if (!reducedMotion) item.spinOffset -= Math.PI * 2;
        } else if (!isCopied && item.copied) {
          item.copied = false;
        }

        // Organic weightless in-place zero-G float (softer amplitude on compact portrait so cubes stay collision-free!)
        const ampScale = isCompact ? 0.42 : 1.0;
        const bobX = reducedMotion ? 0 : Math.cos(time * item.speed * 0.72 + item.phase * 1.3) * 4.5 * item.depth * ampScale;
        const bobY = reducedMotion ? 0 : Math.sin(time * item.speed + item.phase) * 7.5 * item.depth * ampScale;
        const parX = (reducedMotion || isCompact) ? 0 : -curMouseNx * 11.0 * item.depth;
        const parY = (reducedMotion || isCompact) ? 0 : -curMouseNy * 8.5 * item.depth;

        const rockX = reducedMotion ? 0 : Math.sin(time * item.speed * 0.66 + item.phase) * 0.085;
        const rockY = reducedMotion ? 0 : Math.cos(time * item.speed * 0.56 + item.phase) * 0.11;
        const rockZ = reducedMotion ? 0 : Math.sin(time * item.speed * 0.48 + item.phase) * 0.055;

        let targetRx = item.baseRx + rockX;
        let targetRy = item.baseRy + rockY;
        let targetRz = item.baseRz + rockZ;
        let targetScale = 1.0;

        if (item.hover) {
          // On hover: straighten out playfully toward viewer and pop slightly forward
          targetRx = (item.pointerY - 0.5) * 0.62 + 0.12;
          targetRy = (item.pointerX - 0.5) * 0.82;
          targetRz = item.baseRz * 0.18;
          targetScale = item.pressed ? 0.92 : 1.15;
        }

        item.rx += (targetRx - item.rx) * smooth;
        item.ry += (targetRy - item.ry) * smooth;
        item.rz += (targetRz - item.rz) * smooth;
        item.scale += (targetScale - item.scale) * smooth;
        item.hoverMix += ((item.hover ? 1 : 0) - item.hoverMix) * smooth;
        item.spinOffset += (0 - item.spinOffset) * spinSmooth;
        item.flipKick += (0 - item.flipKick) * spinSmooth;
        item.copiedMix += ((item.copied ? 1 : 0) - item.copiedMix) * smooth;

        // Keep DOM hit target synced smoothly with parallax/bobbing so reticle & touch taps align pixel-exact!
        if (!reducedMotion) {
          item.el.style.transform = `translate3d(${(bobX + parX).toFixed(2)}px, ${(bobY + parY).toFixed(2)}px, 0)`;
        }

        const cxPx = stageOffsetX + item.homeX + bobX + parX;
        const cyPx = stageOffsetY + item.homeY + bobY + parY;
        const wx = (cxPx / canvasW - 0.5) * worldW;
        const wy = (0.5 - cyPx / canvasH) * WORLD_H;
        const sizeRatio = item.isStack ? 0.78 : 0.80;
        const cubeWorldSize = Math.min(item.w, item.h) * sizeRatio * pxToWorld * item.scale;

        let model = mat4Translate(wx, wy, -CAM_Z);
        model = mat4Mul(model, mat4RotZ(item.rz));
        model = mat4Mul(model, mat4RotY(item.ry + item.spinOffset));
        model = mat4Mul(model, mat4RotX(item.rx + item.flipKick));
        model = mat4Mul(model, mat4Scale(cubeWorldSize));

        const baseDef = ICONS[item.kind] || ICONS.github;
        const accent = item.copiedMix > 0.5 ? ICONS.copied.accentRgb : baseDef.accentRgb;
        const texKey = item.copiedMix > 0.5 ? "copied" : item.kind;

        gl.bindTexture(gl.TEXTURE_2D, textures[texKey] || textures.github);
        gl.uniformMatrix4fv(loc.uModel, false, model);
        gl.uniform3f(loc.uAccent, accent[0], accent[1], accent[2]);
        gl.uniform1f(loc.uHoverMix, item.hoverMix);

        gl.drawArrays(gl.TRIANGLES, 0, geo.count);
      }
    }

    function loop(ts) {
      raf = 0;
      if (!active) return;
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      if (!reducedMotion) time += dt;
      renderFrame(dt);
      raf = requestAnimationFrame(loop);
    }

    return {
      setActive(v) {
        const next = Boolean(v);
        if (next === active) return;
        active = next;
        if (active) {
          resize();
          lastTs = performance.now();
          renderFrame(0.016);
          if (!raf) raf = requestAnimationFrame(loop);
        } else if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
    };
  }

  window.createFloatingCubes = createFloatingCubes;
})();
