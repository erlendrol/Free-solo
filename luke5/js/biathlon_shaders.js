'use strict';
/* SKISKYTING — shader programs (own copies, adapted from the house engine's shaders.js so this event does not move
   when the ski-jump renderer changes). Same lighting philosophy: floodlight light baked per vertex at build time,
   moon + sky ambient and fog in the vertex shader, tone mapping in the fragment shader. Per-pixel work only on the
   trail snow (groomed corduroy, skating marks, classic tracks, glitter), in the additive passes and in the sight.
   Dynamic things (skiers, flags, target flaps, the elk) carry light computed on the CPU per vertex. */
(function () {
  const G = window.G;
  const S = (G.BI_SHADERS = {});

  const SCENE_VS = `
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_time;
uniform vec3 u_moonDir; uniform vec3 u_moonCol; uniform vec3 u_skyCol; uniform vec3 u_gndCol;
uniform float u_flood; uniform float u_emis; uniform float u_fogD; uniform float u_fogH;
uniform vec4 u_glowC; uniform vec3 u_glowCol; uniform vec3 u_fogCol;
vec4 fogOf(vec3 p) {
  float d = distance(p, u_cam);
  float h = exp(-max(0.0, p.y - u_fogH) * 0.02);
  float f = 1.0 - exp(-d * u_fogD * (0.6 + 0.8 * h));
  float g = exp(-length(p.xz - u_glowC.xz) / u_glowC.w) * u_flood;
  return vec4(u_fogCol + u_glowCol * g, f);
}
vec3 ambient(vec3 n, float sky) {
  return mix(u_gndCol, u_skyCol, 0.5 + 0.5 * n.y) * sky + u_moonCol * max(dot(n, u_moonDir), 0.0) * (0.35 + 0.65 * sky);
}`;
  const TONE = `vec3 tone(vec3 c) { return vec3(1.0) - exp(-c * 1.3); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`;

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

  // the trail and the stadium snow: aux = (s along the path, lateral offset, half width, kind)
  // kind 0 = forest trail, 1 = stadium lanes, 2 = untouched snow (range field), 3 = penalty loop
  S.trail = {
    layout: 'snow',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig; attribute vec4 a_aux;
${SCENE_VS}
varying vec3 v_amb; varying vec3 v_fl; varying vec4 v_fog; varying vec4 v_aux; varying vec3 v_wp; varying vec3 v_alb;
void main() {
  vec3 n = a_nrm.xyz;
  v_alb = a_col.rgb;
  v_amb = ambient(n, a_lig.a);
  v_fl = a_lig.rgb * (4.0 * u_flood);
  v_fog = fogOf(a_pos);
  v_aux = a_aux; v_wp = a_pos;
  gl_Position = u_vp * vec4(a_pos, 1.0);
}`,
    fs: `${TONE}
uniform sampler2D u_noise; uniform vec3 u_cam; uniform float u_detail;
varying vec3 v_amb; varying vec3 v_fl; varying vec4 v_fog; varying vec4 v_aux; varying vec3 v_wp; varying vec3 v_alb;
float line(float x, float w, float aa) { return 1.0 - smoothstep(w, w + aa, abs(x)); }
void main() {
  float s = v_aux.x, z = v_aux.y, hw = max(0.5, v_aux.z), kind = v_aux.w;
  vec2 uv = v_wp.xz;
  float n1 = texture2D(u_noise, uv * 0.05).r, n2 = texture2D(u_noise, uv * 0.37).g, n3 = texture2D(u_noise, uv * 2.1).b;
  float alb = 0.86 + 0.06 * n1 + 0.05 * n2 + 0.03 * n3;
  float edge = abs(z) / hw;
#ifdef DERIV
  float aa = max(fwidth(z), 0.004) * 1.5;
  float aas = max(fwidth(s), 0.004) * 1.5;
#else
  float aa = 0.03; float aas = 0.03;
#endif
  float groom = 1.0 - step(1.0, edge);
  if (kind < 2.5 && kind > 1.5) groom = 0.0;
  // groomed corduroy along the trail
  float cord = 0.5 + 0.5 * sin(z * 52.0 + n2 * 1.5);
  alb *= 1.0 - groom * 0.045 * cord * u_detail;
  // skating marks: long diagonal ski edges in a V (left and right ski), several skiers' worth, mostly mid-trail
  if (u_detail > 0.5 && groom > 0.5 && kind < 0.5) {
    float m = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float off = fi * 1.37 + n1 * 0.6;
      float a = 0.28 + 0.05 * fi;
      float l1 = fract((s - z / a) / (2.6 + fi * 0.4) + off * 0.31);
      float l2 = fract((s + z / a) / (2.6 + fi * 0.4) + off * 0.53);
      float c1 = line(l1 - 0.5, 0.004, aas * 0.4) * step(0.0, z + 0.2) * smoothstep(1.8, 0.4, abs(z - 0.7 + fi * 0.3));
      float c2 = line(l2 - 0.5, 0.004, aas * 0.4) * step(z - 0.2, 0.0) * smoothstep(1.8, 0.4, abs(z + 0.7 - fi * 0.3));
      m = max(m, max(c1, c2) * (0.55 + 0.45 * n3));
    }
    alb *= 1.0 - m * 0.16;
  }
  // classic tracks: two grooves near the left edge of the forest trail
  if (kind < 0.5) {
    float ct = line(z + hw - 1.05, 0.045, aa) + line(z + hw - 1.27, 0.045, aa);
    alb *= 1.0 - ct * 0.22;
  }
  // stadium: lane lines (blue) every 3.5 m across the wide groomed field
  if (kind > 0.5 && kind < 1.5) {
    float ln = line(fract(z / 3.5 + 0.5) - 0.5, 0.008, aa / 3.5) * u_detail;
    alb *= 1.0 - ln * 0.08;
  }
  vec3 col = v_alb * alb * (v_amb + v_fl);
  // glitter that changes as the view moves
  vec3 V = normalize(u_cam - v_wp);
  vec2 cell = floor(v_wp.xz * 34.0);
  float h = hash12(cell + floor(V.xz * 9.0 + V.y * 6.0));
  float lum = dot(v_fl, vec3(0.33)) + 0.03;
  float near = 1.0 - smoothstep(4.0, 22.0, distance(u_cam, v_wp));
  col += smoothstep(0.994, 1.0, h) * lum * 3.0 * vec3(1.0, 0.98, 0.94) * (1.0 - v_fog.a) * near;
  vec3 c = tone(col);
  gl_FragColor = vec4(mix(c, v_fog.rgb, v_fog.a), 1.0);
}`,
  };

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
  float tw = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-4), u_townDir), 0.0);
  c += u_town * pow(tw, 6.0) * exp(-e * 9.0);
  float m = max(dot(d, u_moonDir), 0.0);
  c += vec3(0.16, 0.19, 0.26) * (pow(m, 60.0) * 0.6 + pow(m, 8.0) * 0.12);
  c += u_aur * u_aurI * 0.45 * smoothstep(-0.2, 0.6, -d.z + 0.2) * exp(-abs(e - 0.3) * 4.0);
  float md = dot(d, u_moonDir);
  c = mix(c, vec3(0.92, 0.92, 0.86) * (0.8 + 0.2 * smoothstep(0.99978, 0.99993, md)), smoothstep(0.99976, 0.9998, md));
  if (d.y < 0.0) c = mix(c, u_hor * 0.7, smoothstep(0.0, -0.08, d.y));
  c += (hash12(gl_FragCoord.xy) - 0.5) / 255.0 * 1.5;
  gl_FragColor = vec4(c, 1.0);
}`,
  };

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
    b += u_bp[i].w * smoothstep(u_bd[i].w, u_bd[i].w + 0.05, c) / (1.0 + dl * dl * 0.004);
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

  S.glow = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_view; uniform mat4 u_proj; uniform float u_time; uniform float u_flood; uniform float u_emis; uniform float u_pxw;
varying vec2 v_uv; varying vec4 v_col;
void main() {
  vec4 c = u_view * vec4(a_pos, 1.0);
  float dist = -c.z;
  float size = max(a_aux.x, dist * u_pxw * a_aux.y);
  float on = a_aux.z < 0.5 ? u_flood : u_emis;
  float fl = a_aux.z > 1.5 ? 0.75 + 0.25 * sin(u_time * 17.0 + a_aux.w * 50.0) * sin(u_time * 7.3 + a_aux.w * 9.0) : 1.0 + 0.05 * sin(u_time * 23.0 + a_aux.w * 50.0);
  c.xy += a_uv * size;
  c.xyz *= 1.0 - min(0.5, 1.5 / max(dist, 1.0));
  gl_Position = u_proj * c;
  v_uv = a_uv; v_col = a_col * on * fl;
}`,
    fs: `varying vec2 v_uv; varying vec4 v_col;
void main() {
  float r2 = dot(v_uv, v_uv);
  float a = exp(-r2 * 5.0) * 0.55 + exp(-r2 * 38.0) * 1.2;
  a += exp(-abs(v_uv.y) * 40.0) * exp(-abs(v_uv.x) * 3.0) * 0.3;
  gl_FragColor = vec4(v_col.rgb * v_col.a * a, 0.0);
}`,
  };

  S.beam = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_flood;
varying vec2 v_uv; varying vec4 v_col; varying float v_edge;
void main() {
  vec3 v = normalize(u_cam - a_pos);
  v_edge = abs(dot(normalize(a_aux.xyz), v));
  // a cone seen from inside (or right next to it) would fill the screen: fade what is close to the camera
  float near = smoothstep(2.0, 9.0, distance(u_cam, a_pos));
  v_uv = a_uv; v_col = vec4(a_col.rgb * a_aux.w * u_flood * near, 1.0);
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

  S.aurora = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp; uniform vec3 u_cam; uniform float u_time; uniform float u_aurI; uniform float u_storm;
varying vec2 v_uv; varying vec4 v_col;
void main() {
  float sp = 1.0 + u_storm * 2.5;
  float w = sin(a_uv.x * 9.0 + u_time * 0.13 * sp + a_aux.z) * 0.6 + sin(a_uv.x * 23.0 - u_time * 0.21 * sp + a_aux.z * 2.0) * 0.25;
  vec3 p = a_pos + vec3(a_aux.x, 0.0, a_aux.y) * w * (420.0 + 300.0 * u_storm);
  vec4 c = u_vp * vec4(u_cam * 0.97 + p, 1.0);
  gl_Position = c.xyww;
  v_uv = a_uv; v_col = a_col * a_aux.w * u_aurI;
}`,
    fs: `uniform sampler2D u_noise; uniform float u_time; uniform float u_storm;
varying vec2 v_uv; varying vec4 v_col;
void main() {
  float u = v_uv.x, v = v_uv.y;
  float r1 = texture2D(u_noise, vec2(u * 6.0 + u_time * 0.006 * (1.0 + 4.0 * u_storm), 0.31)).r;
  float r2 = texture2D(u_noise, vec2(u * 1.3 - u_time * 0.004, 0.71)).g;
  float r3 = texture2D(u_noise, vec2(u * 19.0 + u_time * 0.02 * (1.0 + 3.0 * u_storm), 0.53)).b;
  float rays = pow(r1, 2.2) * 2.4 * (0.25 + r2 * 1.2) * (0.6 + 0.8 * r3);
  float vert = smoothstep(0.0, 0.05, v) * exp(-v * (3.2 - u_storm * 1.4)) * (0.55 + 0.45 * smoothstep(0.25, 0.0, v));
  vec3 green = vec3(0.15, 1.0, 0.45), purple = vec3(0.55, 0.2, 0.85), pink = vec3(1.0, 0.25, 0.45);
  vec3 col = mix(green, purple, smoothstep(0.3, 0.95, v)) + pink * smoothstep(0.05, 0.0, v) * (0.8 + u_storm);
  float ends = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u);
  gl_FragColor = vec4(col * rays * vert * ends * v_col.a * v_col.rgb, 0.0);
}`,
  };

  S.crowd = {
    layout: 'crowd',
    vs: `attribute vec3 a_pos; attribute vec2 a_off; attribute vec2 a_uv; attribute vec4 a_aux; attribute vec4 a_lig;
${SCENE_VS}
uniform float u_cheer;
varying vec2 v_uv; varying vec3 v_l; varying vec4 v_fog;
void main() {
  float yaw = a_aux.z * 6.2832;
  vec3 right = vec3(cos(yaw), 0.0, sin(yaw));
  float ph = a_aux.x * 6.2832;
  float cheer = clamp(u_cheer * (0.6 + 0.8 * a_aux.y), 0.0, 1.0);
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

  // dynamic objects: light per vertex from the CPU (a_lig.rgb x 4), a_lig.a = gloss; emissive in a_col.a
  S.dyn = {
    layout: 'world',
    vs: `attribute vec3 a_pos; attribute vec4 a_nrm; attribute vec4 a_col; attribute vec4 a_lig;
${SCENE_VS}
varying vec3 v_col; varying vec4 v_fog; varying vec3 v_n; varying vec3 v_v; varying float v_gloss; varying vec3 v_l;
void main() {
  vec3 n = normalize(a_nrm.xyz);
  v_l = a_lig.rgb * 4.0;
  v_col = a_col.rgb * v_l + a_col.rgb * a_col.a * 3.5;
  v_n = n; v_v = normalize(u_cam - a_pos); v_gloss = a_lig.a;
  v_fog = fogOf(a_pos);
  gl_Position = u_vp * vec4(a_pos, 1.0);
}`,
    fs: `${TONE}
varying vec3 v_col; varying vec4 v_fog; varying vec3 v_n; varying vec3 v_v; varying float v_gloss; varying vec3 v_l;
void main() {
  vec3 n = normalize(v_n), v = normalize(v_v);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  float sp = pow(max(dot(reflect(-v, n), vec3(0.0, 0.8, 0.0) + v * 0.2), 0.0), 24.0) * v_gloss;
  vec3 c = tone(v_col + v_l * (rim * 0.18 + sp * 0.6) + vec3(0.03, 0.05, 0.08) * rim);
  gl_FragColor = vec4(mix(c, v_fog.rgb, v_fog.a), 1.0);
}`,
  };

  // soft blob shadows (multiplied onto the snow): uv in [-1, 1], a_col.a = darkness
  S.shade = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
uniform mat4 u_vp;
varying vec2 v_uv; varying float v_k;
void main() { v_uv = a_uv; v_k = a_col.a; gl_Position = u_vp * vec4(a_pos, 1.0); }`,
    fs: `varying vec2 v_uv; varying float v_k;
void main() { float r = dot(v_uv, v_uv); float a = exp(-r * 2.6) * smoothstep(1.0, 0.7, r) * v_k; gl_FragColor = vec4(vec3(1.0 - a), 1.0); }`,
  };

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
  float a = v_k > 1.5 ? exp(-r2 * 2.5) * 0.6 : v_k > 0.5 ? exp(-r2 * 4.0) + exp(-r2 * 30.0) : max(0.0, 1.0 - r2);
  gl_FragColor = vec4(v_col.rgb * v_col.a * a, 0.0);
}`,
  };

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
  vec3 c = t.rgb * v_col.rgb * (v_em > 0.5 ? 1.6 * u_emis + 0.05 : 0.12 + 1.6 * u_flood * v_col.a);
  gl_FragColor = vec4(mix(tone(c), v_fog.rgb, v_fog.a), 1.0);
}`,
  };

  // the view through the rear sight: a dark tube with a round aperture, the front ring (a black annulus) where the
  // barrel points, a little lens vignette and dust. Positions are NDC; everything in pixels via u_res.
  S.sight = {
    layout: 'fx',
    vs: `attribute vec3 a_pos; attribute vec2 a_uv; attribute vec4 a_col; attribute vec4 a_aux;
varying vec2 v_uv;
void main() { v_uv = a_uv; gl_Position = vec4(a_pos.xy, 0.0, 1.0); }`,
    fs: `uniform vec2 u_res; uniform vec2 u_c; uniform float u_ap; uniform vec2 u_ring; uniform float u_k; uniform vec2 u_eye; uniform float u_time;
varying vec2 v_uv;
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec2 px = v_uv * u_res;
  // the rear aperture (eye a little off centre = the tunnel shifts)
  float dA = length(px - u_c - u_eye);
  float ap = smoothstep(u_ap, u_ap * 0.9, dA);
  // the front sight tube: a dark soft ring just outside the front ring
  float d = length(px - u_c);
  float ring = smoothstep(u_ring.x - 1.2, u_ring.x + 0.6, d) * (1.0 - smoothstep(u_ring.y - 0.6, u_ring.y + 1.2, d));
  float tube = smoothstep(u_ring.y, u_ring.y + 3.0, d) * (1.0 - smoothstep(u_ring.y * 1.9, u_ring.y * 2.6, d));
  float dark = max(ring * 0.96, tube * 0.55);
  // inside the tube the light falls off (lens vignette)
  float vig = 0.82 + 0.18 * smoothstep(u_ap, 0.0, dA);
  float shade = (1.0 - dark) * vig * ap;
  float n = hash(floor(px * 0.5) + floor(u_time * 24.0)) * 0.02;
  vec3 tint = vec3(0.012, 0.014, 0.02) * (1.0 - ap) + vec3(n) * (1.0 - ap);
  // a faint warm rim of light around the aperture edge
  float rim = exp(-abs(dA - u_ap) * 0.08) * 0.05 * (1.0 - ap);
  vec3 add = tint + vec3(0.25, 0.18, 0.1) * rim;
  float k = u_k;
  gl_FragColor = vec4(add * k, 1.0 - (1.0 - shade) * k);
}`,
  };

  // compile everything once (names prefixed so they never clash with the ski-jump programs)
  G.BI_PROGS = null;
  G.biPrograms = function () {
    if (G.BI_PROGS) return G.BI_PROGS;
    const E = G.gl3d, P = {};
    for (const k in S) P[k] = E.program('bi_' + k, S[k].vs, S[k].fs, S[k].layout);
    G.BI_PROGS = P;
    return P;
  };
})();
