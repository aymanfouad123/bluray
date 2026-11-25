import { useEffect, useMemo, useState } from 'react';
import * as T from 'three';
import { useThree } from '@react-three/fiber';
import type { Movie } from '@/lib/collection';
import {
  createInsertMaterial,
  createShellMaterial,
  createSleeveMaterial,
  createTrayMaterial,
  createUnlitInsertMaterial,
} from './case-materials';

// One unit is approximately 56 mm; the hinge lies on the left edge.
export const W = 2.4,
  H = 3.05,
  D = 0.21;
const COVER_W = W - 0.11,
  COVER_H = H - 0.24;
const INSERT_INSET = 0.055;

function rounded(w: number, h: number, r: number) {
  const s = new T.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}

function Solid({
  w,
  h,
  d,
  r = 0.05,
  position = [0, 0, 0],
  rim = false,
  material,
}: {
  w: number;
  h: number;
  d: number;
  r?: number;
  position?: [number, number, number];
  rim?: boolean;
  material: T.Material;
}) {
  const geometry = useMemo(() => {
    const shape = rounded(w - 0.004, h - 0.004, r);
    if (rim)
      shape.holes.push(
        new T.Path(rounded(w - INSERT_INSET * 2, h - INSERT_INSET * 2, r * 0.75).getPoints(24)),
      );
    const g = new T.ExtrudeGeometry(shape, {
      depth: d - 0.004,
      bevelEnabled: true,
      bevelSegments: 5,
      bevelSize: 0.012,
      bevelThickness: 0.01,
      curveSegments: 24,
      steps: 1,
    });
    g.translate(0, 0, -(d - 0.004) / 2);
    g.computeVertexNormals();
    return g;
  }, [w, h, d, r, rim]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} material={material} position={position} castShadow receiveShadow />
  );
}

function useArtwork(movie: Movie) {
  const anisotropy = useThree(({ gl }) => Math.min(16, gl.capabilities.getMaxAnisotropy()));
  const invalidate = useThree(({ invalidate }) => invalidate);
  const fallback = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 640;
    const x = c.getContext('2d')!;
    x.fillStyle = movie.accent;
    x.fillRect(0, 0, 512, 640);
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.font = '30px Georgia';
    const words = movie.title.split(' ');
    let line = '',
      y = 290;
    for (const word of words) {
      if (x.measureText(line + word).width > 440) {
        x.fillText(line, 256, y);
        y += 40;
        line = '';
      }
      line += word + ' ';
    }
    x.fillText(line, 256, y);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  }, [movie.title, movie.accent]);

  const [texture, setTexture] = useState<T.Texture | null>(null);
  useEffect(() => {
    let alive = true,
      loaded: T.Texture | undefined;
    setTexture(null);
    new T.TextureLoader().load(
      movie.poster,
      t => {
        loaded = t;
        t.colorSpace = T.SRGBColorSpace;
        t.anisotropy = anisotropy;
        t.minFilter = T.LinearMipmapLinearFilter;
        t.magFilter = T.LinearFilter;
        t.generateMipmaps = true;
        // Match object-fit: cover without stretching the printed artwork.
        const image = t.image as HTMLImageElement;
        const sourceAspect = image.width / image.height;
        const frameAspect = COVER_W / COVER_H;
        if (sourceAspect < frameAspect) {
          t.repeat.y = sourceAspect / frameAspect;
          t.offset.y = (1 - t.repeat.y) / 2;
        } else {
          t.repeat.x = frameAspect / sourceAspect;
          t.offset.x = (1 - t.repeat.x) / 2;
        }
        if (alive) {
          setTexture(t);
          invalidate();
        } else t.dispose();
      },
      undefined,
      () => {},
    );
    return () => {
      alive = false;
      loaded?.dispose();
    };
  }, [movie.poster, anisotropy, invalidate]);

  useEffect(() => () => fallback.dispose(), [fallback]);
  useEffect(() => {
    invalidate();
  }, [texture, fallback, invalidate]);
  return texture ?? fallback;
}

function useSpineTexture(movie: Movie) {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0e4f86';
    ctx.fillRect(0, 0, 128, 1024);
    // Blu-ray header band.
    ctx.fillStyle = '#1a6bb8';
    ctx.fillRect(0, 0, 128, 90);
    ctx.fillStyle = '#d8e8f5';
    ctx.font = 'italic 600 22px Arial';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(64, 52);
    ctx.rotate(-Math.PI / 2);
    ctx.restore();
    ctx.font = '600 18px Arial';
    ctx.fillText('Blu-ray', 64, 55);
    // Title running down the spine.
    ctx.save();
    ctx.translate(72, 560);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#f2f5f8';
    ctx.font = '500 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(movie.title, 0, 0);
    ctx.restore();
    ctx.fillStyle = '#9eb8d0';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(40, 900);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(movie.year ?? '', 0, 0);
    ctx.restore();
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }, [movie.title, movie.year]);
}

export type MovieCaseProps = {
  movie: Movie;
  hingeRef: (node: T.Group | null) => void;
  /** Lab: show only selected layers. */
  layers?: { shell?: boolean; insert?: boolean; sleeve?: boolean };
  /** Lab: unlit insert for color diagnosis. */
  unlitInsert?: boolean;
  insertRoughness?: number;
  insertEnvIntensity?: number;
  sleeveOptions?: Parameters<typeof createSleeveMaterial>[0];
  shellOptions?: Parameters<typeof createShellMaterial>[0];
};

export default function MovieCase({
  movie,
  hingeRef,
  // Sleeve additive pass is optional; insert clearcoat is the primary film.
  layers = { shell: true, insert: true, sleeve: false },
  unlitInsert = false,
  insertRoughness,
  insertEnvIntensity,
  sleeveOptions,
  shellOptions,
}: MovieCaseProps) {
  const texture = useArtwork(movie);
  const spineMap = useSpineTexture(movie);
  const { scene } = useThree();

  const coverGeometry = useMemo(() => {
    const geometry = new T.ShapeGeometry(rounded(COVER_W, COVER_H, 0.028), 24);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) / COVER_W + 0.5, uv.getY(i) / COVER_H + 0.5);
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  useEffect(() => () => coverGeometry.dispose(), [coverGeometry]);

  const sleeveGeometry = useMemo(() => {
    const geometry = new T.ShapeGeometry(rounded(COVER_W + 0.01, COVER_H + 0.01, 0.03), 24);
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  useEffect(() => () => sleeveGeometry.dispose(), [sleeveGeometry]);

  const wordmark = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#e8eef4';
    context.textAlign = 'center';
    context.font = 'italic 500 48px Arial';
    context.fillText('Blu-ray Disc', 256, 66);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  }, []);

  const shell = useMemo(
    () => createShellMaterial(shellOptions),
    [
      shellOptions?.color,
      shellOptions?.opacity,
      shellOptions?.roughness,
      shellOptions?.clearcoatRoughness,
    ],
  );
  const tray = useMemo(() => createTrayMaterial(), []);
  const insert = useMemo(() => {
    if (unlitInsert) return createUnlitInsertMaterial(texture);
    return createInsertMaterial({
      map: texture,
      ...(insertRoughness !== undefined ? { roughness: insertRoughness } : {}),
      ...(insertEnvIntensity !== undefined ? { envMapIntensity: insertEnvIntensity } : {}),
    });
  }, [texture, unlitInsert, insertRoughness, insertEnvIntensity]);

  const showShell = layers.shell !== false;
  const showInsert = layers.insert !== false;
  const showSleeve = layers.sleeve === true && !unlitInsert;

  const sleeve = useMemo(() => {
    if (!showSleeve) return null;
    return createSleeveMaterial({
      ...sleeveOptions,
      envMap: scene.environment,
    });
  }, [
    showSleeve,
    scene.environment,
    sleeveOptions?.f0,
    sleeveOptions?.clearcoatRoughness,
    sleeveOptions?.normalStrength,
    sleeveOptions?.envMapIntensity,
  ]);

  useEffect(
    () => () => {
      shell.dispose();
      tray.dispose();
      insert.dispose();
      sleeve?.dispose();
      spineMap.dispose();
      wordmark.dispose();
    },
    [shell, tray, insert, sleeve, spineMap, wordmark],
  );

  // Keep sleeve env map in sync when the studio installs PMREM.
  useEffect(() => {
    if (sleeve instanceof T.MeshPhysicalMaterial) {
      sleeve.envMap = scene.environment;
      sleeve.needsUpdate = true;
    }
  }, [scene.environment, sleeve]);

  return (
    <>
      {showShell && (
        <>
          <Solid w={W} h={H} d={0.024} position={[0, 0, -D / 2 + 0.012]} material={shell} />
          <Solid w={W} h={H} d={0.085} rim position={[0, 0, -0.043]} material={shell} />
        </>
      )}
      <Solid w={W - 0.1} h={H - 0.12} d={0.012} position={[0, 0, -0.078]} material={tray} />
      <mesh position={[0, -0.08, -0.06]}>
        <torusGeometry args={[1.075, 0.012, 8, 96]} />
        <primitive object={tray} attach="material" />
      </mesh>
      <mesh position={[0, -0.08, -0.042]}>
        <ringGeometry args={[0.145, 1.02, 96]} />
        <meshPhysicalMaterial
          color="#c8ced3"
          metalness={0.85}
          roughness={0.23}
          iridescence={0.65}
          iridescenceIOR={1.3}
          side={T.DoubleSide}
        />
      </mesh>
      <mesh position={[0, -0.08, -0.035]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.13, 0.04, 32]} />
        <primitive object={tray} attach="material" />
      </mesh>
      {showShell &&
        [-1.15, 0, 1.15].map(y => (
          <Solid
            key={y}
            w={0.065}
            h={0.24}
            d={D - 0.015}
            r={0.02}
            position={[-W / 2 + 0.025, y, 0]}
            material={shell}
          />
        ))}
      {/* Spine wrap */}
      {showInsert && (
        <mesh position={[-W / 2 + 0.012, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[D - 0.02, H - 0.08]} />
          <meshStandardMaterial
            map={spineMap}
            roughness={0.45}
            metalness={0}
            envMapIntensity={0.2}
          />
        </mesh>
      )}
      <group position={[-W / 2, 0, D / 2 - 0.014]} ref={hingeRef}>
        <group position={[W / 2, 0, 0]}>
          {/* Blue plastic rim only — artwork sits in the window, not behind transmitting plastic. */}
          {showShell && (
            <>
              <Solid w={W} h={H} d={0.016} rim material={shell} />
              <Solid w={W} h={H} d={0.083} rim position={[0, 0, -0.044]} material={shell} />
            </>
          )}
          {/* Opaque printed insert, inset so blue shows only at the border. */}
          {showInsert && (
            <mesh geometry={coverGeometry} position={[0, -0.01, 0.0065]} renderOrder={1}>
              <primitive object={insert} attach="material" />
            </mesh>
          )}
          {/* Header printed flush on the insert surface (avoids CORS canvas compositing). */}
          {showInsert && (
            <mesh position={[0, H / 2 - INSERT_INSET - 0.09, 0.0072]} renderOrder={1}>
              <planeGeometry args={[0.55, 0.1]} />
              <meshBasicMaterial
                map={wordmark}
                transparent
                opacity={0.78}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          )}
          {/* Optional additive sleeve pass — primary film is insert clearcoat. */}
          {showSleeve && sleeve && (
            <mesh geometry={sleeveGeometry} position={[0, -0.01, 0.009]} renderOrder={2}>
              <primitive object={sleeve} attach="material" />
            </mesh>
          )}
          <Solid
            w={0.018}
            h={0.18}
            d={0.018}
            r={0.006}
            position={[W / 2 - 0.015, -0.12, -0.043]}
            material={tray}
          />
        </group>
      </group>
    </>
  );
}
