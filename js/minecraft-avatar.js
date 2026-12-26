(() => {
  "use strict";

  // =========================================================================
  // Unified Full-Viewport WebGL 3D Minecraft Stage (Page 2 Peek <-> Page 3 Present)
  // Zero external dependencies, 64x64 Classic/Slim + 2nd-layer overlays,
  // continuous vault-out-of-box jump choreography & live DOM anchor tracking.
  // =========================================================================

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

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    const zLen = Math.hypot(zx, zy, zz) || 1;
    zx /= zLen; zy /= zLen; zz /= zLen;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    const xLen = Math.hypot(xx, xy, xz) || 1;
    xx /= xLen; xy /= xLen; xz /= xLen;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    const m = new Float32Array(16);
    m[0] = xx; m[4] = xy; m[8]  = xz; m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    m[1] = yx; m[5] = yy; m[9]  = yz; m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    m[2] = zx; m[6] = zy; m[10] = zz; m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    m[3] = 0;  m[7] = 0;  m[11] = 0;  m[15] = 1;
    return m;
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const smoothstep = (e0, e1, x) => {
    const k = clamp((x - e0) / (e1 - e0), 0, 1);
    return k * k * (3 - 2 * k);
  };
  const easeOutBack = (t) => {
    const c1 = 1.45;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  function buildMinecraftBox({ w, h, d, u, v, ox = 0, oy = 0, oz = 0, inflate = 0 }) {
    const x0 = ox - w / 2 - inflate, x1 = ox + w / 2 + inflate;
    const y0 = oy - h / 2 - inflate, y1 = oy + h / 2 + inflate;
    const z0 = oz - d / 2 - inflate, z1 = oz + d / 2 + inflate;

    const TW = 64, TH = 64;
    const eps = 0.06;
    const uvRect = (px, py, pw, ph) => [
      (px + eps) / TW,
      (py + eps) / TH,
      (px + pw - eps) / TW,
      (py + ph - eps) / TH,
    ];

    const positions = [];
    const normals = [];
    const uvs = [];

    function pushFace(v0, v1, v2, v3, n, u0, vTop, u1, vBot) {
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

    {
      const [u0, vt, u1, vb] = uvRect(u + d, v + d, w, h);
      pushFace([x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [0, 0, 1], u0, vt, u1, vb);
    }
    {
      const [u0, vt, u1, vb] = uvRect(u + d + w + d, v + d, w, h);
      pushFace([x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [0, 0, -1], u0, vt, u1, vb);
    }
    {
      const [u0, vt, u1, vb] = uvRect(u, v + d, d, h);
      pushFace([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0], u0, vt, u1, vb);
    }
    {
      const [u0, vt, u1, vb] = uvRect(u + d + w, v + d, d, h);
      pushFace([x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [1, 0, 0], u0, vt, u1, vb);
    }
    {
      const [u0, vt, u1, vb] = uvRect(u + d, v, w, d);
      pushFace([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], u0, vt, u1, vb);
    }
    {
      const [u0, vt, u1, vb] = uvRect(u + d + w, v, w, d);
      pushFace([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [0, -1, 0], u0, vb, u1, vt);
    }

    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      vertexCount: positions.length / 3,
    };
  }

  function detectSlimSkin(img) {
    try {
      const c = document.createElement("canvas");
      c.width = 64; c.height = 64;
      const g = c.getContext("2d", { willReadFrequently: true });
      if (!g) return true;
      g.drawImage(img, 0, 0, 64, 64);
      const data = g.getImageData(0, 0, 64, 64).data;
      const px = (x, y) => {
        const i = (y * 64 + x) * 4;
        return [data[i], data[i + 1], data[i + 2], data[i + 3]];
      };
      for (let y = 20; y < 32; y++) {
        for (const x of [54, 55]) {
          const [r, gr, b, a] = px(x, y);
          if (a > 10 && (r > 8 || gr > 8 || b > 8)) return false;
        }
      }
      return true;
    } catch {
      return true;
    }
  }

  const VS_SRC = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    attribute vec2 aUv;
    uniform mat4 uProjection;
    uniform mat4 uView;
    uniform mat4 uModel;
    varying vec2 vUv;
    varying vec3 vNormal;
    void main() {
      vec4 worldPos = uModel * vec4(aPos, 1.0);
      vUv = aUv;
      vNormal = normalize(mat3(uModel) * aNormal);
      gl_Position = uProjection * uView * worldPos;
    }
  `;

  const FS_SRC = `
    precision mediump float;
    uniform sampler2D uSkin;
    uniform float uIsOverlay;
    uniform vec4 uCardRect;   // (leftGlX, botGlY, rightGlX, topGlY)
    uniform float uClipMode;  // 0.0 = none, 1.0 = clip below topGlY, 2.0 = occlude strictly behind card rect
    varying vec2 vUv;
    varying vec3 vNormal;
    void main() {
      if (uClipMode > 1.5) {
        if (gl_FragCoord.y < uCardRect.w && gl_FragCoord.y > uCardRect.y &&
            gl_FragCoord.x > uCardRect.x && gl_FragCoord.x < uCardRect.z) {
          discard;
        }
      } else if (uClipMode > 0.5) {
        if (gl_FragCoord.y < uCardRect.w) discard;
      }

      vec4 tex = texture2D(uSkin, vUv);
      if (uIsOverlay > 0.5 && tex.a < 0.5) discard;

      vec3 n = normalize(vNormal);
      vec3 keyDir = normalize(vec3(0.28, 0.86, 0.58));
      vec3 rimDir = normalize(vec3(-0.45, 0.3, -0.75));
      float ndl = max(dot(n, keyDir), 0.0);
      float rim = max(dot(n, rimDir), 0.0);
      float hemi = n.y * 0.5 + 0.5;

      float light = 0.74 + ndl * 0.22 + hemi * 0.08 + rim * 0.04;
      vec3 rgb = min(tex.rgb * light, vec3(1.0));
      float alpha = uIsOverlay > 0.5 ? tex.a : 1.0;
      gl_FragColor = vec4(rgb * alpha, alpha);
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

  // Embedded fallback of images/minecraft-skin.png (1.8 KB) for file:// double-click compatibility
  const FALLBACK_SKIN_DATA_URI =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAHAUlEQVR4Xu2az4scRRzF599R9KAighcvXrx4zUXcmyDiSSQEkkvAgx7iIoRFEAzEzcFIDgYUoxCM60FF0LAJiZtsWJP9QXBNxGhASdr91O6bfPt1dU3PziTZSXzw6Or61q/3urq7qmd6vQF49vV3q+fefL96ft/hGskj5vlOb29YqH/PV/+kvc9x9Z2QEy+WYuMahPrw/Ni/x4RSrDPo5JEXX8kyGrD+x181jssA4YmX9lSRyi/1UYp1RukqK4bgi+cvVJcvLVWrV1ZSWiZ4e+NGqY9SrDMk0q++DLiw8nsSfWt1oUbyiHl7o8CvPij1UYp1xqAZwJVG7O31xRrJI+btjRulPkqxzhhkwM1/q3TFEV39vZ5Imjxi3t64UeqjFOsMvYaYehJOWq+hhbPnWw0g5u1tB/TFUf3HvJHhV1TCInOzoK1crmwX+rgc4y7fz4+Fvjj1fTX349mUlkCOh0+eyTKWoQ51acM770IfIIgLLR5oTGlIWvlaDDkGtd/PZ/AvvHUs8dMTp2oC6Aihv8yfy5JYHAx1aUPtaUbkZoXyfWARtC3hnOt4dG61b8TIT/pogCjxLriNMsHbiQa0kVeqv9pAFIbYtM5YXKrWllerr+Y3DciVFWhTr2x/feqcWJpmGnB8x6tTBL62e1+iHnI6J0YZylJH9dWePyNyjIOOgyONYImmv5jmKFO83lDQPexXH1ESum/6SLVn93t9A0iTp3i8L+PVd7E55maArqjaj7GIGPdZ4DMgxmI8GRBXeAzcDVhbW0vTrrq6SdLkuQGa0qKLLTFeQYnRLVYf+h2cX968TUmrjtrx9qHq1fK8kBhvgVvz85vit2YAafLiLeD1u9IHJMZ7PGcCF0Hptv4V93yP10Bj1/68mUj60cceT3zq6WcSvbyDe3L96m+bs2TjPiWtPI60e/rytUT1E8+9PYcengiI9TdC4mgY1QB/QzhdsJ97ew43gFXnjjOAK81RG6OY54L93NtzuAHckhNhwPGvN58nLtjPvT2HG6D6ve0agEhnNMD55Mt7+3GIWA1K07xkAFR5vedLzwyVdfoDTVS8d8eQMn0fDyX21pWzDUbxEueDQwiD/2f1m0TSRzYMUFzLYRlCeeISrrxc2/fEAJng4uHs0kr14ek75XKDZPD79+9Ptw7tkOYKtxmA8I8//7k69MlcX7hmke8hRBcuKt4Q2kYX3n/Xb9DFwyi+zQAGcODAgXTknLSeJdAN0Hrj4KHPEmOeCx+7AVGw08WLsYyLlwEzMzPpKNG6baIBlGXQEhtJXhTkdOF3xQCfHblZ4uJlwOzsbE04t8LxXbtqJsgADZoHbDyfaAMkXsI5fjs1lcg58R1twO0b1xvCIc+AWO6d4z/V7m/I1Ue8hHOUeJ8Br35wskZMiOcuXKQPryvzhzLAHYQ0dvDLM2kwzr0nztXKYkAkAmWKxPozQDPF6+boIkUv52UbQtsY3+txkKz6cHnh0q8NxrJHf1iqEfdlAiBPhkCdQ6+bo4ss1Y3xhtA2ItKpexe6eDdAy1hR05ABKU8DbDuPZJbFcxdZqhvjDaFt9PtX1Nq/xDi1c6Z0PRf1EPT8HF28t9cQ2s46uOqeJ0M8/4GEGxBnRMx/YPG/AQ/bLaCnfaSXacPWw6aGuJOLefoeEMvuWLghkfakzYItLUdeqdPT0/3vAV4OYIq+B3jefTWsbSbwPcDzHDJg/uJyv2z8jB2hGUOabwL+PcDLTySmNvYAHHmWbK3TG5BYfQ/w+MSClSHCSbMZ8rjg3wM8PnHQVQcSXjIAaCUY83wXGHZ7WQyK31OwDVZ6kHjBDZgIbO2++mDKS3w0YTvwKy/qtnLc9Rnw9qnFTo1v7ckTujwD2uDfAcJ+P4tB8U6gAT6IeL7QZS3gaLtig+DfAcJ+P4tB8QZ8mwkHrQiHFT9xuJ9r/x31ENQs0McPj+cQl8uk48eTLm1ggL4Zxo8cXu6ewA3oImDcBvAl+qE2gE/vO8YAj+cwbgPu+y3g9MF43A1wKib6bxLRgDZuPSjF0eADjPSyQhTgP5xC1fdflcQdZUAOJfERH60sNcTLABcdyTcF6kIXD33Z67zrBnQBg0eIi/efz50yQfVd/MQYoH+KuPhBBoiq7+InxgAGz9GnN3SxTurqnyYufhwGeHmnlx8a7Ai1K3TxJQMkXPUncgYwcH4iV9r/M5R443pDPJRw6uvcd3nQBTt5E/QKBnh5p5cfCgz+jWPf9RtBhP+HgK00W2q/stRVfc4p6+Kh7/1z7BUM8LJOL9+ABHg+iOJB/NlcP69r5eeLHurCeO4/e0M3JMdewQAv6/TyDbSt2iDxaIL/dyDW9f8d6L8HMoHy/hM3dENy7BUMGBnDrP211ndq7Z9jLOfi/Xf+NvbGZMB/mCIKRG8V9NsAAAAASUVORK5CYII=";

  function createMinecraftStage(canvas, options = {}) {
    const skinUrl = options.skinUrl || "images/minecraft-skin.png";
    const reducedMotion = Boolean(options.reducedMotion);
    const p2CardEl = options.p2CardEl || null;
    const p2HitEl = options.p2HitEl || null;
    const p3StageEl = options.p3StageEl || null;
    const p4GridEl = options.p4GridEl || null;
    const p4HitEl = options.p4HitEl || null;
    const p5HitEl = options.p5HitEl || null;
    const onSkinLoaded = typeof options.onSkinLoaded === "function" ? options.onSkinLoaded : null;
    const onRevealCard = typeof options.onRevealCard === "function" ? options.onRevealCard : null;
    const onLandP4 = typeof options.onLandP4 === "function" ? options.onLandP4 : null;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      depth: true,
    });
    if (!gl) {
      return {
        setPage() {},
        wave() {},
        replayJump() {},
        resetView() {},
        togglePlay() { return false; },
        isPlaying() { return false; },
        setPointerNormalized() {},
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
      uView: gl.getUniformLocation(prog, "uView"),
      uModel: gl.getUniformLocation(prog, "uModel"),
      uSkin: gl.getUniformLocation(prog, "uSkin"),
      uIsOverlay: gl.getUniformLocation(prog, "uIsOverlay"),
      uCardRect: gl.getUniformLocation(prog, "uCardRect"),
      uClipMode: gl.getUniformLocation(prog, "uClipMode"),
    };

    function createMesh(boxDef) {
      const geo = buildMinecraftBox(boxDef);
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.positions, gl.STATIC_DRAW);

      const normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.normals, gl.STATIC_DRAW);

      const uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.uvs, gl.STATIC_DRAW);

      return { posBuf, normBuf, uvBuf, count: geo.vertexCount };
    }

    function buildCharacterMeshes(slim) {
      const armW = slim ? 3 : 4;
      return {
        armW,
        head: {
          inner: createMesh({ w: 8, h: 8, d: 8, u: 0, v: 0, oy: 4 }),
          outer: createMesh({ w: 8, h: 8, d: 8, u: 32, v: 0, oy: 4, inflate: 0.36 }),
        },
        torso: {
          inner: createMesh({ w: 8, h: 12, d: 4, u: 16, v: 16, oy: 0 }),
          outer: createMesh({ w: 8, h: 12, d: 4, u: 16, v: 32, oy: 0, inflate: 0.28 }),
        },
        rightArm: {
          inner: createMesh({ w: armW, h: 12, d: 4, u: 40, v: 16, oy: -4 }),
          outer: createMesh({ w: armW, h: 12, d: 4, u: 40, v: 32, oy: -4, inflate: 0.28 }),
        },
        leftArm: {
          inner: createMesh({ w: armW, h: 12, d: 4, u: 32, v: 48, oy: -4 }),
          outer: createMesh({ w: armW, h: 12, d: 4, u: 48, v: 48, oy: -4, inflate: 0.28 }),
        },
        rightLeg: {
          inner: createMesh({ w: 4, h: 12, d: 4, u: 0, v: 16, oy: -6 }),
          outer: createMesh({ w: 4, h: 12, d: 4, u: 0, v: 32, oy: -6, inflate: 0.28 }),
        },
        leftLeg: {
          inner: createMesh({ w: 4, h: 12, d: 4, u: 16, v: 48, oy: -6 }),
          outer: createMesh({ w: 4, h: 12, d: 4, u: 0, v: 48, oy: -6, inflate: 0.28 }),
        },
      };
    }

    const skinTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, skinTex);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array([220, 224, 232, 255])
    );

    const CAM_FOV_DEG = 30;
    const CAM_DIST = 64;
    const WORLD_H = 2 * CAM_DIST * Math.tan((CAM_FOV_DEG * Math.PI) / 360);

    const state = {
      loaded: false,
      page: 0, // 0 = Page 1, 1 = Page 2 (peek), 2 = Page 3 (present), 3 = Page 4 (Pixel Cards), 4 = Page 5 (zero-G float)
      playing: !reducedMotion,
      meshes: buildCharacterMeshes(true),
      dpr: 1,
      vw: window.innerWidth || 1280,
      vh: window.innerHeight || 800,
      // Subtle user orbit offsets (drag character to rotate slightly — full spin on Page 5!)
      orbitYaw: 0,
      orbitPitch: 0,
      targetOrbitYaw: 0,
      targetOrbitPitch: 0,
      lookX: 0,
      lookY: 0,
      curLookX: 0,
      curLookY: 0,
      // Page 2 & Page 4 wave animation
      waveElapsed: -1,
      waveDuration: 1.75,
      // Page 3 cheerful present bounce when clicked
      cheerElapsed: -1,
      cheerDuration: 0.9,
      // Page 5 zero-G barrel roll when clicked
      spinElapsed: -1,
      spinDuration: 1.15,
      // Jump choreography state ("none" | "jump-out" | "jump-back" | "jump-to-p4" | "jump-from-p4" | "jump-to-p5")
      jumpKind: "none",
      jumpElapsed: 0,
      jumpDuration: 1.18,
      jumpStart: { x: 0, y: 0, scale: 0.8, yaw: 0, pitch: 0.08, roll: 0, presentW: 0, floatW: 0, fromP4: false, fromP5: false },
      jumpFromRealBox: true,
      dropStartY: 0,
      riseStartY: 0,
      cardRevealed: false,
      p4Landed: false,
      animTime: 0,
      lastTs: 0,
      dragging: false,
      dragMoved: false,
      dragStartX: 0,
      dragStartY: 0,
      dragBaseYaw: 0,
      dragBasePitch: 0,
    };

    function uploadSkinImage(imageEl) {
      const slim = detectSlimSkin(imageEl);
      state.meshes = buildCharacterMeshes(slim);
      gl.bindTexture(gl.TEXTURE_2D, skinTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageEl);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      state.loaded = true;
      onSkinLoaded?.(imageEl);
      renderOnce();
    }

    function loadFallbackSkin() {
      const fb = new Image();
      fb.addEventListener("load", () => {
        try { uploadSkinImage(fb); } catch {}
      });
      fb.src = FALLBACK_SKIN_DATA_URI;
    }

    if (window.location.protocol === "file:") {
      loadFallbackSkin();
    } else {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.addEventListener("load", () => {
        try {
          uploadSkinImage(img);
        } catch {
          loadFallbackSkin();
        }
      });
      img.addEventListener("error", loadFallbackSkin);
      img.src = skinUrl;
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      state.dpr = dpr;
      state.vw = Math.max(320, window.innerWidth);
      state.vh = Math.max(320, window.innerHeight);
      const w = Math.round(state.vw * dpr);
      const h = Math.round(state.vh * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    window.addEventListener("resize", () => {
      resize();
      renderOnce();
    });
    resize();

    // Wire interactive drag & click onto transparent hit-target boxes on Page 2 & Page 3
    function bindHitTarget(el) {
      if (!el) return;
      el.addEventListener("pointerdown", (e) => {
        state.dragging = true;
        state.dragMoved = false;
        state.dragStartX = e.clientX;
        state.dragStartY = e.clientY;
        state.dragBaseYaw = state.targetOrbitYaw;
        state.dragBasePitch = state.targetOrbitPitch;
        el.setPointerCapture?.(e.pointerId);
      });
      el.addEventListener("pointermove", (e) => {
        if (!state.dragging) return;
        const dx = e.clientX - state.dragStartX;
        const dy = e.clientY - state.dragStartY;
        if (Math.hypot(dx, dy) > 5) state.dragMoved = true;
        const maxYaw = state.page === 4 ? Math.PI : state.page === 2 ? 1.15 : 0.6;
        const maxPitch = state.page === 4 ? 0.72 : 0.35;
        state.targetOrbitYaw = clamp(state.dragBaseYaw + dx * 0.0085, -maxYaw, maxYaw);
        state.targetOrbitPitch = clamp(state.dragBasePitch + dy * 0.0055, -maxPitch, maxPitch);
      });
      const endDrag = () => {
        if (state.dragging && !state.dragMoved) {
          if (state.page === 1 || state.page === 3) state.waveElapsed = 0;
          else if (state.page === 2) state.cheerElapsed = 0;
          else if (state.page === 4) state.spinElapsed = 0;
        }
        state.dragging = false;
      };
      el.addEventListener("pointerup", endDrag);
      el.addEventListener("pointercancel", endDrag);
    }

    bindHitTarget(p2HitEl);
    bindHitTarget(p3StageEl);
    bindHitTarget(p4HitEl);
    bindHitTarget(p5HitEl);

    function screenToWorld(sx, sy) {
      const worldW = WORLD_H * (state.vw / state.vh);
      return {
        x: (sx / state.vw - 0.5) * worldW,
        y: (0.5 - sy / state.vh) * WORLD_H,
        pxToWorld: WORLD_H / state.vh,
      };
    }

    // Compute live anchor for Page 2 peeking box (.mc-profile-card top edge)
    function getPeekAnchor() {
      const rect = p2CardEl?.getBoundingClientRect();
      const sx = rect ? rect.left + rect.width / 2 : state.vw * 0.5;
      const sy = rect ? rect.top : state.vh * 0.52;
      const w = screenToWorld(sx, sy);
      // Giant "雷霆大的" head + upper torso scale — clamped by full arm span (~23u) so narrow portrait never clips arms!
      const isShortPortrait = state.vw <= 640 && state.vh <= 700;
      const desiredAbovePx = Math.min(
        clamp(state.vh * (isShortPortrait ? 0.24 : 0.31), 150, 315),
        state.vw * 0.435
      );
      const scale = (desiredAbovePx / 12.2) * w.pxToWorld;
      const cardTopGlY = canvas.height - sy * state.dpr;
      const cardBotGlY = rect ? canvas.height - rect.bottom * state.dpr : 0;
      const cardLeftGlX = rect ? rect.left * state.dpr : 0;
      const cardRightGlX = rect ? rect.right * state.dpr : canvas.width;
      return {
        x: w.x,
        y: w.y - 1.65 * scale, // torso center slightly below card top border so upper chest & collar peek cleanly
        scale,
        cardRect: [cardLeftGlX, cardBotGlY, cardRightGlX, cardTopGlY],
        onScreen: sy < state.vh + 380 && sy > -260,
      };
    }

    // Compute live anchor for Page 3 standing presentation stage (.p3-mc-stage on right side)
    // Uses slide-relative offset so landing coordinates are 100% invariant during the 0.8s CSS page slide!
    function getPresentAnchor() {
      const rect = p3StageEl?.getBoundingClientRect();
      const page3El = p3StageEl?.closest?.(".page-slide");
      const p3Rect = page3El?.getBoundingClientRect();

      const isPortraitP3 = state.vw <= 860 || (state.vh > state.vw && state.vw / state.vh <= 0.8);
      let targetCenterX = state.vw * (isPortraitP3 ? 0.5 : 0.67);
      let targetFloorY = state.vh * (isPortraitP3 ? 0.90 : 0.77);
      if (rect && p3Rect && rect.width > 40 && rect.height > 40) {
        targetCenterX = rect.left + rect.width / 2;
        const localTop = rect.top - p3Rect.top;
        targetFloorY = localTop + rect.height * (isPortraitP3 ? 0.94 : 0.90);
      }

      const w = screenToWorld(targetCenterX, targetFloorY);
      const stageH = rect && rect.height > 40 ? rect.height : state.vh * 0.52;
      const desiredHeightPx = isPortraitP3
        ? Math.min(stageH * 0.80, state.vw * 0.44, 240)
        : Math.min(clamp(state.vh * 0.48, 290, 440), stageH * 0.94);
      const scale = (desiredHeightPx / 32.5) * w.pxToWorld;
      // Torso center sits 18 Minecraft units above bottom of shoes
      return {
        x: w.x,
        y: w.y + 18.0 * scale,
        scale,
        isPortrait: isPortraitP3,
      };
    }

    // Compute both settled (slide-invariant) and live anchors + full occlusion rect for Page 4's 3 Pixel Cards
    function getP4PeekAnchor() {
      const rect = p4GridEl?.getBoundingClientRect();
      const page4El = p4GridEl?.closest?.(".page-slide");
      const p4Rect = page4El?.getBoundingClientRect();

      const sx = rect && rect.width > 40 ? rect.left + rect.width / 2 : state.vw * 0.5;
      let settledSy = state.vh * 0.47;
      let liveSy = state.vh * 0.47;
      let liveBotSy = state.vh * 0.82;
      let liveLeftX = 0;
      let liveRightX = state.vw;
      if (rect && p4Rect && rect.width > 40) {
        settledSy = rect.top - p4Rect.top;
        liveSy = rect.top;
        liveBotSy = rect.bottom;
        liveLeftX = rect.left;
        liveRightX = rect.right;
      }

      const wSettled = screenToWorld(sx, settledSy);
      const wLive = screenToWorld(sx, liveSy);
      const wLiveBot = screenToWorld(sx, liveBotSy);
      const hitRect = p4HitEl?.getBoundingClientRect();
      const hitH = hitRect && hitRect.height > 40 ? hitRect.height : state.vh * 0.22;
      const isCompact = state.vw <= 860 || (state.vh > state.vw && state.vw / state.vh <= 0.8);
      const desiredAbovePx = isCompact
        ? Math.min(hitH * 0.80, state.vw * 0.25)
        : Math.min(clamp(state.vh * 0.225, 148, 222), hitH * 1.04);
      const scale = (desiredAbovePx / 12.2) * wSettled.pxToWorld;

      return {
        x: wSettled.x,
        y: wSettled.y - 1.65 * scale,
        liveX: wLive.x,
        liveY: wLive.y - 1.65 * scale,
        liveBotY: wLiveBot.y,
        scale,
        cardRect: [
          liveLeftX * state.dpr,
          canvas.height - liveBotSy * state.dpr,
          liveRightX * state.dpr,
          canvas.height - liveSy * state.dpr,
        ],
        onScreen: liveSy < state.vh + 340 && liveSy > -260,
      };
    }

    // Compute slide-invariant center anchor for Page 5 GIANT zero-G floating hero character
    function getFloatAnchor() {
      const rect = p5HitEl?.getBoundingClientRect();
      const page5El = p5HitEl?.closest?.(".page-slide");
      const p5Rect = page5El?.getBoundingClientRect();

      let cx = state.vw * 0.5;
      let cy = state.vh * 0.50;
      if (rect && p5Rect && rect.width > 40 && rect.height > 40) {
        cx = rect.left + rect.width / 2;
        const localTop = rect.top - p5Rect.top;
        cy = localTop + rect.height * 0.48;
      }

      const w = screenToWorld(cx, cy);
      // Heroic poster scale (~1.5x larger on desktop; cleanly framed inside center band on portrait!)
      const hitH = rect && rect.height > 40 ? rect.height : state.vh * 0.56;
      const isCompact = state.vw <= 860 || (state.vh > state.vw && state.vw / state.vh <= 0.8);
      const desiredHeightPx = isCompact
        ? Math.min(state.vw * 0.49, hitH * 0.90)
        : Math.min(clamp(state.vh * 0.60, 355, 555), hitH * 1.06);
      const scale = (desiredHeightPx / 32.5) * w.pxToWorld;
      return {
        x: w.x,
        y: w.y,
        scale,
      };
    }

    // Shared live zero-G floating pose helper so Page 5 steady state & Page 4 <-> Page 5 transitions match 1:1
    function getP5PoseAt(t, flt) {
      return {
        x: flt.x + Math.cos(t * 0.72) * 0.45 * flt.scale,
        y: flt.y + Math.sin(t * 1.12) * 1.15 * flt.scale,
        yaw: 0.14 + Math.sin(t * 0.62) * 0.13 + state.orbitYaw,
        pitch: -0.34 + Math.sin(t * 0.88) * 0.05 + state.orbitPitch,
        roll: -0.56 + Math.sin(t * 0.78) * 0.07,
      };
    }

    function drawMesh(mesh, modelMat, isOverlay, clipMode) {
      gl.uniformMatrix4fv(loc.uModel, false, modelMat);
      gl.uniform1f(loc.uIsOverlay, isOverlay ? 1.0 : 0.0);
      gl.uniform1f(loc.uClipMode, clipMode);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuf);
      gl.enableVertexAttribArray(loc.aNormal);
      gl.vertexAttribPointer(loc.aNormal, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuf);
      gl.enableVertexAttribArray(loc.aUv);
      gl.vertexAttribPointer(loc.aUv, 2, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    // Build all 6 body part matrices for Peek / Mid-Air Jump / Page 3 Present / Page 4 Pixel Card Peek / Page 5 Zero-G Float poses
    function computeSceneParts(t) {
      const m = state.meshes;
      const armOffsetX = 4 + m.armW / 2;
      const peek = getPeekAnchor();
      const pres = getPresentAnchor();
      const p4 = getP4PeekAnchor();
      const flt = getFloatAnchor();

      let worldX = peek.x;
      let worldY = peek.y;
      let worldZ = 0;
      let scale = peek.scale;
      let bodyYaw = state.orbitYaw;
      let bodyPitch = 0.08 + state.orbitPitch;
      let bodyRoll = 0;
      let torsoLean = 0.22;
      let torsoClipMode = 1.0;  // 0 = none, 1 = clip below cardTop, 2 = full card rect occlusion
      let upperClipMode = 0.0;  // head & arms clip mode (2.0 when passing strictly behind cards -> ZERO clipping!)
      let activeCardRect = peek.cardRect;

      // Blend weights for arm/leg/head pose interpolation
      let presentPoseW = 0; // 0 = peek pose, 1 = Page 3 presenting pose
      let floatPoseW = 0;   // 0 = upright/peek/present, 1 = Page 5 zero-G supine starfish float!
      let armsUpW = 0;      // 0 = normal, 1 = BOTH arms stretched straight UP overhead (Page 4 <-> Page 5 drop/rise!)
      let airW = 0;         // 0 = grounded, 1 = mid-air vaulting!
      let crouchW = 0;      // anticipation / landing knee squash

      if (state.jumpKind === "jump-out") {
        const u = clamp(state.jumpElapsed / state.jumpDuration, 0, 1);

        if (u < 0.14) {
          const c = smoothstep(0, 0.14, u);
          crouchW = Math.sin(c * Math.PI);
          worldX = state.jumpStart.x;
          worldY = state.jumpStart.y - crouchW * 2.0 * state.jumpStart.scale;
          scale = state.jumpStart.scale;
          torsoClipMode = state.jumpFromRealBox && u < 0.11 ? 1.0 : 0.0;
        } else if (u < 0.76) {
          const tAir = (u - 0.14) / 0.62;
          const easeX = smoothstep(0, 1, tAir);
          const arc = Math.sin(tAir * Math.PI);
          airW = arc;
          torsoClipMode = 0.0;

          worldX = lerp(state.jumpStart.x, pres.x, easeX);
          worldY = Math.min(
            WORLD_H * 0.14,
            lerp(state.jumpStart.y, pres.y, easeX) + arc * (WORLD_H * 0.18)
          );
          worldZ = arc * 7.0;
          scale = lerp(state.jumpStart.scale, pres.scale, easeX);

          const spinT = smoothstep(0.05, 0.92, tAir);
          bodyYaw = -spinT * Math.PI * 2 - 0.34 * spinT + state.orbitYaw * tAir;
          bodyPitch = lerp(0.08, 0.06, tAir) + Math.sin(tAir * Math.PI) * 0.16 + state.orbitPitch;
          torsoLean = lerp(0.22, 0.04, tAir) + arc * 0.15;
          presentPoseW = smoothstep(0.65, 1.0, tAir);

          if (tAir > 0.60 && !state.cardRevealed) {
            state.cardRevealed = true;
            onRevealCard?.();
          }
        } else {
          const tLand = (u - 0.76) / 0.24;
          crouchW = Math.sin(clamp(tLand / 0.55, 0, 1) * Math.PI) * 0.8;
          torsoClipMode = 0.0;
          worldX = pres.x;
          worldY = pres.y - crouchW * 1.45 * pres.scale;
          worldZ = 0;
          scale = pres.scale;
          bodyYaw = -0.34 + state.orbitYaw;
          bodyPitch = 0.06 + state.orbitPitch;
          torsoLean = 0.04;
          presentPoseW = easeOutBack(clamp(tLand, 0, 1));
          if (!state.cardRevealed) {
            state.cardRevealed = true;
            onRevealCard?.();
          }
        }
      } else if (state.jumpKind === "jump-back") {
        // Reverse hop back behind Page 2's reforming white card box
        const u = clamp(state.jumpElapsed / 0.82, 0, 1);
        const ease = smoothstep(0, 1, u);
        const arc = Math.sin(u * Math.PI);
        airW = arc * 0.68;
        torsoClipMode = u > 0.68 ? 1.0 : 0.0;
        activeCardRect = peek.cardRect;

        worldX = lerp(state.jumpStart.x, peek.x, ease);
        worldY = Math.min(
          WORLD_H * 0.14,
          lerp(state.jumpStart.y, peek.y, ease) + arc * (WORLD_H * 0.17)
        );
        worldZ = arc * 3.8;
        scale = lerp(state.jumpStart.scale, peek.scale, ease);
        bodyYaw = lerp(state.jumpStart.yaw ?? -0.34, 0, ease) + state.orbitYaw;
        bodyPitch = lerp(state.jumpStart.pitch ?? 0.08, 0.08, ease) + state.orbitPitch;
        bodyRoll = lerp(state.jumpStart.roll ?? 0, 0, ease);
        torsoLean = lerp(state.jumpStart.presentW > 0.5 ? 0.04 : 0.22, 0.22, ease);
        presentPoseW = (state.jumpStart.presentW ?? 1) * (1 - smoothstep(0, 0.52, u));
        floatPoseW = (state.jumpStart.floatW ?? 0) * (1 - smoothstep(0, 0.55, u));
      } else if (state.jumpKind === "jump-to-p4" && state.jumpStart.fromP5) {
        // Page 5 -> Page 4: Straighten upright with BOTH arms stretched straight UP, dip smoothly below
        // the descending 3 Pixel Cards, then ascend strictly BEHIND them (uClipMode = 2 -> ZERO teleport & ZERO clipping!)
        const u = clamp(state.jumpElapsed / 1.12, 0, 1);
        activeCardRect = p4.cardRect;
        const dipTargetY = Math.min(state.jumpStart.y - 3.5 * state.jumpStart.scale, p4.y - 12.5 * p4.scale);

        if (u < 0.26) {
          // Phase 1: Right body upright, stretch both arms straight UP & glide smoothly down below the descending cards
          const p = smoothstep(0, 1, u / 0.26);
          worldX = lerp(state.jumpStart.x, p4.x, p * 0.6);
          worldY = lerp(state.jumpStart.y, dipTargetY, p);
          worldZ = -1.2 * p;
          scale = lerp(state.jumpStart.scale, p4.scale, p * 0.3);
          bodyYaw = lerp(state.jumpStart.yaw ?? 0.14, 0, p);
          bodyPitch = lerp(state.jumpStart.pitch ?? -0.34, 0.04, p);
          bodyRoll = lerp(state.jumpStart.roll ?? -0.56, 0, p);
          torsoLean = lerp(0, 0.06, p);
          floatPoseW = 1 - p;
          armsUpW = p;
          torsoClipMode = 2.0;
          upperClipMode = 2.0;
          state.riseStartY = worldY;
        } else if (u < 0.76) {
          // Phase 2: Ascend continuously from exact Phase 1 end Y strictly BEHIND the 3 Pixel Cards (0px snap!)
          const tRise = (u - 0.26) / 0.50;
          const ease = smoothstep(0, 1, tRise);
          const crestY = p4.liveY + 2.2 * p4.scale;
          worldX = lerp(lerp(state.jumpStart.x, p4.x, 0.6), p4.liveX, ease);
          worldY = lerp(state.riseStartY, crestY, ease);
          worldZ = lerp(-1.2, 0, ease);
          scale = lerp(lerp(state.jumpStart.scale, p4.scale, 0.3), p4.scale, ease);
          bodyYaw = state.orbitYaw * ease;
          bodyPitch = lerp(0.04, 0.11, ease) + state.orbitPitch;
          bodyRoll = 0;
          torsoLean = lerp(0.06, 0.16, ease);
          floatPoseW = 0;
          armsUpW = 1.0;
          torsoClipMode = 2.0;
          upperClipMode = 2.0;
        } else {
          // Phase 3: Cleared above cardTop -> swing straight-up arms down & forward onto the top rim + shockwave!
          const tCatch = (u - 0.76) / 0.24;
          if (tCatch > 0.35 && !state.p4Landed) {
            state.p4Landed = true;
            onLandP4?.();
          }
          const settle = smoothstep(0, 1, tCatch);
          const bounce = -1.45 * Math.sin(clamp((tCatch - 0.22) / 0.78, 0, 1) * Math.PI) * (1 - tCatch * 0.65);
          worldX = p4.liveX;
          worldY = lerp(p4.liveY + 2.2 * p4.scale, p4.liveY, settle) + bounce * p4.scale;
          worldZ = 0;
          scale = p4.scale;
          bodyYaw = state.orbitYaw;
          bodyPitch = 0.11 + state.orbitPitch;
          bodyRoll = 0;
          torsoLean = lerp(0.16, 0.22, settle);
          floatPoseW = 0;
          armsUpW = 1 - smoothstep(0.0, 0.72, tCatch);
          torsoClipMode = 1.0;
          upperClipMode = 0.0;
        }
      } else if (state.jumpKind === "jump-to-p4") {
        // Page 3 (or Page 1/2) -> Page 4: Spring up, dive decisively DOWN behind the rising 3 Pixel Cards, catch rim & rest!
        const u = clamp(state.jumpElapsed / 1.05, 0, 1);
        activeCardRect = p4.cardRect;
        const startYaw = state.jumpStart.yaw ?? -0.34;
        const startPitch = state.jumpStart.pitch ?? 0.06;
        const startRoll = state.jumpStart.roll ?? 0;
        const startPresent = state.jumpStart.presentW ?? 1;
        const startFloat = state.jumpStart.floatW ?? 0;

        if (u < 0.14) {
          const c = smoothstep(0, 0.14, u);
          crouchW = Math.sin(c * Math.PI);
          worldX = state.jumpStart.x;
          worldY = state.jumpStart.y - crouchW * 1.9 * state.jumpStart.scale;
          scale = state.jumpStart.scale;
          bodyYaw = lerp(startYaw, startYaw * 0.5, c);
          bodyPitch = lerp(startPitch, 0.14, c);
          bodyRoll = lerp(startRoll, 0, c);
          torsoLean = lerp(startPresent > 0.5 ? 0.04 : 0.22, 0.28, c);
          presentPoseW = startPresent * (1 - c * 0.5);
          floatPoseW = startFloat * (1 - c * 0.65);
          torsoClipMode = 0.0;
        } else if (u < 0.72) {
          const tAir = (u - 0.14) / 0.58;
          const easeX = smoothstep(0, 1, tAir);
          const peakY = WORLD_H * 0.155;
          const landDipY = p4.y - 2.0 * p4.scale;
          if (tAir < 0.34) {
            const upT = smoothstep(0, 1, tAir / 0.34);
            worldY = lerp(state.jumpStart.y, peakY, upT);
          } else {
            const downT = (tAir - 0.34) / 0.66;
            const accelDown = downT * downT * (2.2 - 1.2 * downT);
            worldY = lerp(peakY, landDipY, clamp(accelDown, 0, 1));
          }

          const arc = Math.sin(tAir * Math.PI);
          airW = arc;
          worldX = lerp(state.jumpStart.x, p4.x, easeX);
          worldZ = -Math.sin(tAir * Math.PI) * 3.2;
          scale = lerp(state.jumpStart.scale, p4.scale, easeX);

          bodyYaw = lerp(startYaw * 0.5, 0, easeX) + state.orbitYaw * easeX;
          bodyPitch = lerp(0.14, 0.11, easeX) + arc * 0.12 + state.orbitPitch;
          bodyRoll = 0;
          torsoLean = lerp(0.28, 0.22, easeX) + arc * 0.18;
          presentPoseW = startPresent * 0.5 * (1 - smoothstep(0, 0.45, tAir));
          floatPoseW = startFloat * 0.35 * (1 - smoothstep(0, 0.35, tAir));
          torsoClipMode = tAir >= 0.24 ? 1.0 : 0.0;
        } else {
          const tLand = (u - 0.72) / 0.28;
          if (!state.p4Landed) {
            state.p4Landed = true;
            onLandP4?.();
          }
          const bounce = -2.0 * Math.exp(-5.2 * tLand) * Math.cos(tLand * Math.PI * 1.6) * (1 - tLand);
          const settleBlend = smoothstep(0, 0.5, tLand);
          worldX = lerp(p4.x, p4.liveX, settleBlend);
          worldY = lerp(p4.y, p4.liveY, settleBlend) + bounce * p4.scale;
          worldZ = 0;
          scale = p4.scale;
          bodyYaw = state.orbitYaw;
          bodyPitch = 0.11 + state.orbitPitch - bounce * 0.035;
          torsoLean = 0.22 - bounce * 0.03;
          presentPoseW = 0;
          airW = 0;
          torsoClipMode = 1.0;
        }
      } else if (state.jumpKind === "jump-from-p4") {
        // Page 4 (or Page 5) -> Page 3: Spring UP and land presenting the Holo Pass Card!
        const u = clamp(state.jumpElapsed / 0.92, 0, 1);
        activeCardRect = p4.cardRect;
        const startFloat = state.jumpStart.floatW ?? 0;

        if (u < 0.14) {
          const c = smoothstep(0, 0.14, u);
          crouchW = Math.sin(c * Math.PI);
          worldX = state.jumpStart.x;
          worldY = state.jumpStart.y - crouchW * 1.6 * state.jumpStart.scale;
          scale = state.jumpStart.scale;
          bodyPitch = lerp(state.jumpStart.pitch ?? 0.11, 0.11, c);
          bodyRoll = lerp(state.jumpStart.roll ?? 0, 0, c);
          floatPoseW = startFloat * (1 - c);
          torsoClipMode = state.jumpStart.fromP4 ? 1.0 : 0.0;
        } else if (u < 0.78) {
          const tAir = (u - 0.14) / 0.64;
          const ease = smoothstep(0, 1, tAir);
          const arc = Math.sin(tAir * Math.PI);
          airW = arc;
          torsoClipMode = state.jumpStart.fromP4 && tAir < 0.18 ? 1.0 : 0.0;

          worldX = lerp(state.jumpStart.x, pres.x, ease);
          worldY = Math.min(
            WORLD_H * 0.15,
            lerp(state.jumpStart.y, pres.y, ease) + arc * (WORLD_H * 0.19)
          );
          worldZ = arc * 5.2;
          scale = lerp(state.jumpStart.scale, pres.scale, ease);
          bodyYaw = lerp(state.jumpStart.yaw ?? 0, -0.34, ease) + state.orbitYaw * ease;
          bodyPitch = lerp(0.11, 0.06, ease) + arc * 0.10 + state.orbitPitch;
          torsoLean = lerp(0.22, 0.04, ease) + arc * 0.12;
          presentPoseW = smoothstep(0.45, 1.0, tAir);
        } else {
          const tLand = (u - 0.78) / 0.22;
          crouchW = Math.sin(clamp(tLand / 0.55, 0, 1) * Math.PI) * 0.75;
          torsoClipMode = 0.0;
          worldX = pres.x;
          worldY = pres.y - crouchW * 1.3 * pres.scale;
          worldZ = 0;
          scale = pres.scale;
          bodyYaw = -0.34 + state.orbitYaw;
          bodyPitch = 0.06 + state.orbitPitch;
          torsoLean = 0.04;
          presentPoseW = easeOutBack(clamp(tLand, 0, 1));
        }
      } else if (state.jumpKind === "jump-to-p5" && state.jumpStart.fromP4) {
        // Page 4 -> Page 5: Lift hands off top edge & stretch BOTH arms straight UP, slip cleanly BEHIND
        // the 3 Pixel Cards (uClipMode = 2 on ALL parts -> ZERO clipping!), fall out below them & catch zero-G!
        const u = clamp(state.jumpElapsed / 1.15, 0, 1);
        activeCardRect = p4.cardRect;

        const p5Target = getP5PoseAt(t, flt);
        const targetX = p5Target.x;
        const targetY = p5Target.y;
        const targetYaw = p5Target.yaw;
        const targetPitch = p5Target.pitch;
        const targetRoll = p5Target.roll;

        if (u < 0.15) {
          // Phase 1: Lift hands off top border & stretch both arms straight UP overhead while riding top of card
          const p = smoothstep(0, 1, u / 0.15);
          worldX = p4.liveX;
          worldY = p4.liveY + p * 1.6 * p4.scale;
          worldZ = -0.8 * p;
          scale = p4.scale;
          bodyYaw = 0;
          bodyPitch = lerp(0.11, 0.04, p);
          bodyRoll = 0;
          torsoLean = lerp(0.22, 0.06, p);
          armsUpW = p;
          floatPoseW = 0;
          torsoClipMode = 1.0;
          upperClipMode = 0.0;
          state.dropStartY = worldY;
        } else if (u < 0.66) {
          // Phase 2: Fall straight DOWN behind the 3 Pixel Cards with both arms stretched straight UP!
          // Full-body card occlusion (uClipMode = 2) guarantees 0px ever clips through the cards!
          const tDrop = (u - 0.15) / 0.51;
          // Smooth gravity acceleration -> gentle zero-G air brake near bottom of drop
          const easeY = tDrop < 0.55
            ? 2.0 * (tDrop / 0.55) * (tDrop / 0.55) * 0.34
            : 0.68 + (1 - Math.pow(1 - (tDrop - 0.55) / 0.45, 2)) * 0.32;
          const dropBottomY = targetY - 1.8 * flt.scale;
          worldX = lerp(p4.x, targetX, smoothstep(0, 1, tDrop));
          worldY = lerp(state.dropStartY, dropBottomY, clamp(easeY, 0, 1));
          worldZ = lerp(-0.8, 0, smoothstep(0.4, 1.0, tDrop));
          scale = lerp(p4.scale, flt.scale, smoothstep(0, 1, tDrop));
          bodyYaw = lerp(0, targetYaw * 0.35, smoothstep(0.5, 1.0, tDrop));
          bodyPitch = lerp(0.04, -0.14, smoothstep(0.55, 1.0, tDrop));
          bodyRoll = lerp(0, targetRoll * 0.25, smoothstep(0.6, 1.0, tDrop));
          torsoLean = lerp(0.06, 0, smoothstep(0, 0.6, tDrop));
          armsUpW = 1.0;
          floatPoseW = 0;
          torsoClipMode = 2.0;
          upperClipMode = 2.0;
        } else {
          // Phase 3: Catch zero-G air below the cards -> arms smoothly unfurl outward into diagonal supine float!
          const tFloat = (u - 0.66) / 0.34;
          const ease = smoothstep(0, 1, tFloat);
          const dropBottomY = targetY - 1.8 * flt.scale;
          worldX = targetX;
          worldY = lerp(dropBottomY, targetY, ease);
          worldZ = 0;
          scale = flt.scale;
          bodyYaw = lerp(targetYaw * 0.35, targetYaw, ease);
          bodyPitch = lerp(-0.14, targetPitch, ease);
          bodyRoll = lerp(targetRoll * 0.25, targetRoll, ease);
          torsoLean = 0;
          armsUpW = 1 - ease;
          floatPoseW = ease;
          // Keep card occlusion active until cards are fully off-screen so zero overlap can ever happen
          torsoClipMode = 2.0;
          upperClipMode = 2.0;
        }
      } else if (state.jumpKind === "jump-to-p5") {
        // Direct jump from Page 1/2/3 -> Page 5: smooth drift into diagonal supine zero-G float
        const u = clamp(state.jumpElapsed / 1.05, 0, 1);
        const ease = smoothstep(0, 1, u);
        const arc = Math.sin(u * Math.PI);
        torsoClipMode = 0.0;

        const p5Target = getP5PoseAt(t, flt);
        const targetX = p5Target.x;
        const targetY = p5Target.y;
        const targetYaw = p5Target.yaw;
        const targetPitch = p5Target.pitch;
        const targetRoll = p5Target.roll;

        worldX = lerp(state.jumpStart.x, targetX, ease);
        worldY = lerp(state.jumpStart.y, targetY, ease) + arc * (WORLD_H * 0.10);
        worldZ = arc * 2.8;
        scale = lerp(state.jumpStart.scale, flt.scale, ease);
        bodyYaw = lerp(state.jumpStart.yaw ?? 0, targetYaw, ease);
        bodyPitch = lerp(state.jumpStart.pitch ?? 0.11, targetPitch, smoothstep(0.12, 0.96, u));
        bodyRoll = lerp(state.jumpStart.roll ?? 0, targetRoll, smoothstep(0.18, 1.0, u));
        torsoLean = lerp(state.jumpStart.presentW > 0.5 ? 0.04 : 0.22, 0, smoothstep(0.1, 0.7, u));
        presentPoseW = (state.jumpStart.presentW ?? 0) * (1 - smoothstep(0, 0.45, u));
        floatPoseW = smoothstep(0.18, 0.96, u);
        airW = arc * 0.35 * (1 - floatPoseW);
      } else if (state.page === 4) {
        // Settled Page 5: Heroic diagonal zero-G floating pose
        torsoClipMode = 0.0;
        presentPoseW = 0;
        floatPoseW = 1;

        let spinYaw = 0;
        let spinLift = 0;
        if (state.spinElapsed >= 0 && state.spinElapsed < state.spinDuration) {
          const su = state.spinElapsed / state.spinDuration;
          spinYaw = smoothstep(0, 1, su) * Math.PI * 2;
          spinLift = Math.sin(su * Math.PI) * 1.8;
        }

        const p5Pose = getP5PoseAt(t, flt);
        worldX = p5Pose.x;
        worldY = p5Pose.y + spinLift * flt.scale;
        worldZ = Math.sin(t * 0.65) * 1.0;
        scale = flt.scale;
        bodyYaw = p5Pose.yaw + spinYaw;
        bodyPitch = p5Pose.pitch;
        bodyRoll = p5Pose.roll;
        torsoLean = 0;
      } else if (state.page === 3) {
        // Settled Page 4: Peeking & resting comfortably on top of the 3 Pixel Cards!
        torsoClipMode = 1.0;
        activeCardRect = p4.cardRect;
        presentPoseW = 0;
        const breathe = Math.sin(t * 2.0) * 0.16;
        worldX = p4.liveX;
        worldY = p4.liveY + breathe * p4.scale;
        scale = p4.scale;
        bodyYaw = state.orbitYaw;
        bodyPitch = 0.11 + state.orbitPitch;
        torsoLean = 0.22 + Math.sin(t * 2.0) * 0.018;
      } else if (state.page === 2) {
        // Settled Page 3: Standing proudly on the right, presenting the Holo Pass Card on the left!
        torsoClipMode = 0.0;
        presentPoseW = 1;
        let cheerBounce = 0;
        if (state.cheerElapsed >= 0 && state.cheerElapsed < state.cheerDuration) {
          const cw = state.cheerElapsed / state.cheerDuration;
          cheerBounce = Math.abs(Math.sin(cw * Math.PI * 2)) * (1 - cw) * 2.2;
        }
        const breathe = Math.sin(t * 2.2) * 0.22;
        worldX = pres.x;
        worldY = pres.y + (breathe + cheerBounce) * pres.scale;
        scale = pres.scale;
        // On desktop she stands right & turns left (-0.34); on portrait she stands below & faces proudly forward!
        bodyYaw = (pres.isPortrait ? 0.04 : -0.34) + Math.sin(t * 1.1) * 0.04 + state.orbitYaw;
        bodyPitch = (pres.isPortrait ? -0.04 : 0.06) + state.orbitPitch;
        torsoLean = 0.04;
      } else {
        // Settled Page 2: Peeking over Page 2's white card box
        torsoClipMode = 1.0;
        activeCardRect = peek.cardRect;
        presentPoseW = 0;
        const breathe = Math.sin(t * 2.0) * 0.16;
        worldX = peek.x;
        worldY = peek.y + breathe * peek.scale;
        scale = peek.scale;
        bodyYaw = state.orbitYaw;
        bodyPitch = 0.11 + state.orbitPitch;
        torsoLean = 0.22 + Math.sin(t * 2.0) * 0.018;
      }

      // Page 2 & Page 4 wave animation envelope
      let waveEnv = 0;
      let waveOsc = 0;
      if ((state.page === 1 || state.page === 3) && state.jumpKind === "none" && state.waveElapsed >= 0 && state.waveElapsed < state.waveDuration) {
        const w = state.waveElapsed;
        const up = smoothstep(0.0, 0.28, w);
        const down = 1 - smoothstep(state.waveDuration - 0.34, state.waveDuration, w);
        waveEnv = up * down;
        waveOsc = Math.sin(Math.max(0, w - 0.16) * 17.5);
        worldY += waveEnv * 0.35 * scale;
      }

      // Cheer wave flourish on Page 3 when poked
      let cheerOsc = 0;
      if (state.page === 2 && state.cheerElapsed >= 0 && state.cheerElapsed < state.cheerDuration) {
        const cw = state.cheerElapsed / state.cheerDuration;
        cheerOsc = Math.sin(cw * Math.PI * 4) * (1 - cw) * 0.26;
      }

      // Zero-G click flutter envelope on Page 5
      let spinKick = 0;
      if (state.page === 4 && state.spinElapsed >= 0 && state.spinElapsed < state.spinDuration) {
        const su = state.spinElapsed / state.spinDuration;
        spinKick = Math.sin(su * Math.PI * 3) * Math.sin(su * Math.PI) * 0.24;
      }

      // Assemble character root matrix in unified world space
      let rootMat = mat4Translate(worldX, worldY, worldZ);
      rootMat = mat4Mul(rootMat, mat4Scale(scale));
      rootMat = mat4Mul(rootMat, mat4RotZ(bodyRoll));
      rootMat = mat4Mul(rootMat, mat4RotX(bodyPitch));
      rootMat = mat4Mul(rootMat, mat4RotY(bodyYaw));
      rootMat = mat4Mul(rootMat, mat4RotX(torsoLean));

      // Head: looks toward visitor's cursor (lifts chin gently & tilts playfully in zero-G!)
      const headPitch = lerp(lerp(-0.10, -0.02, presentPoseW), 0.22, floatPoseW)
        + state.curLookY * 0.21
        + Math.sin(t * 1.5) * 0.03
        - waveEnv * 0.08
        - airW * 0.14;
      const headYaw = state.curLookX * 0.44 + Math.sin(t * 1.0) * 0.04;
      const headRoll = -state.curLookX * 0.10 + Math.sin(t * 1.2) * 0.04 + waveEnv * 0.13 + cheerOsc * 0.5 + floatPoseW * 0.26;
      let headMat = mat4Mul(rootMat, mat4Translate(0, 6.0, lerp(lerp(0.25, 0.0, presentPoseW), 0.0, floatPoseW)));
      headMat = mat4Mul(headMat, mat4RotX(headPitch));
      headMat = mat4Mul(headMat, mat4RotY(headYaw));
      headMat = mat4Mul(headMat, mat4RotZ(headRoll));

      // ---- RIGHT ARM (viewer's left — on portrait Page 3, both arms raise joyfully upward presenting the card above!) ----
      const armSway = Math.sin(t * 2.4) * 0.035;
      const armZOff = lerp(lerp(0.45, 0.0, Math.max(presentPoseW, armsUpW)), 0.0, floatPoseW);
      let rightArmMat = mat4Mul(rootMat, mat4Translate(-armOffsetX + 0.1, 4.5, armZOff));
      if (armsUpW > 0.001 || floatPoseW > 0.001 || presentPoseW > 0.001 || airW > 0.001) {
        const p3RightRoll = pres.isPortrait ? (0.38 + Math.sin(t * 2.4) * 0.06 + cheerOsc) : (-1.92 + Math.sin(t * 2.4) * 0.06 + cheerOsc);
        const p3RightPitch = pres.isPortrait ? -2.42 : -0.46;
        const p3RightYaw = pres.isPortrait ? 0.08 : 0.18;

        const rRollBase = lerp(-0.42, p3RightRoll, clamp(presentPoseW, 0, 1.15)) - airW * 0.85;
        const rPitchBase = lerp(-1.58 + armSway, p3RightPitch, clamp(presentPoseW, 0, 1)) - airW * 0.6;
        const rYawBase = lerp(0.16, p3RightYaw, clamp(presentPoseW, 0, 1));

        const rRollFloat = (pres.isPortrait ? -1.48 : -1.68) + Math.sin(t * 1.35) * 0.14 + spinKick;
        const rPitchFloat = -0.38 + Math.cos(t * 1.05) * 0.14;
        const rYawFloat = 0.16;

        // Straight-up arms for Page 4 <-> Page 5 vertical drop/rise (rRoll = +0.14 opens slightly outward-left after RotX(-pi))
        const rRollCur = lerp(lerp(rRollBase, rRollFloat, floatPoseW), 0.14, armsUpW);
        const rPitchCur = lerp(lerp(rPitchBase, rPitchFloat, floatPoseW), -3.02, armsUpW);
        const rYawCur = lerp(lerp(rYawBase, rYawFloat, floatPoseW), 0.06, armsUpW);

        rightArmMat = mat4Mul(rightArmMat, mat4RotZ(rRollCur));
        rightArmMat = mat4Mul(rightArmMat, mat4RotY(rYawCur));
        rightArmMat = mat4Mul(rightArmMat, mat4RotX(rPitchCur));
      } else {
        rightArmMat = mat4Mul(rightArmMat, mat4RotX(-1.58 + armSway));
        rightArmMat = mat4Mul(rightArmMat, mat4RotZ(-0.42));
        rightArmMat = mat4Mul(rightArmMat, mat4RotY(0.16));
      }

      // ---- LEFT ARM (viewer's right — raises upward symmetrically on portrait Page 3!) ----
      let leftArmMat = mat4Mul(rootMat, mat4Translate(armOffsetX - 0.1, 4.5, lerp(lerp(0.45, 0.25, presentPoseW), 0.0, Math.max(floatPoseW, armsUpW))));
      const pWeight = clamp(presentPoseW, 0, 1.15);
      const p3LeftPitch = pres.isPortrait ? (-2.42 - Math.sin(t * 2.4) * 0.05 - cheerOsc * 0.4) : (-0.92 - Math.sin(t * 2.4) * 0.05 - cheerOsc * 0.55);
      const p3LeftYaw = pres.isPortrait ? -0.08 : (-0.76 - cheerOsc * 0.3);
      const p3LeftRoll = pres.isPortrait ? (-0.38 - Math.sin(t * 2.4) * 0.06 - cheerOsc) : -0.34;

      const lPitchBase = lerp(-1.58 - armSway, p3LeftPitch, clamp(presentPoseW, 0, 1)) - airW * 0.9;
      const lYawBase = lerp(0.36, p3LeftYaw, pWeight) + airW * 0.55;
      const lRollBase = lerp(0, p3LeftRoll, clamp(presentPoseW, 0, 1)) + airW * 0.85;

      const lRollFloat = (pres.isPortrait ? 1.32 : 1.48) + Math.sin(t * 1.35 + 1.3) * 0.14 - spinKick;
      const lPitchFloat = -0.34 + Math.cos(t * 1.05 + 0.9) * 0.14;
      const lYawFloat = -0.16;

      // Straight-up arms for Page 4 <-> Page 5 vertical drop/rise (lRoll = -0.14 opens slightly outward-right after RotX(-pi))
      const lPitch = lerp(lerp(lerp(lPitchBase, lPitchFloat, floatPoseW), -3.02, armsUpW), -2.78, waveEnv);
      const lYaw = lerp(lerp(lerp(lYawBase, lYawFloat, floatPoseW), -0.06, armsUpW), 0.12, waveEnv);
      const lRoll = lerp(lerp(lerp(lRollBase, lRollFloat, floatPoseW), -0.14, armsUpW), -0.36 + waveOsc * 0.34, waveEnv);
      leftArmMat = mat4Mul(leftArmMat, mat4RotZ(lRoll));
      leftArmMat = mat4Mul(leftArmMat, mat4RotY(lYaw));
      leftArmMat = mat4Mul(leftArmMat, mat4RotX(lPitch));

      // ---- LEGS (playful dynamic mid-air kick on Page 5, straight trail on Page 4 <-> Page 5) ----
      const rLegPitchBase = airW * 0.58 + crouchW * 0.32 + presentPoseW * -0.05;
      const lLegPitchBase = -airW * 0.52 + crouchW * 0.32 + presentPoseW * 0.06;
      const rLegRollBase = -presentPoseW * 0.09 - airW * 0.08;
      const lLegRollBase = presentPoseW * 0.11 + airW * 0.08;

      const rLegPitch = lerp(lerp(rLegPitchBase, -0.62 + Math.sin(t * 1.25) * 0.14 + spinKick, floatPoseW), 0.12 + Math.sin(t * 7.5) * 0.09, armsUpW);
      const lLegPitch = lerp(lerp(lLegPitchBase, -0.22 + Math.cos(t * 1.25) * 0.14 - spinKick, floatPoseW), -0.10 - Math.sin(t * 7.5) * 0.09, armsUpW);
      const rLegRoll = lerp(lerp(rLegRollBase, -0.36 + Math.sin(t * 1.15 + 0.5) * 0.09, floatPoseW), -0.08, armsUpW);
      const lLegRoll = lerp(lerp(lLegRollBase, 0.24 + Math.sin(t * 1.15 + 2.3) * 0.09, floatPoseW), 0.08, armsUpW);

      let rightLegMat = mat4Mul(rootMat, mat4Translate(-2.05, -6.0, 0));
      rightLegMat = mat4Mul(rightLegMat, mat4RotZ(rLegRoll));
      rightLegMat = mat4Mul(rightLegMat, mat4RotX(rLegPitch));

      let leftLegMat = mat4Mul(rootMat, mat4Translate(2.05, -6.0, 0));
      leftLegMat = mat4Mul(leftLegMat, mat4RotZ(lLegRoll));
      leftLegMat = mat4Mul(leftLegMat, mat4RotX(lLegPitch));

      return {
        cardRect: activeCardRect,
        shouldDraw: state.page > 0 || state.jumpKind !== "none" || peek.onScreen || p4.onScreen,
        parts: [
          { part: m.torso, mat: rootMat, clipMode: torsoClipMode },
          { part: m.rightLeg, mat: rightLegMat, clipMode: torsoClipMode },
          { part: m.leftLeg, mat: leftLegMat, clipMode: torsoClipMode },
          { part: m.head, mat: headMat, clipMode: upperClipMode },
          { part: m.rightArm, mat: rightArmMat, clipMode: upperClipMode },
          { part: m.leftArm, mat: leftArmMat, clipMode: upperClipMode },
        ],
      };
    }

    function renderOnce() {
      if (!canvas.width || !canvas.height) return;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      if (state.page === 0 && state.jumpKind === "none") return;

      const scene = computeSceneParts(state.animTime);
      if (!scene.shouldDraw) return;

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      const aspect = canvas.width / canvas.height;
      const proj = mat4Perspective((CAM_FOV_DEG * Math.PI) / 180, aspect, 1.0, 220.0);
      const view = mat4LookAt([0, 0, CAM_DIST], [0, 0, 0], [0, 1, 0]);

      gl.useProgram(prog);
      gl.uniformMatrix4fv(loc.uProjection, false, proj);
      gl.uniformMatrix4fv(loc.uView, false, view);
      gl.uniform4f(loc.uCardRect, scene.cardRect[0], scene.cardRect[1], scene.cardRect[2], scene.cardRect[3]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, skinTex);
      gl.uniform1i(loc.uSkin, 0);

      // Pass 1: Solid inner meshes (backface culled)
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      for (const { part, mat, clipMode } of scene.parts) {
        drawMesh(part.inner, mat, false, clipMode);
      }

      // Pass 2: 2nd-layer overlays (double-sided for floating hood/hair/sleeves/socks!)
      gl.disable(gl.CULL_FACE);
      for (const { part, mat, clipMode } of scene.parts) {
        drawMesh(part.outer, mat, true, clipMode);
      }
    }

    function triggerJumpOut(fromVirtualBox = false) {
      if (reducedMotion) {
        state.jumpKind = "none";
        state.cardRevealed = true;
        onRevealCard?.();
        renderOnce();
        return;
      }

      if (fromVirtualBox) {
        // When clicking "再跳一次" while already on Page 3, launch cleanly from lower-center like leaping out of the box!
        const w = screenToWorld(state.vw * 0.48, state.vh * 0.56);
        const desiredAbovePx = clamp(state.vh * 0.31, 200, 315);
        const sc = (desiredAbovePx / 12.2) * w.pxToWorld;
        state.jumpStart = { x: w.x, y: w.y - 1.65 * sc, scale: sc };
      } else {
        const peek = getPeekAnchor();
        state.jumpStart = { x: peek.x, y: peek.y, scale: peek.scale };
      }

      state.jumpFromRealBox = !fromVirtualBox;
      state.jumpKind = "jump-out";
      state.jumpElapsed = 0;
      state.cardRevealed = false;
      state.waveElapsed = -1;
      state.cheerElapsed = -1;
      state.targetOrbitYaw = 0;
      state.targetOrbitPitch = 0;
    }

    function triggerJumpBack(fromSource = "p3") {
      if (reducedMotion) {
        state.jumpKind = "none";
        renderOnce();
        return;
      }
      if (fromSource === "p5") {
        const flt = getFloatAnchor();
        state.jumpStart = { x: flt.x, y: flt.y, scale: flt.scale, yaw: 0.14, pitch: -0.62, roll: -0.52, presentW: 0, floatW: 1 };
      } else if (fromSource === "p4") {
        const p4 = getP4PeekAnchor();
        state.jumpStart = { x: p4.x, y: p4.y, scale: p4.scale, yaw: 0, pitch: 0.11, roll: 0, presentW: 0, floatW: 0 };
      } else {
        const pres = getPresentAnchor();
        state.jumpStart = { x: pres.x, y: pres.y, scale: pres.scale, yaw: -0.34, pitch: 0.06, roll: 0, presentW: 1, floatW: 0 };
      }
      state.jumpKind = "jump-back";
      state.jumpElapsed = 0;
      state.cheerElapsed = -1;
      state.waveElapsed = -1;
      state.spinElapsed = -1;
      state.targetOrbitYaw = 0;
      state.targetOrbitPitch = 0;
    }

    function triggerJumpToP4(fromSource = "p3") {
      if (reducedMotion) {
        state.jumpKind = "none";
        state.p4Landed = true;
        onLandP4?.();
        renderOnce();
        return;
      }

      if (fromSource === "p5") {
        // Capture the EXACT live zero-G floating pose (including sin/cos drift & user orbit) for 0px snap!
        const flt = getFloatAnchor();
        const p4 = getP4PeekAnchor();
        const live = getP5PoseAt(state.animTime, flt);
        state.jumpStart = { x: live.x, y: live.y, scale: flt.scale, yaw: live.yaw, pitch: live.pitch, roll: live.roll, presentW: 0, floatW: 1, fromP5: true };
        state.riseStartY = Math.min(live.y - 3.5 * flt.scale, p4.y - 12.5 * p4.scale);
      } else if (fromSource === "p3") {
        const pres = getPresentAnchor();
        state.jumpStart = { x: pres.x, y: pres.y, scale: pres.scale, yaw: -0.34, pitch: 0.06, roll: 0, presentW: 1, floatW: 0, fromP5: false };
      } else if (fromSource === "p2") {
        const peek = getPeekAnchor();
        state.jumpStart = { x: peek.x, y: peek.y, scale: peek.scale, yaw: 0, pitch: 0.11, roll: 0, presentW: 0, floatW: 0, fromP5: false };
      } else {
        const p4 = getP4PeekAnchor();
        state.jumpStart = { x: p4.x, y: WORLD_H * 0.14, scale: p4.scale * 0.94, yaw: 0, pitch: 0.11, roll: 0, presentW: 0, floatW: 0, fromP5: false };
      }

      state.jumpKind = "jump-to-p4";
      state.jumpElapsed = 0;
      state.p4Landed = false;
      state.waveElapsed = -1;
      state.cheerElapsed = -1;
      state.spinElapsed = -1;
      state.targetOrbitYaw = 0;
      state.targetOrbitPitch = 0;
    }

    function triggerJumpFromP4(fromSource = "p4") {
      if (reducedMotion) {
        state.jumpKind = "none";
        renderOnce();
        return;
      }
      if (fromSource === "p5") {
        const flt = getFloatAnchor();
        const live = getP5PoseAt(state.animTime, flt);
        state.jumpStart = { x: live.x, y: live.y, scale: flt.scale, yaw: live.yaw, pitch: live.pitch, roll: live.roll, presentW: 0, floatW: 1, fromP4: false };
      } else {
        const p4 = getP4PeekAnchor();
        state.jumpStart = { x: p4.liveX, y: p4.liveY, scale: p4.scale, yaw: 0, pitch: 0.11, roll: 0, presentW: 0, floatW: 0, fromP4: true };
      }
      state.jumpKind = "jump-from-p4";
      state.jumpElapsed = 0;
      state.waveElapsed = -1;
      state.cheerElapsed = -1;
      state.spinElapsed = -1;
      state.targetOrbitYaw = 0;
      state.targetOrbitPitch = 0;
    }

    function triggerJumpToP5(fromSource = "p4") {
      if (reducedMotion) {
        state.jumpKind = "none";
        renderOnce();
        return;
      }
      if (fromSource === "p4") {
        const p4 = getP4PeekAnchor();
        state.jumpStart = { x: p4.liveX, y: p4.liveY, scale: p4.scale, yaw: 0, pitch: 0.11, roll: 0, presentW: 0, floatW: 0, fromP4: true };
        state.dropStartY = p4.liveY + 1.6 * p4.scale;
      } else if (fromSource === "p3") {
        const pres = getPresentAnchor();
        state.jumpStart = { x: pres.x, y: pres.y, scale: pres.scale, yaw: -0.34, pitch: 0.06, roll: 0, presentW: 1, floatW: 0, fromP4: false };
      } else if (fromSource === "p2") {
        const peek = getPeekAnchor();
        state.jumpStart = { x: peek.x, y: peek.y, scale: peek.scale, yaw: 0, pitch: 0.11, roll: 0, presentW: 0, floatW: 0, fromP4: false };
      } else {
        const flt = getFloatAnchor();
        state.jumpStart = { x: flt.x, y: flt.y + WORLD_H * 0.16, scale: flt.scale * 0.92, yaw: 0, pitch: 0.0, roll: 0, presentW: 0, floatW: 0.4, fromP4: false };
      }
      state.jumpKind = "jump-to-p5";
      state.jumpElapsed = 0;
      state.waveElapsed = -1;
      state.cheerElapsed = -1;
      state.spinElapsed = -1;
      state.targetOrbitYaw = 0;
      state.targetOrbitPitch = 0;
    }

    function loop(ts) {
      const dt = state.lastTs ? Math.min(0.05, (ts - state.lastTs) / 1000) : 0.016;
      state.lastTs = ts;

      const isVisible = state.page > 0 || state.jumpKind !== "none";
      if (isVisible) {
        const smooth = 1 - Math.exp(-9 * dt);
        state.orbitYaw += (state.targetOrbitYaw - state.orbitYaw) * smooth;
        state.orbitPitch += (state.targetOrbitPitch - state.orbitPitch) * smooth;
        state.curLookX += (state.lookX - state.curLookX) * smooth;
        state.curLookY += (state.lookY - state.curLookY) * smooth;

        if (state.waveElapsed >= 0) {
          state.waveElapsed += dt;
          if (state.waveElapsed >= state.waveDuration) state.waveElapsed = -1;
        }
        if (state.cheerElapsed >= 0) {
          state.cheerElapsed += dt;
          if (state.cheerElapsed >= state.cheerDuration) state.cheerElapsed = -1;
        }
        if (state.spinElapsed >= 0) {
          state.spinElapsed += dt;
          if (state.spinElapsed >= state.spinDuration) state.spinElapsed = -1;
        }
        if (state.jumpKind === "jump-out") {
          state.jumpElapsed += dt;
          if (state.jumpElapsed >= state.jumpDuration) {
            state.jumpKind = "none";
            if (!state.cardRevealed) {
              state.cardRevealed = true;
              onRevealCard?.();
            }
          }
        } else if (state.jumpKind === "jump-back") {
          state.jumpElapsed += dt;
          if (state.jumpElapsed >= 0.82) {
            state.jumpKind = "none";
          }
        } else if (state.jumpKind === "jump-to-p4") {
          state.jumpElapsed += dt;
          const dur = state.jumpStart.fromP5 ? 1.12 : 1.05;
          if (state.jumpElapsed >= dur) {
            state.jumpKind = "none";
            if (!state.p4Landed) {
              state.p4Landed = true;
              onLandP4?.();
            }
          }
        } else if (state.jumpKind === "jump-from-p4") {
          state.jumpElapsed += dt;
          if (state.jumpElapsed >= 0.92) {
            state.jumpKind = "none";
          }
        } else if (state.jumpKind === "jump-to-p5") {
          state.jumpElapsed += dt;
          const dur = state.jumpStart.fromP4 ? 1.15 : 1.05;
          if (state.jumpElapsed >= dur) {
            state.jumpKind = "none";
          }
        }

        if (state.playing) {
          state.animTime += dt;
        }
        renderOnce();
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    return {
      setPage(nextPage, prevPage) {
        state.page = nextPage;
        canvas.classList.toggle("is-visible", nextPage > 0);
        if (nextPage === 4) {
          // Drift weightlessly into zero-G supine floating on Page 5!
          const src = prevPage === 3 ? "p4" : prevPage === 2 ? "p3" : prevPage === 1 ? "p2" : "drop";
          triggerJumpToP5(src);
        } else if (nextPage === 3) {
          // Jump down behind the 3 Pixel Cards on Page 4 and land resting on top!
          const src = prevPage === 4 ? "p5" : prevPage === 2 ? "p3" : prevPage === 1 ? "p2" : "drop";
          triggerJumpToP4(src);
        } else if (nextPage === 2 && (prevPage === 3 || prevPage === 4)) {
          // Spring back up onto Page 3!
          triggerJumpFromP4(prevPage === 4 ? "p5" : "p4");
        } else if (nextPage === 2) {
          // Vault out from behind Page 2's white card box (or energetic entrance if jumped from Page 1)!
          triggerJumpOut(prevPage !== 1);
        } else if (nextPage === 1 && prevPage >= 2) {
          triggerJumpBack(prevPage === 4 ? "p5" : prevPage === 3 ? "p4" : "p3");
        } else {
          state.jumpKind = "none";
          state.targetOrbitYaw = 0;
          state.targetOrbitPitch = 0;
          if (nextPage === 0) {
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          } else {
            renderOnce();
          }
        }
      },
      wave() {
        if (state.page === 1 || state.page === 3) state.waveElapsed = 0;
        else if (state.page === 2) state.cheerElapsed = 0;
        else if (state.page === 4) state.spinElapsed = 0;
      },
      replayJump() {
        if (state.page === 2) triggerJumpOut(true);
      },
      resetView() {
        state.targetOrbitYaw = 0;
        state.targetOrbitPitch = 0;
      },
      togglePlay() {
        state.playing = !state.playing;
        return state.playing;
      },
      isPlaying() {
        return state.playing;
      },
      setPointerNormalized(nx, ny) {
        state.lookX = clamp(nx, -1, 1);
        state.lookY = clamp(ny, -1, 1);
      },
    };
  }

  window.createMinecraftStage = createMinecraftStage;
})();
