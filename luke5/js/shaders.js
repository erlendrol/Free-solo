'use strict';
/* SHADERS — every program the renderer uses. Lighting philosophy (cheap on a phone GPU): static floodlight light is
   baked per vertex at build time; the vertex shader adds moon + sky ambient and the fog (with a warm glow over the
   venue), the fragment shader mostly tone-maps. Only the hill snow does per-pixel work (sparkle, lines, the jumper's
   soft shadows), and the additive passes (beams, glows, aurora, snowfall) are simple. */
(function () {
  const G = window.G;
  const S = (G.SHADERS = {});

  // shared bits
  const SCENE_VS = `
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_time;
uniform vec3 u_moonDir; uniform vec3 u_moonCol; uniform vec3 u_skyCol; uniform vec3 u_gndCol;
uniform float u_flood; uniform float u_emis; uniform float u_fogD; uniform float u_fogH;
uniform vec4 u_glowC; uniform vec3 u_glowCol; uniform vec3 u_fogCol;
vec4 fogOf(vec3 p) {
  float d = distance(p, u_cam);
  // thicker in the valley (height fog) and a warm glow in the haze over the floodlit venue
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

  // ---------- world (static geometry with baked light) ----------
  S.world = {
    layout: 'world',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig;
${SCENE_VS}
varying vec3 v_col; varying vec4 v_fog;
void main() {
  vec3 n = a_nrm.xyz;
  vec3 L = ambient(n, a_lig.a) + a_lig.rgb * (4.0 * u_flood);
  v_col = a_col.rgb * L + a_col.rgb * a_col.a * (5.0 * u_emis);
  v_fog = fogOf(a_pos);
  gl_Position = u_vp * vec4(a_pos, 1.0);
}`,
    fs: `${TONE}
varying vec3 v_col; varying vec4 v_fog;
void main() { gl_FragColor = vec4(mix(tone(v_col), v_fog.rgb, v_fog.a), 1.0); }`,
  };

  // ---------- the hill snow ----------
  S.snow = {
    layout: 'snow',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig; attribute vec4 a_aux;
${SCENE_VS}
uniform mat4 u_sh0; uniform mat4 u_sh1;
varying vec3 v_amb; varying vec3 v_fl; varying vec4 v_fog; varying vec4 v_aux; varying vec3 v_wp; varying vec4 v_sh; varying vec3 v_alb;
void main() {
  vec3 n = a_nrm.xyz;
  v_alb = a_col.rgb;
  v_amb = ambient(n, a_lig.a);
  v_fl = a_lig.rgb * (4.0 * u_flood);
  v_fog = fogOf(a_pos);
  v_aux = a_aux; v_wp = a_pos;
  vec4 s0 = u_sh0 * vec4(a_pos, 1.0), s1 = u_sh1 * vec4(a_pos, 1.0);
  v_sh = vec4(s0.xy * 0.5 + 0.5, s1.xy * 0.5 + 0.5);
  gl_Position = u_vp * vec4(a_pos, 1.0);
}`,
    fs: `${TONE}
uniform sampler2D u_noise; uniform sampler2D u_shadow;
uniform vec3 u_cam; uniform float u_time;
uniform vec4 u_lines;    // K, HS, line to beat (0 = none), hill record
uniform vec4 u_lineA;    // alpha of: K/HS marks, beat line, record line, the jumper's landing mark (d)
uniform float u_shOn; uniform float u_mark; uniform vec4 u_lines2;
varying vec3 v_amb; varying vec3 v_fl; varying vec4 v_fog; varying vec4 v_aux; varying vec3 v_wp; varying vec4 v_sh; varying vec3 v_alb;
float band(float d, float at, float w, float aa) { return 1.0 - smoothstep(w, w + aa, abs(d - at)); }
void main() {
  float d = v_aux.x, z = v_aux.y, hw = max(1.0, v_aux.z), groom = v_aux.w;
  vec2 uv = v_wp.xz;
  float n1 = texture2D(u_noise, uv * 0.045).r, n2 = texture2D(u_noise, uv * 0.41).g, n3 = texture2D(u_noise, uv * 2.3).b;
  float alb = 0.84 + 0.07 * n1 + 0.05 * n2 + 0.03 * n3;
  // grooming: wide lanes along the fall line and a fine corduroy
  float lane = abs(fract(z / 4.6 + 0.5 * n1) - 0.5) * 2.0;
  alb *= 1.0 - groom * (0.03 * smoothstep(0.78, 0.98, lane) + 0.025 * (0.5 + 0.5 * sin(z * 19.0 + n2 * 2.0)));
  // the jumper's soft shadows from the two strongest floodlights
  float s0 = 0.0, s1 = 0.0;
  if (u_shOn > 0.5) {
    vec2 a = v_sh.xy, b = v_sh.zw;
    if (a.x > 0.0 && a.x < 1.0 && a.y > 0.0 && a.y < 1.0) s0 = texture2D(u_shadow, a).r;
    if (b.x > 0.0 && b.x < 1.0 && b.y > 0.0 && b.y < 1.0) s1 = texture2D(u_shadow, b).g;
  }
  vec3 fl = v_fl * (1.0 - 0.62 * s0 - 0.28 * s1);
  vec3 col = v_alb * alb * (v_amb + fl);
  // glitter: tiny facets that catch the light, changing as the view moves
  vec3 V = normalize(u_cam - v_wp);
  vec2 gp = v_wp.xz * 11.0, cell = floor(gp);
  float h = hash12(cell + floor(V.xz * 7.0 + V.y * 5.0));
  float dot2 = length(fract(gp) - 0.5 - (vec2(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5) * 0.6);
  float lum = dot(fl, vec3(0.33)) + 0.06;
  col += smoothstep(0.986, 1.0, h) * (1.0 - smoothstep(0.05, 0.12, dot2)) * lum * 3.0 * vec3(1.0, 0.98, 0.94) * (1.0 - v_fog.a);
  vec3 c = tone(col);
#ifdef DERIV
  float aa = max(fwidth(d), 0.02) * 1.2;
#else
  float aa = 0.12;
#endif
  float edge = abs(z) / hw;
  // painted marks: K (red) and HS (blue) lines across, 5/10 m ticks at the edges of the landing area
  if (d > u_lines.x * 0.45 && d < u_lines.y + 12.0) {
    float tick = band(mod(d + 2.5, 5.0), 2.5, 0.06, aa) * smoothstep(0.86, 0.9, edge) * (1.0 - smoothstep(0.985, 1.0, edge));
    float tick10 = band(mod(d + 5.0, 10.0), 5.0, 0.1, aa) * smoothstep(0.78, 0.82, edge);
    c = mix(c, vec3(0.18, 0.32, 0.65), max(tick, tick10) * 0.65 * u_lineA.x);
  }
  float k = band(d, u_lines.x, 0.18, aa) * u_lineA.x, hs = band(d, u_lines.y, 0.12, aa) * u_lineA.x;
  c = mix(c, vec3(0.85, 0.12, 0.1), k * 0.85);
  c = mix(c, vec3(0.15, 0.3, 0.85), hs * 0.8 * step(0.0, 1.0 - edge));
  // the big round numbers on the flying hill (150, 250): ice-white lines across
  if (u_lines2.z > 0.0) { float e2 = max(band(d, u_lines2.x, 0.11, aa), band(d, u_lines2.y, 0.11, aa)); c = mix(c, vec3(0.55, 0.85, 1.0), e2 * u_lines2.z * 0.8); }
  // hill record (gold) and the TV line to beat (green laser, pulsing glow)
  if (u_lines.w > 0.0) { float r = band(d, u_lines.w, 0.07, aa); c = mix(c, vec3(1.0, 0.78, 0.25), r * u_lineA.z); }
  if (u_lines.z > 0.0) {
    float bl = band(d, u_lines.z, 0.09, aa);
    float glow = exp(-abs(d - u_lines.z) * 1.6) * (0.55 + 0.25 * sin(u_time * 5.0));
    c = mix(c, vec3(0.2, 1.0, 0.45), bl * u_lineA.y);
    c += vec3(0.05, 0.6, 0.22) * glow * 0.35 * u_lineA.y;
  }
  // where the jumper landed: a short bright mark in the snow
  if (u_lineA.w > 0.0) c = mix(c, vec3(1.0, 0.95, 0.7), band(d, u_mark, 0.05, aa) * u_lineA.w * (1.0 - smoothstep(0.55, 0.6, edge)));
  gl_FragColor = vec4(mix(c, v_fog.rgb, v_fog.a), 1.0);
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
uniform vec3 u_zen; uniform vec3 u_hor; uniform vec3 u_town; uniform vec3 u_townDir; uniform vec3 u_moonDir; uniform vec3 u_aur; uniform float u_aurI;
varying vec3 v_dir;
void main() {
  vec3 d = normalize(v_dir);
  float e = max(d.y, 0.0);
  vec3 c = mix(u_hor, u_zen, pow(e, 0.45));
  // light pollution from the town low in the sky, a halo around the moon, the aurora's glow
  float tw = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-4), u_townDir), 0.0);
  c += u_town * pow(tw, 6.0) * exp(-e * 9.0);
  float m = max(dot(d, u_moonDir), 0.0);
  c += vec3(0.16, 0.19, 0.26) * (pow(m, 60.0) * 0.6 + pow(m, 8.0) * 0.12);
  c += u_aur * u_aurI * 0.45 * smoothstep(-0.2, 0.6, d.z * -1.0 + 0.2) * exp(-abs(e - 0.3) * 4.0);
  // the moon: a small disc with a soft limb
  float md = dot(d, u_moonDir);
  c = mix(c, vec3(0.92, 0.92, 0.86) * (0.8 + 0.2 * smoothstep(0.99978, 0.99993, md)), smoothstep(0.99976, 0.9998, md));
  if (d.y < 0.0) c = mix(c, u_hor * 0.7, smoothstep(0.0, -0.08, d.y));
  c += (hash12(gl_FragCoord.xy) - 0.5) / 255.0 * 1.5;   // dither the dark gradient (no banding)
  gl_FragColor = vec4(c, 1.0);
}`,
  };

  // ---------- stars ----------
  S.stars = {
    layout: 'pts',
    vs: `attribute vec3 a_pos; attribute vec4 a_aux;
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_time; uniform float u_px;
varying float v_b;
void main() {
  vec4 p = u_vp * vec4(u_cam + a_pos * 8000.0, 1.0);
  gl_Position = p.xyww;
  float tw = 0.75 + 0.25 * sin(u_time * (1.0 + a_aux.x * 4.0) + a_aux.x * 40.0);
  v_b = a_aux.z * tw * smoothstep(0.0, 0.15, a_pos.y);
  gl_PointSize = (1.0 + a_aux.y * 2.2) * u_px;
}`,
    fs: `varying float v_b;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float a = max(0.0, 1.0 - dot(q, q)); gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * v_b * a * a, 0.0); }`,
  };

  // ---------- falling snow (points that wrap around the camera, bright inside the light beams) ----------
  S.snowfall = {
    layout: 'pts',
    vs: `attribute vec3 a_pos; attribute vec4 a_aux;
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_time; uniform vec3 u_wind; uniform float u_box; uniform float u_size;
uniform vec4 u_bp[6]; uniform vec4 u_bd[6]; uniform float u_amb; uniform float u_fall;
varying float v_b;
void main() {
  float t = u_time;
  vec3 drift = vec3(sin(t * 0.9 + a_aux.x * 30.0) * 0.35, -u_fall * (0.75 + a_aux.y * 0.5), cos(t * 0.7 + a_aux.x * 17.0) * 0.35);
  vec3 p = a_pos * u_box + (u_wind + drift) * t;
  p = mod(p - u_cam + u_box * 0.5, u_box) - u_box * 0.5 + u_cam;
  float b = u_amb;
  for (int i = 0; i < 6; i++) {
    vec3 l = p - u_bp[i].xyz;
    float dl = length(l);
    float c = dot(l / dl, u_bd[i].xyz);
    b += u_bp[i].w * smoothstep(u_bd[i].w, u_bd[i].w + 0.05, c) / (1.0 + dl * dl * 0.00025);
  }
  vec4 cp = u_vp * vec4(p, 1.0);
  gl_Position = cp;
  float dd = length(p - u_cam);
  gl_PointSize = clamp(u_size * (0.5 + a_aux.y) / max(cp.w, 0.5), 1.0, 22.0);
  v_b = b * smoothstep(0.6, 2.0, dd) * (1.0 - smoothstep(u_box * 0.35, u_box * 0.5, dd)) * (0.5 + a_aux.z);
}`,
    fs: `varying float v_b;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float a = max(0.0, 1.0 - dot(q, q)); gl_FragColor = vec4(vec3(1.0, 0.97, 0.92) * v_b * a, 0.0); }`,
  };

  // ---------- glows (billboards around light sources; cheap bloom) ----------
  S.glow = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_view; uniform mat4 u_proj; uniform float u_time; uniform float u_flood; uniform float u_emis; uniform float u_pxw;
varying vec2 v_uv; varying vec4 v_col; varying float v_k;
void main() {
  vec4 c = u_view * vec4(a_pos, 1.0);
  float dist = -c.z;
  // never smaller than a few pixels, so far lamps still bloom
  float size = max(a_aux.x, dist * u_pxw * a_aux.y);
  float on = a_aux.z < 0.5 ? u_flood : u_emis;
  float fl = 1.0 + 0.06 * sin(u_time * 23.0 + a_aux.w * 50.0);
  c.xy += a_uv * size;
  // pulled towards the camera a little so the glow is not cut by its own lamp housing
  c.xyz *= 1.0 - min(0.5, 1.5 / max(dist, 1.0));
  gl_Position = u_proj * c;
  v_uv = a_uv; v_col = a_col * on * fl; v_k = a_aux.z;
}`,
    fs: `varying vec2 v_uv; varying vec4 v_col; varying float v_k;
void main() {
  float r2 = dot(v_uv, v_uv);
  float a = exp(-r2 * 5.0) * 0.55 + exp(-r2 * 38.0) * 1.2;
  a += exp(-abs(v_uv.y) * 40.0) * exp(-abs(v_uv.x) * 3.0) * 0.35;   // a faint horizontal streak
  gl_FragColor = vec4(v_col.rgb * v_col.a * a, 0.0);
}`,
  };

  // ---------- floodlight beams (cones in the snowy air) ----------
  S.beam = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_flood;
varying vec2 v_uv; varying vec4 v_col; varying float v_edge;
void main() {
  vec3 v = normalize(u_cam - a_pos);
  v_edge = abs(dot(normalize(a_aux.xyz), v));
  v_uv = a_uv; v_col = vec4(a_col.rgb * a_aux.w * u_flood, 1.0);
  gl_Position = u_vp * vec4(a_pos, 1.0);
}`,
    fs: `uniform sampler2D u_noise; uniform float u_time;
varying vec2 v_uv; varying vec4 v_col; varying float v_edge;
void main() {
  float t = v_uv.y;
  float along = pow(1.0 - t, 1.5) * smoothstep(0.0, 0.03, t) + exp(-t * 25.0) * 0.5;
  float n = texture2D(u_noise, vec2(v_uv.x * 3.0 + u_time * 0.01, t * 2.0 - u_time * 0.05)).r;
  float a = pow(v_edge, 0.9) * along * (0.6 + 0.6 * n);
  gl_FragColor = vec4(v_col.rgb * a, 0.0);
}`,
  };

  // ---------- aurora (curtains far away) ----------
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
    fs: `uniform sampler2D u_noise; uniform float u_time; uniform float u_storm;
varying vec2 v_uv; varying vec4 v_col;
void main() {
  float u = v_uv.x, v = v_uv.y;
  float r1 = texture2D(u_noise, vec2(u * 6.0 + u_time * 0.006, 0.31)).r;
  float r2 = texture2D(u_noise, vec2(u * 1.3 - u_time * 0.004, 0.71)).g;
  float r3 = texture2D(u_noise, vec2(u * 19.0 + u_time * 0.02 * (1.0 + 3.0 * u_storm), 0.53)).b;
  float rays = pow(r1, 2.2) * 2.4 * (0.25 + r2 * 1.2) * (0.6 + 0.8 * r3);
  float vert = smoothstep(0.0, 0.05, v) * exp(-v * (3.2 - u_storm * 1.4)) * (0.55 + 0.45 * smoothstep(0.25, 0.0, v));
  vec3 green = vec3(0.15, 1.0, 0.45), purple = vec3(0.55, 0.2, 0.85), pink = vec3(1.0, 0.25, 0.45);
  vec3 col = mix(green, purple, smoothstep(0.3 - 0.2 * u_storm, 0.95, v)) + pink * (smoothstep(0.05, 0.0, v) * 0.8 + u_storm * 0.35 * smoothstep(0.2, 0.7, v));
  float ends = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u);
  vec3 o = col * rays * vert * ends * v_col.a * v_col.rgb;
  gl_FragColor = vec4(min(o, vec3(0.55)), 0.0);
}`,
  };

  // ---------- crowd ----------
  S.crowd = {
    layout: 'crowd',
    vs: `attribute vec3 a_pos; attribute vec2 a_off; attribute vec2 a_uv; attribute vec4 a_aux; attribute vec4 a_lig;
${SCENE_VS}
uniform float u_cheer; uniform float u_wave;
varying vec2 v_uv; varying vec3 v_l; varying vec4 v_fog;
void main() {
  float yaw = a_aux.z * 6.2832;
  vec3 right = vec3(cos(yaw), 0.0, sin(yaw));
  float ph = a_aux.x * 6.2832;
  // fans bob, and jump up and down when the crowd goes wild; a wave can roll along the stands
  float wave = u_wave > 0.0 ? max(0.0, 1.0 - abs(fract(a_pos.x * 0.004 - u_time * 0.35) - 0.5) * 8.0) * u_wave : 0.0;
  float cheer = clamp(u_cheer * (0.6 + 0.8 * a_aux.y) + wave, 0.0, 1.0);
  float bob = sin(u_time * 1.7 + ph) * 0.025 + max(0.0, sin(u_time * (8.0 + a_aux.y * 4.0) + ph)) * cheer * 0.22;
  vec3 p = a_pos + right * a_off.x + vec3(0.0, a_off.y + bob, 0.0);
  float up = step(0.55 - cheer * 0.5, fract(a_aux.y * 7.31 + 0.17)) * step(0.05, cheer);
  v_uv = a_uv + vec2(up * 0.5, 0.0);
  v_l = ambient(vec3(right.z, 0.3, -right.x), 1.0) * 1.3 + a_lig.rgb * (4.0 * u_flood);
  v_fog = fogOf(p);
  gl_Position = u_vp * vec4(p, 1.0);
}`,
    fs: `${TONE}
uniform sampler2D u_tex;
varying vec2 v_uv; varying vec3 v_l; varying vec4 v_fog;
void main() {
  vec4 t = texture2D(u_tex, v_uv);
  if (t.a < 0.5) discard;
  gl_FragColor = vec4(mix(tone(t.rgb * v_l), v_fog.rgb, v_fog.a), 1.0);
}`,
  };

  // ---------- the jumper (dynamic mesh, lit per frame by the lights around him) ----------
  S.jumper = {
    layout: 'world',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig;
${SCENE_VS}
uniform vec3 u_l0d; uniform vec3 u_l0c; uniform vec3 u_l1d; uniform vec3 u_l1c;
varying vec3 v_col; varying vec4 v_fog; varying vec3 v_n; varying vec3 v_v; varying float v_gloss;
void main() {
  vec3 n = normalize(a_nrm.xyz);
  vec3 L = ambient(n, 1.0) * 1.2 + u_l0c * max(dot(n, u_l0d), 0.0) + u_l1c * max(dot(n, u_l1d), 0.0) * 0.8
         + (u_l0c + u_l1c) * 0.12;
  v_col = a_col.rgb * L + a_col.rgb * a_col.a * 4.0;
  v_n = n; v_v = normalize(u_cam - a_pos); v_gloss = a_lig.r;
  v_fog = fogOf(a_pos);
  gl_Position = u_vp * vec4(a_pos, 1.0);
}`,
    fs: `${TONE}
uniform vec3 u_l0d; uniform vec3 u_l0c; uniform float u_ghost;
varying vec3 v_col; varying vec4 v_fog; varying vec3 v_n; varying vec3 v_v; varying float v_gloss;
void main() {
  vec3 n = normalize(v_n), v = normalize(v_v);
  vec3 h = normalize(u_l0d + v);
  float sp = pow(max(dot(n, h), 0.0), 40.0) * v_gloss * 2.5;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.25;
  vec3 c = tone(v_col + u_l0c * sp + (u_l0c * 0.3 + vec3(0.05, 0.08, 0.12)) * rim);
  if (u_ghost > 0.0) { gl_FragColor = vec4(vec3(0.35, 0.8, 1.0) * (0.25 + rim * 3.0) * u_ghost, 0.0); return; }
  gl_FragColor = vec4(mix(c, v_fog.rgb, v_fog.a), 1.0);
}`,
  };

  // ---------- shadow mask (the jumper seen from a floodlight, white on black) ----------
  S.shadowMask = {
    layout: 'world',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig;
uniform mat4 u_lm;
void main() { gl_Position = u_lm * vec4(a_pos, 1.0); }`,
    fs: `uniform vec4 u_c; void main() { gl_FragColor = u_c; }`,
  };

  // ---------- particles (snow spray, fireworks, camera flashes) ----------
  S.part = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp; uniform float u_px;
varying vec4 v_col; varying float v_k;
void main() {
  vec4 c = u_vp * vec4(a_pos, 1.0);
  gl_Position = c;
  gl_PointSize = clamp(a_aux.x * u_px / max(c.w, 0.3), 1.0, 64.0);
  v_col = a_col * a_aux.y; v_k = a_aux.z;
}`,
    fs: `varying vec4 v_col; varying float v_k;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q);
  float a = v_k > 0.5 ? exp(-r2 * 4.0) + exp(-r2 * 30.0) : max(0.0, 1.0 - r2);
  gl_FragColor = vec4(v_col.rgb * v_col.a * a, 0.0);
}`,
  };

  // ---------- flat UI-like quads in the world (score board texture, banners: textured, lit) ----------
  S.tex = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
${SCENE_VS}
varying vec2 v_uv; varying vec4 v_col; varying vec4 v_fog; varying float v_em;
void main() {
  v_uv = a_uv; v_col = a_col; v_em = a_aux.x;
  v_fog = fogOf(a_pos);
  gl_Position = u_vp * vec4(a_pos, 1.0);
}`,
    fs: `${TONE}
uniform sampler2D u_tex; uniform float u_emis; uniform float u_flood;
varying vec2 v_uv; varying vec4 v_col; varying vec4 v_fog; varying float v_em;
void main() {
  vec4 t = texture2D(u_tex, v_uv);
  if (t.a < 0.4) discard;
  vec3 c = t.rgb * v_col.rgb * (v_em > 0.5 ? 1.6 * u_emis + 0.05 : 0.15 + 1.6 * u_flood * v_col.a);
  gl_FragColor = vec4(mix(tone(c), v_fog.rgb, v_fog.a), 1.0);
}`,
  };
})();
