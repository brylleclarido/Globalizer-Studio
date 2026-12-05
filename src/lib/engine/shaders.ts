/* GLSL for the globe. Three.js compiles these as GLSL ES 3.0 on WebGL2. */

export const COMMON = /* glsl */ `
#define PI 3.141592653589793
vec2 llUV(vec3 n){
  float lon = atan(n.x, n.z);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  return vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI);
}
// Sample an equirectangular map without a seam at the antimeridian.
vec4 seamTex(sampler2D t, vec2 uv){
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 uv2 = vec2(fract(uv.x + 0.5), uv.y);
  vec2 dx2 = dFdx(uv2), dy2 = dFdy(uv2);
  if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx = dx2; dy = dy2; }
  return textureGrad(t, uv, dx, dy);
}
float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
                 mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
                 mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

export const SURFACE_VERT = /* glsl */ `
varying vec3 vObjN;
varying vec3 vViewN;
void main(){
  vObjN = normalize(position);
  vViewN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SURFACE_FRAG = /* glsl */ `
${COMMON}
uniform int uMode;          // 0 base, 1 shaded, 2 night, 3 holo, 4 photo
uniform int uWire;
uniform float uBack;        // 1 when drawing the back faces (hologram)
uniform sampler2D uLand;
uniform sampler2D uSelMask;
uniform sampler2D uPhoto;
uniform float uHasPhoto;
uniform float uHlActive;
uniform vec3 cLand, cOcean, cSea, cAcc, cGlow;
uniform float uOcean, uGlow, uTime, uSpacing, uDotSize, uScanPole;
uniform vec3 uL, uLn;
varying vec3 vObjN;
varying vec3 vViewN;

vec4 baseSphere(vec3 vn){
  vec2 p = vn.xy;
  float t = clamp((length(p - vec2(-0.35, 0.4)) - 0.1) / 1.25, 0.0, 1.0);
  vec3 col = mix(cSea, vec3(0.0), t);
  float a = uOcean * mix(1.0, 0.9, t);
  float rim = smoothstep(0.6, 1.0, length(p));
  rim = rim * rim * (0.24 * uGlow + 0.04);
  col = mix(col, cGlow, rim);
  a = max(a, rim * uOcean);
  return vec4(col, a);
}

void main(){
  vec3 n = normalize(vObjN);
  vec3 vn = normalize(vViewN);
  vec2 uv = llUV(n);
  float land = seamTex(uLand, uv).r;
  float sel = uHlActive > 0.5 ? seamTex(uSelMask, uv).r * land : 0.0;
  float lam = dot(vn, uL);
  float edge = pow(1.0 - clamp(vn.z, 0.0, 1.0), 3.0) * uGlow;
  vec3 rimC = vec3(180.0, 190.0, 255.0) / 255.0;
  vec4 outc;

  if (uMode == 0) {
    outc = baseSphere(vn);
    if (uWire == 1 && uHlActive > 0.5) {
      outc.rgb = mix(outc.rgb, cAcc, sel * 0.45);
      outc.a = max(outc.a, sel * 0.45);
    }
  } else if (uMode == 1) {
    float s = max(0.0, lam) * 0.85 + 0.15;
    vec3 lc = cLand;
    if (uHlActive > 0.5) {
      vec3 dim = cLand * 0.3 + cOcean * 0.7;
      lc = mix(dim, cAcc, sel / max(land, 0.001));
      s = mix(s, max(s, 0.6), sel);
    }
    vec3 c = mix(cOcean, lc, land);
    outc = vec4(c * s + edge * rimC, mix(uOcean, 1.0, land));
  } else if (uMode == 2) {
    float ln = dot(vn, uLn);
    float s = 0.07 + max(0.0, ln) * 0.5;
    vec3 lc = mix(cOcean, cLand, 0.22);
    if (uHlActive > 0.5) {
      lc = mix(cSea * 1.4, cAcc, sel / max(land, 0.001));
      s = mix(s, max(s, 0.45), sel);
    }
    vec3 c = mix(cSea, lc, land);
    outc = vec4(c * s + edge * rimC * 0.7, mix(uOcean, 1.0, land));
  } else if (uMode == 3) {
    // Hologram: latitude scanlines on land, scan band, fresnel edge
    float latDeg = asin(clamp(n.y, -1.0, 1.0)) * 180.0 / PI;
    float period = max(0.8, uSpacing);
    float f = abs(fract(latDeg / period) - 0.5) * 2.0;     // 0 at stripe centre
    float w = fwidth(latDeg / period) * 2.0;
    float hw = uDotSize * 0.45;
    float stripe = 1.0 - smoothstep(hw - w, hw + w, f);
    float L = land * stripe;
    float dim = uHlActive > 0.5 ? 0.35 : 1.0;
    vec3 lc = mix(cGlow, cAcc, uHlActive > 0.5 ? sel / max(land, 0.001) : 0.0);
    float la = L * mix(dim, 1.0, uHlActive > 0.5 ? sel / max(land, 0.001) : 0.0);
    if (uBack > 0.5) {
      outc = vec4(cGlow, L * 0.18 * dim);
    } else {
      vec4 b = baseSphere(vn);
      // Scan: by default a plane tilted toward the viewer sweeps top to bottom of the
      // screen, so where it cuts the sphere it reads as a curved ring. With uScanPole
      // it is a latitude ring moving north to south along the globe's own axis.
      // Soft leading edge, fading tail.
      float scan = fract(uTime * 0.25);
      float pos = 1.15 - scan * 2.3;
      float h = uScanPole > 0.5 ? n.y : dot(vn, normalize(vec3(0.0, 1.0, 0.55)));
      float x = h - pos;
      float band = x > 0.0 ? exp(-x / 0.14) : exp(-(x * x) / 0.0008);
      band *= 0.2 * (0.7 + 0.5 * (1.0 - vn.z));
      float fres = pow(1.0 - clamp(vn.z, 0.0, 1.0), 2.5) * 0.7;
      vec3 c = mix(b.rgb, lc, la * 0.85);
      c = mix(c, cGlow, band + fres);
      outc = vec4(c, clamp(max(b.a, la * 0.85) + band + fres, 0.0, 1.0));
    }
  } else {
    // Photo-real (procedural unless a texture is loaded)
    vec3 p = n * 3.0;
    float nz = fbm(p * 2.0);
    float absLat = abs(asin(clamp(n.y, -1.0, 1.0))) * 180.0 / PI;
    vec3 forest = vec3(0.13, 0.27, 0.11);
    vec3 grass = vec3(0.32, 0.42, 0.18);
    vec3 desert = vec3(0.74, 0.62, 0.42);
    vec3 tundra = vec3(0.42, 0.38, 0.30);
    vec3 ice = vec3(0.92, 0.95, 0.98);
    float dry = smoothstep(10.0, 22.0, absLat) * (1.0 - smoothstep(32.0, 42.0, absLat));
    dry = clamp(dry * (0.6 + nz * 0.9) - 0.15, 0.0, 1.0);
    vec3 lcol = mix(mix(forest, grass, nz), desert, dry);
    lcol = mix(lcol, tundra, smoothstep(52.0, 62.0, absLat + nz * 6.0));
    lcol = mix(lcol, ice, smoothstep(66.0, 72.0, absLat + nz * 5.0));
    lcol *= 0.8 + 0.4 * fbm(p * 9.0);
    float shallow = textureLod(uLand, uv, 4.5).r;
    vec3 ocol = mix(vec3(0.02, 0.07, 0.16), vec3(0.05, 0.22, 0.32), smoothstep(0.02, 0.5, shallow));
    vec3 c = mix(ocol, lcol, land);
    if (uHasPhoto > 0.5) c = seamTex(uPhoto, uv).rgb;
    if (uHlActive > 0.5) {
      float s2 = sel / max(land, 0.001);
      c = mix(c * mix(0.45, 1.0, 1.0 - land), mix(c, cAcc, 0.65), s2 * land);
    }
    float diff = max(0.0, lam);
    vec3 h = normalize(uL + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(vn, h), 0.0), 140.0) * 0.4 * (1.0 - land);
    vec3 lit = c * (0.08 + diff * 1.05) + spec * vec3(1.0, 0.95, 0.85);
    float rim = pow(1.0 - clamp(vn.z, 0.0, 1.0), 2.5);
    lit += rim * mix(vec3(0.35, 0.6, 1.0), cGlow, 0.3) * (0.25 + uGlow * 0.6) * (0.3 + diff);
    outc = vec4(lit, mix(uOcean, 1.0, land));
  }
  gl_FragColor = outc;
}
`;

export const ATMO_VERT = /* glsl */ `
varying vec2 vP;
uniform float uSize;
void main(){
  vP = position.xy * uSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * uSize, -2.0, 1.0);
}
`;

export const ATMO_FRAG = /* glsl */ `
varying vec2 vP;
uniform vec3 cGlow;
uniform float uGlow;
// Soft halo: fades in just under the limb, then a cubic falloff that reaches zero
// with zero slope, so there is no visible outer ring. Dither hides 8-bit banding.
void main(){
  float r = length(vP);
  float ro = 1.25 + uGlow * 0.45;
  if (r > ro) discard;
  float f = clamp((r - 1.0) / (ro - 1.0), 0.0, 1.0);
  float fall = (1.0 - f) * (1.0 - f) * (1.0 - f);
  float a = 0.3 * uGlow * fall * smoothstep(0.94, 1.0, r);
  a += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(cGlow, a);
}
`;

export const DOTS_VERT = /* glsl */ `
attribute vec3 aPos;
attribute float aLand;
attribute float aId;
uniform float uSize, uHalftone, uOceanDots, uHlActive, uMinR;
uniform sampler2D uSel;
uniform vec3 uL;
varying vec2 vCorner;
varying float vKind;
void main(){
  vec3 n = normalize(aPos);
  vec3 vn = normalize(normalMatrix * n);
  float facing = vn.z;
  float sel = (aLand > 0.5 && uHlActive > 0.5) ? texture2D(uSel, vec2((aId + 0.5) / 256.0, 0.5)).r : 0.0;
  float r = uSize * (0.35 + 0.65 * sqrt(max(facing, 0.0)));
  if (uHalftone > 0.5) {
    float lam = max(0.0, dot(vn, uL));
    r = uSize * 1.25 * (aLand > 0.5 ? (0.25 + lam) : (0.12 + lam * 0.45));
    if (r < uMinR) r = 0.0;
  }
  vKind = 0.0;
  if (aLand < 0.5) {
    vKind = 1.0;
    if (uOceanDots < 0.5 && uHalftone < 0.5) r = 0.0;
    else if (uHalftone < 0.5) r *= 0.55;
  } else if (sel > 0.5) {
    vKind = 2.0;
    r = uHalftone > 0.5 ? max(r, uSize * 0.7) : r * 1.15;
  }
  if (facing <= 0.02) r = 0.0;
  vec4 mv = modelViewMatrix * vec4(n * 1.002, 1.0);
  mv.xy += position.xy * r;
  vCorner = position.xy;
  gl_Position = projectionMatrix * mv;
}
`;

export const DOTS_FRAG = /* glsl */ `
uniform vec3 cLand, cOcean, cAcc;
uniform float uHlActive, uOcean, uSquare;
varying vec2 vCorner;
varying float vKind;
void main(){
  float d = uSquare > 0.5 ? max(abs(vCorner.x), abs(vCorner.y)) : length(vCorner);
  float fw = fwidth(d);
  float a = 1.0 - smoothstep(1.0 - fw, 1.0, d);
  if (a <= 0.0) discard;
  vec3 c; float al;
  if (vKind > 1.5) { c = cAcc; al = 1.0; }
  else if (vKind > 0.5) { c = cOcean; al = (uHlActive > 0.5 ? 0.45 : 1.0) * uOcean; }
  else { c = cLand; al = uHlActive > 0.5 ? 0.28 : 1.0; }
  gl_FragColor = vec4(c, a * al);
}
`;

export const LINE_VERT = /* glsl */ `
varying float vFace;
void main(){
  vec3 vn = normalize(normalMatrix * normalize(position));
  vFace = vn.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const LINE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying float vFace;
void main(){
  float a = smoothstep(-0.02, 0.08, vFace) * uAlpha;
  if (a <= 0.001) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

export const LIGHTS_VERT = /* glsl */ `
attribute float aW;
uniform float uPx, uScale;
uniform vec3 uLn;
varying float vA;
void main(){
  vec3 n = normalize(position);
  vec3 vn = normalize(normalMatrix * n);
  float lam = dot(vn, uLn);
  vA = (vn.z <= 0.05 || lam > 0.15) ? 0.0 : min(1.0, (0.15 - lam) * 2.2) * (0.35 + 0.4 * aW);
  float r = 0.006 * (0.6 + aW * 0.6) * uScale;
  gl_PointSize = max(1.0, r * 2.0 * uPx);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(n * 1.003, 1.0);
}
`;

export const LIGHTS_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main(){
  if (vA <= 0.0) discard;
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.6, 1.0, d)) * vA;
  gl_FragColor = vec4(uColor * a, a);
}
`;

export const CLOUD_FRAG = /* glsl */ `
${COMMON}
uniform vec3 uL;
uniform float uTime;
varying vec3 vObjN;
varying vec3 vViewN;
void main(){
  vec3 n = normalize(vObjN);
  vec3 vn = normalize(vViewN);
  float c = fbm(n * 4.0 + vec3(uTime * 0.01, 0.0, 0.0));
  c = smoothstep(0.52, 0.8, c);
  float lam = max(0.0, dot(vn, uL));
  gl_FragColor = vec4(vec3(0.15 + lam), c * 0.75);
}
`;

export const HEX_VERT = /* glsl */ `
attribute float aTop;
attribute float aVal;
attribute float aId;
uniform float uHeight, uHlActive;
uniform sampler2D uSel;
varying vec3 vViewN;
varying float vVal;
varying float vSel;
varying float vTop;
void main(){
  vec3 dir = normalize(position);
  float h = 1.002 + aTop * uHeight * (0.04 + aVal * 0.22);
  vec3 p = dir * h;
  vViewN = normalize(normalMatrix * normal);
  vVal = aVal;
  vTop = aTop;
  vSel = uHlActive > 0.5 ? texture2D(uSel, vec2((aId + 0.5) / 256.0, 0.5)).r : 0.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

export const HEX_FRAG = /* glsl */ `
uniform vec3 cLand, cOcean, cAcc;
uniform vec3 uL;
uniform float uHlActive;
varying vec3 vViewN;
varying float vVal;
varying float vSel;
varying float vTop;
void main(){
  vec3 c = vVal < 0.5 ? mix(cOcean, cLand, vVal * 2.0) : mix(cLand, cAcc, (vVal - 0.5) * 2.0);
  float lam = max(0.0, dot(normalize(vViewN), uL));
  float s = 0.35 + lam * 0.75;
  float a = 1.0;
  if (uHlActive > 0.5) {
    c = mix(c * 0.5, cAcc, vSel);
    a = mix(0.35, 1.0, vSel);
  }
  gl_FragColor = vec4(c * s, a);
}
`;

export const ARC_VERT = /* glsl */ `
attribute float aOff;
varying float vT;
varying float vOff;
void main(){
  vT = uv.x;
  vOff = aOff;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const ARC_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime, uIntensity, uRand;
varying float vT;
varying float vOff;
void main(){
  float phase = mod(uTime * 0.22 + vOff, 1.6);
  float head = phase, tail = phase - 0.45;
  float a = 0.14;
  // With random routes the resting line fades in and out so a route swap never pops.
  if (uRand > 0.5) a *= smoothstep(0.0, 0.15, phase) * (1.0 - smoothstep(1.45, 1.6, phase));
  if (vT <= head && vT >= tail) a = 0.15 + 0.85 * ((vT - tail) / 0.45);
  gl_FragColor = vec4(uColor, clamp(a * uIntensity, 0.0, 1.0));
}
`;

export const MARKER_VERT = /* glsl */ `
uniform float uSize;
varying vec2 vP;
varying float vFace;
void main(){
  vec3 c = vec3(modelMatrix[3]);   // marker centre (object sits on the root)
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 vn = normalize((viewMatrix * vec4(normalize(c), 0.0)).xyz);
  vFace = vn.z;
  vP = position.xy * uSize;
  mv.xy += vP;
  mv.z += 0.05;
  gl_Position = projectionMatrix * mv;
}
`;

export const MARKER_FRAG = /* glsl */ `
uniform vec3 uColor, uAcc;
uniform float uTime, uSeed, uMain, uHover, uDim, uIntensity, uSize;
varying vec2 vP;
varying float vFace;
// Glow-only marker in the accent color: a round gaussian core plus a soft halo that
// breathe together. Distance is measured in quad units and forced to zero well before
// the quad edge, so the glow is always a clean circle.
void main(){
  if (vFace <= 0.05) discard;
  float f = clamp(vFace * 1.6, 0.0, 1.0);
  float dn = length(vP) / uSize;               // 0 centre, 1 quad edge
  float pulse = 0.5 + 0.5 * sin(uTime * 2.4 + uSeed * 1.7);
  float sig = mix(0.16, 0.26, pulse) * (uHover > 0.5 ? 1.25 : 1.0);
  float core = exp(-(dn * dn) / (2.0 * sig * sig)) * mix(0.7, 1.0, pulse);
  float halo = exp(-(dn * dn) / (2.0 * 0.36 * 0.36)) * mix(0.18, 0.32, pulse);
  float a = (core + halo) * (1.0 - smoothstep(0.62, 0.95, dn)) * f;
  if (uMain < 0.5) a *= uDim;
  else {
    a *= 0.55; // softer glow so the solid centre dot reads crisply
    // Main marker only: two expanding rings that fade as they grow.
    float d = length(vP), fw = fwidth(d);
    float r0 = uHover > 0.5 ? 0.03 : 0.022;
    for (int k = 0; k < 2; k++) {
      float pu = fract(uTime * 0.6 + float(k) * 0.5);
      float rr = 1.0 - smoothstep(0.0, 0.004 + fw, abs(d - (r0 + pu * 0.09)));
      a = max(a, rr * (1.0 - pu) * 0.9 * f);
    }
    // Solid accent dot at the centre.
    float core = 1.0 - smoothstep(r0 * 0.7 - fw, r0 * 0.7, d);
    a = max(a, core * f);
  }
  a = clamp(a * uIntensity, 0.0, 1.0);
  if (a <= 0.002) discard;
  gl_FragColor = vec4(uAcc, a);
}
`;
