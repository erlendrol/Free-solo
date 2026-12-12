'use strict';
/* WebGL 1 batch renderer for the world. Everything is a quad in screen space (canvas pixels) with
   perspective-correct texture coordinates (u*q, v*q, q with q = 1/depth), so road strips, walls and sprites share
   one shader and one buffer. Premultiplied alpha: a colour with alpha 0 adds light (glows) in the same batch.
   Modes (per vertex): 0 sprite (lighting baked into the colour, fogged), 1 lit surface (headlights, lamp pools,
   wet reflections, snow glitter, fog: per pixel), 2 flat (no fog), 3 emissive (fogged lightly). */
(function () {
  const G = window.G;
  const STRIDE = 9;                 // floats per vertex: x y uq vq q xq Lq mode col
  const MAXQ = 16000;

  const VS = `
attribute vec2 a_pos; attribute vec3 a_uvq; attribute vec3 a_w; attribute vec4 a_col;
uniform vec2 u_res;
varying vec3 v_uvq; varying vec3 v_w; varying vec4 v_col;
void main() {
  gl_Position = vec4(a_pos.x / u_res.x * 2.0 - 1.0, 1.0 - a_pos.y / u_res.y * 2.0, 0.0, 1.0);
  v_uvq = a_uvq; v_w = a_w; v_col = a_col;
}`;
  const FS = (hp) => `
precision ${hp ? 'highp' : 'mediump'} float;
uniform sampler2D u_tex;
uniform vec3 u_fog; uniform float u_fogD;
uniform vec3 u_amb;
uniform vec4 u_head;      // car x (camera space), car z, beam slope, intensity
uniform vec4 u_lz0; uniform vec4 u_lp0; uniform vec3 u_lc0;   // lamp zone: z0 z1 spacing phase | x1 x2 radius intensity | colour
uniform vec4 u_lz1; uniform vec4 u_lp1; uniform vec3 u_lc1;
uniform vec4 u_cam;       // camZ (world), camL (road-relative x of the camera), time, wet
uniform vec2 u_hgt;       // camera height, lamp height
varying vec3 v_uvq; varying vec3 v_w; varying vec4 v_col;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

float lamps(vec4 zone, vec4 pos, float z, float L) {
  if (pos.w <= 0.0 || z < zone.x - 32.0 || z > zone.y + 32.0) return 0.0;
  float zz = z + u_cam.x - zone.w;
  float dz = (fract(zz / zone.z) - 0.5) * zone.z;
  float r2 = pos.z * pos.z;
  float d1 = L - pos.x, d2 = L - pos.y;
  float e = exp(-(dz * dz + d1 * d1) / r2) + exp(-(dz * dz + d2 * d2) / r2);
  float mg = min(30.0, zone.z * 0.6);
  float m = smoothstep(zone.x - mg, zone.x, z) * (1.0 - smoothstep(zone.y, zone.y + mg, z));
  return e * m * pos.w;
}
// the image of a row of lamps in a wet road: between us and each lamp, stretched towards the camera
float wetRefl(vec4 zone, vec4 pos, float z, float L) {
  if (pos.w <= 0.0) return 0.0;
  float k = u_hgt.x / (u_hgt.x + u_hgt.y);
  float Z = z / k;
  if (Z < zone.x - 20.0 || Z > zone.y + 20.0) return 0.0;
  float zz = Z + u_cam.x - zone.w;
  float dz = (fract(zz / zone.z) - 0.5) * zone.z * k;
  float d1 = L - mix(u_cam.y, pos.x, k), d2 = L - mix(u_cam.y, pos.y, k);
  float len = 0.5 + z * 0.06;
  float wx = 0.22 + z * 0.004;
  return (exp(-d1 * d1 / wx) + exp(-d2 * d2 / wx)) * exp(-dz * dz / (len * len)) * pos.w;
}
float headlight(float x, float z) {
  float d = z - u_head.y;
  if (d < -1.0) return 0.0;
  float dd = max(d, 0.0);
  float bx = x - (u_head.x + u_head.z * dd);
  float w = 1.15 + dd * 0.17;
  float cone = exp(-bx * bx / (w * w * 1.3));
  float range = 1.0 / (1.0 + dd * dd * 0.0003);
  return cone * range * smoothstep(-1.0, 3.5, d) * u_head.w;
}

void main() {
  float q = v_uvq.z;
  float z = 1.0 / q;
  vec4 t = texture2D(u_tex, v_uvq.xy * z);
  float mode = v_w.z;
  float fog = 1.0 - exp(-z * u_fogD);
  if (mode > 0.5 && mode < 1.5) {
    float x = v_w.x * z, L = v_w.y * z;
    vec3 base = t.rgb * v_col.rgb;
    float hl = headlight(x, z);
    float l0 = lamps(u_lz0, u_lp0, z, L), l1 = lamps(u_lz1, u_lp1, z, L);
    vec3 light = u_amb + vec3(1.0, 0.95, 0.86) * hl + u_lc0 * l0 + u_lc1 * l1;
    vec3 col = base * light;
    // snow glitter: tiny facets that catch the headlights
    float g = t.a * v_col.a;
    if (g > 0.01 && z < 46.0) {
      vec2 cell = floor(vec2(x * 26.0, (z + u_cam.x) * 22.0));
      float h = hash(cell);
      float sp = smoothstep(0.994, 1.0, h) * (hl * 1.6 + (l0 + l1) * 0.7) * g * (1.0 - z / 46.0);
      col += vec3(sp * 1.5, sp * 1.6, sp * 1.8);
    }
    // gentle undulation in the snow so wide white areas are not flat
    col *= 1.0 + 0.06 * sin(x * 0.7 + (z + u_cam.x) * 0.23) * sin((z + u_cam.x) * 0.11 - x * 0.31) * t.a;
    // wet asphalt: lamp reflections and a sheen in the headlights
    float wet = u_cam.w * (1.0 - t.a) * v_col.a;
    if (wet > 0.01) {
      col += (u_lc0 * wetRefl(u_lz0, u_lp0, z, L) + u_lc1 * wetRefl(u_lz1, u_lp1, z, L)) * wet * 0.9;
      col += vec3(1.0, 0.95, 0.86) * hl * hl * wet * 0.25;
    }
    col = vec3(1.0) - exp(-col * 1.15);          // soft shoulder instead of clipping in the headlights
    gl_FragColor = vec4(mix(col, u_fog, fog), 1.0);
    return;
  }
  vec4 s = t * v_col;
  if (mode > 2.5) fog *= 0.45;
  else if (mode > 1.5) fog = 0.0;
  gl_FragColor = vec4(mix(s.rgb, u_fog * s.a, fog), s.a);
}`;

  const GL = (G.gl = {
    ok: false, gl: null, prog: null, buf: null, ibuf: null, f32: null, u32: null, n: 0, tex: null, frameQuads: 0, draws: 0,
    uniforms: {},
    init(canvas) {
      const opts = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
      let gl = null;
      try { gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts); } catch (e) { gl = null; }
      if (!gl) return false;
      this.gl = gl;
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; G.log('webgl context lost'); }, false);
      canvas.addEventListener('webglcontextrestored', () => { G.log('webgl context restored'); this.setup(); if (this.onRestore) this.onRestore(); }, false);
      return this.setup();
    },
    setup() {
      const gl = this.gl;
      const hp = (() => { try { const f = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); return f && f.precision > 0; } catch (e) { return true; } })();
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { G.log('shader: ' + gl.getShaderInfoLog(s)); throw new Error('shader: ' + gl.getShaderInfoLog(s)); }
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS(hp)));
      gl.bindAttribLocation(p, 0, 'a_pos'); gl.bindAttribLocation(p, 1, 'a_uvq'); gl.bindAttribLocation(p, 2, 'a_w'); gl.bindAttribLocation(p, 3, 'a_col');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
      this.prog = p;
      gl.useProgram(p);
      for (const n of ['u_res', 'u_tex', 'u_fog', 'u_fogD', 'u_amb', 'u_head', 'u_lz0', 'u_lp0', 'u_lc0', 'u_lz1', 'u_lp1', 'u_lc1', 'u_cam', 'u_hgt']) this.uniforms[n] = gl.getUniformLocation(p, n);
      gl.uniform1i(this.uniforms.u_tex, 0);
      const ab = new ArrayBuffer(MAXQ * 4 * STRIDE * 4);
      this.f32 = new Float32Array(ab); this.u32 = new Uint32Array(ab);
      this.buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, ab.byteLength, gl.DYNAMIC_DRAW);
      const idx = new Uint16Array(MAXQ * 6);
      for (let i = 0, v = 0; i < MAXQ * 6; i += 6, v += 4) { idx[i] = v; idx[i + 1] = v + 1; idx[i + 2] = v + 2; idx[i + 3] = v; idx[i + 4] = v + 2; idx[i + 5] = v + 3; }
      this.ibuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      const B = STRIDE * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, B, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, B, 8);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, B, 20);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, B, 32);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      this.n = 0; this.tex = null; this.maxTex = 0;
      this.textures = new Set();
      this.ok = true;
      return true;
    },
    // ---------- textures ----------
    texture(src, o) {
      const gl = this.gl;
      o = o || {};
      // a GPU with a smaller texture limit gets a scaled copy (frames use normalised coordinates)
      const max = this.maxTex || (this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
      if (src.width > max || src.height > max) {
        const k = max / Math.max(src.width, src.height);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.floor(src.width * k)); c.height = Math.max(1, Math.floor(src.height * k));
        c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
        G.log('texture scaled to ' + c.width + 'x' + c.height + ' (max ' + max + ')');
        src = c;
      }
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      const pot = (v) => (v & (v - 1)) === 0;
      const mips = o.mips !== false && pot(src.width) && pot(src.height);
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const wrapS = o.repeat && pot(src.width) ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const tex = { t, w: src.width, h: src.height, mips };
      this.textures.add(tex);
      this.tex = null;
      return tex;
    },
    update(tex, src, x, y) {
      const gl = this.gl;
      this.flush();
      gl.bindTexture(gl.TEXTURE_2D, tex.t);
      if (x == null) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, src);
      if (tex.mips) gl.generateMipmap(gl.TEXTURE_2D);
      this.tex = null;
    },
    updatePixels(tex, w, h, data) {
      const gl = this.gl;
      this.flush();
      gl.bindTexture(gl.TEXTURE_2D, tex.t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      this.tex = null;
    },
    free(tex) { if (tex && this.gl) { this.gl.deleteTexture(tex.t); this.textures.delete(tex); } },
    use(tex) {
      if (this.tex === tex) return;
      this.flush();
      this.tex = tex;
      this.gl.bindTexture(this.gl.TEXTURE_2D, tex.t);
    },
    // ---------- frame ----------
    begin(W, H, U) {
      const gl = this.gl;
      gl.viewport(0, 0, W, H);
      const u = this.uniforms;
      gl.uniform2f(u.u_res, W, H);
      gl.uniform3fv(u.u_fog, U.fog); gl.uniform1f(u.u_fogD, U.fogD);
      gl.uniform3fv(u.u_amb, U.amb);
      gl.uniform4fv(u.u_head, U.head);
      gl.uniform4fv(u.u_lz0, U.lz0); gl.uniform4fv(u.u_lp0, U.lp0); gl.uniform3fv(u.u_lc0, U.lc0);
      gl.uniform4fv(u.u_lz1, U.lz1); gl.uniform4fv(u.u_lp1, U.lp1); gl.uniform3fv(u.u_lc1, U.lc1);
      gl.uniform4fv(u.u_cam, U.cam); gl.uniform2fv(u.u_hgt, U.hgt);
      gl.clearColor(U.clear[0], U.clear[1], U.clear[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.frameQuads = 0; this.draws = 0;
    },
    flush() {
      if (!this.n) return;
      const gl = this.gl;
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.f32.subarray(0, this.n * 4 * STRIDE));
      gl.drawElements(gl.TRIANGLES, this.n * 6, gl.UNSIGNED_SHORT, 0);
      this.frameQuads += this.n; this.draws++;
      this.n = 0;
    },
    room() { if (this.n >= MAXQ) this.flush(); },
    // one vertex
    v(o, x, y, uq, vq, q, xq, lq, mode, col) {
      const f = this.f32;
      f[o] = x; f[o + 1] = y; f[o + 2] = uq; f[o + 3] = vq; f[o + 4] = q; f[o + 5] = xq; f[o + 6] = lq; f[o + 7] = mode;
      this.u32[o + 8] = col;
    },
    // an axis-aligned sprite: frame {u0,v0,u1,v1}, depth z (for fog), colour packed ABGR, mode
    sprite(x, y, w, h, fr, z, col, mode) {
      if (this.n >= MAXQ) this.flush();
      const q = 1 / Math.max(0.05, z), o = this.n * 4 * STRIDE, S = STRIDE;
      this.v(o, x, y, fr.u0 * q, fr.v0 * q, q, 0, 0, mode, col);
      this.v(o + S, x + w, y, fr.u1 * q, fr.v0 * q, q, 0, 0, mode, col);
      this.v(o + 2 * S, x + w, y + h, fr.u1 * q, fr.v1 * q, q, 0, 0, mode, col);
      this.v(o + 3 * S, x, y + h, fr.u0 * q, fr.v1 * q, q, 0, 0, mode, col);
      this.n++;
    },
    // a sprite clipped at a screen row (the part below clipY is hidden by a hill in front)
    spriteClip(x, y, w, h, fr, z, col, mode, clipY) {
      if (clipY <= y) return;
      if (clipY >= y + h) { this.sprite(x, y, w, h, fr, z, col, mode); return; }
      const t = (clipY - y) / h;
      this.sprite(x, y, w, clipY - y, { u0: fr.u0, v0: fr.v0, u1: fr.u1, v1: fr.v0 + (fr.v1 - fr.v0) * t }, z, col, mode);
    },
    // a free quad (4 corners, clockwise from top-left) with one depth
    quad(x0, y0, x1, y1, x2, y2, x3, y3, fr, z, col, mode) {
      if (this.n >= MAXQ) this.flush();
      const q = 1 / Math.max(0.05, z), o = this.n * 4 * STRIDE, S = STRIDE;
      this.v(o, x0, y0, fr.u0 * q, fr.v0 * q, q, 0, 0, mode, col);
      this.v(o + S, x1, y1, fr.u1 * q, fr.v0 * q, q, 0, 0, mode, col);
      this.v(o + 2 * S, x2, y2, fr.u1 * q, fr.v1 * q, q, 0, 0, mode, col);
      this.v(o + 3 * S, x3, y3, fr.u0 * q, fr.v1 * q, q, 0, 0, mode, col);
      this.n++;
    },
    // a lit surface between two depths: near edge (xa0..xa1 at row ya, depth za), far edge (xb0..xb1 at yb, zb).
    // u runs left to right across the frame, v from far (v0) to near (v1). wx*/wl*: camera-space x and
    // road-relative x at the four corners (for the lighting).
    surf(xa0, xa1, ya, za, xb0, xb1, yb, zb, fr, col, wxa0, wxa1, wxb0, wxb1, la0, la1, lb0, lb1, mode) {
      if (this.n >= MAXQ) this.flush();
      const qa = 1 / Math.max(0.05, za), qb = 1 / Math.max(0.05, zb), o = this.n * 4 * STRIDE, S = STRIDE, m = mode == null ? 1 : mode;
      this.v(o, xb0, yb, fr.u0 * qb, fr.v0 * qb, qb, wxb0 * qb, lb0 * qb, m, col);
      this.v(o + S, xb1, yb, fr.u1 * qb, fr.v0 * qb, qb, wxb1 * qb, lb1 * qb, m, col);
      this.v(o + 2 * S, xa1, ya, fr.u1 * qa, fr.v1 * qa, qa, wxa1 * qa, la1 * qa, m, col);
      this.v(o + 3 * S, xa0, ya, fr.u0 * qa, fr.v1 * qa, qa, wxa0 * qa, la0 * qa, m, col);
      this.n++;
    },
    // a vertical lit wall between two depths: bottom/top rows at each end
    wall(xa, yaB, yaT, za, xb, ybB, ybT, zb, fr, col, wxa, wxb, la, lb) {
      if (this.n >= MAXQ) this.flush();
      const qa = 1 / Math.max(0.05, za), qb = 1 / Math.max(0.05, zb), o = this.n * 4 * STRIDE, S = STRIDE;
      this.v(o, xb, ybT, fr.u0 * qb, fr.v0 * qb, qb, wxb * qb, lb * qb, 1, col);
      this.v(o + S, xa, yaT, fr.u1 * qa, fr.v0 * qa, qa, wxa * qa, la * qa, 1, col);
      this.v(o + 2 * S, xa, yaB, fr.u1 * qa, fr.v1 * qa, qa, wxa * qa, la * qa, 1, col);
      this.v(o + 3 * S, xb, ybB, fr.u0 * qb, fr.v1 * qb, qb, wxb * qb, lb * qb, 1, col);
      this.n++;
    },
  });

  // colour helpers: packed little-endian ABGR as the vertex colour (premultiplied by the caller when needed)
  G.rgba = (r, g, b, a) => ((G.clamp(Math.round(a * 255), 0, 255) << 24) | (G.clamp(Math.round(b * 255), 0, 255) << 16) | (G.clamp(Math.round(g * 255), 0, 255) << 8) | G.clamp(Math.round(r * 255), 0, 255)) >>> 0;
  G.hex = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  G.WHITE = 0xffffffff;
})();
