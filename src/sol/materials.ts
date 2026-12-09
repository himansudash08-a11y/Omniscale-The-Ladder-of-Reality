import * as THREE from 'three';
import { NOISE } from '../core/glsl';

/**
 * Observatory materials. All are ShaderMaterials (compiled in CI with glslang) and all
 * assume camera-relative rendering: the camera sits at the world origin, so a
 * fragment's world position is also its offset from the eye.
 */

const PRE = /* glsl */ `
#define PI 3.14159265
// seam-free sampling of equirect maps: pick the UV derivative that does not jump at u = 0/1
vec4 sampleEq(sampler2D t, vec2 uv){
  vec2 uvB = vec2(fract(uv.x + 0.5) - 0.5, uv.y);
  vec2 dxA = dFdx(uv), dyA = dFdy(uv), dxB = dFdx(uvB), dyB = dFdy(uvB);
  vec2 dx = abs(dxA.x) <= abs(dxB.x) ? dxA : dxB;
  vec2 dy = abs(dyA.x) <= abs(dyB.x) ? dyA : dyB;
  return textureGrad(t, uv, dx, dy);
}
vec2 dirToUv(vec3 d){ float phi = atan(d.z, -d.x); return vec2(fract(phi/6.2831853 + 1.0), 1.0 - acos(clamp(d.y,-1.0,1.0))/PI); }
// fraction of a disc (radius r1) covered by a disc (radius r2) at separation d
float discOverlap(float r1, float r2, float d){
  if (d >= r1 + r2) return 0.0;
  if (d <= abs(r1 - r2)) return min(1.0, (r2*r2)/(r1*r1));
  float a = r1*r1*acos(clamp((d*d + r1*r1 - r2*r2)/(2.0*d*r1), -1.0, 1.0));
  float b = r2*r2*acos(clamp((d*d + r2*r2 - r1*r1)/(2.0*d*r2), -1.0, 1.0));
  float c = 0.5*sqrt(max(0.0, (-d+r1+r2)*(d+r1-r2)*(d-r1+r2)*(d+r1+r2)));
  return clamp((a + b - c)/(PI*r1*r1), 0.0, 1.0);
}
uniform vec3 uSunPos; uniform float uSunR; uniform vec3 uSunCol;
uniform vec4 uOcc[4]; uniform int uNOcc;
uniform vec3 uRingC; uniform vec3 uRingN; uniform float uRingIn; uniform float uRingOut; uniform float uRingOn; uniform sampler2D tRing;
// soft eclipses by spheres (finite solar disc → umbra, penumbra, annular) and ring shadows
float sunVisibility(vec3 P){
  vec3 toS = uSunPos - P; float dS = length(toS); vec3 s = toS/dS;
  float aS = asin(min(1.0, uSunR/dS));
  float vis = 1.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uNOcc) break;
    vec3 toO = uOcc[i].xyz - P; float dO = length(toO); float R = uOcc[i].w;
    if (dO >= dS || dO <= R*1.001 || dot(toO, s) <= 0.0) continue;
    vec3 o = toO/dO;
    float aO = asin(min(1.0, R/dO));
    float sep = atan(length(cross(s, o)), dot(s, o));
    vis *= 1.0 - discOverlap(aS, aO, sep);
  }
  if (uRingOn > 0.5) {
    float den = dot(s, uRingN);
    if (abs(den) > 1e-5) {
      float t = dot(uRingC - P, uRingN)/den;
      if (t > 0.0) {
        float f = (length(P + s*t - uRingC) - uRingIn)/(uRingOut - uRingIn);
        if (f > 0.0 && f < 1.0) vis *= 1.0 - 0.92*texture2D(tRing, vec2(f, 0.5)).r;
      }
    }
  }
  return vis;
}`;

function sharedUniforms() {
  return {
    uSunPos: { value: new THREE.Vector3() },
    uSunR: { value: 1 },
    uSunCol: { value: new THREE.Color(3, 3, 3) },
    uOcc: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    uNOcc: { value: 0 },
    uRingC: { value: new THREE.Vector3() },
    uRingN: { value: new THREE.Vector3(0, 1, 0) },
    uRingIn: { value: 1 },
    uRingOut: { value: 2 },
    uRingOn: { value: 0 },
    tRing: { value: null as THREE.Texture | null },
  };
}

// ---------------- planets & moons ----------------
export const SURF_VERT = /* glsl */ `
varying vec3 vObjN; varying vec3 vWorld; varying vec2 vUv;
void main(){
  vObjN = normalize(position); vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const SURF_FRAG = /* glsl */ `
${NOISE}
${PRE}
uniform sampler2D tMap; uniform sampler2D tNormal; uniform sampler2D tAux; uniform sampler2D tCloud;
uniform float uHasNormal; uniform int uKind; uniform mat3 uRot; uniform float uAmb; uniform float uLimb; uniform float uTime;
uniform float uOcean; uniform float uIce; uniform float uDesert; uniform float uLife; uniform float uLights; uniform float uHaze;
uniform float uSuper; uniform float uScorch; uniform float uMolten; uniform float uCloudRot; uniform float uCloudOn; uniform float uDust;
uniform vec3 uTint;
varying vec3 vObjN; varying vec3 vWorld; varying vec2 vUv;
void main(){
  vec3 n0 = normalize(vObjN);
  float s = length(n0.xz);
  vec3 T = s > 1e-4 ? vec3(n0.z, 0.0, -n0.x)/s : vec3(1.0, 0.0, 0.0);
  vec3 B = cross(n0, T);
  vec3 nObj = n0;
  if (uHasNormal > 0.5) { vec3 tn = sampleEq(tNormal, vUv).xyz*2.0 - 1.0; nObj = normalize(T*tn.x + B*tn.y + n0*tn.z); }
  vec3 N = normalize(uRot * nObj); vec3 Ng = normalize(uRot * n0);
  vec3 V = normalize(-vWorld);
  vec3 L = normalize(uSunPos - vWorld);
  vec4 m = sampleEq(tMap, vUv);
  vec3 alb = pow(m.rgb, vec3(2.2)) * uTint; float rough = m.a; float f0 = 0.04; float specMask = 1.0;
  vec3 emis = vec3(0.0);
  float lat = degrees(asin(clamp(n0.y, -1.0, 1.0)));
  if (uKind == 1) {
    // ---- Earth: blend deep-time states over the baked layers ----
    vec4 aux = sampleEq(tAux, vUv);
    float landM = mix(aux.r, aux.g, uSuper);
    float depth = mix(clamp((0.5 - aux.b)*2.0, 0.0, 1.0), 0.6, uSuper);
    vec3 ocean = mix(vec3(0.012, 0.06, 0.09), vec3(0.003, 0.012, 0.04), sqrt(depth));
    ocean = mix(vec3(0.02, 0.12, 0.13), ocean, smoothstep(0.0, 0.12, depth));
    vec3 barren = vec3(0.3, 0.24, 0.19);
    vec3 landC = mix(barren, alb, uLife);
    landC = mix(landC, vec3(0.6, 0.47, 0.3), uDesert*(1.0 - 0.3*uLife));
    vec3 seabed = vec3(0.42, 0.37, 0.3);
    vec3 water = mix(seabed, ocean, uOcean);
    float isWater = (1.0 - landM) * step(0.02, uOcean);
    alb = mix(landC, water, 1.0 - landM);
    rough = mix(rough, mix(0.95, 0.07, uOcean), 1.0 - landM);
    f0 = mix(0.04, 0.02, isWater);
    float iceLat = mix(78.0, -2.0, uIce) + snoise(n0*6.0)*4.0;
    float ice = smoothstep(iceLat - 1.5, iceLat + 1.5, abs(lat)) * (uOcean > 0.05 || uIce > 0.6 ? 1.0 : 0.3);
    alb = mix(alb, vec3(0.78, 0.82, 0.86), ice); rough = mix(rough, 0.55, ice);
    alb *= mix(vec3(1.0), vec3(1.05, 0.85, 0.65), uHaze*0.4);
    alb = mix(alb, vec3(0.07, 0.055, 0.05), uScorch);
    rough = mix(rough, 0.95, max(uScorch, uMolten));
    float crack = smoothstep(0.12, 0.0, abs(snoise(n0*9.0))) + 0.6*smoothstep(0.08, 0.0, abs(snoise(n0*23.0 + 3.0)));
    emis += vec3(1.0, 0.3, 0.06) * uMolten * (0.6 + 2.5*crack) * (0.85 + 0.15*sin(uTime*0.7 + crack*6.0));
    alb = mix(alb, vec3(0.04, 0.03, 0.03), uMolten*0.9);
    float night = smoothstep(0.08, -0.18, dot(Ng, L));
    emis += vec3(1.0, 0.72, 0.38) * aux.a * uLights * night * 2.2 * (1.0 - uSuper);
    if (uCloudOn > 0.5) {
      vec3 Lo = transpose(uRot) * L;
      vec3 sd = normalize(n0 + Lo*0.012);
      float cr = -uCloudRot; float cs = cos(cr), sn = sin(cr);
      sd = vec3(cs*sd.x + sn*sd.z, sd.y, -sn*sd.x + cs*sd.z);
      float cov = texture2D(tCloud, dirToUv(sd)).a;
      specMask *= 1.0 - cov*0.9;
      alb *= 1.0 - 0.55*cov*uCloudOn;
    }
  } else if (uKind == 3) {
    // Mars: dust storm veil and seasonal polar-cap shrink
    alb = mix(alb, vec3(0.5, 0.3, 0.17), uDust * (0.6 + 0.4*snoise(n0*3.0 + uTime*0.02)));
  }
  float NdL = dot(N, L); float NgL = dot(Ng, L);
  float vis = sunVisibility(vWorld);
  float term = smoothstep(-0.04, 0.06, NgL);
  float diff = max(NdL, 0.0) * term;
  vec3 H = normalize(L + V);
  float NdH = max(dot(N, H), 0.0); float NdV = max(dot(N, V), 1e-3); float nl = max(NdL, 1e-3);
  float a = max(0.03, rough*rough); float a2 = a*a; float dd = NdH*NdH*(a2 - 1.0) + 1.0;
  float D = a2/(PI*dd*dd);
  float k = (rough + 1.0)*(rough + 1.0)/8.0;
  float G = (nl/(nl*(1.0-k)+k)) * (NdV/(NdV*(1.0-k)+k));
  float F = f0 + (1.0 - f0)*pow(1.0 - max(dot(H, V), 0.0), 5.0);
  float spec = min(D*G*F/(4.0*nl*NdV), 40.0) * diff * specMask;
  if (uKind == 2) alb *= mix(1.0, pow(max(dot(Ng, V), 0.0), 0.35), uLimb);
  vec3 col = uSunCol * vis * (alb*(1.0 - F)*diff + vec3(spec)) + alb*uAmb + emis;
  gl_FragColor = vec4(col, 1.0);
}`;

export function surfaceMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms(),
      tMap: { value: null },
      tNormal: { value: null },
      tAux: { value: null },
      tCloud: { value: null },
      uHasNormal: { value: 0 },
      uKind: { value: 0 },
      uRot: { value: new THREE.Matrix3() },
      uAmb: { value: 0.002 },
      uLimb: { value: 0 },
      uTime: { value: 0 },
      uOcean: { value: 1 },
      uIce: { value: 0.12 },
      uDesert: { value: 0 },
      uLife: { value: 1 },
      uLights: { value: 1 },
      uHaze: { value: 0 },
      uSuper: { value: 0 },
      uScorch: { value: 0 },
      uMolten: { value: 0 },
      uCloudRot: { value: 0 },
      uCloudOn: { value: 0 },
      uDust: { value: 0 },
      uTint: { value: new THREE.Color(1, 1, 1) },
    },
    defines: { OCTAVES: 3 },
    vertexShader: SURF_VERT,
    fragmentShader: SURF_FRAG,
  });
}

// ---------------- Earth cloud layer ----------------
export function cloudMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...sharedUniforms(), tCloud: { value: null }, uCover: { value: 1 }, uAmb: { value: 0.002 } },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vWorld; varying vec2 vUv;
      void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vWorld = w.xyz; vN = normalize(mat3(modelMatrix)*position); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${PRE}
      uniform sampler2D tCloud; uniform float uCover; uniform float uAmb;
      varying vec3 vN; varying vec3 vWorld; varying vec2 vUv;
      void main(){
        float c = sampleEq(tCloud, vUv).a * uCover;
        if (c < 0.01) discard;
        vec3 N = normalize(vN); vec3 L = normalize(uSunPos - vWorld);
        float d = smoothstep(-0.12, 0.2, dot(N, L)) * (0.35 + 0.65*max(dot(N, L), 0.0));
        vec3 col = uSunCol * sunVisibility(vWorld) * d * 0.92 + vec3(uAmb);
        gl_FragColor = vec4(col*c, c);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

// ---------------- atmospheres (Rayleigh + Mie, single scattering) ----------------
export function atmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms(),
      uC: { value: new THREE.Vector3() },
      uRp: { value: 1 },
      uTop: { value: 0.0157 },
      uRay: { value: new THREE.Vector3(37, 86, 211) },
      uMie: { value: 27 },
      uMieG: { value: 0.76 },
      uHR: { value: 0.00126 },
      uHM: { value: 0.00019 },
      uMieCol: { value: new THREE.Color(1, 1, 1) },
      uInt: { value: 1 },
    },
    vertexShader: /* glsl */ `varying vec3 vWorld; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${PRE}
      uniform vec3 uC; uniform float uRp; uniform float uTop; uniform vec3 uRay; uniform float uMie; uniform float uMieG;
      uniform float uHR; uniform float uHM; uniform vec3 uMieCol; uniform float uInt;
      varying vec3 vWorld;
      vec2 sphere(vec3 ro, vec3 rd, float r){ float b = dot(ro, rd); float c = dot(ro, ro) - r*r; float h = b*b - c; if (h < 0.0) return vec2(1e9, -1e9); h = sqrt(h); return vec2(-b - h, -b + h); }
      void main(){
        vec3 rd = normalize(vWorld);
        vec3 ro = -uC/uRp;
        float Ra = 1.0 + uTop;
        vec2 ta = sphere(ro, rd, Ra);
        if (ta.y < 0.0 || ta.x > ta.y) discard;
        float t0 = max(ta.x, 0.0), t1 = ta.y;
        vec2 tp = sphere(ro, rd, 1.0);
        bool ground = tp.x > 0.0 && tp.x < t1;
        if (ground) t1 = tp.x;
        vec3 Ls = normalize(uSunPos - uC);
        const int N = 20; const int M = 5;
        float seg = (t1 - t0)/float(N);
        vec3 sumR = vec3(0.0), sumM = vec3(0.0); float odR = 0.0, odM = 0.0;
        for (int i = 0; i < N; i++) {
          vec3 x = ro + rd*(t0 + seg*(float(i) + 0.5));
          float h = max(length(x) - 1.0, 0.0);
          float dR = exp(-h/uHR)*seg, dM = exp(-h/uHM)*seg;
          odR += dR; odM += dM;
          vec2 tl = sphere(x, Ls, Ra);
          vec2 tg = sphere(x, Ls, 1.0);
          if (tg.x > 0.0) continue; // in the planet's shadow
          float ls = tl.y/float(M); float lR = 0.0, lM = 0.0;
          for (int j = 0; j < M; j++) { float hh = max(length(x + Ls*ls*(float(j)+0.5)) - 1.0, 0.0); lR += exp(-hh/uHR)*ls; lM += exp(-hh/uHM)*ls; }
          vec3 tau = uRay*(odR + lR) + uMie*1.1*(odM + lM);
          vec3 at = exp(-tau);
          sumR += dR*at; sumM += dM*at;
        }
        float mu = dot(rd, Ls);
        float pR = 3.0/(16.0*PI)*(1.0 + mu*mu);
        float g = uMieG; float pM = 3.0/(8.0*PI)*((1.0-g*g)*(1.0+mu*mu))/((2.0+g*g)*pow(1.0 + g*g - 2.0*g*mu, 1.5));
        vec3 col = uSunCol * uInt * (sumR*uRay*pR + sumM*uMie*uMieCol*pM) * 4.0;
        vec3 tr = exp(-(uRay*odR + uMie*1.1*odM));
        float alpha = 1.0 - dot(tr, vec3(0.3333));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

// ---------------- rings ----------------
export function ringMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms(),
      tProfile: { value: null },
      uIn: { value: 1 },
      uOut: { value: 2 },
      uPC: { value: new THREE.Vector3() },
      uPR: { value: 1 },
      uNw: { value: new THREE.Vector3(0, 1, 0) },
      uFade: { value: 1 },
      uDark: { value: 0 },
    },
    vertexShader: /* glsl */ `varying vec3 vLocal; varying vec3 vWorld; void main(){ vLocal = position; vec4 w = modelMatrix*vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${PRE}
      uniform sampler2D tProfile; uniform float uIn; uniform float uOut; uniform vec3 uPC; uniform float uPR; uniform vec3 uNw; uniform float uFade; uniform float uDark;
      varying vec3 vLocal; varying vec3 vWorld;
      void main(){
        float r = length(vLocal.xy);
        float f = (r - uIn)/(uOut - uIn);
        if (f < 0.0 || f > 1.0) discard;
        vec4 p = texture2D(tProfile, vec2(f, 0.5));
        float op = p.r * uFade;
        if (op < 0.003) discard;
        vec3 L = normalize(uSunPos - vWorld); vec3 V = normalize(-vWorld);
        float lit = dot(L, uNw), view = dot(V, uNw);
        vec3 base = mix(vec3(0.62, 0.6, 0.57), vec3(0.86, 0.76, 0.6), p.b) * (0.75 + 0.35*p.g);
        base = mix(base, vec3(0.12, 0.12, 0.13), uDark);
        // planet shadow on the rings (soft edge from the Sun's angular size)
        vec3 toC = uPC - vWorld; float tc = dot(toC, L);
        float shadow = 1.0;
        if (tc > 0.0) { float dperp = length(toC - L*tc); shadow = smoothstep(uPR*0.985, uPR*1.02, dperp); }
        float b;
        if (lit*view > 0.0) b = 0.25 + 0.75*pow(abs(lit), 0.35);           // lit face
        else b = 2.6 * (1.0 - p.r) * pow(abs(lit), 0.3) + 0.04;            // seen from the dark side: forward-scattered light
        vec3 col = uSunCol * base * b * shadow * sunVisibility(vWorld) * 0.95;
        gl_FragColor = vec4(col*op, op);
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

// ---------------- the Sun (and its later forms) ----------------
export function sunMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color(1, 0.9, 0.75) }, uInt: { value: 6 }, uCells: { value: 1 }, uSpots: { value: 1 }, uDim: { value: 0 } },
    defines: { OCTAVES: 4 },
    vertexShader: /* glsl */ `varying vec3 vObjN; varying vec3 vWorld; varying vec3 vN; void main(){ vObjN = normalize(position); vN = normalize(mat3(modelMatrix)*position); vec4 w = modelMatrix*vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${NOISE}
      uniform float uTime; uniform vec3 uCol; uniform float uInt; uniform float uCells; uniform float uSpots; uniform float uDim;
      varying vec3 vObjN; varying vec3 vWorld; varying vec3 vN;
      void main(){
        vec3 n = normalize(vObjN);
        float mu = max(dot(normalize(vN), normalize(-vWorld)), 0.0);
        float limb = 1.0 - 0.6*(1.0 - mu) - 0.2*(1.0 - mu)*(1.0 - mu);
        float g1 = snoise(n*70.0*uCells + vec3(0.0, uTime*0.05, 0.0));
        float g2 = snoise(n*190.0*uCells - vec3(uTime*0.08));
        float gran = 0.88 + 0.08*g1 + 0.05*g2;
        float lat = abs(n.y);
        float spotField = fbm(n*3.5 + vec3(uTime*0.002));
        float spot = smoothstep(0.42, 0.55, spotField) * smoothstep(0.05, 0.12, lat) * smoothstep(0.6, 0.45, lat) * uSpots;
        float pen = smoothstep(0.34, 0.45, spotField) * smoothstep(0.05, 0.12, lat) * smoothstep(0.6, 0.45, lat) * uSpots;
        float fac = smoothstep(0.25, 0.35, spotField) * (1.0 - pen) * 0.15 * (1.0 - mu);
        vec3 c = uCol * uInt * limb * gran * (1.0 - 0.45*pen - 0.45*spot) * (1.0 + fac) * (1.0 - uDim);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** Thin, crisp corona/limb glow on a camera-facing quad (radius in sun radii = quad half-size). */
export function coronaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(1, 0.85, 0.65) }, uInt: { value: 1 }, uSize: { value: 6 }, uTime: { value: 0 } },
    defines: { OCTAVES: 3 },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `${NOISE}
      uniform vec3 uCol; uniform float uInt; uniform float uSize; uniform float uTime; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - 0.5)*2.0*uSize; float r = length(p);
        if (r < 0.98) discard;
        float a = atan(p.y, p.x);
        float streak = 0.65 + 0.35*snoise(vec3(cos(a)*3.0, sin(a)*3.0, uTime*0.01));
        float I = (0.5*pow(r, -6.0) + 0.06*pow(r, -2.2)*streak) * smoothstep(uSize, uSize*0.6, r);
        gl_FragColor = vec4(uCol*uInt*I, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Planetary nebula shell: limb-brightened, [O III] teal inside, Hα red outside. */
export function nebulaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 } },
    defines: { OCTAVES: 4 },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vWorld; varying vec3 vObj; void main(){ vObj = position; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${NOISE}
      uniform float uAlpha; uniform float uTime; varying vec3 vN; varying vec3 vWorld; varying vec3 vObj;
      void main(){
        float f = 1.0 - abs(dot(normalize(vN), normalize(-vWorld)));
        vec3 d = normalize(vObj);
        float fil = 0.6 + 0.4*fbm(d*6.0 + uTime*0.01);
        float waist = 0.6 + 0.4*smoothstep(0.0, 0.6, abs(d.y));
        vec3 c = mix(vec3(0.15, 0.85, 0.75), vec3(1.0, 0.22, 0.28), smoothstep(0.55, 0.95, f));
        float I = pow(f, 2.5) * fil * waist * uAlpha;
        gl_FragColor = vec4(c*I*1.6, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

// ---------------- belts: GPU Kepler propagation ----------------
const KEPLER_VERT = /* glsl */ `
uniform vec3 uSunRel; uniform float uDays; uniform float uAU; uniform float uExp; uniform float uOrbScale;
attribute vec4 aOrb;   // a (AU), e, i, node (rad)
attribute vec4 aOrb2;  // peri (rad), M0 (rad), n (rad/day), radius (km)
vec3 keplerPos(){
  float a = aOrb.x, e = aOrb.y;
  float M = mod(aOrb2.y + aOrb2.z*uDays, 6.2831853);
  float E = M + e*sin(M);
  for (int k = 0; k < 5; k++) E -= (E - e*sin(E) - M)/(1.0 - e*cos(E));
  float xv = a*(cos(E) - e), yv = a*sqrt(1.0 - e*e)*sin(E);
  float v = atan(yv, xv), r = length(vec2(xv, yv));
  float cO = cos(aOrb.w), sO = sin(aOrb.w), ci = cos(aOrb.z), si = sin(aOrb.z), u = v + aOrb2.x;
  vec3 ecl = r*vec3(cO*cos(u) - sO*sin(u)*ci, sO*cos(u) + cO*sin(u)*ci, sin(u)*si);
  vec3 dir = normalize(vec3(ecl.x, ecl.z, -ecl.y));
  float rr = r*uOrbScale;
  float rd = mix(rr*uAU, uAU*sqrt(rr), uExp);
  return uSunRel + dir*rd;
}
float dispRadius(float km){ return exp(mix(log(km), log(46860.0*sqrt(km)), uExp)); }
`;

export function rockMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uSunRel: { value: new THREE.Vector3() }, uDays: { value: 0 }, uAU: { value: 1.496e8 }, uExp: { value: 1 }, uOrbScale: { value: 1 }, uSunCol: { value: new THREE.Color(3, 3, 3) }, uFade: { value: 1 } },
    defines: { OCTAVES: 2 },
    vertexShader: /* glsl */ `${NOISE}
      ${KEPLER_VERT}
      attribute vec3 aCol; attribute float aSeed;
      varying vec3 vN; varying vec3 vW; varying vec3 vC;
      void main(){
        vec3 c = keplerPos();
        float s = aSeed*6.2831853;
        mat3 R = mat3(cos(s),0.0,-sin(s), 0.0,1.0,0.0, sin(s),0.0,cos(s)) * mat3(1.0,0.0,0.0, 0.0,cos(s*1.7),sin(s*1.7), 0.0,-sin(s*1.7),cos(s*1.7));
        vec3 p = position * (1.0 + 0.35*snoise(position*1.6 + aSeed*31.0)) * vec3(1.0, 0.7 + 0.3*fract(aSeed*7.0), 0.85);
        vec3 w = c + R*p*dispRadius(aOrb2.w);
        vN = normalize(R*position); vW = w; vC = aCol;
        gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uSunRel; uniform vec3 uSunCol; uniform float uFade; varying vec3 vN; varying vec3 vW; varying vec3 vC;
      void main(){
        vec3 Nf = normalize(cross(dFdx(vW), dFdy(vW)));
        if (dot(Nf, vW) > 0.0) Nf = -Nf;
        vec3 N = normalize(mix(Nf, normalize(vN), 0.35));
        float d = max(dot(N, normalize(uSunRel - vW)), 0.0);
        gl_FragColor = vec4(vC*uSunCol*d*uFade + vC*0.003, 1.0);
      }`,
  });
}

/** Crisp distant dots for the same belt (always ≥1 px so the belt reads from afar). */
export function beltPointsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uSunRel: { value: new THREE.Vector3() }, uDays: { value: 0 }, uAU: { value: 1.496e8 }, uExp: { value: 1 }, uOrbScale: { value: 1 }, uPR: { value: 1 }, uAlpha: { value: 1 }, uSunCol: { value: new THREE.Color(3, 3, 3) } },
    vertexShader: /* glsl */ `${KEPLER_VERT}
      attribute vec3 aCol; uniform float uPR; varying vec3 vC; varying float vS;
      void main(){
        vec3 w = keplerPos();
        vec3 toSun = normalize(uSunRel - w);
        float phase = 0.5 + 0.5*dot(toSun, normalize(-w));
        vC = aCol * (0.25 + 0.75*phase);
        vS = (1.0 + 1.2*smoothstep(50.0, 400.0, aOrb2.w)) * uPR + 1.0;
        gl_PointSize = vS;
        gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform float uAlpha; varying vec3 vC; varying float vS;
      void main(){ float d = length(gl_PointCoord - 0.5)*vS; float a = clamp((vS - 1.0)*0.5 + 0.5 - d, 0.0, 1.0) * uAlpha; if (a <= 0.0) discard; gl_FragColor = vec4(vC*a*0.9, a); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Oort cloud: static far shell of icy dots, explorer-mapped radially. */
export function oortMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uSunRel: { value: new THREE.Vector3() }, uAU: { value: 1.496e8 }, uExp: { value: 1 }, uAlpha: { value: 0 }, uPR: { value: 1 } },
    vertexShader: /* glsl */ `uniform vec3 uSunRel; uniform float uAU; uniform float uExp; uniform float uPR;
      void main(){ float r = length(position); vec3 dir = position/r; float rd = mix(r*uAU, uAU*sqrt(r), uExp); gl_PointSize = 1.6*uPR + 1.0; gl_Position = projectionMatrix*viewMatrix*vec4(uSunRel + dir*rd, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uAlpha; void main(){ float d = length(gl_PointCoord - 0.5)*2.0; float a = clamp(1.0 - d, 0.0, 1.0)*uAlpha; if (a <= 0.0) discard; gl_FragColor = vec4(vec3(0.55, 0.7, 1.0)*a*0.5, a); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// ---------------- comet tails ----------------
export function tailMaterial(color: THREE.Color, curve: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: color }, uInt: { value: 1 }, uCurve: { value: curve } },
    vertexShader: /* glsl */ `varying float vT; varying vec3 vN; varying vec3 vW; uniform float uCurve;
      void main(){
        // CylinderGeometry along +Y from -0.5..0.5 → tail coordinate t = 0 at the nucleus
        float t = position.y + 0.5; vT = t;
        vec3 p = position; p.y = t; p.xz *= 0.15 + t*1.4; p.x += uCurve*t*t;
        vN = normalize(mat3(modelMatrix)*vec3(normal.x, 0.0, normal.z));
        vec4 w = modelMatrix*vec4(p, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uCol; uniform float uInt; varying float vT; varying vec3 vN; varying vec3 vW;
      void main(){
        float edge = pow(abs(dot(normalize(vN), normalize(-vW))), 1.5);
        float I = edge * pow(1.0 - vT, 1.6) * smoothstep(0.0, 0.03, vT) * uInt;
        gl_FragColor = vec4(uCol*I, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

export function comaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(0.7, 0.9, 1.0) }, uInt: { value: 1 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uCol; uniform float uInt; varying vec2 vUv;
      void main(){ float r = length(vUv - 0.5)*2.0; float I = (exp(-r*r*18.0)*1.5 + exp(-r*5.0)*0.25) * smoothstep(1.0, 0.8, r) * uInt; gl_FragColor = vec4(uCol*I, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Spacecraft / marker dots: crisp, constant pixel size, with a fine ring. */
export function markerMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uPR: { value: 1 } },
    vertexShader: /* glsl */ `attribute vec3 color; uniform float uPR; varying vec3 vC; varying float vS;
      void main(){ vC = color; vS = 9.0*uPR + 2.0; gl_PointSize = vS; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `varying vec3 vC; varying float vS;
      void main(){ float d = length(gl_PointCoord - 0.5)*vS; float r = vS*0.5 - 1.5;
        float core = clamp(2.2 - d, 0.0, 1.0); float ring = clamp(1.0 - abs(d - r)*1.2, 0.0, 1.0);
        float a = max(core, ring*0.8); if (a <= 0.0) discard; gl_FragColor = vec4(vC*a*1.4, a); }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
}

/** Andromeda (and the merger remnant) as a sky object: tilted disc with bulge and dust lanes. */
export function galaxyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uInt: { value: 1 }, uMerge: { value: 0 }, uTime: { value: 0 } },
    defines: { OCTAVES: 4 },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `${NOISE}
      uniform float uInt; uniform float uMerge; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - 0.5)*2.0;
        vec2 q = vec2(p.x, p.y/mix(0.32, 0.75, uMerge));
        float r = length(q);
        float disc = exp(-r*3.2) * (1.0 - uMerge*0.6);
        float bulge = exp(-r*r*mix(40.0, 6.0, uMerge));
        float ang = atan(q.y, q.x);
        float arms = 0.7 + 0.3*sin(ang*2.0 - log(r + 0.02)*5.0);
        float lanes = 1.0 - 0.55*smoothstep(0.3, 0.7, snoise(vec3(q*6.0, 1.0)))*smoothstep(0.15, 0.4, r)*(1.0 - uMerge);
        float I = (disc*arms*lanes + bulge*1.4) * smoothstep(1.0, 0.75, r) * uInt;
        vec3 c = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.86, 0.68), clamp(bulge*2.0 + uMerge*0.6, 0.0, 1.0));
        gl_FragColor = vec4(c*I*0.35, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Dyson-swarm collectors (instanced): mirrored lit face, warm infrared glow on the back. */
export function swarmMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uSunRel: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color(3, 3, 3) } },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vW; void main(){ vec4 w = modelMatrix*instanceMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*vec3(0.0,0.0,1.0)); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `uniform vec3 uSunRel; uniform vec3 uSunCol; varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 L = normalize(uSunRel - vW); vec3 V = normalize(-vW); vec3 N = normalize(vN);
        float face = dot(N, L);
        vec3 col;
        if (face * dot(N, V) > 0.0) col = vec3(0.9, 0.75, 0.45) * pow(max(dot(reflect(-L, N*sign(face)), V), 0.0), 40.0) * 4.0 + vec3(0.05, 0.06, 0.08)*abs(face);
        else col = vec3(1.0, 0.25, 0.08) * 0.35;
        gl_FragColor = vec4(col*uSunCol*0.4, 1.0);
      }`,
    side: THREE.DoubleSide,
  });
}

// ---------------- Earth's aurorae (night-side auroral ovals around the geomagnetic poles) ----------------
/** Geomagnetic north pole (IGRF-13, 2020): 80.7°N, 72.7°W, as a body-fixed unit vector (lon 0 on +X, east towards −Z). */
export function geomagneticPole(): THREE.Vector3 {
  const la = 80.7 * Math.PI / 180, lo = -72.7 * Math.PI / 180;
  return new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
}

export function auroraMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...sharedUniforms(), uMag: { value: geomagneticPole() }, uTime: { value: 0 }, uAct: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vP; varying vec3 vWorld; varying vec3 vN;
      void main(){ vP = normalize(position); vec4 w = modelMatrix*vec4(position,1.0); vWorld = w.xyz; vN = normalize(mat3(modelMatrix)*position); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${NOISE}
      ${PRE}
      uniform vec3 uMag; uniform float uTime; uniform float uAct;
      varying vec3 vP; varying vec3 vWorld; varying vec3 vN;
      void main(){
        float s = dot(vP, uMag);
        float ml = degrees(asin(clamp(abs(s), 0.0, 1.0)));
        // magnetic longitude around the dipole axis
        vec3 a = normalize(cross(uMag, vec3(0.0,1.0,0.0)));
        vec3 b = cross(uMag, a);
        vec3 q = vP - uMag*s;
        float ph = atan(dot(q, b), dot(q, a));
        float wob = 1.6*sin(ph*3.0 + uTime*0.05) + 1.2*fbm(vec3(ph*2.0, uTime*0.03, s));
        float band = exp(-pow((ml - 67.0 - wob)/(2.6 + 1.2*uAct), 2.0));
        float rays = pow(fbm(vec3(ph*38.0, uTime*0.25, s*4.0)), 2.0)*2.2 + 0.25;
        vec3 N = normalize(vN); vec3 L = normalize(uSunPos - vWorld); vec3 V = normalize(-vWorld);
        float night = smoothstep(0.08, -0.22, dot(N, L));
        float limb = min(4.0, 0.35/(abs(dot(N, V)) + 0.08));
        float I = band*rays*night*limb*uAct;
        if (I < 0.002) discard;
        vec3 green = vec3(0.25, 1.0, 0.45), red = vec3(0.9, 0.2, 0.45);
        vec3 col = mix(green, red, smoothstep(0.55, 1.2, rays))*I*0.9;
        gl_FragColor = vec4(col, 0.0);
      }`,
    defines: { OCTAVES: 3 },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
}
