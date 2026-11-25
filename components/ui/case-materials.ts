import * as T from 'three';

export type ShellMaterialOptions = {
  color?: string;
  opacity?: number;
  roughness?: number;
  clearcoatRoughness?: number;
};

export type InsertMaterialOptions = {
  map: T.Texture;
  roughness?: number;
  envMapIntensity?: number;
  clearcoatRoughness?: number;
  normalStrength?: number;
  sleeveEnvBoost?: number;
};

export type SleeveMaterialOptions = {
  f0?: number;
  clearcoatRoughness?: number;
  normalStrength?: number;
  envMapIntensity?: number;
  envMap?: T.Texture | null;
};

function hash2(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number) {
  const x0 = Math.floor(x),
    y0 = Math.floor(y);
  const fx = x - x0,
    fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0),
    b = hash2(x0 + 1, y0),
    c = hash2(x0, y0 + 1),
    d = hash2(x0 + 1, y0 + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number) {
  let v = 0,
    a = 0.5;
  for (let i = 0; i < 5; i++) {
    v += a * valueNoise(x, y);
    x *= 2;
    y *= 2;
    a *= 0.5;
  }
  return v;
}

/** Low-frequency film waviness + fine scuff normals for clearcoat. */
export function createFilmNormalMap(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const strength = 1.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      // Broad laminate waves only — fine noise made softbox strips look speckled.
      const hL = fbm(u * 2.4, v * 3.1);
      const hR = fbm(u * 2.4 + 0.005, v * 3.1);
      const hU = fbm(u * 2.4, v * 3.1 + 0.005);
      const dx = (hR - hL) * strength * size * 0.22;
      const dy = (hU - hL) * strength * size * 0.22;
      const nx = -dx,
        ny = -dy,
        nz = 1;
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

/**
 * Thin-walled translucent blue plastic. Opacity + Fresnel density instead of
 * transmission (avoids blur/tint through the artwork).
 */
export function createShellMaterial(options: ShellMaterialOptions = {}) {
  const {
    color = '#1c74c4',
    opacity = 0.58,
    roughness = 0.12,
    clearcoatRoughness = 0.045,
  } = options;

  const material = new T.MeshPhysicalMaterial({
    color,
    metalness: 0,
    roughness,
    transparent: true,
    opacity,
    depthWrite: true,
    clearcoat: 1,
    clearcoatRoughness,
    ior: 1.49,
    envMapIntensity: 1.35,
    specularIntensity: 1,
  });

  // Grazing edges denser / darker blue — reads as thicker molded plastic.
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <output_fragment>',
      /* glsl */ `
      float shellFresnel = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 2.2);
      diffuseColor.a = mix(diffuseColor.a, min(1.0, diffuseColor.a + 0.38), shellFresnel);
      outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.55, 0.72, 0.95), shellFresnel * 0.55);
      #include <output_fragment>
      `,
    );
  };
  material.customProgramCacheKey = () => 'case-shell-fresnel-v1';
  return material;
}

/**
 * Opaque printed insert with lacquer clearcoat (the optical sleeve).
 * Paper-like base roughness + sharp clearcoat lobe so softbox strips sweep
 * without washing poster blacks. Procedural clearcoat normals = film waviness.
 */
export function createInsertMaterial(options: InsertMaterialOptions) {
  const {
    map,
    roughness = 0.55,
    envMapIntensity = 0.26,
    clearcoatRoughness = 0.045,
    normalStrength = 0.1,
    sleeveEnvBoost = 1.85,
  } = options;

  const normalMap = createFilmNormalMap();
  const material = new T.MeshPhysicalMaterial({
    map,
    color: 0xffffff,
    metalness: 0,
    roughness,
    envMapIntensity,
    clearcoat: 1,
    clearcoatRoughness,
    clearcoatNormalMap: normalMap,
    clearcoatNormalScale: new T.Vector2(normalStrength, normalStrength),
    ior: 1.5,
    // Lower base specular so the clearcoat lobe dominates the softbox look.
    specularIntensity: 0.2,
    toneMapped: true,
  });

  // Boost clearcoat IBL; gently hold back diffuse wash on deep poster blacks.
  material.onBeforeCompile = shader => {
    shader.uniforms['sleeveEnvBoost'] = { value: sleeveEnvBoost };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `
        uniform float sleeveEnvBoost;
        void main() {
        `,
      )
      .replace(
        '#include <lights_fragment_maps>',
        /* glsl */ `
        #include <lights_fragment_maps>
        #ifdef USE_CLEARCOAT
          clearcoatRadiance *= sleeveEnvBoost;
        #endif
        `,
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse *= 0.7;
        `,
      );
  };
  material.customProgramCacheKey = () => `case-insert-coat-v2-${sleeveEnvBoost}`;

  const baseDispose = material.dispose.bind(material);
  material.dispose = () => {
    normalMap.dispose();
    baseDispose();
  };
  return material;
}

/**
 * Extra protective sleeve pass: reflection-only additive film for stronger
 * sweeping softbox strips on top of the insert clearcoat.
 */
export function createSleeveMaterial(options: SleeveMaterialOptions = {}) {
  const {
    clearcoatRoughness = 0.05,
    normalStrength = 0.08,
    envMapIntensity = 0.45,
    envMap = null,
  } = options;

  const normalMap = createFilmNormalMap(256);

  const material = new T.MeshPhysicalMaterial({
    color: 0x000000,
    metalness: 0,
    roughness: 1,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: T.AdditiveBlending,
    clearcoat: 1,
    clearcoatRoughness,
    clearcoatNormalMap: normalMap,
    clearcoatNormalScale: new T.Vector2(normalStrength, normalStrength),
    envMapIntensity,
    envMap,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    toneMapped: true,
  });

  const f0 = options.f0 ?? 0.05;
  material.onBeforeCompile = shader => {
    shader.uniforms['sleeveF0'] = { value: f0 };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `
        uniform float sleeveF0;
        void main() {
        `,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        float sleeveVoN = saturate(dot(geometryClearcoatNormal, geometryViewDir));
        float sleeveF = sleeveF0 + (1.0 - sleeveF0) * pow(1.0 - sleeveVoN, 5.0);
        reflectedLight.directSpecular *= 0.0;
        reflectedLight.indirectSpecular *= 0.0;
        reflectedLight.directDiffuse *= 0.0;
        reflectedLight.indirectDiffuse *= 0.0;
        clearcoatSpecularDirect *= mix(0.5, 1.4, sleeveF);
        clearcoatSpecularIndirect *= mix(0.55, 1.7, sleeveF);
        `,
      );
  };
  material.customProgramCacheKey = () => `case-sleeve-add-v3-${f0}`;

  const baseDispose = material.dispose.bind(material);
  material.dispose = () => {
    normalMap.dispose();
    baseDispose();
  };

  return material;
}

/** Unlit diagnostic material — sRGB texture as authored, no tone mapping. */
export function createUnlitInsertMaterial(map: T.Texture) {
  return new T.MeshBasicMaterial({
    map,
    color: 0xffffff,
    toneMapped: false,
  });
}

export type TrayMaterialOptions = {
  color?: string;
  roughness?: number;
};

export function createTrayMaterial(options: TrayMaterialOptions = {}) {
  const { color = '#0d3a5c', roughness = 0.38 } = options;
  return new T.MeshPhysicalMaterial({
    color,
    metalness: 0.05,
    roughness,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.55,
  });
}
