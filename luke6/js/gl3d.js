'use strict';
/* GL3D — a small WebGL 1 engine: context (with fallbacks), programs (uniforms collected automatically), static meshes
   (uploaded once; split in chunks of < 65536 vertices so 16-bit indices always work), dynamic meshes, textures from
   canvases, one small render target (the shadow mask), blend/depth state and per-frame statistics
   (draw calls, triangles). Vertex layouts are declared once (G.LAYOUT). */
(function () {
  const G = window.G;

  // attribute layouts: [name, size, type, normalized]
  const F = 0x1406, UB = 0x1401, B = 0x1400;   // FLOAT, UNSIGNED_BYTE, BYTE
  G.LAYOUT = {
    // static world: position, normal (bytes), albedo + emissive (bytes), baked light rgb + sky visibility (bytes)
    world: [['a_pos', 3, F, false], ['a_nrm', 4, B, true], ['a_col', 4, UB, true], ['a_lig', 4, UB, true]],
    // the hill snow: as world + (arc length d, lateral z, groomed flag, -)
    snow: [['a_pos', 3, F, false], ['a_nrm', 4, B, true], ['a_col', 4, UB, true], ['a_lig', 4, UB, true], ['a_aux', 4, F, false]],
    // additive effects: position, uv, colour, (intensity, kind, phase, size)
    fx: [['a_pos', 3, F, false], ['a_uv', 2, F, false], ['a_col', 4, UB, true], ['a_aux', 4, F, false]],
    // crowd billboards: foot point, corner (x, y in metres), atlas uv, (phase, cheer bias, yaw, kind), baked light
    crowd: [['a_pos', 3, F, false], ['a_off', 2, F, false], ['a_uv', 2, F, false], ['a_aux', 4, UB, true], ['a_lig', 4, UB, true]],
    // points (snowfall, stars): position, (seed, size, brightness, kind)
    pts: [['a_pos', 3, F, false], ['a_aux', 4, UB, true]],
  };
  const SIZE = { [F]: 4, [UB]: 1, [B]: 1 };
  for (const k in G.LAYOUT) {
    let off = 0;
    const L = G.LAYOUT[k];
    for (const a of L) { a.push(off); off += a[1] * SIZE[a[2]]; off = (off + 3) & ~3; }
    L.stride = off;
  }

  const E = (G.gl3d = {
    gl: null, ok: false, stats: { draws: 0, tris: 0 }, progs: {}, meshes: [], ext: {},
    init(canvas, o) {
      o = o || {};
      const opts = { alpha: false, antialias: !!o.antialias, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
      let gl = null;
      try { gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts); } catch (e) { gl = null; }
      if (!gl) return false;
      this.gl = gl; this.canvas = canvas;
      this.ext.uint = gl.getExtension('OES_element_index_uint');
      this.ext.deriv = gl.getExtension('OES_standard_derivatives');
      this.hp = (() => { try { const f = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); return f && f.precision > 0; } catch (e) { return true; } })();
      this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      this.depthBits = gl.getParameter(gl.DEPTH_BITS);
      this.aa = gl.getContextAttributes ? !!gl.getContextAttributes().antialias : false;
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; G.log('webgl context lost'); }, false);
      canvas.addEventListener('webglcontextrestored', () => { G.log('webgl context restored'); location.reload(); }, false);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      this.ok = true;
      return true;
    },
    // ---------- programs ----------
    program(name, vs, fs, layout) {
      const gl = this.gl;
      const head = (this.ext.deriv ? '#extension GL_OES_standard_derivatives : enable\n#define DERIV 1\n' : '') + 'precision ' + (this.hp ? 'highp' : 'mediump') + ' float;\n';
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const msg = name + ': ' + gl.getShaderInfoLog(s); G.log('shader ' + msg); throw new Error(msg); }
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, 'precision highp float;\n' + vs));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, head + fs));
      const L = G.LAYOUT[layout];
      L.forEach((a, i) => gl.bindAttribLocation(p, i, a[0]));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link ' + name + ': ' + gl.getProgramInfoLog(p));
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); const nm = info.name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, info.name); }
      const P = { name, p, u, layout: L, tex: 0 };
      this.progs[name] = P;
      return P;
    },
    use(P) {
      const gl = this.gl;
      if (this.cur !== P) { gl.useProgram(P.p); this.cur = P; }
      return P;
    },
    // uniform helpers (skip unknown names)
    u1f(P, n, v) { const l = P.u[n]; if (l) this.gl.uniform1f(l, v); },
    u2f(P, n, a, b) { const l = P.u[n]; if (l) this.gl.uniform2f(l, a, b); },
    u3f(P, n, a, b, c) { const l = P.u[n]; if (l) this.gl.uniform3f(l, a, b, c); },
    u3v(P, n, v) { const l = P.u[n]; if (l) this.gl.uniform3fv(l, v); },
    u4f(P, n, a, b, c, d) { const l = P.u[n]; if (l) this.gl.uniform4f(l, a, b, c, d); },
    u4v(P, n, v) { const l = P.u[n]; if (l) this.gl.uniform4fv(l, v); },
    u1i(P, n, v) { const l = P.u[n]; if (l) this.gl.uniform1i(l, v); },
    m4(P, n, m) { const l = P.u[n]; if (l) this.gl.uniformMatrix4fv(l, false, m); },
    // ---------- meshes ----------
    // data: { layout, chunks: [{ buf: ArrayBuffer (vertices), idx: Uint16Array }] } from G.MeshBuilder
    mesh(data, dynamic) {
      const gl = this.gl;
      const M = { layout: G.LAYOUT[data.layout], chunks: [], tris: 0, dynamic: !!dynamic };
      for (const c of data.chunks) {
        const vb = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vb);
        gl.bufferData(gl.ARRAY_BUFFER, c.buf, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        const ib = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, c.idx, gl.STATIC_DRAW);
        M.chunks.push({ vb, ib, n: c.idx.length, cap: c.buf.byteLength });
        M.tris += c.idx.length / 3;
      }
      this.meshes.push(M);
      return M;
    },
    // replace a dynamic mesh's vertices (same index buffer)
    updateMesh(M, buf, chunk) {
      const gl = this.gl, c = M.chunks[chunk || 0];
      gl.bindBuffer(gl.ARRAY_BUFFER, c.vb);
      if (buf.byteLength > c.cap) { gl.bufferData(gl.ARRAY_BUFFER, buf, gl.DYNAMIC_DRAW); c.cap = buf.byteLength; }
      else gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf);
    },
    bindLayout(L) {
      const gl = this.gl, S = L.stride;
      for (let i = 0; i < L.length; i++) { const a = L[i]; gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[1], a[2], a[3], S, a[4]); }
      for (let i = L.length; i < (this.maxAttr || 0); i++) gl.disableVertexAttribArray(i);
      this.maxAttr = Math.max(this.maxAttr || 0, L.length);
    },
    draw(M, mode, count) {
      if (!M) return;
      const gl = this.gl;
      for (const c of M.chunks) {
        const n = count == null ? c.n : Math.min(count, c.n);
        if (!n) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, c.vb);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, c.ib);
        this.bindLayout(M.layout);
        gl.drawElements(mode == null ? gl.TRIANGLES : mode, n, gl.UNSIGNED_SHORT, 0);
        this.stats.draws++;
        this.stats.tris += (mode == null || mode === gl.TRIANGLES) ? n / 3 : 0;
        if (mode === gl.POINTS) this.stats.pts = (this.stats.pts || 0) + n;
      }
    },
    // ---------- textures ----------
    texture(src, o) {
      const gl = this.gl;
      o = o || {};
      if (src.width > this.maxTex || src.height > this.maxTex) {
        const k = this.maxTex / Math.max(src.width, src.height);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.floor(src.width * k)); c.height = Math.max(1, Math.floor(src.height * k));
        c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
        src = c;
      }
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.premul);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      const pot = (v) => (v & (v - 1)) === 0;
      const mips = o.mips !== false && pot(src.width) && pot(src.height);
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.nearest ? gl.NEAREST : gl.LINEAR);
      const rep = o.repeat && pot(src.width) && pot(src.height) ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, rep);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, rep);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      return { t, w: src.width, h: src.height, mips };
    },
    updateTexture(T, src) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, T.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      if (T.mips) gl.generateMipmap(gl.TEXTURE_2D);
    },
    bindTex(unit, T) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, T ? T.t : null); },
    // a colour render target (no depth)
    target(w, h) {
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return ok ? { t, fb, w, h } : null;
    },
    // ---------- state ----------
    blend(mode) {
      const gl = this.gl;
      if (this.blendMode === mode) return;
      this.blendMode = mode;
      if (!mode) { gl.disable(gl.BLEND); return; }
      gl.enable(gl.BLEND);
      if (mode === 'add') gl.blendFunc(gl.ONE, gl.ONE);
      else if (mode === 'premul') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else if (mode === 'alpha') gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      else if (mode === 'mul') gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    },
    depth(test, write) {
      const gl = this.gl;
      if (test) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
      gl.depthMask(!!write);
    },
    begin(w, h, clear) {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.colorMask(true, true, true, true);
      gl.depthMask(true);
      gl.clearColor(clear[0], clear[1], clear[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.stats.draws = 0; this.stats.tris = 0; this.stats.pts = 0;
      this.blendMode = -1; this.blend(null);
      this.cur = null;
    },
  });
})();
