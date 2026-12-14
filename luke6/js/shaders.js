'use strict';
/* SHADERS — the town at night. Light from lamps, windows and Christmas lights is baked per vertex when a level is
   built; moon and sky add a cool ambient; up to six moving point lights (the two rocket flames, the sleigh's
   lantern, flashes, and for moving things the nearest lamps) are added per pixel, so the flames light up the roofs
   and the snow under the sleigh. Materials (a byte in the normal) draw cheap patterns without textures: wooden
   cladding, brick, standing-seam roofs, stone courses, snow glitter, window glass. The same program draws the
   mirror image under the river (u_mirror = water level). */
(function () {
  const G = window.G;
  const S = (G.SHADERS = {});
  const TONE = `vec3 tone(vec3 c) { return vec3(1.0) - exp(-c * 1.25); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`;

  S.world = {
    layout: 'world',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig;
uniform mat4 u_vp; uniform mat4 u_model; uniform vec3 u_cam; uniform float u_time;
uniform vec3 u_moonDir; uniform vec3 u_moonCol; uniform vec3 u_skyCol; uniform vec3 u_gndCol;
uniform float u_fogD; uniform vec3 u_fogCol; uniform float u_mirror; uniform float u_fogY; uniform float u_fogS;
varying vec3 v_wp; varying vec3 v_n; varying vec3 v_base; varying vec3 v_alb; varying float v_mat; varying vec4 v_fog; varying float v_emis; varying float v_oy;
void main() {
  vec4 wp = u_model * vec4(a_pos, 1.0);
  vec3 n = normalize(mat3(u_model) * a_nrm.xyz);
  v_oy = wp.y;
  if (u_mirror > -900.0) {
    wp.y = 2.0 * u_mirror - wp.y; n.y = -n.y;
    float dd = min(u_mirror - wp.y, 12.0);
    wp.x += sin(wp.y * 1.3 + u_time * 1.6 + wp.z * 0.3) * 0.025 * dd;
  }
  v_wp = wp.xyz; v_n = n;
  float sky = a_lig.a;
  v_base = mix(u_gndCol, u_skyCol, 0.5 + 0.5 * n.y) * sky + u_moonCol * max(dot(n, u_moonDir), 0.0) * (0.3 + 0.7 * sky) + a_lig.rgb * 4.0;
  v_alb = a_col.rgb; v_emis = a_col.a;
  v_mat = floor(a_nrm.w * 127.0 / 16.0 + 0.5);
  // haze by depth behind the play plane (z = 0), so flying high does not fog out the town below
  float d = max(-wp.z - u_fogS, 0.0);
  float h = exp(-max(0.0, wp.y - u_fogY) * 0.02);
  v_fog = vec4(u_fogCol, 1.0 - exp(-d * u_fogD * (0.6 + 0.8 * h)));
  gl_Position = u_vp * wp;
}`,
    fs: `${TONE}
uniform vec4 u_lp[6]; uniform vec4 u_lc[6];
uniform sampler2D u_noise; uniform float u_time; uniform vec3 u_cam; uniform float u_emis; uniform float u_mirror; uniform float u_ghost; uniform vec3 u_ghostCol;
varying vec3 v_wp; varying vec3 v_n; varying vec3 v_base; varying vec3 v_alb; varying float v_mat; varying vec4 v_fog; varying float v_emis; varying float v_oy;
void main() {
  if (u_mirror > -900.0 && v_oy < u_mirror - 0.05) discard;
  vec3 n = normalize(v_n);
  vec3 alb = v_alb;
  float m = v_mat;
  float along = abs(n.z) > 0.6 ? v_wp.x : v_wp.z;
  float nz = texture2D(u_noise, v_wp.xy * 0.043 + v_wp.zx * 0.031).r;
  if (m > 1.5 && m < 2.5) {                       // wooden cladding: vertical boards with shadowed joints
    float b = fract(along / 0.19);
    alb *= (0.8 + 0.2 * smoothstep(0.0, 0.1, b) * smoothstep(1.0, 0.86, b)) * (0.92 + (nz - 0.5) * 0.3);
  } else if (m > 2.5 && m < 3.5) {                // brick
    float r = v_wp.y / 0.26, row = floor(r), u = along / 0.52 + mod(row, 2.0) * 0.5;
    float mortar = min(smoothstep(0.0, 0.1, fract(r)), smoothstep(0.0, 0.06, fract(u)));
    alb *= mix(0.62, 0.9 + (hash12(vec2(floor(u), row)) - 0.5) * 0.35, mortar);
  } else if (m > 4.5 && m < 5.5) {                // roof: standing seams along the slope
    float s = fract((abs(n.z) > 0.6 ? v_wp.x : v_wp.z) / 0.55);
    alb *= (0.84 + 0.16 * smoothstep(0.0, 0.12, s) * smoothstep(1.0, 0.8, s)) * (0.9 + (nz - 0.5) * 0.4);
  } else if (m > 5.5 && m < 6.5) {                // stone courses
    float r = v_wp.y / 0.62, row = floor(r), u = along / 1.1 + mod(row, 2.0) * 0.37;
    float j = min(smoothstep(0.0, 0.06, fract(r)), smoothstep(0.0, 0.04, fract(u)));
    alb *= mix(0.7, 0.88 + (hash12(vec2(floor(u), row)) - 0.5) * 0.3 + (nz - 0.5) * 0.25, j);
  } else if (m > 3.5 && m < 4.5) {                // plaster
    alb *= 0.93 + (nz - 0.5) * 0.22;
  }
  vec3 L = v_base;
  for (int i = 0; i < 6; i++) {
    vec3 d = u_lp[i].xyz - v_wp;
    float dl = max(length(d), 0.001);
    float q = max(0.0, 1.0 - dl * dl / (u_lp[i].w * u_lp[i].w)), att = q * q;
    L += u_lc[i].rgb * att * (max(dot(n, d / dl), 0.0) * 0.85 + 0.15 * u_lc[i].a);
  }
  vec3 c = alb * L + alb * v_emis * 5.0 * u_emis;
  if (m > 0.5 && m < 1.5) {                       // snow: glitter that changes as the view moves
    vec3 V = normalize(u_cam - v_wp);
    vec2 gp = (abs(n.y) > 0.5 ? v_wp.xz : v_wp.xy) * 9.0, cell = floor(gp);
    float h = hash12(cell + floor(V.xz * 6.0 + V.y * 4.0));
    float dd = length(fract(gp) - 0.5 - (vec2(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5) * 0.6);
    float lum = dot(L, vec3(0.3)) + 0.05;
    c += smoothstep(0.985, 1.0, h) * (1.0 - smoothstep(0.05, 0.13, dd)) * lum * 2.6 * (1.0 - v_fog.a);
  }
  if (m > 6.5) {                                  // glass: a cool sheen of the sky
    vec3 V = normalize(u_cam - v_wp);
    c += vec3(0.05, 0.07, 0.11) * pow(1.0 - max(dot(n, V), 0.0), 3.0) * (1.0 - v_emis);
  }
  if (u_mirror > -900.0) c *= 0.55;
  vec3 o = tone(c);
  if (u_ghost > 0.0) { vec3 V = normalize(u_cam - v_wp); float rim = pow(1.0 - abs(dot(n, V)), 2.0); gl_FragColor = vec4(u_ghostCol * (0.12 + rim) * u_ghost, 0.0); return; }
  gl_FragColor = vec4(mix(o, v_fog.rgb, v_fog.a), 1.0);
}`,
  };

  // ---------- the river: dark water over the mirror image, ripples, a cold sheen ----------
  S.water = {
    layout: 'world',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig;
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_fogD; uniform vec3 u_fogCol;
varying vec3 v_wp; varying vec4 v_fog;
void main() { v_wp = a_pos; float d = distance(a_pos, u_cam); v_fog = vec4(u_fogCol, 1.0 - exp(-d * u_fogD * 1.2)); gl_Position = u_vp * vec4(a_pos, 1.0); }`,
    fs: `uniform sampler2D u_noise; uniform float u_time; uniform vec3 u_cam; uniform vec4 u_lp[6]; uniform vec4 u_lc[6];
varying vec3 v_wp; varying vec4 v_fog;
void main() {
  vec2 p = v_wp.xz;
  float n1 = texture2D(u_noise, p * 0.05 + vec2(u_time * 0.01, u_time * 0.004)).g;
  float n2 = texture2D(u_noise, p * 0.17 - vec2(u_time * 0.02, -u_time * 0.013)).b;
  vec3 V = normalize(u_cam - v_wp);
  float fr = 0.25 + 0.55 * pow(1.0 - max(V.y, 0.0), 3.0);
  vec3 c = vec3(0.004, 0.01, 0.02);
  // the flames glint on the water
  for (int i = 0; i < 3; i++) {
    vec3 d = u_lp[i].xyz - v_wp; float dl = length(d);
    vec3 h = normalize(normalize(d) + V);
    c += u_lc[i].rgb * pow(max(h.y + (n2 - 0.5) * 0.08, 0.0), 300.0) * 2.0 * max(0.0, 1.0 - dl / (u_lp[i].w * 2.5));
  }
  float a = clamp(1.0 - fr * (0.75 + (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.35), 0.15, 0.95);
  gl_FragColor = vec4(mix(c, v_fog.rgb, v_fog.a * 0.7), mix(a, 1.0, v_fog.a));
}`,
  };

  // ---------- sky dome ----------
  S.sky = {
    layout: 'world',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig;
uniform mat4 u_vp; uniform vec3 u_cam;
varying vec3 v_dir;
void main() { v_dir = a_pos; vec4 p = u_vp * vec4(u_cam + a_pos * 9000.0, 1.0); gl_Position = p.xyww; }`,
    fs: `${TONE}
uniform vec3 u_zen; uniform vec3 u_hor; uniform vec3 u_town; uniform vec3 u_moonDisc; uniform vec3 u_aur; uniform float u_aurI; uniform float u_storm;
varying vec3 v_dir;
void main() {
  vec3 d = normalize(v_dir);
  float e = max(d.y, 0.0);
  vec3 c = mix(u_hor, u_zen, pow(e, 0.42));
  c += u_town * exp(-e * 7.0);
  float m = max(dot(d, u_moonDisc), 0.0);
  c += vec3(0.16, 0.19, 0.26) * (pow(m, 60.0) * 0.6 + pow(m, 8.0) * 0.12) * (1.0 - u_storm);
  c += u_aur * u_aurI * 0.5 * exp(-abs(e - 0.32) * 3.5) * (1.0 - u_storm);
  float md = dot(d, u_moonDisc);
  c = mix(c, vec3(0.95, 0.94, 0.86) * (0.8 + 0.2 * smoothstep(0.99978, 0.99993, md)), smoothstep(0.99972, 0.99978, md) * (1.0 - u_storm * 0.9));
  if (d.y < 0.0) c = mix(c, u_hor * 0.8, smoothstep(0.0, -0.1, d.y));
  c += (hash12(gl_FragCoord.xy) - 0.5) / 255.0 * 1.5;
  gl_FragColor = vec4(c, 1.0);
}`,
  };

  S.stars = {
    layout: 'pts',
    vs: `attribute vec3 a_pos; attribute vec4 a_aux;
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_time; uniform float u_px; uniform float u_k;
varying float v_b;
void main() {
  vec4 p = u_vp * vec4(u_cam + a_pos * 8000.0, 1.0);
  gl_Position = p.xyww;
  float tw = 0.7 + 0.3 * sin(u_time * (1.0 + a_aux.x * 4.0) + a_aux.x * 40.0);
  v_b = a_aux.z * tw * smoothstep(0.02, 0.2, a_pos.y) * u_k;
  gl_PointSize = (1.0 + a_aux.y * 2.2) * u_px;
}`,
    fs: `varying float v_b;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float a = max(0.0, 1.0 - dot(q, q)); gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * v_b * a * a, 0.0); }`,
  };

  // aurora curtains far away (as in FROSTLEKENE 2)
  S.aurora = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_time; uniform float u_aurI;
varying vec2 v_uv; varying vec4 v_col;
void main() {
  float w = sin(a_uv.x * 9.0 + u_time * 0.13 + a_aux.z) * 0.6 + sin(a_uv.x * 23.0 - u_time * 0.21 + a_aux.z * 2.0) * 0.25;
  vec3 p = a_pos + vec3(a_aux.x, 0.0, a_aux.y) * w * 420.0;
  vec4 c = u_vp * vec4(u_cam * 0.97 + p, 1.0);
  gl_Position = c.xyww;
  v_uv = a_uv; v_col = a_col * a_aux.w * u_aurI;
}`,
    fs: `uniform sampler2D u_noise; uniform float u_time;
varying vec2 v_uv; varying vec4 v_col;
void main() {
  float u = v_uv.x, v = v_uv.y;
  float r1 = texture2D(u_noise, vec2(u * 6.0 + u_time * 0.006, 0.31)).r;
  float r2 = texture2D(u_noise, vec2(u * 1.3 - u_time * 0.004, 0.71)).g;
  float r3 = texture2D(u_noise, vec2(u * 19.0 + u_time * 0.03, 0.53)).b;
  float rays = pow(r1, 2.2) * 2.4 * (0.25 + r2 * 1.2) * (0.6 + 0.8 * r3);
  float vert = smoothstep(0.0, 0.05, v) * exp(-v * 3.0) * (0.55 + 0.45 * smoothstep(0.25, 0.0, v));
  vec3 green = vec3(0.15, 1.0, 0.45), purple = vec3(0.55, 0.2, 0.85), pink = vec3(1.0, 0.25, 0.45);
  vec3 col = mix(green, purple, smoothstep(0.3, 0.95, v)) + pink * smoothstep(0.05, 0.0, v) * 0.8;
  float ends = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u);
  gl_FragColor = vec4(min(col * rays * vert * ends * v_col.a * v_col.rgb, vec3(0.55)), 0.0);
}`,
  };

  // falling snow around the camera, lit by the flames when close
  S.snowfall = {
    layout: 'pts',
    vs: `attribute vec3 a_pos; attribute vec4 a_aux;
uniform mat4 u_vp; uniform vec3 u_cam; uniform vec3 u_ctr; uniform float u_time; uniform vec3 u_wind; uniform float u_box; uniform float u_size; uniform float u_amb; uniform float u_fall;
uniform vec4 u_lp[3]; uniform vec4 u_lc[3];
varying float v_b; varying vec3 v_c;
void main() {
  float t = u_time;
  vec3 drift = vec3(sin(t * 0.9 + a_aux.x * 30.0) * 0.35, -u_fall * (0.75 + a_aux.y * 0.5), cos(t * 0.7 + a_aux.x * 17.0) * 0.35);
  vec3 p = a_pos * u_box + (u_wind + drift) * t;
  p = mod(p - u_ctr + u_box * 0.5, u_box) - u_box * 0.5 + u_ctr;
  vec3 c = vec3(u_amb);
  for (int i = 0; i < 3; i++) { float dl = length(p - u_lp[i].xyz); c += u_lc[i].rgb * max(0.0, 1.0 - dl / u_lp[i].w) * 0.5; }
  vec4 cp = u_vp * vec4(p, 1.0);
  gl_Position = cp;
  float dd = length(p - u_cam);
  gl_PointSize = clamp(u_size * (0.5 + a_aux.y) / max(cp.w, 0.5), 1.0, 20.0);
  v_b = smoothstep(1.0, 4.0, dd) * (0.5 + a_aux.z);
  v_c = c;
}`,
    fs: `varying float v_b; varying vec3 v_c;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float a = max(0.0, 1.0 - dot(q, q)); gl_FragColor = vec4(v_c * v_b * a, 0.0); }`,
  };

  // glows around lights (billboards; cheap bloom). a_aux: min size, size per distance, flicker, phase
  S.glow = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_view; uniform mat4 u_proj; uniform float u_time; uniform float u_pxw; uniform float u_k; uniform float u_fogS; uniform float u_fogD;
varying vec2 v_uv; varying vec4 v_col;
void main() {
  vec4 c = u_view * vec4(a_pos, 1.0);
  float dist = -c.z;
  float haze = exp(-max(-a_pos.z - u_fogS, 0.0) * u_fogD * 0.18);
  float size = max(a_aux.x, dist * u_pxw * a_aux.y);
  float fl = 1.0 + a_aux.z * (0.5 * sin(u_time * 3.1 + a_aux.w * 40.0) + 0.25 * sin(u_time * 7.3 + a_aux.w * 13.0));
  c.xy += a_uv * size;
  c.xyz *= 1.0 - min(0.5, 1.0 / max(dist, 1.0));
  gl_Position = u_proj * c;
  v_uv = a_uv; v_col = a_col * fl * u_k * haze;
}`,
    fs: `varying vec2 v_uv; varying vec4 v_col;
void main() {
  float r2 = dot(v_uv, v_uv);
  float a = exp(-r2 * 5.0) * 0.5 + exp(-r2 * 36.0) * 1.2;
  gl_FragColor = vec4(v_col.rgb * v_col.a * a, 0.0);
}`,
  };

  // particles (flames, steam, snow puffs, sparks, confetti, fireworks): kind 0 soft disc, 1 glow
  S.part = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp; uniform float u_px;
varying vec4 v_col; varying float v_k;
void main() {
  vec4 c = u_vp * vec4(a_pos, 1.0);
  gl_Position = c;
  gl_PointSize = clamp(a_aux.x * u_px / max(c.w, 0.3), 1.0, 96.0);
  v_col = a_col * a_aux.y; v_k = a_aux.z;
}`,
    fs: `varying vec4 v_col; varying float v_k;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q);
  float a = v_k > 0.5 ? exp(-r2 * 4.0) + exp(-r2 * 30.0) * 0.8 : max(0.0, 1.0 - r2) * (0.6 + 0.4 * (1.0 - r2));
  gl_FragColor = vec4(v_col.rgb * v_col.a * a, 0.0);
}`,
  };

  // a soft dark blot under the sleigh (multiplied onto what is below)
  S.shade = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp; varying vec2 v_uv; varying float v_a;
void main() { v_uv = a_uv; v_a = a_col.a; gl_Position = u_vp * vec4(a_pos, 1.0); }`,
    fs: `varying vec2 v_uv; varying float v_a;
void main() { float r = dot(v_uv, v_uv); float s = exp(-r * 3.0) * v_a; gl_FragColor = vec4(vec3(1.0 - s), 1.0); }`,
  };

  // light columns over the places a load is going (and the hidden stars): additive, fading upwards, pulsing
  S.beacon = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp; uniform float u_time; uniform vec4 u_at;
varying vec2 v_uv; varying vec4 v_col; varying float v_ph;
void main() { v_uv = a_uv; v_col = a_col; v_ph = a_aux.x; gl_Position = u_vp * vec4(u_at.xyz + a_pos * u_at.w, 1.0); }`,
    fs: `uniform float u_time; uniform float u_a; uniform vec3 u_col;
varying vec2 v_uv; varying vec4 v_col; varying float v_ph;
void main() {
  float x = abs(v_uv.x * 2.0 - 1.0), y = v_uv.y;
  float core = exp(-x * x * 18.0) + exp(-x * x * 3.0) * 0.35;
  float rise = fract(y * 3.0 - u_time * 0.6 + v_ph);
  float a = core * pow(1.0 - y, 1.6) * (0.75 + 0.25 * sin(u_time * 3.0 + v_ph * 6.0)) * (0.8 + 0.2 * smoothstep(0.0, 0.3, rise));
  gl_FragColor = vec4(u_col * a * v_col.a * u_a, 0.0);
}`,
  };
})();
