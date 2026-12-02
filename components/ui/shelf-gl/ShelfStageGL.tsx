import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as T from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { Movie } from '@/lib/collection';
import { easeOutCase, indexAt, releaseTarget, rubber } from '@/lib/carousel-math';
import { spring } from '@/lib/spring';
import { createCaseGeometries } from './case-geometry';
import {
  createContactShadowTexture,
  createCrownLogoMaterial,
  createFilmNormalMap,
  createFloorBounceTexture,
  createHeroShellMaterial,
  createInnerStructureMaterial,
  createNeighborShellMaterial,
  createSleeveRimMaterial,
} from './case-materials';
import { CASE_D, CASE_H, CASE_W, SHELF } from './constants';
import { ShelfStudio } from './studio-env';
import BluRayCase3D, { type PosterFitMode, type SharedCaseMaterials } from './BluRayCase3D';

export type { PosterFitMode };

export type ShelfStageGLProps = {
  movies: Movie[];
  activeIndex: number;
  posterFit?: PosterFitMode;
  onSelect: (index: number) => void;
  onDraggingChange?: (dragging: boolean) => void;
};

type MotionState = {
  pos: number;
  vel: number;
  target: number;
  dragging: boolean;
  clickBlock: boolean;
  reduced: boolean;
  /** World units per pixel at the shelf plane (updated by camera). */
  worldPerPixel: number;
  invalidate: () => void;
};

class WebGLBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function ShelfScene({
  movies,
  activeIndex,
  posterFit,
  onSelect,
  motion,
}: {
  movies: Movie[];
  activeIndex: number;
  posterFit: PosterFitMode;
  onSelect: (index: number) => void;
  motion: MotionState;
}) {
  const n = movies.length;
  const { camera, size, gl, invalidate } = useThree();

  // Keep invalidate callback bridged to DOM pointer/wheel handlers outside Canvas
  useEffect(() => {
    motion.invalidate = invalidate;
    invalidate();
  }, [motion, invalidate]);

  // Shared geometries & materials built once for the entire shelf
  const geometries = useMemo(() => createCaseGeometries(), []);
  const shared = useMemo<SharedCaseMaterials>(
    () => ({
      heroShell: createHeroShellMaterial(),
      neighborShell: createNeighborShellMaterial(),
      innerStructure: createInnerStructureMaterial(),
      crownLogo: createCrownLogoMaterial(),
      sleeveRim: createSleeveRimMaterial(),
      filmNormalMap: createFilmNormalMap(512),
      contactShadowMap: createContactShadowTexture(),
      floorBounceMap: createFloorBounceTexture(),
    }),
    [],
  );

  useEffect(
    () => () => {
      geometries.dispose();
      shared.heroShell.dispose();
      shared.neighborShell.dispose();
      shared.innerStructure.dispose();
      shared.crownLogo.dispose();
      shared.sleeveRim.dispose();
      shared.filmNormalMap.dispose();
      shared.contactShadowMap.dispose();
      shared.floorBounceMap.dispose();
    },
    [geometries, shared],
  );

  const caseGroups = useRef<(T.Group | null)[]>([]);
  const creviceUniforms = useRef<({ value: number } | null)[]>([]);
  const creviceBinders = useMemo(
    () =>
      movies.map((_, i) => (u: { value: number } | null) => {
        creviceUniforms.current[i] = u;
      }),
    [movies],
  );
  const hoverState = useRef({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
  });
  const localPoint = useRef(new T.Vector3());

  // Sync active index target & reset hover tilt on film change
  useEffect(() => {
    motion.target = activeIndex;
    hoverState.current.active = false;
    hoverState.current.targetX = 0;
    hoverState.current.targetY = 0;
    hoverState.current.targetZ = 0;
    if (motion.reduced) {
      motion.pos = activeIndex;
      motion.vel = 0;
      hoverState.current.x = 0;
      hoverState.current.y = 0;
      hoverState.current.z = 0;
    }
    invalidate();
  }, [activeIndex, motion, invalidate]);

  // Pointer leave / raycast miss safety so hover tilt always settles cleanly when leaving the active case
  useEffect(() => {
    const raycaster = new T.Raycaster();
    const pointer = new T.Vector2();

    const clearHover = () => {
      if (!hoverState.current.active && !hoverState.current.targetX && !hoverState.current.targetY)
        return;
      hoverState.current.active = false;
      hoverState.current.targetX = 0;
      hoverState.current.targetY = 0;
      hoverState.current.targetZ = 0;
      document.body.style.cursor = '';
      invalidate();
    };

    const onMove = (event: PointerEvent) => {
      if (!hoverState.current.active || motion.dragging) return;
      const bounds = gl.domElement.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        1 - ((event.clientY - bounds.top) / bounds.height) * 2,
      );
      raycaster.setFromCamera(pointer, camera);
      const activeGroup = caseGroups.current[activeIndex];
      if (!activeGroup || raycaster.intersectObject(activeGroup, true).length === 0) {
        clearHover();
      }
    };

    gl.domElement.addEventListener('pointerleave', clearHover);
    gl.domElement.addEventListener('pointermove', onMove);
    window.addEventListener('blur', clearHover);
    return () => {
      gl.domElement.removeEventListener('pointerleave', clearHover);
      gl.domElement.removeEventListener('pointermove', onMove);
      window.removeEventListener('blur', clearHover);
      document.body.style.cursor = '';
    };
  }, [gl, camera, activeIndex, motion, invalidate]);

  // Responsive product-photography camera framing (30 deg telephoto FOV)
  useEffect(() => {
    const persp = camera as T.PerspectiveCamera;
    const aspect = Math.max(0.35, size.width / Math.max(1, size.height));
    const fovRad = T.MathUtils.degToRad(persp.fov);
    const tanHalf = Math.tan(fovRad / 2);

    // Hero case occupies ~55% of full viewport height on desktop (matching Paper Desktop · Shelf),
    // scaling gracefully on narrow screens with generous headroom for header/footer chrome.
    const vDist = CASE_H / 0.55 / (2 * tanHalf) + SHELF.heroZ;
    const hDist = (CASE_W * 1.65) / aspect / (2 * tanHalf) + SHELF.heroZ;
    const camZ = Math.max(vDist, hDist);

    persp.position.set(0, 0.16, camZ);
    persp.lookAt(0, 0.04, 0);
    persp.updateProjectionMatrix();

    // Exact world-units-per-pixel at the shelf plane (z = 0) for 1:1 pointer dragging
    const visibleHeight = 2 * camZ * tanHalf;
    motion.worldPerPixel = visibleHeight / Math.max(1, size.height);
    invalidate();
  }, [camera, size, motion, invalidate]);

  // Reusable scratch arrays for frame layout (zero GC per frame)
  const layoutScratch = useRef({
    centers: [] as number[],
    openness: [] as number[],
  });

  useFrame((_, rawDt) => {
    if (n === 0) return;
    const dt = Math.min(rawDt, 1 / 20);
    let needsMoreFrames = false;

    // 1. Carousel spring (when not actively dragging)
    if (!motion.dragging) {
      if (motion.reduced) {
        motion.pos = motion.target;
        motion.vel = 0;
      } else {
        const [nextPos, nextVel] = spring(
          motion.pos,
          motion.vel,
          motion.target,
          dt,
          SHELF.carouselOmega,
        );
        motion.pos = nextPos;
        motion.vel = nextVel;
        if (Math.abs(motion.pos - motion.target) < 1e-4 && Math.abs(motion.vel) < 1e-3) {
          motion.pos = motion.target;
          motion.vel = 0;
        } else {
          needsMoreFrames = true;
        }
      }
    }

    // 2. Active-case weighted hover tilt spring
    const h = hoverState.current;
    const tX = h.active && !motion.dragging && !motion.reduced ? h.targetX : 0;
    const tY = h.active && !motion.dragging && !motion.reduced ? h.targetY : 0;
    const tZ = h.active && !motion.dragging && !motion.reduced ? h.targetZ : 0;

    if (motion.reduced) {
      h.x = h.y = h.z = 0;
      h.vx = h.vy = h.vz = 0;
    } else {
      [h.x, h.vx] = spring(h.x, h.vx, tX, dt, SHELF.tiltOmega);
      [h.y, h.vy] = spring(h.y, h.vy, tY, dt, SHELF.tiltOmega);
      [h.z, h.vz] = spring(h.z, h.vz, tZ, dt, SHELF.tiltOmega);

      const tiltSettled =
        Math.abs(h.x - tX) < 1e-4 &&
        Math.abs(h.y - tY) < 1e-4 &&
        Math.abs(h.z - tZ) < 1e-4 &&
        Math.abs(h.vx) < 1e-3 &&
        Math.abs(h.vy) < 1e-3 &&
        Math.abs(h.vz) < 1e-3;

      if (tiltSettled) {
        h.x = tX;
        h.y = tY;
        h.z = tZ;
        h.vx = h.vy = h.vz = 0;
      } else {
        needsMoreFrames = true;
      }
    }

    // 3. Compute shelf horizontal layout (spine-out neighbors smoothly parting for the focused case)
    const pos = motion.pos;
    const bounded = Math.min(Math.max(pos, 0), n - 1);
    const { centers, openness } = layoutScratch.current;
    let cursor = 0;

    for (let i = 0; i < n; i++) {
      const open = easeOutCase(Math.max(0, 1 - Math.abs(i - bounded)));
      openness[i] = open;
      const w = CASE_D + (CASE_W * SHELF.openWidthFactor - CASE_D) * open;
      centers[i] = cursor + w / 2;
      cursor += w + SHELF.caseGap;
    }

    const first = Math.floor(bounded);
    const next = Math.min(first + 1, n - 1);
    const frac = bounded - first;
    const elastic = Math.tanh(pos - bounded) * (CASE_W * 0.24);
    const focusX = centers[first] * (1 - frac) + centers[next] * frac + elastic;

    // 4. Write transforms straight to Three.js scene graph
    for (let i = 0; i < n; i++) {
      const g = caseGroups.current[i];
      if (!g) continue;
      const open = openness[i];
      const packed = 1 - open;
      const dist = Math.abs(i - bounded);
      const isSelected = i === activeIndex;

      // Subtle deterministic shelf imperfections on resting spines (±0.6 mm Z settle, ±0.18 deg lean)
      // that smooth cleanly to zero as a case opens into hero focus.
      const microZ = Math.sin(i * 2.71 + 0.8) * 0.012 * packed;
      const microLean = Math.cos(i * 1.93 + 0.4) * 0.0031 * packed;

      g.position.set(
        centers[i] - focusX,
        open * SHELF.heroLift,
        open * SHELF.heroZ - Math.min(dist, 4) * 0.036 + microZ,
      );

      // Yaw swings smoothly from +90 deg (spine-out) to +17.5 deg (3/4 hero showcase angle)
      const baseYaw = SHELF.spineYaw - (SHELF.spineYaw - SHELF.heroYaw) * open;
      const tiltWeight = isSelected ? open : 0;

      g.rotation.order = 'YXZ';
      g.rotation.set(h.x * tiltWeight, baseYaw + h.y * tiltWeight, h.z * tiltWeight + microLean);

      // Drive inter-case crevice shadowing on tightly packed spine neighbors (fades cleanly to 0 when open)
      const crevice = creviceUniforms.current[i];
      if (crevice) {
        crevice.value = packed * 0.3;
      }
    }

    if (needsMoreFrames) invalidate();
  });

  return (
    <>
      <ShelfStudio />
      {movies.map((movie, i) => {
        const isHero = i === activeIndex;
        return (
          <group
            key={movie.id}
            ref={node => {
              caseGroups.current[i] = node;
            }}
            onPointerOver={e => {
              e.stopPropagation();
              if (!motion.dragging) document.body.style.cursor = 'pointer';
            }}
            onPointerMove={e => {
              e.stopPropagation();
              if (!isHero || motion.dragging || motion.reduced || e.pointerType !== 'mouse') return;
              const group = caseGroups.current[i];
              if (!group) return;
              group.worldToLocal(localPoint.current.copy(e.point));
              const nx = T.MathUtils.clamp(localPoint.current.x / (CASE_W / 2), -1, 1);
              const ny = T.MathUtils.clamp(localPoint.current.y / (CASE_H / 2), -1, 1);
              hoverState.current.active = true;
              hoverState.current.targetX = -ny * SHELF.maxTiltX;
              hoverState.current.targetY = nx * SHELF.maxTiltY;
              hoverState.current.targetZ = -nx * ny * SHELF.maxTiltZ;
              invalidate();
            }}
            onPointerOut={e => {
              const group = caseGroups.current[i];
              const stillInside = e.intersections.some(hit => {
                let obj: T.Object3D | null = hit.object;
                while (obj) {
                  if (obj === group) return true;
                  obj = obj.parent;
                }
                return false;
              });
              if (!stillInside) {
                if (isHero) {
                  hoverState.current.active = false;
                  hoverState.current.targetX = 0;
                  hoverState.current.targetY = 0;
                  hoverState.current.targetZ = 0;
                  invalidate();
                }
                if (!motion.dragging) document.body.style.cursor = '';
              }
            }}
            onClick={e => {
              e.stopPropagation();
              if (motion.clickBlock) return;
              if (i !== activeIndex) onSelect(i);
            }}
          >
            <BluRayCase3D
              movie={movie}
              index={i}
              geometries={geometries}
              shared={shared}
              isHero={isHero}
              posterFit={posterFit}
              onCreviceUniform={creviceBinders[i]}
            />
          </group>
        );
      })}
    </>
  );
}

export default function ShelfStageGL({
  movies,
  activeIndex,
  posterFit = 'bleed',
  onSelect,
  onDraggingChange,
}: ShelfStageGLProps) {
  const n = movies.length;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const motion = useRef<MotionState>({
    pos: activeIndex,
    vel: 0,
    target: activeIndex,
    dragging: false,
    clickBlock: false,
    reduced: false,
    worldPerPixel: 0.01,
    invalidate: () => {},
  }).current;

  const dragRef = useRef<{
    id: number;
    x0: number;
    y0: number;
    pos0: number;
    moved: boolean;
    samples: { t: number; x: number }[];
  } | null>(null);

  const wheelRef = useRef({ accum: 0, lastAt: 0, stepAt: -Infinity });

  // Track prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      motion.reduced = mq.matches;
      if (motion.reduced) {
        motion.pos = motion.target;
        motion.vel = 0;
      }
      motion.invalidate();
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [motion]);

  // Horizontal trackpad wheel scrubbing
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (n < 2 || dragRef.current?.moved || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const dir = Math.sign(e.deltaX);
      if (indexAt(activeIndex + dir, n, false) === activeIndex) return;
      e.preventDefault();
      const now = performance.now();
      if (now - wheelRef.current.lastAt > 160) wheelRef.current.accum = 0;
      wheelRef.current.lastAt = now;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1;
      wheelRef.current.accum += e.deltaX * unit;
      if (Math.abs(wheelRef.current.accum) > 50 && now - wheelRef.current.stepAt > 240) {
        onSelect(indexAt(activeIndex + Math.sign(wheelRef.current.accum), n, false));
        wheelRef.current.accum = 0;
        wheelRef.current.stepAt = now;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [activeIndex, n, onSelect]);

  const pixelsPerCase = () => {
    const worldStep = CASE_D + CASE_W * 0.22 + SHELF.caseGap;
    return Math.max(40, worldStep / Math.max(0.001, motion.worldPerPixel));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0 || n < 2) return;
    motion.clickBlock = false;
    dragRef.current = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      pos0: motion.pos,
      moved: false,
      samples: [{ t: e.timeStamp, x: e.clientX }],
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x0;
    if (!drag.moved) {
      if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(e.clientY - drag.y0)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.moved = true;
      drag.pos0 = motion.pos;
      motion.dragging = true;
      motion.vel = 0;
      onDraggingChange?.(true);
    }
    const position = drag.pos0 - dx / pixelsPerCase();
    motion.pos = motion.reduced ? indexAt(position, n, false) : rubber(position, n);
    drag.samples.push({ t: e.timeStamp, x: e.clientX });
    if (drag.samples.length > 6) drag.samples.shift();
    motion.invalidate();
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) return;

    motion.dragging = false;
    onDraggingChange?.(false);
    motion.clickBlock = true;
    window.setTimeout(() => {
      motion.clickBlock = false;
    }, 0);

    const last = drag.samples[drag.samples.length - 1];
    const first = drag.samples.find(s => last.t - s.t <= 100) ?? last;
    const elapsed = Math.max(last.t - first.t, 1);
    const released = e.type === 'pointerup';
    const velocity =
      released && !motion.reduced && e.timeStamp - last.t < 100
        ? ((first.x - last.x) / elapsed / pixelsPerCase()) * 1000
        : 0;

    const releasedPos = motion.pos;
    motion.vel = velocity;
    motion.target = activeIndex;
    motion.invalidate();
    if (released) {
      const nextIdx = releaseTarget(releasedPos, velocity, n, false);
      if (nextIdx !== activeIndex) onSelect(nextIdx);
    }
  };

  const fallback = (
    <div className="brs-fallback">
      {movies.map((m, i) => (
        <button
          key={m.id}
          type="button"
          className="brs-fallback-item"
          aria-current={i === activeIndex ? 'true' : undefined}
          onClick={() => onSelect(i)}
        >
          <img src={m.poster} alt={m.title} draggable={false} />
        </button>
      ))}
    </div>
  );

  return (
    <div
      ref={stageRef}
      className="brs-stage"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onPointerLeave={e => {
        if (!dragRef.current?.moved && dragRef.current?.id === e.pointerId) dragRef.current = null;
      }}
    >
      {n === 0 ? (
        <p className="brs-empty">No films on the shelf.</p>
      ) : contextLost ? (
        fallback
      ) : (
        <WebGLBoundary fallback={fallback}>
          <Suspense fallback={null}>
            <Canvas
              shadows
              frameloop="demand"
              dpr={[1, 2]}
              camera={{ fov: 30, near: 0.1, far: 80 }}
              gl={{
                antialias: true,
                alpha: false,
                powerPreference: 'high-performance',
                toneMapping: T.NeutralToneMapping,
                toneMappingExposure: 1.05,
              }}
              fallback={fallback}
              onCreated={({ gl }) => {
                gl.toneMapping = T.NeutralToneMapping;
                gl.toneMappingExposure = 1.05;
                gl.domElement.addEventListener('webglcontextlost', () => setContextLost(true), {
                  once: true,
                });
              }}
            >
              <ShelfScene
                movies={movies}
                activeIndex={activeIndex}
                posterFit={posterFit}
                onSelect={onSelect}
                motion={motion}
              />
            </Canvas>
          </Suspense>
        </WebGLBoundary>
      )}
    </div>
  );
}
