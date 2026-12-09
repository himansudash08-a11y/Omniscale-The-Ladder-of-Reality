import * as THREE from 'three';
import { NOISE } from '../core/glsl';
import { Q } from '../core/quality';
import { landMask, LAND_W, LAND_H } from '../data/landmask';

/**
 * GPU texture baker: renders equirectangular albedo/roughness, tangent-space normal
 * and auxiliary maps for each body from procedural recipes, straight into mipmapped,
 * anisotropic render targets. The UV layout matches three.js SphereGeometry
 * (u = longitude from −180°, v = 1 at the north pole).
 */

export const RECIPES = [
  'rock', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune',
  'io', 'europa', 'ganymede', 'callisto', 'titan', 'enceladus', 'iapetus', 'icy', 'triton', 'pluto',
  'charon', 'ceres', 'eris', 'haumea', 'makemake', 'sedna', 'phobos', 'mimas', 'clouds', 'supercontinent',
] as const;
export type Recipe = (typeof RECIPES)[number];
export const recipeId = (s: string) => Math.max(0, RECIPES.indexOf(s as Recipe));

/** Major city-light regions: lat, lon, radius (deg), weight. Approximate night-lights hot spots. */
export const CITY_REGIONS: [number, number, number, number][] = [
  [40.5, -74, 4, 1], [42, -83, 5, 0.8], [34, -118, 3, 0.9], [37.5, -122, 2, 0.7], [29.7, -95, 3, 0.7], [33.7, -84.4, 4, 0.6],
  [41.8, -87.7, 3, 0.8], [25.8, -80.2, 2.5, 0.6], [45.5, -73.6, 2.5, 0.5], [19.4, -99.1, 3, 0.8], [-23.5, -46.6, 3, 0.9],
  [-22.9, -43.2, 2, 0.6], [-34.6, -58.4, 2.5, 0.6], [4.6, -74, 2, 0.4], [-12, -77, 1.5, 0.4], [51.5, -0.1, 3, 0.9],
  [48.9, 2.3, 3, 0.8], [50.9, 6.9, 3.5, 0.9], [52.4, 4.9, 2, 0.7], [45.5, 9.2, 3, 0.7], [40.4, -3.7, 2.5, 0.5], [41.9, 12.5, 2, 0.5],
  [52.2, 21, 3, 0.5], [55.75, 37.6, 3, 0.7], [59.9, 30.3, 2, 0.4], [41, 29, 2.5, 0.6], [30, 31.2, 2.5, 0.7], [26.5, 31, 8, 0.25],
  [24.7, 46.7, 2, 0.5], [25.2, 55.3, 2, 0.6], [35.7, 51.4, 2.5, 0.5], [28.6, 77.2, 4, 0.8], [19, 72.8, 3, 0.8], [13, 77.6, 3, 0.6],
  [22.6, 88.4, 3, 0.7], [23.8, 90.4, 2.5, 0.6], [13.75, 100.5, 3, 0.6], [1.35, 103.8, 1.5, 0.6], [-6.2, 106.8, 3, 0.7],
  [14.6, 121, 2.5, 0.6], [22.3, 114.2, 3, 0.9], [31.2, 121.5, 3.5, 1], [39.9, 116.4, 3.5, 0.9], [34.3, 108.9, 3, 0.5],
  [30.6, 104, 3, 0.6], [37.5, 127, 3, 0.9], [35.7, 139.7, 3.5, 1], [34.7, 135.5, 3, 0.9], [-33.9, 151.2, 2.5, 0.6],
  [-37.8, 145, 2.5, 0.5], [-26.2, 28, 3, 0.6], [6.5, 3.4, 2.5, 0.5], [-1.3, 36.8, 2, 0.3], [33.6, 73, 3, 0.5],
];

const BAKE_FRAG = /* glsl */ `
${NOISE}
uniform int uRecipe; uniform int uMode; uniform float uSeed; uniform vec2 uSize; uniform float uRelief;
uniform sampler2D tLand; uniform vec4 uCity[54]; uniform vec3 uTint;
varying vec2 vUv;
#define PI 3.14159265
vec3 dirFromUv(vec2 uv){ float phi = uv.x*6.2831853; float th = (1.0-uv.y)*PI; return vec3(-cos(phi)*sin(th), cos(th), sin(phi)*sin(th)); }
// lat/lon in degrees for a direction (lon 0 at u = 0.5)
vec2 latlon(vec3 d){ float phi = atan(d.z, -d.x); float u = fract(phi/6.2831853 + 1.0); return vec2(degrees(asin(clamp(d.y,-1.0,1.0))), (u-0.5)*360.0); }
vec3 dirFromLatLon(float lat, float lon){ float u = lon/360.0 + 0.5; float v = 0.5 + lat/180.0; return dirFromUv(vec2(u, v)); }
float angTo(vec3 d, float lat, float lon){ return degrees(acos(clamp(dot(d, dirFromLatLon(lat, lon)), -1.0, 1.0))); }
float h31(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 h33(vec3 p){ return vec3(h31(p), h31(p+17.3), h31(p+41.7)); }
float ridged(vec3 p){ return 1.0 - abs(snoise(p)); }
// cellular craters: bowl + raised rim, density and size from the cell hash
float craters(vec3 p, float scale, float density){
  vec3 q = p*scale; vec3 c = floor(q); float h = 0.0;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) for(int k=-1;k<=1;k++){
    vec3 cell = c + vec3(float(i),float(j),float(k));
    vec3 r = h33(cell + uSeed);
    if (r.z > density) continue;
    vec3 ctr = cell + r;
    float rad = 0.25 + 0.45*h31(cell*1.7 + uSeed);
    float d = length(q - ctr) / rad;
    if (d < 1.4) {
      float bowl = d < 1.0 ? (d*d - 1.0) : 0.0;
      float rim = exp(-pow((d - 1.0)/0.18, 2.0)) * 0.35;
      h += (bowl + rim) * rad;
    }
  }
  return h;
}
float land(vec2 ll, vec3 d){
  vec2 uv = vec2(ll.y/360.0 + 0.5, 0.5 - ll.x/180.0);
  float m = texture2D(tLand, uv).r;
  // sub-texel coastline detail
  float n = fbm(d*48.0) * 0.18 + fbm(d*160.0)*0.06;
  return smoothstep(0.42, 0.58, m + n);
}
float landBlur(vec2 ll, float rDeg){
  float s = 0.0;
  for(int i=0;i<8;i++){
    float a = float(i)*0.785398;
    vec2 o = vec2(sin(a), cos(a)/max(0.15, cos(radians(ll.x)))) * rDeg;
    vec2 q = ll + o;
    s += texture2D(tLand, vec2(q.y/360.0 + 0.5, 0.5 - clamp(q.x,-89.9,89.9)/180.0)).r;
  }
  return s/8.0;
}
float capsule(vec3 d, float lat0, float lon0, float lat1, float lon1, float w){
  vec3 a = dirFromLatLon(lat0, lon0), b = dirFromLatLon(lat1, lon1);
  vec3 ab = b - a; float t = clamp(dot(d - a, ab)/dot(ab,ab), 0.0, 1.0);
  return exp(-pow(degrees(length(d - (a + ab*t)))/w, 2.0));
}

// stylised supercontinent mask (not a paleogeographic reconstruction)
float superMask(vec3 d){
  float a = angTo(d, 5.0, 25.0) / 70.0;
  float c = smoothstep(1.0, 0.92, a + 0.22*fbm(d*3.0) + 0.06*fbm(d*14.0));
  float sea = smoothstep(0.16, 0.1, angTo(d, 10.0, 60.0)/70.0 + 0.1*fbm(d*5.0));
  return c * (1.0 - sea);
}
// ---------- recipes: albedo (linear), roughness, height (≈ −1..1) ----------
void rockBase(vec3 d, vec3 c0, vec3 c1, float crat, out vec3 alb, out float rough, out float h){
  float n = fbm(d*3.0 + uSeed);
  h = n*0.3 + craters(d, 6.0, crat)*0.8 + craters(d, 18.0, crat)*0.4 + craters(d, 55.0, crat*0.9)*0.2 + fbm(d*40.0)*0.08;
  alb = mix(c0, c1, smoothstep(-0.4, 0.6, n + h*0.6));
  rough = 0.92;
}
void surface(vec3 d, out vec3 alb, out float rough, out float h){
  vec2 ll = latlon(d);
  alb = vec3(0.5); rough = 0.9; h = 0.0;
  if (uRecipe == 0) { rockBase(d, vec3(0.14,0.13,0.12), vec3(0.24,0.22,0.2), 0.6, alb, rough, h); }
  else if (uRecipe == 1) { // Mercury: grey-brown, heavily cratered, bright rays
    rockBase(d, vec3(0.11,0.105,0.1), vec3(0.2,0.19,0.17), 0.7, alb, rough, h);
    float rays = smoothstep(0.55, 1.0, ridged(d*14.0)) * exp(-angTo(d, -10.0, 30.0)/35.0);
    alb += rays*0.08;
  } else if (uRecipe == 2) { // Venus cloud deck: sheared bands and a dark "Y"
    vec3 q = vec3(d.x, d.y*3.0, d.z);
    float w = fbm(q*2.0 + fbm(d*3.0)*1.5);
    float y = abs(ll.x) < 40.0 ? smoothstep(0.2, 0.0, abs(ll.x/40.0 - 0.5*sin(radians(ll.y*2.0)))) : 0.0;
    alb = mix(vec3(0.82,0.72,0.5), vec3(0.95,0.9,0.75), 0.5 + 0.4*w) * (1.0 - 0.12*y);
    rough = 0.95;
  } else if (uRecipe == 3) { // Earth: present-day biomes (shader blends deep-time states)
    float lat = ll.x, alat = abs(lat);
    float n = fbm(d*9.0), m = fbm(d*30.0);
    vec3 forest = vec3(0.04,0.09,0.03), boreal = vec3(0.04,0.07,0.05), grass = vec3(0.16,0.17,0.07), tundra = vec3(0.22,0.2,0.16);
    vec3 sand = vec3(0.55,0.42,0.26), rockc = vec3(0.3,0.26,0.22);
    vec3 c = alat < 15.0 ? mix(forest, grass, smoothstep(8.0, 15.0, alat)) : alat < 45.0 ? mix(grass, vec3(0.12,0.14,0.06), smoothstep(30.0,45.0,alat)) : alat < 62.0 ? boreal : tundra;
    float desert = 0.0;
    desert = max(desert, smoothstep(16.0, 6.0, angTo(d, 22.0, 12.0)));
    desert = max(desert, smoothstep(10.0, 3.0, angTo(d, 23.0, 47.0)));
    desert = max(desert, smoothstep(14.0, 5.0, angTo(d, -25.0, 130.0)));
    desert = max(desert, smoothstep(9.0, 3.0, angTo(d, 42.0, 100.0)));
    desert = max(desert, smoothstep(6.0, 2.0, angTo(d, 39.0, 83.0)));
    desert = max(desert, smoothstep(6.0, 2.0, angTo(d, -23.0, 21.0)));
    desert = max(desert, smoothstep(5.0, 1.5, angTo(d, 37.0, -114.0)));
    desert = max(desert, smoothstep(5.0, 1.5, angTo(d, 27.0, 70.0)));
    desert = max(desert, smoothstep(5.0, 1.0, angTo(d, -24.0, -69.0)));
    desert = clamp(desert + n*0.25, 0.0, 1.0);
    c = mix(c, mix(sand, vec3(0.62,0.5,0.32), m*0.5+0.5), desert);
    c *= 0.8 + 0.4*(m*0.5+0.5);
    float elev = ridged(d*7.0)*0.6 + capsule(d, 28.0, 78.0, 34.0, 95.0, 5.0)*1.2 + capsule(d, -50.0, -73.0, 8.0, -77.0, 3.0)*0.9 + capsule(d, 32.0, -108.0, 58.0, -125.0, 4.0)*0.6 + capsule(d, 44.0, 5.0, 47.0, 15.0, 2.0)*0.6;
    c = mix(c, rockc, smoothstep(0.9, 1.4, elev)*0.6);
    float iceSheet = max(smoothstep(-62.0, -66.0, lat), smoothstep(14.0, 9.0, angTo(d, 72.0, -40.0)));
    c = mix(c, vec3(0.85,0.88,0.92), iceSheet);
    alb = c; rough = mix(0.85, 0.6, iceSheet); h = elev * land(ll, d);
  } else if (uRecipe == 4) { // Moon: maria concentrated on the near side (+X, lon 0)
    rockBase(d, vec3(0.16,0.155,0.15), vec3(0.3,0.29,0.28), 0.65, alb, rough, h);
    float near = dot(d, vec3(1.0,0.0,0.0));
    float mare = smoothstep(0.05, 0.35, fbm(d*1.6 + 3.0)*0.8 + near*0.35 - 0.1);
    alb = mix(alb, vec3(0.06,0.06,0.065)*(0.9+0.2*fbm(d*20.0)), mare*0.92);
    h = mix(h, h*0.3 - 0.2, mare);
    float rays = smoothstep(0.6, 1.0, ridged(d*22.0)) * (exp(-angTo(d, -43.3, -11.2)/22.0) + 0.6*exp(-angTo(d, 9.6, -20.1)/14.0));
    alb += rays*0.12 + exp(-pow(angTo(d,-43.3,-11.2)/1.6,2.0))*0.2;
  } else if (uRecipe == 5) { // Mars
    float n = fbm(d*4.0 + 7.0), m = fbm(d*18.0);
    vec3 bright = vec3(0.42,0.2,0.09), dark = vec3(0.17,0.09,0.05);
    float darkness = smoothstep(0.0, 0.4, n) * smoothstep(55.0, 20.0, abs(ll.x + 10.0));
    darkness = max(darkness, smoothstep(14.0, 4.0, angTo(d, 8.0, 69.0)));
    darkness = max(darkness, smoothstep(14.0, 4.0, angTo(d, 47.0, -30.0))*0.8);
    float hellas = smoothstep(18.0, 6.0, angTo(d, -42.4, 70.5));
    alb = mix(bright, dark, darkness*0.75) * (0.85 + 0.3*(m*0.5+0.5));
    alb = mix(alb, vec3(0.55,0.35,0.2), hellas*0.5);
    h = n*0.4 + craters(d, 8.0, 0.45)*0.5 + craters(d, 30.0, 0.5)*0.2;
    h += exp(-pow(angTo(d, 18.65, -133.8)/4.0, 2.0))*3.0 + exp(-pow(angTo(d, 1.5, -112.0)/9.0, 2.0))*1.2;
    h += (exp(-pow(angTo(d, 8.0, -121.0)/2.5,2.0)) + exp(-pow(angTo(d, -1.0, -113.0)/2.5,2.0)) + exp(-pow(angTo(d, -9.0, -105.0)/2.5,2.0)))*1.5;
    h -= capsule(d, -6.0, -85.0, -12.0, -45.0, 2.0)*1.8 + hellas*1.5;
    float cap = smoothstep(84.0, 80.0, 90.0 - abs(ll.x) + fbm(d*12.0)*5.0) * 1.0;
    alb = mix(alb, vec3(0.86,0.84,0.82), clamp(smoothstep(81.0, 86.0, abs(ll.x) + fbm(d*10.0)*4.0), 0.0, 1.0));
    rough = 0.95;
  } else if (uRecipe == 6 || uRecipe == 7) { // Jupiter / Saturn bands
    bool jup = uRecipe == 6;
    float lat = ll.x;
    vec3 warp = vec3(fbm(d*vec3(2.0, 12.0, 2.0)), fbm(d*vec3(3.0,16.0,3.0)+5.0), 0.0);
    float lw = lat + (jup ? 2.5 : 1.2)*warp.x + 0.8*fbm(d*vec3(6.0,40.0,6.0));
    float b = sin(radians(lw)*(jup ? 9.0 : 7.0)) + 0.4*sin(radians(lw)*(jup ? 23.0 : 17.0) + 1.3);
    vec3 zone = jup ? vec3(0.86,0.8,0.68) : vec3(0.88,0.8,0.6);
    vec3 belt = jup ? vec3(0.55,0.36,0.22) : vec3(0.72,0.6,0.4);
    vec3 c = mix(belt, zone, smoothstep(-0.4, 0.6, b));
    c *= 0.9 + 0.2*fbm(d*vec3(8.0,60.0,8.0));
    if (jup) {
      // Great Red Spot (~22°S), an oval 1.3× wider than tall, with turbulent wake
      vec2 g = vec2((ll.y + 60.0)*cos(radians(22.0)) / 12.0, (lat + 22.4)/7.0);
      float grs = smoothstep(1.0, 0.6, length(g) + 0.15*fbm(d*30.0));
      c = mix(c, vec3(0.72,0.3,0.16), grs);
      c = mix(c, vec3(0.9,0.85,0.75), smoothstep(1.15, 1.0, length(g))*smoothstep(0.9, 1.0, length(g))*0.5);
      c = mix(c, c*0.75, smoothstep(0.0, 1.0, 1.0 - abs(lat)/90.0)*0.0 + smoothstep(60.0, 80.0, abs(lat))*0.4);
    } else {
      // north-polar hexagon
      float r = 90.0 - lat; float a = radians(ll.y);
      float hex = r / (cos(PI/6.0) / cos(mod(a, PI/3.0) - PI/6.0));
      c = mix(c, vec3(0.45,0.5,0.55), smoothstep(14.5, 13.5, hex)*smoothstep(11.0,12.5,hex)*0.6 + smoothstep(5.0, 0.0, r)*0.5);
      c = mix(c, vec3(0.6,0.62,0.66), smoothstep(65.0, 85.0, lat)*0.4);
    }
    alb = c; rough = 1.0; h = 0.0;
  } else if (uRecipe == 8) { // Uranus
    float b = sin(radians(ll.x + fbm(d*vec3(2.,10.,2.))*2.0)*8.0);
    alb = mix(vec3(0.55,0.8,0.84), vec3(0.6,0.84,0.86), b*0.5+0.5) * (1.0 + 0.04*fbm(d*vec3(4.,30.,4.)));
    alb = mix(alb, vec3(0.7,0.86,0.88), smoothstep(50.0, 85.0, ll.x)*0.5);
    rough = 1.0;
  } else if (uRecipe == 9) { // Neptune: deep blue, bands, Great Dark Spot, white cirrus
    float b = sin(radians(ll.x + fbm(d*vec3(2.,10.,2.))*3.0)*9.0);
    alb = mix(vec3(0.16,0.3,0.7), vec3(0.24,0.4,0.82), b*0.5+0.5);
    vec2 g = vec2((ll.y - 40.0)*cos(radians(20.0))/14.0, (ll.x + 20.0)/7.0);
    alb = mix(alb, vec3(0.08,0.14,0.4), smoothstep(1.0, 0.6, length(g)));
    float cir = smoothstep(0.55, 0.85, fbm(d*vec3(3.0,40.0,3.0) + 2.0)) * smoothstep(1.4, 1.0, length(g - vec2(0.0, 1.4)) + 0.3);
    alb = mix(alb, vec3(0.9,0.95,1.0), max(cir, smoothstep(0.7,0.9, fbm(d*vec3(2.,50.,2.)+9.0))*0.6));
    rough = 1.0;
  } else if (uRecipe == 10) { // Io: sulfur plains, dark paterae, red Pele ring
    float n = fbm(d*5.0), m = fbm(d*20.0);
    alb = mix(vec3(0.78,0.68,0.22), vec3(0.88,0.85,0.62), smoothstep(-0.3,0.4,n));
    alb = mix(alb, vec3(0.6,0.38,0.15), smoothstep(0.2,0.6,m)*0.5);
    vec3 q = d*9.0; vec3 c = floor(q);
    for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) for(int k=-1;k<=1;k++){
      vec3 cell = c + vec3(float(i),float(j),float(k)); vec3 r = h33(cell);
      if (r.x > 0.55) continue;
      float dd = length(q - cell - r);
      alb = mix(alb, vec3(0.05,0.04,0.03), smoothstep(0.12, 0.06, dd));
      alb = mix(alb, vec3(0.6,0.2,0.08), smoothstep(0.45,0.38,dd)*smoothstep(0.3,0.37,dd)*0.6*r.y);
    }
    float pele = angTo(d, -18.7, -104.0);
    alb = mix(alb, vec3(0.65,0.22,0.1), smoothstep(9.0, 7.0, pele)*smoothstep(4.0, 6.0, pele)*0.8);
    h = n*0.2; rough = 0.85;
  } else if (uRecipe == 11) { // Europa: ice with reddish-brown lineae
    float n = fbm(d*4.0);
    alb = mix(vec3(0.82,0.78,0.7), vec3(0.7,0.62,0.52), smoothstep(-0.1,0.5,n)*0.6);
    float l1 = smoothstep(0.035, 0.0, abs(snoise(d*6.0))), l2 = smoothstep(0.03, 0.0, abs(snoise(d*13.0+3.0))), l3 = smoothstep(0.02, 0.0, abs(snoise(d*29.0+7.0)));
    alb = mix(alb, vec3(0.45,0.25,0.15), clamp(l1*0.8 + l2*0.6 + l3*0.4, 0.0, 1.0));
    h = (l1 + l2*0.5)*0.15 + n*0.05; rough = 0.55;
  } else if (uRecipe == 12) { // Ganymede: dark regio + bright grooved terrain
    float n = fbm(d*3.0 + 2.0);
    float darkR = smoothstep(0.0, 0.25, n);
    float grooves = 0.5 + 0.5*sin(dot(d, normalize(vec3(1.0,0.3,0.6)))*180.0 + fbm(d*8.0)*8.0);
    alb = mix(vec3(0.5,0.47,0.42)*(0.85+0.15*grooves), vec3(0.22,0.2,0.17), darkR);
    alb = mix(alb, vec3(0.85,0.85,0.85), smoothstep(70.0, 85.0, abs(ll.x))*0.5);
    h = craters(d, 10.0, 0.45)*0.5 + grooves*0.05*(1.0-darkR);
    alb += max(0.0, -h)*0.0 + smoothstep(-0.2, -0.6, craters(d, 25.0, 0.4))*0.25;
    rough = 0.8;
  } else if (uRecipe == 13) { // Callisto: dark, saturated with bright craters
    rockBase(d, vec3(0.14,0.12,0.1), vec3(0.24,0.21,0.18), 0.85, alb, rough, h);
    alb += smoothstep(-0.25, -0.7, craters(d, 30.0, 0.8))*0.25 + smoothstep(-0.2,-0.6,craters(d, 80.0, 0.8))*0.15;
  } else if (uRecipe == 14) { // Titan surface (mostly hidden by haze): dunes and dark seas
    float n = fbm(d*3.0);
    alb = mix(vec3(0.45,0.32,0.16), vec3(0.18,0.12,0.07), smoothstep(-0.1,0.3,n)*smoothstep(35.0,5.0,abs(ll.x)));
    alb = mix(alb, vec3(0.02,0.02,0.03), smoothstep(65.0, 75.0, ll.x + fbm(d*8.0)*6.0)*0.8);
    h = n*0.1; rough = 0.8;
  } else if (uRecipe == 15) { // Enceladus: brightest surface + blue "tiger stripes"
    rockBase(d, vec3(0.88,0.9,0.92), vec3(0.95,0.96,0.97), 0.35, alb, rough, h);
    float stripes = smoothstep(-55.0, -75.0, ll.x) * smoothstep(0.06, 0.0, abs(sin(radians(ll.y)*1.0 + (ll.x+90.0)*0.35)));
    alb = mix(alb, vec3(0.55,0.7,0.85), stripes); h *= 0.6; rough = 0.5;
  } else if (uRecipe == 16) { // Iapetus: two-tone
    rockBase(d, vec3(0.5,0.48,0.45), vec3(0.75,0.73,0.7), 0.6, alb, rough, h);
    float dark = smoothstep(0.1, -0.25, dot(d, vec3(0.0,0.0,1.0)) + fbm(d*6.0)*0.2) * smoothstep(75.0, 50.0, abs(ll.x));
    alb = mix(alb, vec3(0.05,0.035,0.025), dark);
    h += smoothstep(3.0, 0.0, abs(ll.x))*0.8;
  } else if (uRecipe == 17 || uRecipe == 27) { // generic icy moon / Mimas (Herschel)
    rockBase(d, uTint*0.75, uTint, 0.7, alb, rough, h);
    if (uRecipe == 27) h += (smoothstep(22.0, 0.0, angTo(d, 0.0, 0.0)) * -1.5 + exp(-pow((angTo(d,0.0,0.0)-22.0)/3.0,2.0))*0.8 + exp(-pow(angTo(d,0.0,0.0)/3.0,2.0))*1.0);
  } else if (uRecipe == 18) { // Triton: cantaloupe terrain and pinkish south polar cap
    float c = 0.5 + 0.5*sin(snoise(d*14.0)*6.0);
    alb = mix(vec3(0.62,0.55,0.5), vec3(0.75,0.68,0.62), c);
    alb = mix(alb, vec3(0.9,0.78,0.74), smoothstep(-5.0, -25.0, ll.x + fbm(d*6.0)*8.0));
    h = c*0.12; rough = 0.6;
  } else if (uRecipe == 19) { // Pluto: Tombaugh Regio "heart", Cthulhu Macula
    float n = fbm(d*5.0);
    alb = mix(vec3(0.55,0.42,0.3), vec3(0.75,0.62,0.48), n*0.5+0.5);
    float cth = smoothstep(0.3, -0.1, abs(ll.x + 5.0)/22.0 - 0.6 + n*0.25) * smoothstep(70.0, 40.0, abs(ll.y - 80.0));
    alb = mix(alb, vec3(0.18,0.07,0.04), cth);
    float heart = min(angTo(d, 25.0, 175.0) / 22.0, angTo(d, 5.0, 160.0) / 18.0);
    heart = smoothstep(1.0, 0.85, heart + 0.08*fbm(d*18.0));
    alb = mix(alb, vec3(0.92,0.88,0.82), heart);
    h = craters(d, 9.0, 0.35)*0.3*(1.0-heart) + n*0.1; rough = mix(0.85, 0.4, heart);
  } else if (uRecipe == 20) { // Charon with red Mordor Macula
    rockBase(d, vec3(0.3,0.3,0.3), vec3(0.45,0.44,0.43), 0.5, alb, rough, h);
    alb = mix(alb, vec3(0.3,0.14,0.08), smoothstep(65.0, 80.0, ll.x + fbm(d*8.0)*5.0));
  } else if (uRecipe == 21) { // Ceres with Occator bright spots
    rockBase(d, vec3(0.08,0.08,0.08), vec3(0.13,0.13,0.12), 0.7, alb, rough, h);
    alb = mix(alb, vec3(0.9,0.9,0.88), smoothstep(1.2, 0.4, angTo(d, 19.8, -120.0)));
  } else if (uRecipe >= 22 && uRecipe <= 25) { // Eris / Haumea / Makemake / Sedna
    vec3 base = uRecipe == 22 ? vec3(0.92,0.92,0.92) : uRecipe == 23 ? vec3(0.85,0.85,0.88) : uRecipe == 24 ? vec3(0.65,0.45,0.32) : vec3(0.5,0.18,0.1);
    float n = fbm(d*4.0);
    alb = base * (0.85 + 0.2*n); h = n*0.15 + craters(d, 8.0, 0.3)*0.2; rough = 0.6;
    if (uRecipe == 23) alb = mix(alb, vec3(0.55,0.25,0.2), smoothstep(16.0, 10.0, angTo(d, 0.0, 0.0)));
  } else if (uRecipe == 26) { // Phobos/Deimos: dark, grooves, Stickney
    rockBase(d, vec3(0.06,0.055,0.05), vec3(0.11,0.1,0.09), 0.7, alb, rough, h);
    h += smoothstep(0.05, 0.0, abs(sin(dot(d, vec3(0.2,1.0,0.1))*60.0)))*-0.1;
    h += smoothstep(30.0, 0.0, angTo(d, 0.0, -50.0)) * -1.2;
  } else if (uRecipe == 28) { // Earth clouds: ITCZ, subtropical clear, storm tracks
    float lat = ll.x, alat = abs(lat);
    vec3 w = d + 0.25*vec3(fbm(d*3.0), fbm(d*3.0+4.0), fbm(d*3.0+8.0));
    float n = fbm(w*vec3(4.0, 7.0, 4.0)) * 0.6 + fbm(w*22.0)*0.3 + fbm(w*70.0)*0.1;
    float belt = 0.5*exp(-pow(lat/8.0, 2.0)) + 0.55*exp(-pow((alat-52.0)/12.0, 2.0)) - 0.25*exp(-pow((alat-24.0)/8.0, 2.0)) + 0.25*smoothstep(65.0, 80.0, alat);
    float cov = smoothstep(0.05, 0.55, n + belt*0.55);
    alb = vec3(1.0); rough = cov; h = cov;
  } else if (uRecipe == 29) {
    alb = vec3(superMask(d)); rough = 1.0; h = 0.0;
  }
}

void main(){
  vec3 d = dirFromUv(vUv);
  vec3 alb; float rough; float h;
  if (uMode == 0) {
    surface(d, alb, rough, h);
    gl_FragColor = vec4(pow(clamp(alb, 0.0, 1.0), vec3(1.0/2.2)), rough);
  } else if (uMode == 1) {
    // tangent-space normal from height differences along +u (east) and +v (north)
    vec2 e = 1.0 / uSize;
    float h0, hu, hv; vec3 a; float r;
    surface(d, a, r, h0);
    surface(dirFromUv(vUv + vec2(e.x, 0.0)), a, r, hu);
    surface(dirFromUv(vUv + vec2(0.0, e.y)), a, r, hv);
    float sinT = max(0.02, sqrt(1.0 - d.y*d.y));
    float dhdu = (hu - h0) / (6.2831853 * e.x * sinT);
    float dhdv = (hv - h0) / (PI * e.y);
    vec3 n = normalize(vec3(-dhdu*uRelief, -dhdv*uRelief, 1.0));
    gl_FragColor = vec4(n*0.5 + 0.5, h0*0.5 + 0.5);
  } else {
    // Earth auxiliary: R land now, G supercontinent, B elevation (0.5 = sea level), A city-light potential
    vec2 ll = latlon(d);
    float L = land(ll, d);
    vec3 a; float r;
    surface(d, a, r, h);
    float coastDist = 1.0 - landBlur(ll, 2.5)*0.5 - landBlur(ll, 6.0)*0.5;
    float elev = L > 0.5 ? 0.5 + 0.5*clamp(h*0.35 + (1.0-coastDist)*0.2, 0.0, 1.0) : 0.5 - 0.5*clamp(coastDist*1.3 + fbm(d*6.0)*0.15, 0.0, 1.0);
    float city = 0.0;
    for (int i = 0; i < 54; i++) { vec4 c = uCity[i]; city += c.w * exp(-pow(angTo(d, c.x, c.y)/c.z, 2.0)); }
    float speck = smoothstep(0.45, 0.9, fbm(d*120.0)*0.5 + fbm(d*400.0)*0.5);
    float popBelt = smoothstep(62.0, 45.0, abs(ll.x)) * smoothstep(-0.2, 0.3, 1.0 - coastDist) * 0.35;
    city = clamp((city + popBelt) * (0.35 + speck*1.2), 0.0, 1.0) * L;
    gl_FragColor = vec4(L, superMask(d), elev, city);
  }
}`;

const BAKE_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

let landTex: THREE.DataTexture | null = null;
function landTexture(): THREE.DataTexture {
  if (landTex) return landTex;
  landTex = new THREE.DataTexture(landMask() as Uint8Array<ArrayBuffer>, LAND_W, LAND_H, THREE.RedFormat, THREE.UnsignedByteType);
  landTex.wrapS = THREE.RepeatWrapping;
  landTex.magFilter = THREE.LinearFilter;
  landTex.minFilter = THREE.LinearFilter;
  landTex.needsUpdate = true;
  return landTex;
}

export function bakeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRecipe: { value: 0 },
      uMode: { value: 0 },
      uSeed: { value: 0 },
      uSize: { value: new THREE.Vector2(1024, 512) },
      uRelief: { value: 0.05 },
      tLand: { value: null },
      uCity: { value: CITY_REGIONS.map(([a, b, c, d]) => new THREE.Vector4(a, b, c, d)) },
      uTint: { value: new THREE.Color(0.85, 0.85, 0.85) },
    },
    defines: { OCTAVES: Math.max(5, Q.octaves + 1) },
    vertexShader: BAKE_VERT,
    fragmentShader: BAKE_FRAG,
    depthTest: false,
    depthWrite: false,
  });
}

/** Height-relief strength per recipe (normal-map steepness). */
const RELIEF: Partial<Record<Recipe, number>> = {
  mercury: 0.12, moon: 0.12, mars: 0.06, earth: 0.035, io: 0.04, europa: 0.05, ganymede: 0.08, callisto: 0.12, icy: 0.12, mimas: 0.15,
  enceladus: 0.08, iapetus: 0.1, triton: 0.06, pluto: 0.06, charon: 0.1, ceres: 0.12, phobos: 0.2, rock: 0.12, eris: 0.05, haumea: 0.05, makemake: 0.05, sedna: 0.05,
};

export interface Baked {
  map: THREE.Texture;
  normal: THREE.Texture | null;
  aux: THREE.Texture | null;
  size: number;
  targets: THREE.WebGLRenderTarget[];
}

export class Baker {
  private mat = bakeMaterial();
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor(private renderer: THREE.WebGLRenderer) {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.mat.uniforms.tLand.value = landTexture();
  }

  private target(w: number): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(w, w / 2, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      anisotropy: Q.settings.aniso,
    });
    return rt;
  }

  private run(rt: THREE.WebGLRenderTarget, recipe: number, mode: number, seed: number, relief: number, tint?: THREE.Color): void {
    const u = this.mat.uniforms;
    u.uRecipe.value = recipe;
    u.uMode.value = mode;
    u.uSeed.value = seed;
    u.uRelief.value = relief;
    (u.uSize.value as THREE.Vector2).set(rt.width, rt.height);
    if (tint) (u.uTint.value as THREE.Color).copy(tint);
    const prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(rt);
    this.renderer.render(this.scene, this.cam);
    this.renderer.setRenderTarget(prev);
  }

  /** Bake one body. Earth also gets its auxiliary map; gas giants and Venus skip normals. */
  bake(recipe: string, width: number, seed = 1, tint?: THREE.Color): Baked {
    const id = recipeId(recipe);
    const targets: THREE.WebGLRenderTarget[] = [];
    const map = this.target(width);
    targets.push(map);
    this.run(map, id, 0, seed, 0, tint);
    let normal: THREE.WebGLRenderTarget | null = null;
    const relief = RELIEF[recipe as Recipe];
    if (relief) {
      normal = this.target(width);
      targets.push(normal);
      this.run(normal, id, 1, seed, relief * Math.max(1, width / 1024));
    }
    let aux: THREE.WebGLRenderTarget | null = null;
    if (recipe === 'earth') {
      aux = this.target(width);
      targets.push(aux);
      this.run(aux, id, 2, seed, 0);
    }
    return { map: map.texture, normal: normal?.texture ?? null, aux: aux?.texture ?? null, size: width, targets };
  }

  dispose(): void {
    this.mat.dispose();
  }
}

export function disposeBaked(b: Baked | null | undefined): void {
  b?.targets.forEach((t) => t.dispose());
}
