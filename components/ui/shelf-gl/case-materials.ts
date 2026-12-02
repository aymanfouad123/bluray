import * as T from 'three';
import type { Movie } from '@/lib/collection';
import { ART_FRONT_W, ART_H, CASE_D, CASE_H, CASE_MM, CASE_W, MM } from './constants';

function hash2(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Periodic 2D value noise so RepeatWrapping on film normal maps is 100% seamless in X and Y. */
function periodicNoise(x: number, y: number, px: number, py: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % px) + px) % px;
  const iy0 = ((y0 % py) + py) % py;
  const ix1 = (ix0 + 1) % px;
  const iy1 = (iy0 + 1) % py;
  const a = hash2(ix0, iy0);
  const b = hash2(ix1, iy0);
  const c = hash2(ix0, iy1);
  const d = hash2(ix1, iy1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function periodicFbm(u: number, v: number, baseX: number, baseY: number, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let px = baseX;
  let py = baseY;
  for (let i = 0; i < octaves; i++) {
    val += amp * periodicNoise(u * px, v * py, px, py);
    px *= 2;
    py *= 2;
    amp *= 0.5;
  }
  return val;
}

/**
 * Anisotropic clear polypropylene outer-sleeve normal map (seamless in X & Y).
 * Combines broad silky vinyl undulations across the cover body with tighter subtle
 * tension micro-ripples near the top & bottom heat-weld seams so studio scrims glide
 * authentically across every case.
 */
export function createFilmNormalMap(size = 512): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Broad organic flexible-vinyl waves + subtle anisotropic horizontal shimmer (100% periodic in U & V)
      const broad = periodicFbm(u, v, 3, 4, 4);
      const microRipple =
        0.1 * periodicFbm(u, v, 8, 3, 2) + 0.03 * Math.sin(u * Math.PI * 12 + v * Math.PI * 4);
      height[y * size + x] = broad + microRipple;
    }
  }

  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const i = (y * size + x) * 4;
      img.data[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.NoColorSpace;
  map.needsUpdate = true;
  return map;
}

/** Shared polypropylene optical injection (SSS wrap, backlit scatter, TIR edge piping & seam shadow). */
function applyPolypropyleneOptics(material: T.MeshPhysicalMaterial, variant: 'hero' | 'neighbor') {
  const isHero = variant === 'hero';
  material.onBeforeCompile = shader => {
    shader.uniforms['uCaseHalfW'] = { value: CASE_W / 2 };
    shader.uniforms['uCaseHalfH'] = { value: CASE_H / 2 };
    shader.uniforms['uCaseHalfD'] = { value: CASE_D / 2 };
    shader.uniforms['uSssGain'] = { value: isHero ? 0.88 : 0.96 };
    shader.uniforms['uTirGain'] = { value: isHero ? 0.72 : 0.68 };

    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        /* glsl */ `
        varying vec3 vLocalPos;
        varying vec3 vWorldNorm;
        void main() {
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vLocalPos = position;
        vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `
        uniform float uCaseHalfW;
        uniform float uCaseHalfH;
        uniform float uCaseHalfD;
        uniform float uSssGain;
        uniform float uTirGain;
        varying vec3 vLocalPos;
        varying vec3 vWorldNorm;
        void main() {
        `,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 wN = normalize(vWorldNorm);
        float nDotV = saturate(dot(geometryNormal, geometryViewDir));
        float grazing = 1.0 - nDotV;

        // 1. Subsurface pigment scatter inside semi-translucent Viva Elite blue polypropylene:
        // keeps top spine caps & crown luminous royal-cerulean even against a dark studio backdrop.
        vec3 keyDir = normalize(vec3(-0.32, 0.84, 0.44));
        vec3 backDir = normalize(vec3(0.14, 0.34, -0.93));
        float wrapKey = saturate((dot(wN, keyDir) + 0.58) / 1.58);
        float backGlow = pow(max(saturate(dot(-wN, backDir) * 0.5 + 0.5), 1e-4), 1.8) * 0.42;
        // Thin outer crown dome & right/bottom lips scatter slightly more light than deep walls
        float topEdgeBoost = smoothstep(uCaseHalfH - 0.16, uCaseHalfH, vLocalPos.y) * 0.35;
        float rightEdgeBoost = smoothstep(uCaseHalfW - 0.1, uCaseHalfW, vLocalPos.x) * 0.25;
        float sssWeight = (wrapKey * 0.65 + backGlow + topEdgeBoost + rightEdgeBoost) * uSssGain;
        vec3 ceruleanBody = vec3(0.016, 0.142, 0.425);
        outgoingLight += ceruleanBody * sssWeight;

        // 2. Light-coupled Total Internal Reflection (TIR) piping along polished molded bevels
        float lightCoupling = 0.38 + 0.62 * saturate(wN.y * 0.6 + abs(wN.x) * 0.35 + 0.35);
        float tirEdge = pow(max(grazing, 1e-4), 2.75) * lightCoupling * uTirGain;
        vec3 skyPipe = vec3(0.085, 0.36, 0.78);
        outgoingLight += skyPipe * tirEdge;

        // 3. Molded upper crown horizontal contour highlight bar (subtle top-of-crown step seen in INSIDE)
        float frontFace = smoothstep(uCaseHalfD - 0.018, uCaseHalfD - 0.002, vLocalPos.z);
        float crownDelta = (vLocalPos.y - (uCaseHalfH - 0.048)) / 0.014;
        float crownRidge = exp(-(crownDelta * crownDelta));
        outgoingLight += vec3(0.11, 0.32, 0.58) * frontFace * crownRidge * (0.28 + 0.45 * wrapKey);

        // 4. Deep cobalt edge density on thick grazing corners (neighbor parity)
        ${
          isHero
            ? ''
            : `
        vec3 deepCobalt = vec3(0.006, 0.055, 0.21);
        outgoingLight = mix(outgoingLight, deepCobalt, pow(max(grazing, 1e-4), 1.9) * 0.22);
        `
        }

        // 5. Crisp dark micro-occlusion inside the recessed clamshell parting groove on top/right/bottom
        float nonSpine = smoothstep(-uCaseHalfW + 0.06, -uCaseHalfW + 0.14, vLocalPos.x);
        float inGroove = (1.0 - smoothstep(0.002, 0.0085, abs(vLocalPos.z))) * nonSpine;
        // Only darken outer perimeter wall (not front/back flat faces)
        float outerWall = 1.0 - smoothstep(uCaseHalfD - 0.04, uCaseHalfD - 0.01, abs(vLocalPos.z));
        outgoingLight *= 1.0 - inGroove * outerWall * 0.52;

        #include <opaque_fragment>
        `,
      );
  };
  material.customProgramCacheKey = () => `viva-polypropylene-${variant}-v5`;
}

/**
 * Hero semi-translucent Viva Elite blue polypropylene shell.
 * Balances real optical transmission (~0.45) over internal cobalt ribs with internal cerulean
 * subsurface scattering and TIR edge light-piping so it looks unmistakably physical on dark studio stages.
 */
export function createHeroShellMaterial(): T.MeshPhysicalMaterial {
  const material = new T.MeshPhysicalMaterial({
    color: '#1b94f5',
    metalness: 0,
    roughness: 0.125,
    transmission: 0.46,
    ior: 1.49,
    thickness: 0.38,
    attenuationColor: new T.Color('#0449b8'),
    attenuationDistance: 0.34,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    specularIntensity: 1,
    specularColor: new T.Color('#dcf4ff'),
    envMapIntensity: 1.55,
  });
  applyPolypropyleneOptics(material, 'hero');
  return material;
}

/**
 * Calibrated fast-path translucent polypropylene for spine-out neighbors.
 * Shares the exact same cerulean SSS + TIR optics as heroShell so transitions into focus
 * have zero optical pop while avoiding per-neighbor transmission render passes.
 */
export function createNeighborShellMaterial(): T.MeshPhysicalMaterial {
  const material = new T.MeshPhysicalMaterial({
    color: '#1684e4',
    metalness: 0,
    roughness: 0.13,
    transparent: true,
    opacity: 0.92,
    depthWrite: true,
    ior: 1.49,
    clearcoat: 1,
    clearcoatRoughness: 0.032,
    specularIntensity: 1,
    specularColor: new T.Color('#d6f0ff'),
    envMapIntensity: 1.5,
  });
  applyPolypropyleneOptics(material, 'neighbor');
  return material;
}

/**
 * Opaque deep cobalt-blue internal molding (alignment tabs, clasp ribs, spine web, tray core).
 * Refracted through the hero translucent shell and creates authentic hollow-vs-wall depth.
 */
export function createInnerStructureMaterial(): T.MeshPhysicalMaterial {
  return new T.MeshPhysicalMaterial({
    color: '#063685',
    metalness: 0.02,
    roughness: 0.3,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.78,
  });
}

/** Fine clear-polypropylene heat-weld seam bead material along top & bottom sleeve edges. */
export function createSleeveRimMaterial(): T.MeshPhysicalMaterial {
  return new T.MeshPhysicalMaterial({
    color: '#e4f4ff',
    metalness: 0,
    roughness: 0.06,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.025,
    envMapIntensity: 2.1,
  });
}

/**
 * Precision-crafted geometric Blu-ray Disc™ trademark emblem:
 * Sleek italicized lowercase 'b' + sweeping tapered optical crescent + refined wordmark.
 */
function drawBluRayMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string,
  includeWordmark: boolean,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;

  // Stylized italic 'b' + crescent swash
  ctx.save();
  ctx.translate(0, includeWordmark ? -24 : -6);

  // Slanted geometric 'b' silhouette (authentic italic ~18 deg slant)
  ctx.save();
  ctx.transform(1, 0, -0.33, 1, 0, 0);

  ctx.beginPath();
  // Top-left of ascender stem (slightly rounded tip)
  ctx.moveTo(-21, -36);
  ctx.lineTo(-2, -36);
  // Down right side of stem into upper bowl junction
  ctx.lineTo(-6, -11);
  // Outer sweeping rounded bowl of 'b'
  ctx.bezierCurveTo(10, -16, 33, -13, 33, 2);
  ctx.bezierCurveTo(33, 17, 13, 22, -16, 20);
  // Clean bottom-left heel back up ascender
  ctx.bezierCurveTo(-24, 20, -27, 16, -26, 9);
  ctx.lineTo(-21, -36);
  ctx.closePath();

  // Inner counter cutout (sleek horizontal teardrop inside bowl)
  ctx.moveTo(-4, -1);
  ctx.bezierCurveTo(10, -3, 17, 0, 15, 7);
  ctx.bezierCurveTo(13, 13, 1, 14, -7, 11);
  ctx.bezierCurveTo(-11, 9, -10, 1, -4, -1);
  ctx.closePath();
  ctx.fill('evenodd');
  ctx.restore();

  // Sweeping tapered optical-disc crescent arc beneath & wrapping right of the 'b'
  ctx.beginPath();
  ctx.moveTo(-42, 23);
  ctx.bezierCurveTo(-14, 30, 24, 28, 49, 12);
  ctx.bezierCurveTo(53, 9, 55, 7, 56, 5);
  ctx.bezierCurveTo(51, 15, 42, 24, 26, 30);
  ctx.bezierCurveTo(3, 38, -24, 36, -45, 27);
  ctx.bezierCurveTo(-47, 26, -45, 22, -42, 23);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  if (includeWordmark) {
    // Crisp tiny TM right above the right tip of the crescent
    ctx.font = '700 10px "DM Sans", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('TM', 49, -4);

    // Bold italic "Blu-ray Disc" wordmark with tight optical balance
    ctx.font = 'italic 700 33px "DM Sans", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Blu-ray Disc', 0, 35);
  } else {
    ctx.font = 'italic 700 16px "DM Sans", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Blu-ray Disc', 0, 26);
  }

  ctx.restore();
}

/**
 * Generates high-resolution (1024x384) frosted-silver embossed Blu-ray crown emblem material
 * with a genuine tangent-space Sobel bevel normal map so light glints crisply off the raised letters.
 */
export function createCrownLogoMaterial(): T.MeshPhysicalMaterial {
  const w = 1024;
  const h = 384;

  // 1. Crisp frosted-silver albedo + alpha
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;
  cCtx.clearRect(0, 0, w, h);

  // Subtle vertical metallic-silver gradient across the raised foil emblem
  const silverGrad = cCtx.createLinearGradient(0, h * 0.15, 0, h * 0.88);
  silverGrad.addColorStop(0, '#ffffff');
  silverGrad.addColorStop(0.55, '#eaf4ff');
  silverGrad.addColorStop(1, '#cde3fa');
  drawBluRayMark(cCtx, w / 2, h / 2, 2.95, '#ffffff', true);
  cCtx.globalCompositeOperation = 'source-in';
  cCtx.fillStyle = silverGrad;
  cCtx.fillRect(0, 0, w, h);
  cCtx.globalCompositeOperation = 'source-over';

  // 2. Smooth heightfield -> 3x3 Sobel tangent-space emboss normal map
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = w;
  heightCanvas.height = h;
  const hCtx = heightCanvas.getContext('2d')!;
  hCtx.fillStyle = '#000000';
  hCtx.fillRect(0, 0, w, h);
  hCtx.filter = 'blur(2.6px)';
  drawBluRayMark(hCtx, w / 2, h / 2, 2.95, '#ffffff', true);
  hCtx.filter = 'none';
  const src = hCtx.getImageData(0, 0, w, h).data;

  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nCtx = normCanvas.getContext('2d')!;
  const dstImg = nCtx.createImageData(w, h);
  const dst = dstImg.data;

  const sampleH = (x: number, y: number) => {
    const cx = Math.min(w - 1, Math.max(0, x));
    const cy = Math.min(h - 1, Math.max(0, y));
    return src[(cy * w + cx) * 4] / 255;
  };

  const bevelStrength = 2.4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * bevelStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * bevelStrength;
      const nx = -dx;
      const ny = dy;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const i = (y * w + x) * 4;
      dst[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  nCtx.putImageData(dstImg, 0, 0);

  const map = new T.CanvasTexture(colorCanvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = new T.CanvasTexture(normCanvas);
  normalMap.colorSpace = T.NoColorSpace;

  const material = new T.MeshPhysicalMaterial({
    map,
    normalMap,
    normalScale: new T.Vector2(0.85, 0.85),
    color: '#f2f8ff',
    metalness: 0.28,
    roughness: 0.24,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.75,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const baseDispose = material.dispose.bind(material);
  material.dispose = () => {
    map.dispose();
    normalMap.dispose();
    baseDispose();
  };
  return material;
}

/**
 * Printed front cover + clear polypropylene outer sleeve clearcoat.
 * Features:
 *  - Anti-aliased SDF rounded right corners (blending smoothly into deep cobalt backing — zero jagged discard!)
 *  - Subtle paper-insert dark micro-margin inside the clear sleeve pocket
 *  - Per-pixel analytical crown overhang AO, rim recess shadow & vertical living-hinge furrow shading
 *  - Per-movie film wave UV offset so no two cases shimmer identically
 */
export function createFrontCoverMaterial(
  posterMap: T.Texture,
  filmNormalMap: T.Texture,
  filmOffset: [number, number] = [0, 0],
): T.MeshPhysicalMaterial {
  const material = new T.MeshPhysicalMaterial({
    map: posterMap,
    color: 0xffffff,
    metalness: 0,
    roughness: 0.58,
    envMapIntensity: 0.26,
    specularIntensity: 0.14,
    clearcoat: 1,
    clearcoatRoughness: 0.038,
    clearcoatNormalMap: filmNormalMap,
    clearcoatNormalScale: new T.Vector2(0.072, 0.072),
    ior: 1.51,
    toneMapped: true,
  });

  const frontW = ART_FRONT_W - CASE_MM.jacketFillet * MM;
  const cornerU = (2.1 * MM) / frontW;
  const cornerV = (2.1 * MM) / ART_H;
  const hingeU = (CASE_MM.hingeGrooveOffset * MM) / frontW;

  material.onBeforeCompile = shader => {
    shader.uniforms['uSleeveEnvBoost'] = { value: 2.35 };
    shader.uniforms['uCornerR'] = { value: new T.Vector2(cornerU, cornerV) };
    shader.uniforms['uHingeU'] = { value: hingeU };
    shader.uniforms['uFilmOffset'] = { value: new T.Vector2(filmOffset[0], filmOffset[1]) };

    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        /* glsl */ `
        varying vec2 vCoverUv;
        void main() {
        `,
      )
      .replace(
        '#include <uv_vertex>',
        /* glsl */ `
        #include <uv_vertex>
        vCoverUv = uv;
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `
        uniform float uSleeveEnvBoost;
        uniform vec2 uCornerR;
        uniform float uHingeU;
        uniform vec2 uFilmOffset;
        varying vec2 vCoverUv;
        void main() {
        `,
      )
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        /* glsl */ `
        #ifdef USE_CLEARCOAT_NORMALMAP
          vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv + uFilmOffset ).xyz * 2.0 - 1.0;
          clearcoatMapN.xy *= clearcoatNormalScale;
          clearcoatNormal = normalize( tbn2 * clearcoatMapN );
        #endif
        `,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        // Smooth anti-aliased rounded top-right & bottom-right paper insert corners + 0.45 mm dark plastic reveal
        float paperMask = 1.0;
        if (vCoverUv.x > 1.0 - uCornerR.x) {
          float dx = (vCoverUv.x - (1.0 - uCornerR.x)) / uCornerR.x;
          if (vCoverUv.y > 1.0 - uCornerR.y) {
            float dy = (vCoverUv.y - (1.0 - uCornerR.y)) / uCornerR.y;
            float dist = length(vec2(dx, dy)) - 1.0;
            float aa = max(fwidth(dist), 0.02);
            paperMask = 1.0 - smoothstep(-aa, aa, dist);
          } else if (vCoverUv.y < uCornerR.y) {
            float dy = (uCornerR.y - vCoverUv.y) / uCornerR.y;
            float dist = length(vec2(dx, dy)) - 1.0;
            float aa = max(fwidth(dist), 0.02);
            paperMask = 1.0 - smoothstep(-aa, aa, dist);
          }
        }
        // Subtle 0.4 mm paper insert edge reveal inside the clear welded sleeve pocket
        float edgeReveal =
          smoothstep(0.0, 0.0045, vCoverUv.y) *
          smoothstep(0.0, 0.0045, 1.0 - vCoverUv.y) *
          smoothstep(0.0, 0.0045, 1.0 - vCoverUv.x);
        float insertPresence = paperMask * (0.28 + 0.72 * edgeReveal);
        vec3 pocketCobalt = vec3(0.008, 0.038, 0.115);
        diffuseColor.rgb = mix(pocketCobalt, diffuseColor.rgb, insertPresence);

        // Per-pixel analytical pocket ambient occlusion (crown overhang, bottom/right lip & living-hinge furrow)
        float crownAO = 1.0 - 0.34 * exp(-(1.0 - vCoverUv.y) / 0.014);
        float bottomAO = 1.0 - 0.18 * exp(-vCoverUv.y / 0.009);
        float rightAO = 1.0 - 0.15 * exp(-(1.0 - vCoverUv.x) / 0.01);
        float hingeDelta = (vCoverUv.x - uHingeU) / 0.0075;
        float hingeCrease = 1.0 - 0.085 * exp(-(hingeDelta * hingeDelta));
        diffuseColor.rgb *= crownAO * bottomAO * rightAO * hingeCrease;
        `,
      )
      .replace(
        '#include <lights_fragment_maps>',
        /* glsl */ `
        #include <lights_fragment_maps>
        #ifdef USE_CLEARCOAT
          clearcoatRadiance *= uSleeveEnvBoost;
        #endif
        `,
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse *= 0.72;
        `,
      );
  };
  material.customProgramCacheKey = () => 'viva-front-cover-v5';
  return material;
}

type SpineArchetype = 'obsidian' | 'ivory' | 'jewel' | 'vignette';

type SpineDesign = {
  archetype: SpineArchetype;
  bgHex: string;
  titleHex: string;
  metaHex: string;
  accentHex: string;
  fontStyle: 'serif' | 'condensed' | 'wide';
  logoAtTop: boolean;
  editionCode: string;
  studioTag: string;
};

const CURATED_SPINES: Record<string, Partial<SpineDesign>> = {
  whiplash: {
    archetype: 'obsidian',
    bgHex: '#0d0e11',
    titleHex: '#e6b75e',
    metaHex: '#c8c3b8',
    accentHex: '#c69545',
    fontStyle: 'condensed',
    logoAtTop: true,
    studioTag: 'SONY CLASSICS',
  },
  'grand-budapest': {
    archetype: 'ivory',
    bgHex: '#efe5da',
    titleHex: '#4f1e2e',
    metaHex: '#6c4952',
    accentHex: '#c88394',
    fontStyle: 'serif',
    logoAtTop: true,
    studioTag: 'SEARCHLIGHT',
  },
  interstellar: {
    archetype: 'obsidian',
    bgHex: '#0b0e14',
    titleHex: '#f2f5fa',
    metaHex: '#a7b4c4',
    accentHex: '#819297',
    fontStyle: 'wide',
    logoAtTop: true,
    studioTag: 'PARAMOUNT',
  },
  'in-the-mood': {
    archetype: 'jewel',
    bgHex: '#591116',
    titleHex: '#f6e7cc',
    metaHex: '#dfb9a4',
    accentHex: '#d49a6a',
    fontStyle: 'serif',
    logoAtTop: true,
    studioTag: 'CRITERION',
  },
  'perfect-days': {
    archetype: 'ivory',
    bgHex: '#eaece7',
    titleHex: '#183745',
    metaHex: '#536c77',
    accentHex: '#65a5c3',
    fontStyle: 'wide',
    logoAtTop: true,
    studioTag: 'MUBI',
  },
  'fallen-angels': {
    archetype: 'vignette',
    bgHex: '#0b1917',
    titleHex: '#e6f5ed',
    metaHex: '#8db8ab',
    accentHex: '#438475',
    fontStyle: 'condensed',
    logoAtTop: false,
    studioTag: 'JET TONE',
  },
  'paris-texas': {
    archetype: 'jewel',
    bgHex: '#6b281c',
    titleHex: '#f7eedd',
    metaHex: '#dfbfb1',
    accentHex: '#57b887',
    fontStyle: 'wide',
    logoAtTop: true,
    studioTag: 'ROAD MOVIES',
  },
  'there-will-be-blood': {
    archetype: 'vignette',
    bgHex: '#12100d',
    titleHex: '#eadac0',
    metaHex: '#aa9a82',
    accentHex: '#a28b68',
    fontStyle: 'serif',
    logoAtTop: false,
    studioTag: 'MIRAMAX',
  },
};

function resolveSpineDesign(movie: Movie, index: number): SpineDesign {
  const pad3 = String(index + 1).padStart(3, '0');
  const curated = CURATED_SPINES[movie.id];
  if (curated) {
    return {
      archetype: curated.archetype ?? 'obsidian',
      bgHex: curated.bgHex ?? '#11141a',
      titleHex: curated.titleHex ?? '#f4f0e8',
      metaHex: curated.metaHex ?? '#b6b8be',
      accentHex: curated.accentHex ?? movie.accent,
      fontStyle: curated.fontStyle ?? 'wide',
      logoAtTop: curated.logoAtTop ?? true,
      editionCode: `DR·${pad3}`,
      studioTag: curated.studioTag ?? 'DISCROOM',
    };
  }

  // Deterministic automatic art direction for any additional movie
  const base = new T.Color(movie.accent || '#3a4a5e');
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);
  const archetypes: SpineArchetype[] = ['obsidian', 'jewel', 'ivory', 'vignette'];
  const archetype = archetypes[index % archetypes.length];
  if (archetype === 'ivory') {
    const ink = new T.Color().setHSL(hsl.h, Math.min(0.5, hsl.s), 0.18);
    return {
      archetype,
      bgHex: '#ece7de',
      titleHex: '#' + ink.getHexString(),
      metaHex: '#5d5f66',
      accentHex: movie.accent,
      fontStyle: 'serif',
      logoAtTop: true,
      editionCode: `DR·${pad3}`,
      studioTag: 'DISCROOM',
    };
  }
  const ground = new T.Color().setHSL(
    hsl.h,
    archetype === 'jewel' ? Math.min(0.6, hsl.s * 0.9) : Math.min(0.32, hsl.s * 0.5),
    archetype === 'jewel' ? 0.19 : 0.08,
  );
  return {
    archetype,
    bgHex: '#' + ground.getHexString(),
    titleHex: '#f4efe6',
    metaHex: '#b4bac2',
    accentHex: movie.accent,
    fontStyle: archetype === 'jewel' ? 'serif' : 'condensed',
    logoAtTop: archetype !== 'vignette',
    editionCode: `DR·${pad3}`,
    studioTag: 'DISCROOM',
  };
}

/**
 * Safely samples a 1x64 vertical strip along the poster's left edge so we can softly bleed
 * the front cover's artwork onto the curved front-left spine shoulder like a continuous paper wrap.
 */
function samplePosterLeftEdge(image: HTMLImageElement): HTMLCanvasElement | null {
  try {
    const strip = document.createElement('canvas');
    strip.width = 1;
    strip.height = 64;
    const sCtx = strip.getContext('2d');
    if (!sCtx || !image.naturalWidth || !image.naturalHeight) return null;
    const sampleW = Math.max(2, Math.round(image.naturalWidth * 0.025));
    sCtx.drawImage(image, 0, 0, sampleW, image.naturalHeight, 0, 0, 1, 64);
    // Probe 1 pixel to confirm canvas isn't CORS-tainted before using it
    sCtx.getImageData(0, 0, 1, 1);
    return strip;
  } catch {
    return null;
  }
}

/**
 * Generates high-DPI (384x2048) boutique editorial Blu-ray spine artwork:
 * Varied ground palettes (obsidian, archival ivory, jewel pigment, framed poster vignette),
 * film-matched typography, authentic Blu-ray Disc mark, catalog code, studio seal,
 * uncoated paper micro-grain, and seamless front-edge poster wrap bleed.
 */
export function createSpineTexture(
  movie: Movie,
  index: number,
  posterImage?: HTMLImageElement | null,
): T.CanvasTexture {
  const w = 384;
  const h = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const design = resolveSpineDesign(movie, index);
  const isLight = design.archetype === 'ivory';

  // 1. Rich paper ground with gentle cylindrical wrap shading
  const baseCol = new T.Color(design.bgHex);
  const edgeCol = baseCol.clone().multiplyScalar(isLight ? 0.88 : 0.62);
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, '#' + edgeCol.getHexString());
  bg.addColorStop(0.2, '#' + baseCol.getHexString());
  bg.addColorStop(0.8, '#' + baseCol.getHexString());
  bg.addColorStop(1, '#' + edgeCol.getHexString());
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical top/bottom studio depth falloff
  const vig = ctx.createLinearGradient(0, 0, 0, h);
  vig.addColorStop(0, isLight ? 'rgba(20, 16, 12, 0.14)' : 'rgba(0, 0, 0, 0.34)');
  vig.addColorStop(0.06, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(0.94, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, isLight ? 'rgba(20, 16, 12, 0.18)' : 'rgba(0, 0, 0, 0.38)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // 2. Top zone: Blu-ray Disc mark OR miniature framed poster art vignette (like Photo 1)
  if (design.archetype === 'vignette') {
    const boxW = w * 0.56;
    const boxH = 260;
    const boxX = (w - boxW) / 2;
    const boxY = 74;

    ctx.save();
    // Subtle dark/bronze frame around top vignette
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(boxX - 4, boxY - 4, boxW + 8, boxH + 8);
    ctx.beginPath();
    ctx.rect(boxX, boxY, boxW, boxH);
    ctx.clip();

    if (posterImage && posterImage.naturalWidth) {
      try {
        const aspect = posterImage.naturalWidth / posterImage.naturalHeight;
        const targetAspect = boxW / boxH;
        let sx = 0,
          sy = 0,
          sw = posterImage.naturalWidth,
          sh = posterImage.naturalHeight;
        if (aspect > targetAspect) {
          sw = posterImage.naturalHeight * targetAspect;
          sx = (posterImage.naturalWidth - sw) / 2;
        } else {
          sh = posterImage.naturalWidth / targetAspect;
          sy = posterImage.naturalHeight * 0.08;
        }
        ctx.drawImage(posterImage, sx, sy, sw, sh, boxX, boxY, boxW, boxH);
      } catch {
        ctx.fillStyle = design.accentHex;
        ctx.fillRect(boxX, boxY, boxW, boxH);
      }
    } else {
      const vg = ctx.createLinearGradient(boxX, boxY, boxX, boxY + boxH);
      vg.addColorStop(0, design.accentHex);
      vg.addColorStop(1, design.bgHex);
      ctx.fillStyle = vg;
      ctx.fillRect(boxX, boxY, boxW, boxH);
    }
    ctx.restore();

    // Accent hairline rule below vignette
    ctx.fillStyle = design.accentHex;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(w * 0.34, boxY + boxH + 28, w * 0.32, 3);
    ctx.globalAlpha = 1;
  } else if (design.logoAtTop) {
    // Crisp Blu-ray Disc emblem right below the blue crown (matching INSIDE & reference shelf)
    drawBluRayMark(
      ctx,
      w / 2,
      118,
      1.36,
      isLight ? 'rgba(24, 28, 34, 0.85)' : 'rgba(242, 246, 252, 0.9)',
      false,
    );

    // Delicate colored editorial accent band beneath top logo
    ctx.fillStyle = design.accentHex;
    ctx.globalAlpha = isLight ? 0.75 : 0.65;
    ctx.fillRect(w * 0.3, 198, w * 0.4, 3);
    ctx.globalAlpha = 1;
  }

  // 3. Center hero zone: Film-matched vertical title lockup + director micro-credit
  const titleCenterY = design.archetype === 'vignette' ? h * 0.545 : h * 0.505;
  const maxTitleSpan = design.archetype === 'vignette' ? h * 0.48 : h * 0.55;

  ctx.save();
  ctx.translate(w / 2, titleCenterY);
  ctx.rotate(Math.PI / 2);

  const upperTitle = movie.title.toUpperCase();
  const buildFont = (px: number) => {
    if (design.fontStyle === 'serif') {
      return `400 ${px}px "Instrument Serif", Georgia, "Times New Roman", serif`;
    }
    if (design.fontStyle === 'condensed') {
      return `700 ${px}px "DM Sans", "Helvetica Neue", Arial, sans-serif`;
    }
    return `600 ${px}px "DM Sans", "Helvetica Neue", Arial, sans-serif`;
  };

  let fontSize = design.fontStyle === 'serif' ? 98 : design.fontStyle === 'condensed' ? 88 : 74;
  const letterTrack = design.fontStyle === 'wide' ? 9 : design.fontStyle === 'serif' ? 3 : 2;
  const measureTracked = (text: string) => {
    let total = 0;
    for (let i = 0; i < text.length; i++) {
      total += ctx.measureText(text[i]).width;
      if (i < text.length - 1) total += letterTrack;
    }
    return total;
  };

  ctx.font = buildFont(fontSize);
  while (measureTracked(upperTitle) > maxTitleSpan && fontSize > 42) {
    fontSize -= 2;
    ctx.font = buildFont(fontSize);
  }

  // Subtle horizontal text offset if director surname runs alongside
  const titleOffsetY = movie.director && design.archetype !== 'vignette' ? -10 : 0;
  ctx.fillStyle = design.titleHex;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (!isLight) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 8;
  }

  const totalW = measureTracked(upperTitle);
  let penX = -totalW / 2;
  for (let i = 0; i < upperTitle.length; i++) {
    ctx.fillText(upperTitle[i], penX, titleOffsetY);
    penX += ctx.measureText(upperTitle[i]).width + letterTrack;
  }
  ctx.shadowBlur = 0;

  // Understated director micro-credit beneath/beside title
  if (movie.director && design.archetype !== 'vignette') {
    const dirLabel = movie.director.toUpperCase();
    ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = design.metaHex;
    ctx.globalAlpha = isLight ? 0.85 : 0.72;
    ctx.textAlign = 'center';
    ctx.fillText(dirLabel, 0, titleOffsetY + fontSize * 0.56);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // 4. Lower metadata zone: release year, format/catalog seal, studio badge or bottom Blu-ray mark
  const footerTop = h - 340;
  ctx.fillStyle = design.metaHex;
  ctx.globalAlpha = isLight ? 0.35 : 0.28;
  ctx.fillRect(w * 0.28, footerTop, w * 0.44, 2);
  ctx.globalAlpha = 1;

  // Release year
  if (movie.year) {
    ctx.fillStyle = design.metaHex;
    ctx.font = '600 28px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(movie.year, w / 2, footerTop + 44);
  }

  // Crisp catalog / edition pill badge (e.g. DR·003)
  ctx.save();
  ctx.strokeStyle = design.metaHex;
  ctx.globalAlpha = isLight ? 0.55 : 0.48;
  ctx.lineWidth = 2;
  const pillW = 148;
  const pillH = 44;
  ctx.strokeRect((w - pillW) / 2, footerTop + 76, pillW, pillH);
  ctx.globalAlpha = isLight ? 0.9 : 0.84;
  ctx.fillStyle = design.titleHex;
  ctx.font = '700 22px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(design.editionCode, w / 2, footerTop + 99);
  ctx.restore();

  if (design.logoAtTop) {
    // Minimal geometric studio crest & wordmark at foot (echoing FOCUS FEATURES / UNIVERSAL in INSIDE)
    ctx.save();
    ctx.fillStyle = design.metaHex;
    ctx.globalAlpha = isLight ? 0.82 : 0.76;
    ctx.font = '700 20px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(design.studioTag, w / 2, h - 134);

    // Subtle tiny high-def badge
    ctx.font = '600 17px "DM Sans", system-ui, sans-serif';
    ctx.globalAlpha = isLight ? 0.62 : 0.56;
    ctx.fillText('1080p · DTS-HD', w / 2, h - 86);
    ctx.restore();
  } else {
    // Bottom Blu-ray Disc emblem on vignette editions
    drawBluRayMark(ctx, w / 2, h - 108, 1.32, 'rgba(242, 246, 252, 0.88)', false);
  }

  // 5. Continuous poster-to-spine shoulder wrap bleed onto the front-left fillet (rightmost ~13% of spine UV)
  if (posterImage) {
    const strip = samplePosterLeftEdge(posterImage);
    if (strip) {
      const bleedStart = Math.round(w * 0.86);
      const bleedW = w - bleedStart;
      const off = document.createElement('canvas');
      off.width = bleedW;
      off.height = h;
      const oCtx = off.getContext('2d')!;
      oCtx.drawImage(strip, 0, 0, 1, 64, 0, 0, bleedW, h);
      // Feather alpha smoothly from 0 at bleedStart to 0.72 right at the front cover join
      oCtx.globalCompositeOperation = 'destination-in';
      const mask = oCtx.createLinearGradient(0, 0, bleedW, 0);
      mask.addColorStop(0, 'rgba(0,0,0,0)');
      mask.addColorStop(0.55, 'rgba(0,0,0,0.22)');
      mask.addColorStop(1, 'rgba(0,0,0,0.72)');
      oCtx.fillStyle = mask;
      oCtx.fillRect(0, 0, bleedW, h);
      ctx.drawImage(off, bleedStart, 0);
    }
  }

  // 6. Subtle tactile paper grain (keeps ink looking printed on paper stock beneath glossy film)
  ctx.save();
  ctx.globalAlpha = isLight ? 0.035 : 0.025;
  for (let i = 0; i < 1400; i++) {
    const gx = hash2(i * 1.13, index * 7.3) * w;
    const gy = hash2(i * 3.71, index * 2.9) * h;
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(gx, gy, 2, 2);
  }
  ctx.restore();

  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

/**
 * Spine jacket material sharing identical clearcoat optical properties with the front cover,
 * plus per-pixel crown/bottom pocket AO, unique film wave phase, and smooth inter-case crevice AO
 * driven dynamically by ShelfStageGL as neighbors pack together or open into focus.
 */
export function createSpineMaterial(
  spineMap: T.Texture,
  filmNormalMap: T.Texture,
  filmOffset: [number, number] = [0, 0],
): T.MeshPhysicalMaterial {
  const material = new T.MeshPhysicalMaterial({
    map: spineMap,
    color: 0xffffff,
    metalness: 0,
    roughness: 0.54,
    envMapIntensity: 0.32,
    specularIntensity: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.038,
    clearcoatNormalMap: filmNormalMap,
    clearcoatNormalScale: new T.Vector2(0.058, 0.058),
    ior: 1.51,
    toneMapped: true,
  });

  const creviceUniform = { value: 0 };
  material.userData.creviceUniform = creviceUniform;

  material.onBeforeCompile = shader => {
    shader.uniforms['uSleeveEnvBoost'] = { value: 2.35 };
    shader.uniforms['uFilmOffset'] = { value: new T.Vector2(filmOffset[0], filmOffset[1]) };
    shader.uniforms['uCreviceAO'] = creviceUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        /* glsl */ `
        varying vec2 vSpineUv;
        void main() {
        `,
      )
      .replace(
        '#include <uv_vertex>',
        /* glsl */ `
        #include <uv_vertex>
        vSpineUv = uv;
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `
        uniform float uSleeveEnvBoost;
        uniform vec2 uFilmOffset;
        uniform float uCreviceAO;
        varying vec2 vSpineUv;
        void main() {
        `,
      )
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        /* glsl */ `
        #ifdef USE_CLEARCOAT_NORMALMAP
          vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv + uFilmOffset ).xyz * 2.0 - 1.0;
          clearcoatMapN.xy *= clearcoatNormalScale;
          clearcoatNormal = normalize( tbn2 * clearcoatMapN );
        #endif
        `,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        // Analytical crown overhang + bottom lip contact occlusion on the spine insert
        float crownAO = 1.0 - 0.36 * exp(-(1.0 - vSpineUv.y) / 0.015);
        float bottomAO = 1.0 - 0.22 * exp(-vSpineUv.y / 0.01);
        // Physical inter-case crevice shadowing along left/right spine shoulders when tightly packed
        float edgeDist = min(vSpineUv.x, 1.0 - vSpineUv.x);
        float crevice = 1.0 - uCreviceAO * exp(-edgeDist / 0.14);
        diffuseColor.rgb *= crownAO * bottomAO * crevice;
        `,
      )
      .replace(
        '#include <lights_fragment_maps>',
        /* glsl */ `
        #include <lights_fragment_maps>
        #ifdef USE_CLEARCOAT
          clearcoatRadiance *= uSleeveEnvBoost;
        #endif
        `,
      );
  };
  material.customProgramCacheKey = () => 'viva-spine-cover-v4';
  return material;
}

/** Clean dark-accented matte/satin back cover under glossy polypropylene clearcoat. */
export function createBackCoverMaterial(
  accent: string,
  filmNormalMap: T.Texture,
): T.MeshPhysicalMaterial {
  const c = new T.Color(accent || '#222831');
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(0.32, hsl.s * 0.55), 0.085);

  return new T.MeshPhysicalMaterial({
    color: c,
    metalness: 0,
    roughness: 0.62,
    clearcoat: 0.95,
    clearcoatRoughness: 0.045,
    clearcoatNormalMap: filmNormalMap,
    clearcoatNormalScale: new T.Vector2(0.05, 0.05),
    envMapIntensity: 0.34,
  });
}

/**
 * Composites a full-height poster onto an offscreen canvas matching the front artwork window's
 * aspect ratio (`targetAspect`) with zero vertical clipping.
 * When the poster is narrower than the Blu-ray window (e.g. 2:3 theatrical one-sheets),
 * the narrow left/right strips are filled with a seamless mirrored + softly blurred bleed
 * sampled from the poster's own edges so typography stays 100% undistorted and unclipped.
 */
export function createBleedPosterTexture(
  image: HTMLImageElement,
  targetAspect: number,
  anisotropy: number,
): T.CanvasTexture | null {
  try {
    const natW = image.naturalWidth || image.width;
    const natH = image.naturalHeight || image.height;
    if (!natW || !natH) return null;

    const srcAspect = natW / natH;
    const canvasH = Math.min(1536, Math.max(768, natH));
    const canvasW = Math.round(canvasH * targetAspect);

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (srcAspect < targetAspect - 0.002) {
      // Full-height unstretched poster centered horizontally + mirrored blurred edge bleed
      const drawW = Math.round(canvasH * srcAspect);
      const padL = Math.floor((canvasW - drawW) / 2);
      const padR = canvasW - drawW - padL;
      const sampleW = Math.max(8, Math.round(natW * 0.09));
      const overlap = 4;

      // Left edge mirrored & softly blurred bleed
      if (padL > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, padL + overlap, canvasH);
        ctx.clip();
        ctx.filter = 'blur(8px)';
        ctx.translate(padL + overlap, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(image, 0, 0, sampleW, natH, 0, -12, padL + overlap + 12, canvasH + 24);
        ctx.restore();
      }

      // Right edge mirrored & softly blurred bleed
      if (padR > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(padL + drawW - overlap, 0, padR + overlap, canvasH);
        ctx.clip();
        ctx.filter = 'blur(8px)';
        ctx.translate(padL + drawW - overlap, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(
          image,
          natW - sampleW,
          0,
          sampleW,
          natH,
          -(padR + overlap + 12),
          -12,
          padR + overlap + 12,
          canvasH + 24,
        );
        ctx.restore();
      }

      // Crisp unstretched full-height poster centered on top
      ctx.drawImage(image, 0, 0, natW, natH, padL, 0, drawW, canvasH);

      // Gentle 4px feather right at the left/right poster seam so any sharp edge blends smoothly
      const feather = Math.min(5, Math.max(2, Math.round(padL * 0.14)));
      if (padL > 0 && feather > 0) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.drawImage(image, 0, 0, 2, natH, padL - feather, 0, feather, canvasH);
        ctx.restore();
      }
      if (padR > 0 && feather > 0) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.drawImage(image, natW - 2, 0, 2, natH, padL + drawW, 0, feather, canvasH);
        ctx.restore();
      }
    } else {
      // Poster is already as wide as or wider than the window: preserve 100% height, center-crop width
      const cropW = natH * targetAspect;
      const sx = Math.max(0, (natW - cropW) / 2);
      ctx.drawImage(image, sx, 0, cropW, natH, 0, 0, canvasW, canvasH);
    }

    // Confirm canvas is not CORS-tainted before uploading to WebGL
    ctx.getImageData(0, 0, 1, 1);

    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

/** Boutique editorial fallback cover used while a poster loads or if an artwork URL is unavailable. */
export function createFallbackPosterTexture(movie: Movie): T.CanvasTexture {
  const w = 640;
  const h = 866;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const c = new T.Color(movie.accent || '#283242');
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const topCol = new T.Color().setHSL(hsl.h, Math.min(0.55, hsl.s * 0.85), 0.24);
  const midCol = new T.Color().setHSL(hsl.h, Math.min(0.45, hsl.s * 0.72), 0.14);
  const botCol = new T.Color().setHSL(hsl.h, Math.min(0.35, hsl.s * 0.55), 0.08);

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#' + topCol.getHexString());
  g.addColorStop(0.55, '#' + midCol.getHexString());
  g.addColorStop(1, '#' + botCol.getHexString());
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle editorial radial glow behind title
  const glow = ctx.createRadialGradient(w / 2, h * 0.44, 20, w / 2, h * 0.44, w * 0.62);
  glow.addColorStop(0, 'rgba(255, 250, 240, 0.12)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Crisp Criterion-inspired inner framing rule
  ctx.strokeStyle = 'rgba(248, 245, 240, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  // Top director credit
  if (movie.director) {
    ctx.fillStyle = 'rgba(248, 245, 240, 0.68)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 18px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`A FILM BY ${movie.director.toUpperCase()}`, w / 2, 102);
  }

  // Centered display title
  ctx.fillStyle = 'rgba(248, 245, 240, 0.94)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '400 62px "Instrument Serif", Georgia, serif';

  const words = movie.title.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w - 130 && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const lineHeight = 72;
  const startY = h * 0.47 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((l, idx) => ctx.fillText(l, w / 2, startY + idx * lineHeight));

  // Accent divider & release year at foot
  ctx.fillStyle = movie.accent || '#d6dce6';
  ctx.globalAlpha = 0.72;
  ctx.fillRect(w / 2 - 42, h - 148, 84, 3);
  ctx.globalAlpha = 1;

  if (movie.year) {
    ctx.fillStyle = 'rgba(248, 245, 240, 0.65)';
    ctx.font = '600 20px "DM Sans", system-ui, sans-serif';
    ctx.fillText(movie.year, w / 2, h - 102);
  }

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * Exact rounded-rectangle footprint contact shadow texture (tight core AO + soft studio penumbra),
 * grounding each Blu-ray case physically on the dark satin shelf without oval decal distortion.
 */
export function createContactShadowTexture(): T.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const drawSoftRect = (rx: number, ry: number, blur: number, alpha: number) => {
    ctx.save();
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.beginPath();
    ctx.roundRect(w / 2 - rx, h / 2 - ry, rx * 2, ry * 2, Math.min(rx, ry) * 0.45);
    ctx.fill();
    ctx.restore();
  };

  // Multi-tier physical ambient occlusion: wide soft bounce penumbra + crisp tight footprint contact
  drawSoftRect(w * 0.4, h * 0.24, 34, 0.36);
  drawSoftRect(w * 0.37, h * 0.16, 14, 0.62);
  drawSoftRect(w * 0.355, h * 0.105, 4, 0.92);

  const tex = new T.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft blurred shelf reflection glow texture directly beneath each case's translucent blue foot,
 * recreating the faint cool-blue glossy bounce visible on the dark shelf in real Blu-ray photography.
 */
export function createFloorBounceTexture(): T.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.filter = 'blur(14px)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.roundRect(w * 0.14, h * 0.28, w * 0.72, h * 0.44, 16);
  ctx.fill();
  ctx.restore();

  const tex = new T.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
