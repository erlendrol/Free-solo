'use strict';
/* CURLING RENDER — draws a frame of the lake sheet. Order (≈19 draw calls):
   sky, stars, aurora, mountains | reflections: the aurora, the near world (banks, torches, clubhouse), the stones, the
   people and the flames/lanterns drawn mirrored under the ice plane (only where the sheet is) | the ice (painted house
   and lines under clear dark ice, pebble glints from the nearest lights, a sky reflection; blended over the mirror
   pass with a Fresnel-like opacity) | the lake and forest, the near world, spectators, signs + scoreboard | stone
   shadows (multiplied) | stones (one instanced draw: 16 granite stones with handles in team colours) | people |
   the aim path | glows (flames, lanterns, bulbs, windows) | particles.
   Shaders that are only for curling live here; sky, stars, aurora, world, crowd, signs, jumper (people) and
   particles reuse the engine's programs (G.R.P) with this scene's meshes. */
(function () {
  const G = window.G;
  const C = G.CURL;
  const M = G.m4, V3 = G.v3;

  // a layout for the stones: local position, normal (bytes), colour + gloss, (stone index, material, team, -)
  const F = 0x1406, UB = 0x1401, B = 0x1400;
  if (!G.LAYOUT.cstone) {
    const L = [['a_pos', 3, F, false], ['a_nrm', 4, B, true], ['a_col', 4, UB, true], ['a_aux', 4, UB, true]];
    let off = 0; for (const a of L) { a.push(off); off += a[1] * (a[2] === F ? 4 : 1); off = (off + 3) & ~3; }
    L.stride = off; G.LAYOUT.cstone = L;
  }

  const SCENE_VS = `
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_time;
uniform vec3 u_moonDir; uniform vec3 u_moonCol; uniform vec3 u_skyCol; uniform vec3 u_gndCol;
uniform float u_flood; uniform float u_emis; uniform float u_fogD; uniform float u_fogH;
uniform vec4 u_glowC; uniform vec3 u_glowCol; uniform vec3 u_fogCol;
vec4 fogOf(vec3 p) {
  float d = distance(p, u_cam);
  float h = exp(-max(0.0, p.y - u_fogH) * 0.004);
  float f = 1.0 - exp(-d * u_fogD * (0.55 + 0.9 * h));
  float g = exp(-length(p.xz - u_glowC.xz) / u_glowC.w) * u_flood;
  return vec4(u_fogCol + u_glowCol * g, f);
}
vec3 ambient(vec3 n, float sky) {
  return mix(u_gndCol, u_skyCol, 0.5 + 0.5 * n.y) * sky + u_moonCol * max(dot(n, u_moonDir), 0.0) * (0.35 + 0.65 * sky);
}`;
  const TONE = `vec3 tone(vec3 c) { return vec3(1.0) - exp(-c * 1.3); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`;
  const SHEET = `const float HW = ${C.HALF_W.toFixed(3)}; const float Y0 = ${C.START.toFixed(3)}; const float Y1 = ${C.END.toFixed(3)};`;

  const S = (G.CSHADERS = {});
  // ---------- the ice ----------
  S.cice = {
    layout: 'world',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig;
${SCENE_VS}
varying vec3 v_wp; varying vec3 v_amb; varying vec3 v_lig; varying vec4 v_fog;
void main() {
  v_wp = a_pos; v_amb = ambient(vec3(0.0, 1.0, 0.0), 1.0); v_lig = a_lig.rgb * (4.0 * u_flood); v_fog = fogOf(a_pos);
  gl_Position = u_vp * vec4(a_pos, 1.0);
}`,
    fs: `${TONE}
${SHEET}
uniform vec3 u_cam; uniform float u_time; uniform vec4 u_L[8]; uniform vec4 u_Lc[8];
uniform vec3 u_zen; uniform vec3 u_hor; uniform vec3 u_aur; uniform float u_aurI; uniform float u_refl;
uniform vec4 u_wave; uniform vec3 u_waveC; uniform float u_glit; uniform sampler2D u_noise;
varying vec3 v_wp; varying vec3 v_amb; varying vec3 v_lig; varying vec4 v_fog;
float inR(float d, float r, float aa) { return 1.0 - smoothstep(r - aa, r + aa, d); }
float lineM(float d, float w, float aa) { return clamp((w * 0.5 - abs(d)) / aa + 0.5, 0.0, 1.0) * clamp(w / aa, 0.35, 1.0); }
void main() {
  vec2 s = vec2(v_wp.x, -v_wp.z);
#ifdef DERIV
  float aa = max(max(fwidth(s.x), fwidth(s.y)), 0.0015) * 0.8;
#else
  float aa = 0.012;
#endif
  // dark lake ice: faint frozen bubbles and old cracks
  float n1 = texture2D(u_noise, s * 0.07).r, n2 = texture2D(u_noise, s * 0.53 + 0.3).g, n3 = texture2D(u_noise, s * 2.1).b;
  vec3 col = vec3(0.016, 0.026, 0.042) * (0.7 + 0.6 * n1);
  col += vec3(0.05, 0.06, 0.07) * smoothstep(0.62, 0.7, n2) * smoothstep(0.4, 0.8, n3) * 0.5;
  // the houses painted under the ice: blue 12-foot, white 8-foot, red 4-foot, white button
  vec3 WHITE = vec3(0.78, 0.8, 0.82), BLUE = vec3(0.06, 0.2, 0.6), RED = vec3(0.68, 0.06, 0.06);
  for (int k = 0; k < 2; k++) {
    float d = length(s - vec2(0.0, k == 0 ? 0.0 : -34.747));
    if (d < 2.0) {
      vec3 hc = mix(BLUE, WHITE, inR(d, 1.219, aa));
      hc = mix(hc, RED, inR(d, 0.610, aa));
      hc = mix(hc, WHITE, inR(d, 0.152, aa));
      col = mix(col, hc * (0.86 + 0.14 * n2), inR(d, 1.829, aa) * 0.92);
    }
  }
  // lines: tee, back, hog (red), centre, hack lines
  float onSheet = step(abs(s.x), HW);
  float L = 0.0;
  L = max(L, lineM(s.y, 0.0127, aa)); L = max(L, lineM(s.y + 34.747, 0.0127, aa));
  L = max(L, lineM(s.y - 1.829, 0.0127, aa)); L = max(L, lineM(s.y + 36.576, 0.0127, aa));
  L = max(L, lineM(s.x, 0.0127, aa) * step(-38.405, s.y) * step(s.y, 3.658));
  L = max(L, lineM(s.y - 3.658, 0.0127, aa) * step(abs(s.x), 0.46)); L = max(L, lineM(s.y + 38.405, 0.0127, aa) * step(abs(s.x), 0.46));
  col = mix(col, WHITE, L * onSheet * 0.9);
  float hog = max(lineM(s.y + 6.401, 0.1016, aa), lineM(s.y + 28.346, 0.1016, aa));
  col = mix(col, RED * 1.1, hog * onSheet);
  // lit by the baked torch light and the moon
  col = col * (v_amb * 1.6 + v_lig * 0.9);
  // reflectivity: clear smooth ice is a mirror at grazing angles
  vec3 V = normalize(u_cam - v_wp);
  float cv = max(V.y, 0.0);
  float refl = u_refl * mix(0.2, 0.8, pow(1.0 - cv, 3.0));
  // what the ice reflects where no object is: the sky gradient and the aurora's glow
  vec3 R = vec3(-V.x, V.y, -V.z);
  float e = max(R.y, 0.0);
  vec3 sky = mix(u_hor, u_zen, pow(e, 0.45)) + u_aur * u_aurI * 0.45 * smoothstep(-0.2, 0.6, -R.z + 0.2) * exp(-abs(e - 0.3) * 4.0);
  // pebble: tiny domes catch the torch light; far away they blend into a soft sheen
  vec2 pc = v_wp.xz * 62.0, ci = floor(pc), cf = fract(pc) - 0.5;
  float h1 = hash12(ci), h2 = hash12(ci + 17.3), h3 = hash12(ci + 41.7);
  vec2 q = (cf - (vec2(h1, h2) - 0.5) * 0.45) / (0.2 + 0.14 * h3);
  float r2 = dot(q, q);
#ifdef DERIV
  float near = clamp(1.6 - fwidth(pc.x) * 1.8, 0.0, 1.0);
#else
  float near = 0.5;
#endif
  vec3 pn = normalize(vec3(q.x * 0.6, 1.0, q.y * 0.6));
  float dome = (1.0 - step(1.0, r2)) * near * step(h3, 0.38);
  vec3 spec = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    vec3 Lv = u_L[i].xyz - v_wp; float dl = length(Lv); Lv /= dl;
    vec3 H = normalize(Lv + V);
    float att = u_L[i].w / (1.0 + dl * dl / (u_Lc[i].w * u_Lc[i].w));
    float g = pow(max(dot(pn, H), 0.0), 160.0) * dome * 4.0 + pow(max(H.y, 0.0), 120.0) * 0.05;
    spec += u_Lc[i].rgb * att * g;
  }
  spec *= u_glit;
  // a moonlit sparkle here and there
  spec += vec3(0.5, 0.6, 0.8) * smoothstep(0.997, 1.0, hash12(ci + floor(V.xz * 9.0) + 3.1)) * dome * 0.25;
  // the singing ice: a ring of light running through the pebble
  float wv = 0.0;
  if (u_wave.w > 0.0) {
    float dw = length(v_wp.xz - u_wave.xy);
    wv = exp(-pow((dw - u_wave.z) * 3.0, 2.0)) * u_wave.w;
    spec += u_waveC * wv * (0.35 + dome * 3.0 + 0.6 * n3);
  }
  vec3 c = tone(col) * (1.0 - refl) + tone(sky) * refl * 0.5 + spec;
  c = mix(c, v_fog.rgb * (1.0 - refl * 0.5), v_fog.a);
  gl_FragColor = vec4(c, 1.0 - refl);
}`,
  };

  // ---------- the near world mirrored under the ice (clipped to where the sheet reflects it) ----------
  S.cmirror = {
    layout: 'world',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig;
${SCENE_VS}
varying vec3 v_col; varying vec4 v_fog; varying vec3 v_wp; varying float v_h;
void main() {
  vec3 n = a_nrm.xyz;
  vec3 L = ambient(n, a_lig.a) + a_lig.rgb * (4.0 * u_flood);
  v_col = a_col.rgb * L + a_col.rgb * a_col.a * (5.0 * u_emis);
  v_fog = fogOf(a_pos);
  vec3 p = vec3(a_pos.x, -a_pos.y, a_pos.z);
  v_wp = p; v_h = a_pos.y;
  gl_Position = u_vp * vec4(p, 1.0);
}`,
    fs: `${TONE}
${SHEET}
uniform vec3 u_cam;
varying vec3 v_col; varying vec4 v_fog; varying vec3 v_wp; varying float v_h;
void main() {
  float t = u_cam.y / max(u_cam.y - v_wp.y, 1e-3);
  vec3 q = u_cam + (v_wp - u_cam) * t;
  if (abs(q.x) > HW + 0.05 || -q.z < Y0 || -q.z > Y1) discard;
  vec3 c = tone(v_col) * mix(1.0, 0.55, smoothstep(0.5, 5.0, v_h));
  gl_FragColor = vec4(mix(c, v_fog.rgb, v_fog.a), 1.0);
}`,
  };

  // ---------- stones: 16 instances from one mesh (uniform arrays) ----------
  S.cstone = {
    layout: 'cstone',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_aux;
${SCENE_VS}
uniform vec4 u_st[16]; uniform vec3 u_tc[2]; uniform float u_mir;
varying vec3 v_n; varying vec3 v_wp; varying vec3 v_obj; varying vec3 v_col; varying float v_gloss; varying float v_mat; varying vec3 v_amb; varying vec4 v_fog;
void main() {
  int i = int(a_aux.x * 255.0 + 0.5);
  vec4 st = u_st[i];
  float c = cos(st.z), s = sin(st.z);
  vec3 lp = a_pos * st.w;
  vec3 p = vec3(lp.x * c - lp.z * s, lp.y * u_mir, lp.x * s + lp.z * c);
  vec3 n = a_nrm.xyz; n = vec3(n.x * c - n.z * s, n.y * u_mir, n.x * s + n.z * c);
  vec3 wp = p + vec3(st.x, 0.0, st.y);
  float mat = a_aux.y * 255.0;
  vec3 col = a_col.rgb;
  if (mat > 1.5 && mat < 2.5) col = u_tc[int(a_aux.z * 255.0 + 0.5)];
  v_n = n; v_wp = wp; v_obj = a_pos; v_col = col; v_gloss = a_col.a; v_mat = mat;
  v_amb = ambient(n, 1.0); v_fog = fogOf(wp);
  gl_Position = u_vp * vec4(wp, 1.0);
}`,
    fs: `${TONE}
uniform vec3 u_cam; uniform vec4 u_L[8]; uniform vec4 u_Lc[8]; uniform float u_mir; uniform float u_hi;
varying vec3 v_n; varying vec3 v_wp; varying vec3 v_obj; varying vec3 v_col; varying float v_gloss; varying float v_mat; varying vec3 v_amb; varying vec4 v_fog;
void main() {
  vec3 N = normalize(v_n), V = normalize(u_cam - v_wp);
  vec3 base = v_col;
  if (v_mat < 1.5) {
    // granite: grains of blue-grey, black and white
    vec2 g = floor(vec2(v_obj.x + v_obj.y * 0.7, v_obj.z - v_obj.y * 0.5) * 230.0);
    float h = hash12(g), h2 = hash12(g * 1.7 + 3.0);
    base *= 0.78 + 0.4 * h;
    base = mix(base, vec3(0.05, 0.05, 0.06), step(0.86, h2) * 0.85);
    base = mix(base, vec3(0.85, 0.86, 0.9), step(h2, 0.05) * 0.7);
  }
  vec3 lit = base * v_amb * 1.6;
  vec3 sp = vec3(0.0);
  float ex = v_gloss > 0.5 ? 70.0 : 18.0;
  for (int i = 0; i < 4; i++) {
    vec3 L = u_L[i].xyz - v_wp; float d = length(L); L /= d;
    float att = u_L[i].w / (1.0 + d * d / (u_Lc[i].w * u_Lc[i].w));
    float nl = max(dot(N, L), 0.0);
    lit += base * u_Lc[i].rgb * att * nl * 1.4;
    sp += u_Lc[i].rgb * att * pow(max(dot(N, normalize(L + V)), 0.0), ex) * v_gloss * 1.8;
  }
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.18;
  vec3 c = tone(lit + sp + vec3(0.08, 0.1, 0.16) * rim + base * u_hi * 0.6);
  if (u_mir < 0.0) c *= 0.8;
  gl_FragColor = vec4(mix(c, v_fog.rgb, v_fog.a), 1.0);
}`,
  };

  // ---------- stone shadows (soft blobs cast away from the strongest light, plus contact darkness), multiplied ----------
  S.cshadow = {
    layout: 'cstone',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp; uniform vec4 u_st[16]; uniform vec4 u_sd[16];
varying vec2 v_rel; varying vec4 v_sd;
const float R = ${C.R.toFixed(4)};
void main() {
  int i = int(a_aux.x * 255.0 + 0.5);
  vec4 st = u_st[i], sd = u_sd[i];
  vec2 dir = sd.xy, side = vec2(-dir.y, dir.x);
  float len = sd.z;
  // the quad spans from behind the stone to the end of its shadow
  float along = mix(-1.5, len + 1.5, a_pos.x * 0.5 + 0.5), across = a_pos.z * 1.6;
  vec2 rel = dir * along + side * across;
  v_rel = rel; v_sd = sd * step(0.001, st.w);
  gl_Position = u_vp * vec4(st.x + rel.x * R, 0.003, st.y + rel.y * R, 1.0);
}`,
    fs: `varying vec2 v_rel; varying vec4 v_sd;
void main() {
  float r = length(v_rel);
  float ao = (1.0 - smoothstep(0.75, 1.3, r)) * 0.7;
  float L = max(v_sd.z, 0.01);
  float t = clamp(dot(v_rel, v_sd.xy), 0.0, L);
  float dc = length(v_rel - v_sd.xy * t);
  float cs = (1.0 - smoothstep(0.55, 1.35 + t * 0.12, dc)) * (1.0 - t / L * 0.75) * v_sd.w;
  float k = max(ao * step(0.0001, v_sd.w + 0.0001), cs * 0.75) * step(0.001, length(v_sd.xy));
  gl_FragColor = vec4(vec3(1.0 - k), 1.0);
}`,
  };

  // ---------- glows: round glows, flames, windows, bulbs (and their streaky reflections) ----------
  S.cglow = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_view; uniform mat4 u_proj; uniform float u_time; uniform float u_mir; uniform float u_pxw; uniform float u_gain;
varying vec2 v_uv; varying vec4 v_col; varying float v_kind; varying float v_t;
void main() {
  float kind = a_aux.y, size = a_aux.x, ph = a_aux.z;
  vec3 p = a_pos;
  if (kind > 0.5 && kind < 1.5) p.y += size * 0.75;
  p.y *= u_mir;
  vec4 c = u_view * vec4(p, 1.0);
  float dist = max(-c.z, 0.1);
  vec2 sz = vec2(max(size, dist * u_pxw * (kind > 2.5 ? 2.2 : 0.6)));
  if (kind > 0.5 && kind < 1.5) sz = vec2(size * 0.62, size * 1.05);
  if (kind > 1.5 && kind < 2.5) sz = vec2(size * 1.1, size * 0.9);
  float fl = 1.0;
  if (kind < 1.5) fl = 0.9 + 0.1 * sin(u_time * 13.0 + ph * 40.0) + 0.07 * sin(u_time * 29.0 + ph * 17.0);
  if (u_mir < 0.0) { sz.y *= 2.8; sz.x *= 0.85; fl *= 0.55; }
  c.xy += a_uv * sz;
  c.xyz *= 1.0 - min(0.4, 0.6 / max(dist, 1.0));
  gl_Position = u_proj * c;
  v_uv = a_uv; v_col = vec4(a_col.rgb, a_col.a * fl * u_gain); v_kind = kind; v_t = u_time + ph * 10.0;
}`,
    fs: `varying vec2 v_uv; varying vec4 v_col; varying float v_kind; varying float v_t;
void main() {
  vec2 q = v_uv;
  float r2 = dot(q, q);
  vec3 c = v_col.rgb;
  float a;
  if (v_kind < 0.5) a = exp(-r2 * 5.0) * 0.55 + exp(-r2 * 30.0) * 0.6;
  else if (v_kind < 1.5) {
    // a flame: narrow towards the tip, licking sideways, white-yellow core, orange body, red edge
    float y = q.y * 0.5 + 0.5;
    float wob = sin(q.y * 5.0 - v_t * 9.0) * 0.12 * y + sin(q.y * 11.0 - v_t * 17.0) * 0.05 * y;
    float w = mix(0.62, 0.08, pow(y, 0.8));
    float dx = abs(q.x - wob) / w;
    float body = (1.0 - smoothstep(0.55, 1.0, dx)) * smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.75, 1.0, y));
    float core = (1.0 - smoothstep(0.1, 0.55, dx)) * (1.0 - smoothstep(0.1, 0.6, y)) * smoothstep(0.0, 0.1, y);
    c = mix(vec3(1.0, 0.25, 0.05), vec3(1.0, 0.62, 0.2), body) + vec3(1.0, 0.92, 0.7) * core * 1.6;
    a = body * 1.3 + core;
  }
  else if (v_kind < 2.5) a = (1.0 - smoothstep(0.35, 1.0, abs(q.x))) * (1.0 - smoothstep(0.3, 1.0, abs(q.y))) * 0.45 + exp(-r2 * 2.5) * 0.25;
  else a = exp(-r2 * 9.0) * 0.7 + exp(-r2 * 55.0) * 1.8;
  gl_FragColor = vec4(c * v_col.a * a, 0.0);
}`,
  };

  // ---------- the aim path and markers on the ice (additive) ----------
  S.cpath = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp;
varying vec2 v_uv; varying vec4 v_col; varying vec4 v_aux;
void main() { v_uv = a_uv; v_col = a_col; v_aux = a_aux; gl_Position = u_vp * vec4(a_pos, 1.0); }`,
    fs: `uniform float u_time;
varying vec2 v_uv; varying vec4 v_col; varying vec4 v_aux;
void main() {
  float a;
  if (v_aux.x < 0.5) {
    // a dashed, marching ribbon with soft edges
    float dash = smoothstep(0.0, 0.08, fract(v_uv.x * 1.6 - u_time * 1.1)) * (1.0 - smoothstep(0.55, 0.62, fract(v_uv.x * 1.6 - u_time * 1.1)));
    a = (1.0 - smoothstep(0.3, 1.0, abs(v_uv.y))) * (0.35 + 0.65 * dash);
  } else if (v_aux.x < 1.5) {
    // a ring (the stop marker): uv = position in radii
    float r = length(v_uv);
    a = (1.0 - smoothstep(0.06, 0.16, abs(r - 0.82))) + (1.0 - smoothstep(0.0, 0.3, r)) * 0.5;
  } else {
    // a soft disc (the uncertainty)
    float r = length(v_uv);
    a = (1.0 - smoothstep(0.55, 1.0, r)) * 0.45 + (1.0 - smoothstep(0.02, 0.06, abs(r - 0.97))) * 0.6;
  }
  gl_FragColor = vec4(v_col.rgb * v_col.a * a, 0.0);
}`,
  };

  // ---------- the stone mesh: lathe body, striking band, handle ----------
  function stoneMesh() {
    const S8 = G.LAYOUT.cstone.stride;
    const verts = [], idx = [];
    const put = (p, n, col, gloss, i, mat, team) => { verts.push([p, n, col, gloss, i, mat, team]); return verts.length - 1; };
    const R = C.R;
    // profile (r, h): running band underneath, the cup, the striking band (matte), polished body, the top
    const prof = [[0.0, 0.012, 1], [0.055, 0.012, 1], [0.064, 0.0, 1], [0.078, 0.004, 1], [0.112, 0.018, 0], [0.135, 0.034, 0], [R, 0.05, 1], [R, 0.078, 1], [0.137, 0.094, 0], [0.118, 0.106, 0], [0.085, 0.113, 0], [0.045, 0.116, 0], [0.0, 0.117, 0]];
    const NS = 22;
    for (let si = 0; si < 16; si++) {
      const team = si < 8 ? 0 : 1;
      const base = verts.length;
      const rows = [];
      for (let k = 0; k < prof.length; k++) {
        const [r, h, band] = prof[k];
        const pa = prof[Math.max(0, k - 1)], pb = prof[Math.min(prof.length - 1, k + 1)];
        // normal from the profile slope
        let nr = -(pb[1] - pa[1]), nh = pb[0] - pa[0];
        const l = Math.hypot(nr, nh) || 1; nr /= l; nh /= l;
        if (k === 0) { nr = 0; nh = -1; }
        if (k === prof.length - 1) { nr = 0; nh = 1; }
        const row = [];
        for (let i = 0; i < NS; i++) {
          const a = (i / NS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
          const col = band ? [0.62, 0.63, 0.66] : [0.44, 0.47, 0.53];
          row.push(put([ca * r, h, sa * r], [ca * nr, nh, sa * nr], col, band ? 0.15 : 0.9, si, band ? 1 : 0, team));
        }
        rows.push(row);
      }
      for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < NS; i++) { const j = (i + 1) % NS; idx.push(rows[k][i], rows[k + 1][i], rows[k + 1][j], rows[k][i], rows[k + 1][j], rows[k][j]); }
      // handle: a dark base plate, the gooseneck post at the back and the grip forward (local +x = forward)
      const box = (c, hx, hy, hz, mat, col, gloss) => {
        // six faces of an axis-aligned box: [normal, the two in-plane axes]
        const faces = [[[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [0, 1, 0], [1, 0, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]]];
        const hs = [hx, hy, hz];
        for (const [n, u, v] of faces) {
          const P = (su, sv) => [0, 1, 2].map((k) => c[k] + (n[k] + u[k] * su + v[k] * sv) * hs[k]);
          const q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)].map((p) => put(p, n, col, gloss, si, mat, team));
          idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        }
      };
      box([0.0, 0.121, 0], 0.035, 0.006, 0.03, 3, [0.08, 0.08, 0.09], 0.6);
      box([-0.045, 0.142, 0], 0.016, 0.022, 0.017, 2, [1, 1, 1], 0.75);
      box([0.025, 0.167, 0], 0.075, 0.011, 0.018, 2, [1, 1, 1], 0.75);
      box([0.098, 0.16, 0], 0.008, 0.012, 0.017, 2, [1, 1, 1], 0.75);
      void base;
    }
    const buf = new ArrayBuffer(verts.length * S8), f32 = new Float32Array(buf), u8 = new Uint8Array(buf), i8 = new Int8Array(buf);
    verts.forEach(([p, n, col, gloss, i, mat, team], k) => {
      const o = k * S8, f = o >> 2;
      f32[f] = p[0]; f32[f + 1] = p[1]; f32[f + 2] = p[2];
      i8[o + 12] = Math.round(n[0] * 127); i8[o + 13] = Math.round(n[1] * 127); i8[o + 14] = Math.round(n[2] * 127);
      u8[o + 16] = col[0] * 255; u8[o + 17] = col[1] * 255; u8[o + 18] = col[2] * 255; u8[o + 19] = gloss * 255;
      u8[o + 20] = i; u8[o + 21] = mat; u8[o + 22] = team; u8[o + 23] = 0;
    });
    // > 65535 vertices would need chunks: 16 stones x ~380 vertices fit
    return { layout: 'cstone', chunks: [{ buf, idx: new Uint16Array(idx) }] };
  }
  function shadowMesh() {
    const S8 = G.LAYOUT.cstone.stride;
    const buf = new ArrayBuffer(16 * 4 * S8), f32 = new Float32Array(buf), u8 = new Uint8Array(buf), idx = [];
    for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) {
      const o = (i * 4 + k) * S8, f = o >> 2;
      f32[f] = k === 1 || k === 2 ? 1 : -1; f32[f + 1] = 0; f32[f + 2] = k >= 2 ? 1 : -1;
      u8[o + 20] = i;
      if (k === 3) { const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    }
    return { layout: 'cstone', chunks: [{ buf, idx: new Uint16Array(idx) }] };
  }

  const ENV = {
    fog: [0.03, 0.045, 0.075], glow: [0.12, 0.08, 0.05], zen: [0.004, 0.008, 0.025], hor: [0.04, 0.065, 0.11],
    moonDir: V3.norm([], [0.55, 0.42, 0.6]), moonCol: [0.17, 0.2, 0.29], sky: [0.05, 0.068, 0.11], gnd: [0.05, 0.06, 0.08], aur: [0.03, 0.18, 0.09],
  };
  G.CENV = ENV;

  const CR = (G.CR = {
    view: M.new(), proj: M.new(), vp: M.new(), vpm: M.new(), t: 0, aurI: 1, storm: 0, flood: 1, emis: 1, cheer: 0, gain: 1,
    wave: [0, 0, 0, 0], waveC: [0.3, 1.0, 0.65], hi: new Float32Array(16),
    init() {
      if (this.ok) return true;
      const E = G.gl3d;
      this.P = {};
      for (const k in S) this.P[k] = E.program('c_' + k, S[k].vs, S[k].fs, S[k].layout);
      this.stones = E.mesh(stoneMesh());
      this.shadows = E.mesh(shadowMesh());
      this.crowdTex = E.texture(G.CTEX.crowd(), {});
      const sc = G.CTEX.signs();
      // the signs atlas has room for the scoreboard at the bottom (updated with texSubImage2D)
      this.signTex = E.texture(sc, { mips: false });
      this.noise = G.R.noise;
      this.pathMesh = null; this.pathN = 0;
      this.st = new Float32Array(64); this.sd = new Float32Array(64);
      this.L = new Float32Array(32); this.Lc = new Float32Array(32);
      this.ok = true;
      return true;
    },
    setVenue(V) { this.V = V; },
    // the scoreboard texture into its own small texture
    updateBoard(m, names) {
      const E = G.gl3d, c = G.CTEX.drawBoard(m, names);
      if (!this.boardTex) this.boardTex = E.texture(c, { mips: false }); else E.updateTexture(this.boardTex, c);
      if (!this.boardMesh && this.V && this.V.boardQuad) {
        const Q = this.V.boardQuad, mb = new G.MeshBuilder('fx');
        mb.need(4);
        const a = mb.vFx(Q.a[0], Q.a[1], Q.a[2], 0, 1, [1, 1, 1, 1], 1), b = mb.vFx(Q.b[0], Q.b[1], Q.b[2], 1, 1, [1, 1, 1, 1], 1);
        const cc = mb.vFx(Q.b[0], Q.b[1] + Q.h, Q.b[2], 1, 0, [1, 1, 1, 1], 1), d = mb.vFx(Q.a[0], Q.a[1] + Q.h, Q.a[2], 0, 0, [1, 1, 1, 1], 1);
        mb.quadI(a, b, cc, d);
        this.boardMesh = E.mesh(mb.data());
      }
    },
    camera(c, w, h) {
      M.lookAt(this.view, c.eye, c.at, c.up || [0, 1, 0]);
      M.persp(this.proj, c.fov * Math.PI / 180, w / h, c.near || 0.1, c.far || 9000);
      M.mul(this.vp, this.proj, this.view);
      // mirror about the ice plane: vp * diag(1, -1, 1, 1)
      this.vpm.set(this.vp); for (let k = 4; k < 8; k++) this.vpm[k] = -this.vp[k];
      this.eye = c.eye; this.at = c.at; this.w = w; this.h = h; this.fov = c.fov;
      this.f = h / (2 * Math.tan(c.fov * Math.PI / 360));
    },
    toScreen(p) {
      const o = M.project([0, 0, 0, 0], this.vp, p);
      if (o[3] <= 0.05) return null;
      return { x: (o[0] * 0.5 + 0.5) * G.W, y: (1 - (o[1] * 0.5 + 0.5)) * G.H, z: o[3] };
    },
    scene(P, vp) {
      const E = G.gl3d;
      E.use(P);
      E.m4(P, 'u_vp', vp || this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t);
      E.u3v(P, 'u_moonDir', ENV.moonDir); E.u3v(P, 'u_moonCol', ENV.moonCol);
      const a = this.aurI * (0.6 + this.storm);
      E.u3f(P, 'u_skyCol', ENV.sky[0] + ENV.aur[0] * a * 0.3, ENV.sky[1] + ENV.aur[1] * a * 0.3, ENV.sky[2] + ENV.aur[2] * a * 0.3);
      E.u3v(P, 'u_gndCol', ENV.gnd);
      E.u1f(P, 'u_flood', this.flood); E.u1f(P, 'u_emis', this.emis);
      E.u1f(P, 'u_fogD', 0.0009); E.u1f(P, 'u_fogH', 2);
      E.u4f(P, 'u_glowC', 0, 0, -12, 60); E.u3v(P, 'u_glowCol', ENV.glow); E.u3v(P, 'u_fogCol', ENV.fog);
      return P;
    },
    // the 8 lights for the ice glints and the stones: nearest to where the camera looks (on the ice)
    pickLights() {
      const V = this.V, f = this.focus || [0, 0, 0];
      const ls = V.lights.map((L) => [L, Math.hypot(L.p[0] - f[0], L.p[2] - f[2]) / Math.sqrt(L.I)]).sort((a, b) => a[1] - b[1]).slice(0, 8);
      this.L.fill(0); this.Lc.fill(0);
      ls.forEach(([L], i) => {
        const fl = L.kind === 'torch' || L.kind === 'fire' ? 0.88 + 0.12 * Math.sin(this.t * 13 + i * 3.1) * Math.sin(this.t * 7.3 + i) : 1;
        this.L.set([L.p[0], L.p[1], L.p[2], L.I * fl], i * 4); this.Lc.set([L.col[0], L.col[1], L.col[2], L.R * 1.6], i * 4);
      });
      for (let i = ls.length; i < 8; i++) this.Lc[i * 4 + 3] = 1;
    },
    // stones: list of 16 { x, y (sheet), ang, show (0..1 scale) }
    setStones(list) {
      const st = this.st, sd = this.sd, V = this.V;
      for (let i = 0; i < 16; i++) {
        const s = list[i];
        if (!s || !s.show) { st.set([0, 1e4, 0, 0], i * 4); sd.set([0, 0, 0, 0], i * 4); this.hi[i] = 0; continue; }
        const X = s.x, Z = -s.y;
        st.set([X, Z, s.ang || 0, s.show], i * 4);
        this.hi[i] = s.hi || 0;
        // the strongest light: shadow away from it, longer for a low light further away
        const ls = V.lightsAt([X, 0.1, Z], 1)[0];
        if (ls) {
          const dx = X - ls.L.p[0], dz = Z - ls.L.p[2], d = Math.hypot(dx, dz) || 1;
          const len = G.clamp(0.12 / Math.max(0.2, ls.L.p[1]) * d / C.R, 0.3, 5);
          sd.set([dx / d, dz / d, len, G.clamp(ls.e * 1.2, 0.15, 0.85)], i * 4);
        } else sd.set([0, 1, 0.5, 0.2], i * 4);
      }
    },
    // the aim path: points [{x, y}] (sheet), a colour, the stop marker and an uncertainty ellipse
    setPath(pts, col, stop, sig, col2) {
      const mb = new G.MeshBuilder('fx');
      if (pts && pts.length > 1) {
        let acc = 0;
        mb.need(pts.length * 2);
        const ia = [], ib = [];
        for (let k = 0; k < pts.length; k++) {
          const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
          let tx = b.x - a.x, ty = b.y - a.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
          if (k) acc += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
          const w = 0.045 + 0.03 * Math.min(1, acc / 30);
          const fade = Math.min(1, k / 3) * (pts[k].a == null ? 1 : pts[k].a);
          const c = [col[0], col[1], col[2], 0.85 * fade];
          ia.push(mb.vFx(pts[k].x - ty * w, 0.006, -(pts[k].y + tx * w), acc, -1, c, 0, 0, 0, 0));
          ib.push(mb.vFx(pts[k].x + ty * w, 0.006, -(pts[k].y - tx * w), acc, 1, c, 0, 0, 0, 0));
        }
        for (let k = 0; k < pts.length - 1; k++) mb.quadI(ia[k], ib[k], ib[k + 1], ia[k + 1]);
      }
      const disc = (x, y, rx, ry, c, kind) => {
        mb.need(4);
        const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => mb.vFx(x + u * rx, 0.007, -(y + w * ry), u, w, c, kind, 0, 0, 0));
        mb.quadI(v[0], v[1], v[2], v[3]);
      };
      if (sig && stop) disc(stop.x, stop.y, Math.max(sig[1], 0.16), Math.max(sig[0], 0.16), [col2 ? col2[0] : col[0], col2 ? col2[1] : col[1], col2 ? col2[2] : col[2], 0.5], 2);
      if (stop) disc(stop.x, stop.y, C.R * 1.25, C.R * 1.25, [col[0], col[1], col[2], 1], 1);
      const d = mb.data();
      if (!d.chunks.length) { this.pathN = 0; return; }
      const E = G.gl3d;
      if (this.pathMesh) { const gl = E.gl; for (const c of this.pathMesh.chunks) { gl.deleteBuffer(c.vb); gl.deleteBuffer(c.ib); } E.meshes.splice(E.meshes.indexOf(this.pathMesh), 1); }
      this.pathMesh = E.mesh(d);
      this.pathN = 1;
    },
    clearPath() { this.pathN = 0; },
    // o: { people (G.CurlPeople), parts (G.FX), refl (bool) }
    frame(cam, o) {
      const E = G.gl3d, gl = E.gl, V = this.V, Q = G.q(), R = G.R;
      o = o || {};
      const w = G.glCanvas.width, h = G.glCanvas.height;
      this.camera(cam, w, h);
      this.focus = cam.focus || cam.at;
      this.pickLights();
      const refl = Q.id !== 'LOWEST' && o.refl !== false;
      E.begin(w, h, ENV.fog);
      // sky, stars, aurora
      E.depth(false, false); E.blend(null);
      let P = this.scene(R.P.sky);
      E.u3v(P, 'u_zen', ENV.zen); E.u3v(P, 'u_hor', ENV.hor); E.u3f(P, 'u_town', 0.05, 0.035, 0.02); E.u3f(P, 'u_townDir', 1, 0, 0); E.u3v(P, 'u_aur', ENV.aur); E.u1f(P, 'u_aurI', this.aurI * (1 + this.storm * 1.5));
      E.draw(V.meshes.sky);
      E.blend('add');
      P = E.use(R.P.stars); E.m4(P, 'u_vp', this.vp); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_px', G.rs);
      E.draw(V.meshes.stars, gl.POINTS);
      P = E.use(R.P.aurora); E.u3v(P, 'u_cam', this.eye); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_aurI', this.aurI * (1 + this.storm * 2)); E.u1f(P, 'u_storm', this.storm);
      E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
      E.m4(P, 'u_vp', this.vp); E.draw(V.meshes.aurora);
      if (refl) { E.m4(P, 'u_vp', this.vpm); E.u1f(P, 'u_aurI', this.aurI * (1 + this.storm * 2) * 0.55); E.draw(V.meshes.aurora); }
      E.blend(null);
      P = this.scene(R.P.world); E.u1f(P, 'u_fogD', 0.00012);
      E.draw(V.meshes.far);
      // ---- reflections under the ice ----
      E.depth(true, true);
      if (refl) {
        if (Q.id !== 'LOW') { P = this.scene(this.P.cmirror, this.vpm); E.draw(V.meshes.near); }
        this.drawStones(-1);
        if (o.people) { this.drawPeople(o.people, this.vpm); }
        E.depth(true, false); E.blend('add');
        this.drawGlows(-1);
        E.blend(null); E.depth(true, true);
      }
      // ---- the ice ----
      E.blend(refl ? 'premul' : null);
      P = this.scene(this.P.cice);
      E.u4v(P, 'u_L', this.L); E.u4v(P, 'u_Lc', this.Lc);
      E.u3v(P, 'u_zen', ENV.zen); E.u3v(P, 'u_hor', ENV.hor); E.u3v(P, 'u_aur', ENV.aur); E.u1f(P, 'u_aurI', this.aurI * (1 + this.storm * 1.5));
      E.u1f(P, 'u_refl', refl ? 1 : 0); E.u1f(P, 'u_glit', Q.id === 'HIGH' || Q.id === 'MEDIUM' ? 1 : 0.6);
      E.u4v(P, 'u_wave', this.wave); E.u3v(P, 'u_waveC', this.waveC);
      E.bindTex(0, this.noise); E.u1i(P, 'u_noise', 0);
      E.draw(V.meshes.ice);
      E.blend(null);
      // ---- opaque world ----
      P = this.scene(R.P.world);
      E.draw(V.meshes.lake);
      E.draw(V.meshes.near);
      P = this.scene(R.P.crowd);
      E.u1f(P, 'u_cheer', this.cheer); E.u1f(P, 'u_wave', 0);
      E.bindTex(0, this.crowdTex); E.u1i(P, 'u_tex', 0);
      E.draw(V.meshes.crowd);
      P = this.scene(R.P.tex);
      E.bindTex(0, this.signTex); E.u1i(P, 'u_tex', 0);
      E.draw(V.meshes.signs);
      if (this.boardMesh) { E.bindTex(0, this.boardTex); E.draw(this.boardMesh); }
      // ---- shadows, stones, people ----
      E.depth(true, false); E.blend('mul');
      P = E.use(this.P.cshadow); E.m4(P, 'u_vp', this.vp); E.u4v(P, 'u_st', this.st); E.u4v(P, 'u_sd', this.sd);
      E.draw(this.shadows);
      E.blend(null); E.depth(true, true);
      this.drawStones(1);
      if (o.people) this.drawPeople(o.people, this.vp);
      // ---- additive ----
      E.depth(true, false); E.blend('add');
      if (this.pathN && this.pathMesh) {
        P = E.use(this.P.cpath); E.m4(P, 'u_vp', this.vp); E.u1f(P, 'u_time', this.t);
        E.draw(this.pathMesh);
      }
      this.drawGlows(1);
      if (o.parts && o.parts.n) {
        const n = R.writeParts(o.parts);
        if (n) {
          E.updateMesh(R.parts, new Uint8Array(R.partBuf, 0, n * G.LAYOUT.fx.stride));
          P = E.use(R.P.part); E.m4(P, 'u_vp', this.vp); E.u1f(P, 'u_px', this.f);
          E.draw(R.parts, gl.POINTS, n);
        }
      }
      E.depth(true, true); E.blend(null);
    },
    drawStones(mir) {
      const E = G.gl3d;
      const P = this.scene(this.P.cstone);
      E.u4v(P, 'u_st', this.st); E.u3v(P, 'u_tc', this.teamCols || [0.85, 0.08, 0.06, 0.98, 0.78, 0.05]); E.u1f(P, 'u_mir', mir);
      E.u4v(P, 'u_L', this.L); E.u4v(P, 'u_Lc', this.Lc); E.u1f(P, 'u_hi', 0);
      E.draw(this.stones);
    },
    drawGlows(mir) {
      const E = G.gl3d;
      const P = E.use(this.P.cglow);
      E.m4(P, 'u_view', this.view); E.m4(P, 'u_proj', this.proj); E.u1f(P, 'u_time', this.t); E.u1f(P, 'u_mir', mir); E.u1f(P, 'u_pxw', 1.6 / this.f); E.u1f(P, 'u_gain', this.gain);
      E.draw(this.V.meshes.glows);
    },
    drawPeople(pp, vp) {
      const E = G.gl3d, R = G.R;
      if (!pp.count) return;
      const P = this.scene(R.P.jumper, vp);
      const f = this.focus;
      const L = this.V.lightsAt([f[0], 1.0, f[2]], 2);
      const lc = (l) => l ? V3.scale([], l.col, Math.min(1.6, l.e * 3)) : [0, 0, 0];
      E.u3v(P, 'u_l0d', L[0] ? L[0].dir : [0, 1, 0]); E.u3v(P, 'u_l0c', lc(L[0]));
      E.u3v(P, 'u_l1d', L[1] ? L[1].dir : [0, 1, 0]); E.u3v(P, 'u_l1c', lc(L[1]));
      E.u1f(P, 'u_ghost', 0);
      pp.draw();
    },
  });
})();
