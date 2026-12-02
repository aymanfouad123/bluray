import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { useThree } from '@react-three/fiber';
import { CASE_H } from './constants';

/**
 * Generates a silk-diffused studio scrim luminance map (bright soft core fading organically
 * to pure black at the frame edges) so PMREM clearcoat reflections look photographic rather than boxy.
 */
function createScrimTexture(size = 256): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  // Layered feathered rounded-box softbox diffusion core
  const layers: [number, number, number][] = [
    [0.1, 24, 0.35],
    [0.16, 16, 0.55],
    [0.24, 9, 0.85],
    [0.31, 4, 1.0],
  ];
  for (const [inset, blur, alpha] of layers) {
    ctx.save();
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    const pad = size * inset;
    ctx.beginPath();
    ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, size * 0.12);
    ctx.fill();
    ctx.restore();
  }

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Installs a tabletop product-photography PMREM environment with silk-diffused studio scrims
 * tailored specifically for semi-translucent blue polypropylene + wavy glossy film on a dark shelf.
 */
export function installShelfStudio(gl: T.WebGLRenderer, scene: T.Scene) {
  const studio = new T.Scene();
  studio.background = new T.Color('#04060a');

  const geometry = new T.PlaneGeometry(1, 1);
  const scrimTex = createScrimTexture(256);
  const materials: T.Material[] = [];

  function softbox(
    position: [number, number, number],
    width: number,
    height: number,
    colorHex: string,
    intensity: number,
  ) {
    const material = new T.MeshBasicMaterial({
      map: scrimTex,
      color: new T.Color(colorHex).multiplyScalar(intensity),
      side: T.DoubleSide,
      toneMapped: false,
    });
    materials.push(material);
    const panel = new T.Mesh(geometry, material);
    panel.position.set(...position);
    panel.scale.set(width, height, 1);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  }

  // 1. Wide overhead crown strip scrim — paints the gleaming highlight ribbon across ALL top blue spine domes & hero crown bevel
  softbox([0, 5.4, 2.5], 14.5, 1.15, '#ffffff', 9.4);
  // 2. Tall left-front vertical key silk — silky liquid reflection wrapping around the hero spine shoulder & living-hinge furrow
  softbox([-4.3, 1.6, 5.5], 2.8, 8.4, '#fafdff', 7.6);
  // 3. Broad front-upper soft catch — organic breathing highlight across the wavy clear sleeve on hover-tilt
  softbox([-0.4, 2.5, 7.6], 4.8, 3.8, '#f4f8ff', 3.4);
  // 4. Right edge cyan-white rim strip — lights up the translucent right blue lip & thumb-grip cutout cleanly
  softbox([5.0, 0.7, 2.6], 1.1, 7.8, '#e0f3ff', 7.5);
  // 5. Secondary right-rear kicker — layered grazing sheen when tilting the hero case
  softbox([3.8, 3.2, -3.4], 1.5, 6.2, '#ccebff', 4.6);
  // 6. Luminous cool rear cyclorama card — drives translucent cerulean glow through the blue crown & edges
  softbox([0, 0.5, -5.8], 14.5, 7.2, '#c2e6ff', 5.2);
  // 7. Subtle shelf-bounce fill — keeps the translucent bottom blue foot luminous and readable
  softbox([0, -4.4, 2.8], 12.0, 4.5, '#9cbcd8', 1.15);

  const pmrem = new T.PMREMGenerator(gl);
  const target = pmrem.fromScene(studio, 0.032);
  const prevEnv = scene.environment;
  const prevIntensity = scene.environmentIntensity;
  scene.environment = target.texture;
  scene.environmentIntensity = 1.18;

  return {
    dispose() {
      scene.environment = prevEnv;
      scene.environmentIntensity = prevIntensity;
      target.dispose();
      pmrem.dispose();
      scrimTex.dispose();
      geometry.dispose();
      materials.forEach(m => m.dispose());
    },
  };
}

/**
 * Opaque dark-studio cyclorama plane behind the shelf.
 * Matches the Discroom dark studio sweep seamlessly while giving Three.js's
 * physical transmission pass a soft illuminated pool to refract through the blue crown & right rim.
 */
function StudioRefractionBackdrop() {
  const material = useMemo(
    () =>
      new T.ShaderMaterial({
        depthWrite: false,
        uniforms: {},
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            // Smooth dark studio cyclorama sweep (#181b20 -> #111317 -> #0b0c0f)
            vec3 topCol = vec3(0.094, 0.106, 0.125);
            vec3 midCol = vec3(0.067, 0.075, 0.090);
            vec3 botCol = vec3(0.043, 0.047, 0.059);
            vec3 bg = mix(botCol, midCol, smoothstep(0.0, 0.54, vUv.y));
            bg = mix(bg, topCol, smoothstep(0.54, 1.0, vUv.y));

            // Soft studio key pool centered behind the hero case so semi-translucent blue
            // plastic refracts airy studio depth while outer shelf wings taper into rich shadow
            vec2 d = (vUv - vec2(0.5, 0.54)) * vec2(1.4, 1.85);
            float halo = exp(-dot(d, d) * 3.4);
            bg += vec3(0.058, 0.092, 0.148) * halo;

            // Subtle horizontal studio wing falloff focusing the eye on the hero & immediate neighbors
            float wingVig = 1.0 - 0.28 * smoothstep(0.24, 0.56, abs(vUv.x - 0.5));
            bg *= wingVig;

            gl_FragColor = vec4(bg, 1.0);
          }
        `,
      }),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh position={[0, 0, -9]} renderOrder={-10} material={material}>
      <planeGeometry args={[52, 26]} />
    </mesh>
  );
}

/**
 * Barely-there dark satin studio shelf surface right beneath the cases.
 * Dissolves invisibly into the #0c0d10 backdrop at its outer perimeter while catching
 * a subtle satin studio sheen and grounding the row of cases physically.
 */
function StudioShelfSurface() {
  const { alphaMap, roughnessMap } = useMemo(() => {
    // 1. Elliptical feathered fade-out alpha map (no hard horizon line!)
    const aSize = 256;
    const aCanvas = document.createElement('canvas');
    aCanvas.width = aCanvas.height = aSize;
    const aCtx = aCanvas.getContext('2d')!;
    aCtx.fillStyle = '#000000';
    aCtx.fillRect(0, 0, aSize, aSize);
    const grad = aCtx.createRadialGradient(
      aSize / 2,
      aSize * 0.5,
      aSize * 0.05,
      aSize / 2,
      aSize * 0.5,
      aSize * 0.48,
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#b8b8b8');
    grad.addColorStop(0.75, '#303030');
    grad.addColorStop(1, '#000000');
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, aSize, aSize);
    const aTex = new T.CanvasTexture(aCanvas);
    aTex.needsUpdate = true;

    // 2. Ultra-fine dark satin micro-grain roughness map
    const rSize = 256;
    const rCanvas = document.createElement('canvas');
    rCanvas.width = rCanvas.height = rSize;
    const rCtx = rCanvas.getContext('2d')!;
    const img = rCtx.createImageData(rSize, rSize);
    for (let i = 0; i < rSize * rSize; i++) {
      const n = Math.sin(i * 12.9898) * 43758.5453;
      const frac = n - Math.floor(n);
      const val = Math.round(78 + frac * 26); // roughness ~0.31 - 0.41
      img.data[i * 4] = val;
      img.data[i * 4 + 1] = val;
      img.data[i * 4 + 2] = val;
      img.data[i * 4 + 3] = 255;
    }
    rCtx.putImageData(img, 0, 0);
    const rTex = new T.CanvasTexture(rCanvas);
    rTex.wrapS = rTex.wrapT = T.RepeatWrapping;
    rTex.repeat.set(16, 6);
    rTex.needsUpdate = true;

    return { alphaMap: aTex, roughnessMap: rTex };
  }, []);

  useEffect(
    () => () => {
      alphaMap.dispose();
      roughnessMap.dispose();
    },
    [alphaMap, roughnessMap],
  );

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -CASE_H / 2 - 0.011, 0.25]}
      renderOrder={-4}
    >
      <planeGeometry args={[28, 7.5]} />
      <meshStandardMaterial
        color="#101319"
        metalness={0.14}
        roughness={0.38}
        roughnessMap={roughnessMap}
        alphaMap={alphaMap}
        transparent
        opacity={0.78}
        depthWrite={false}
        envMapIntensity={0.45}
      />
    </mesh>
  );
}

/** Studio lighting rig + feathered PMREM scrims + grounded dark satin shelf + crisp shadows. */
export function ShelfStudio() {
  const { gl, scene, invalidate } = useThree();

  useEffect(() => {
    const handle = installShelfStudio(gl, scene);
    invalidate();
    return () => handle.dispose();
  }, [gl, scene, invalidate]);

  return (
    <>
      <StudioRefractionBackdrop />
      <hemisphereLight args={['#eef4fc', '#141b25', 0.62]} />

      {/* Primary soft key from upper-left — crisp 2048px shadows over tightened shelf frustum */}
      <directionalLight
        position={[-3.0, 6.2, 6.2]}
        intensity={0.98}
        color="#ffffff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={22}
        shadow-camera-left={-6.5}
        shadow-camera-right={6.5}
        shadow-camera-top={3.2}
        shadow-camera-bottom={-3.2}
        shadow-normalBias={0.012}
        shadow-radius={3.0}
      />

      {/* Cool translucent backlight rim behind the shelf to wake up the blue crown & spine domes */}
      <directionalLight position={[1.2, 2.4, -5.5]} intensity={1.2} color="#78c8ff" />

      {/* Subtle right edge fill so the translucent right rim & thumb-grip scoop read cleanly */}
      <directionalLight position={[5.2, 1.1, 3.0]} intensity={0.46} color="#d9efff" />

      {/* Dark satin shelf surface dissolving smoothly into studio backdrop */}
      <StudioShelfSurface />

      {/* Grounded matte shelf shadow receiver directly below the cases */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -CASE_H / 2 - 0.009, 0]}
        receiveShadow
        renderOrder={-3}
      >
        <planeGeometry args={[40, 16]} />
        <shadowMaterial transparent opacity={0.42} />
      </mesh>
    </>
  );
}
