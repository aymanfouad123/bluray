import { useEffect, useMemo, useState } from 'react';
import * as T from 'three';
import { useThree } from '@react-three/fiber';
import type { Movie } from '@/lib/collection';
import type { CaseGeometrySet } from './case-geometry';
import {
  createBackCoverMaterial,
  createBleedPosterTexture,
  createFallbackPosterTexture,
  createFrontCoverMaterial,
  createSpineMaterial,
  createSpineTexture,
} from './case-materials';
import { ART_FRONT_W, ART_H, CASE_D, CASE_H, CASE_MM, CASE_W, MM } from './constants';

export type PosterFitMode = 'bleed' | 'stretch';

export type SharedCaseMaterials = {
  heroShell: T.MeshPhysicalMaterial;
  neighborShell: T.MeshPhysicalMaterial;
  innerStructure: T.MeshPhysicalMaterial;
  crownLogo: T.MeshPhysicalMaterial;
  sleeveRim: T.MeshPhysicalMaterial;
  filmNormalMap: T.CanvasTexture;
  contactShadowMap: T.CanvasTexture;
  floorBounceMap: T.CanvasTexture;
};

export type BluRayCase3DProps = {
  movie: Movie;
  index: number;
  geometries: CaseGeometrySet;
  shared: SharedCaseMaterials;
  /** True for the active/focused case (uses full WebGL optical transmission pass). */
  isHero: boolean;
  /** How 2:3 posters fit the Blu-ray front window without clipping vertical height. */
  posterFit?: PosterFitMode;
  /** Registers the spine material's crevice AO uniform for smooth frame-driven packing occlusion. */
  onCreviceUniform?: (uniform: { value: number } | null) => void;
  /** Optional Phase 2 hinge pivot ref for future open-case animation. */
  hingeRef?: (node: T.Group | null) => void;
};

const FRONT_PANEL_ASPECT = (ART_FRONT_W - CASE_MM.jacketFillet * MM) / ART_H;

function usePosterTexture(movie: Movie, posterFit: PosterFitMode) {
  const anisotropy = useThree(({ gl }) => Math.min(16, gl.capabilities.getMaxAnisotropy()));
  const invalidate = useThree(({ invalidate }) => invalidate);

  const fallback = useMemo(
    () => createFallbackPosterTexture(movie),
    [movie.title, movie.director, movie.year, movie.accent],
  );
  const [loaded, setLoaded] = useState<{
    rawTex: T.Texture;
    image: HTMLImageElement | null;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    let activeTex: T.Texture | undefined;
    setLoaded(null);

    const urls = [movie.poster, movie.fallbackPoster].filter((u): u is string => Boolean(u));
    const loader = new T.TextureLoader();
    loader.setCrossOrigin('anonymous');

    const tryLoad = (attempt: number) => {
      if (!alive || attempt >= urls.length) return;
      loader.load(
        urls[attempt],
        t => {
          activeTex = t;
          t.colorSpace = T.SRGBColorSpace;
          t.anisotropy = anisotropy;
          t.minFilter = T.LinearMipmapLinearFilter;
          t.magFilter = T.LinearFilter;
          t.generateMipmaps = true;

          // Stretch mode: always preserve 100% height; widen narrower posters edge-to-edge,
          // and center-crop horizontally only if the source is wider than the Blu-ray window.
          const img = t.image as HTMLImageElement | undefined;
          if (img && img.width && img.height) {
            const srcAspect = img.width / img.height;
            if (srcAspect > FRONT_PANEL_ASPECT) {
              t.repeat.set(FRONT_PANEL_ASPECT / srcAspect, 1);
              t.offset.set((1 - t.repeat.x) / 2, 0);
            } else {
              t.repeat.set(1, 1);
              t.offset.set(0, 0);
            }
          }

          if (alive) {
            setLoaded({ rawTex: t, image: img ?? null });
            invalidate();
          } else {
            t.dispose();
          }
        },
        undefined,
        () => {
          if (alive) tryLoad(attempt + 1);
        },
      );
    };

    tryLoad(0);

    return () => {
      alive = false;
      activeTex?.dispose();
    };
  }, [movie.poster, movie.fallbackPoster, anisotropy, invalidate]);

  const bleedTex = useMemo(() => {
    if (posterFit !== 'bleed' || !loaded?.image) return null;
    return createBleedPosterTexture(loaded.image, FRONT_PANEL_ASPECT, anisotropy);
  }, [posterFit, loaded, anisotropy]);

  useEffect(() => () => bleedTex?.dispose(), [bleedTex]);
  useEffect(() => () => fallback.dispose(), [fallback]);
  useEffect(() => {
    invalidate();
  }, [loaded, bleedTex, fallback, posterFit, invalidate]);

  const texture =
    posterFit === 'bleed'
      ? (bleedTex ?? loaded?.rawTex ?? fallback)
      : (loaded?.rawTex ?? fallback);

  return {
    texture,
    image: loaded?.image ?? null,
  };
}

export default function BluRayCase3D({
  movie,
  index,
  geometries,
  shared,
  isHero,
  posterFit = 'bleed',
  onCreviceUniform,
  hingeRef,
}: BluRayCase3DProps) {
  const invalidate = useThree(({ invalidate }) => invalidate);
  const { texture: posterMap, image: posterImage } = usePosterTexture(movie, posterFit);

  // Re-render spine typography once web fonts (Instrument Serif / DM Sans) finish loading
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(() => {
        if (alive) setFontsReady(true);
      });
    }
    return () => {
      alive = false;
    };
  }, []);

  const filmOffset = useMemo<[number, number]>(
    () => [(index * 0.371) % 1, (index * 0.619) % 1],
    [index],
  );

  const spineMap = useMemo(
    () => createSpineTexture(movie, index, posterImage),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      movie.id,
      movie.title,
      movie.year,
      movie.director,
      movie.accent,
      index,
      posterImage,
      fontsReady,
    ],
  );

  useEffect(() => {
    invalidate();
  }, [spineMap, invalidate]);

  const frontMat = useMemo(
    () => createFrontCoverMaterial(posterMap, shared.filmNormalMap, filmOffset),
    [posterMap, shared.filmNormalMap, filmOffset],
  );
  const spineMat = useMemo(
    () => createSpineMaterial(spineMap, shared.filmNormalMap, filmOffset),
    [spineMap, shared.filmNormalMap, filmOffset],
  );
  const backMat = useMemo(
    () => createBackCoverMaterial(movie.accent, shared.filmNormalMap),
    [movie.accent, shared.filmNormalMap],
  );

  // Expose spine crevice AO uniform to ShelfStageGL for zero-React-rerender shelf packing shadows
  useEffect(() => {
    onCreviceUniform?.(spineMat.userData.creviceUniform ?? null);
    return () => onCreviceUniform?.(null);
  }, [spineMat, onCreviceUniform]);

  // Multi-material array matching wrapJacket geometry groups: [0: front, 1: spine, 2: back]
  const jacketMaterials = useMemo(
    () => [frontMat, spineMat, backMat],
    [frontMat, spineMat, backMat],
  );

  useEffect(
    () => () => {
      frontMat.dispose();
      spineMat.dispose();
      backMat.dispose();
    },
    [frontMat, spineMat, backMat],
  );

  useEffect(() => () => spineMap.dispose(), [spineMap]);

  const shellMat = isHero ? shared.heroShell : shared.neighborShell;

  return (
    <group>
      {/* Internal opaque cobalt molding (alignment tabs, crown bay ribs, spine web, clasp lugs, tray core)
          — refracted through the semi-translucent blue outer shell */}
      <mesh geometry={geometries.innerStructure} material={shared.innerStructure} castShadow />

      {/* Continuous U-shaped wrapped jacket (front poster w/ living-hinge furrow + curved spine + back) */}
      <mesh
        geometry={geometries.wrapJacket}
        material={jacketMaterials}
        castShadow
        receiveShadow
        renderOrder={1}
      />

      {/* Single watertight translucent blue polypropylene C-shell (unbroken arched spine + right clamshell seam) */}
      <group position={[-CASE_W / 2, 0, 0]} ref={hingeRef}>
        <group position={[CASE_W / 2, 0, 0]}>
          <mesh
            geometry={geometries.outerShell}
            material={shellMat}
            castShadow
            receiveShadow
            renderOrder={isHero ? 2 : 0}
          />
          <mesh geometry={geometries.crownLogo} material={shared.crownLogo} renderOrder={4} />
          <mesh geometry={geometries.sleeveRim} material={shared.sleeveRim} renderOrder={3} />
        </group>
      </group>

      {/* Footprint-matched soft rectangular contact shadow right under the bottom blue foot */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -CASE_H / 2 - 0.006, 0]} renderOrder={-2}>
        <planeGeometry args={[CASE_W * 1.18, CASE_D * 2.85]} />
        <meshBasicMaterial
          map={shared.contactShadowMap}
          transparent
          opacity={isHero ? 0.72 : 0.56}
          depthWrite={false}
        />
      </mesh>

      {/* Soft blurred cool-blue bottom-lip reflection on the dark satin shelf surface (echoes Photo 1) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0.02, -CASE_H / 2 - 0.004, 0.04]}
        renderOrder={-1}
      >
        <planeGeometry args={[CASE_W * 1.04, CASE_D * 2.25]} />
        <meshBasicMaterial
          map={shared.floorBounceMap}
          color="#1d84f2"
          transparent
          opacity={isHero ? 0.16 : 0.11}
          blending={T.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
