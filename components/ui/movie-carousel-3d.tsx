import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import MovieCase, { W, H } from './movie-case';
import { installCaseStudio } from './case-studio';
import { spring } from '@/lib/spring';
import type { Movie } from '@/lib/collection';
export interface MovieCarousel3DProps {
  movies: Movie[];
  initialIndex?: number;
  activeIndex?: number;
  onActiveChange?: (index: number) => void;
  onOpenMovie?: (movie: Movie) => void;
  onOpenChange?: (open: boolean) => void;
}
// Softbox studio is captured once, never attached to the moving cases.
export function Studio() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const handle = installCaseStudio(gl, scene);
    invalidate();
    return () => handle.dispose();
  }, [gl, scene, invalidate]);
  return (
    <>
      <hemisphereLight args={['#f2f4f7', '#1a222c', 0.55]} />
      <directionalLight
        position={[-2.5, 5.5, 6]}
        intensity={0.55}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.015}
        shadow-radius={3}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.64, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <shadowMaterial transparent opacity={0.28} />
      </mesh>
    </>
  );
}
function Scene({
  movies,
  index,
  opened,
  reduced,
  select,
  toggle,
}: {
  movies: Movie[];
  index: number;
  opened: boolean;
  reduced: boolean;
  select: (i: number) => void;
  toggle: () => void;
}) {
  const nodes = useRef<(T.Group | null)[]>([]),
    lids = useRef<(T.Group | null)[]>([]),
    current = useRef(index),
    opening = useRef(0),
    hover = useRef(false),
    tilt = useRef(new T.Vector2()),
    velocity = useRef(new T.Vector2()),
    target = useRef(new T.Vector2()),
    localPoint = useRef(new T.Vector3());
  const { invalidate, size, camera, gl } = useThree();
  useEffect(() => {
    const raycaster = new T.Raycaster(),
      pointer = new T.Vector2();
    const leave = () => {
      hover.current = false;
      target.current.set(0, 0);
      document.body.style.cursor = '';
      invalidate();
    };
    // Pointer-out can carry stale intersections in R3F. Check the active case
    // against the current DOM pointer so moving onto empty canvas always settles.
    const move = (event: PointerEvent) => {
      if (!hover.current) return;
      const bounds = gl.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        1 - ((event.clientY - bounds.top) / bounds.height) * 2,
      );
      raycaster.setFromCamera(pointer, camera);
      const active = nodes.current[index];
      if (!active || !raycaster.intersectObject(active, true).length) leave();
    };
    gl.domElement.addEventListener('pointerleave', leave);
    gl.domElement.addEventListener('pointermove', move);
    return () => {
      gl.domElement.removeEventListener('pointerleave', leave);
      gl.domElement.removeEventListener('pointermove', move);
    };
  }, [gl, camera, index, invalidate]);
  useEffect(() => {
    const reset = () => {
      hover.current = false;
      target.current.set(0, 0);
      document.body.style.cursor = '';
      invalidate();
    };
    reset();
    window.addEventListener('blur', reset);
    return () => window.removeEventListener('blur', reset);
  }, [index, reduced, invalidate]);
  useEffect(() => {
    invalidate();
  }, [index, opened, reduced, size, invalidate]);
  useFrame((_, dt) => {
    const a = reduced ? 1 : 1 - Math.exp(-Math.min(dt, 0.04) / 0.13);
    const moving = Math.abs(current.current - index) > 0.003;
    opening.current = T.MathUtils.lerp(opening.current, opened && !moving ? 1 : 0, a);
    if (opening.current < 0.015) current.current = T.MathUtils.lerp(current.current, index, a);
    const targetX = hover.current && !reduced ? target.current.x : 0;
    const targetY = hover.current && !reduced ? target.current.y : 0;
    if (reduced) {
      tilt.current.set(0, 0);
      velocity.current.set(0, 0);
    } else {
      const step = Math.min(dt, 0.04);
      [tilt.current.x, velocity.current.x] = spring(
        tilt.current.x,
        velocity.current.x,
        targetX,
        step,
      );
      [tilt.current.y, velocity.current.y] = spring(
        tilt.current.y,
        velocity.current.y,
        targetY,
        step,
      );
      if (Math.abs(tilt.current.x - targetX) < 0.00005 && Math.abs(velocity.current.x) < 0.0001) {
        tilt.current.x = targetX;
        velocity.current.x = 0;
      }
      if (Math.abs(tilt.current.y - targetY) < 0.00005 && Math.abs(velocity.current.y) < 0.0001) {
        tilt.current.y = targetY;
        velocity.current.y = 0;
      }
    }
    const aspect = size.width / size.height;
    const distance = Math.max(7.8, 5.4 / aspect) + opening.current * 1.3;
    camera.position.set(-opening.current * 0.9, 0.15, distance);
    camera.lookAt(-opening.current * 0.9, 0, 0);
    camera.updateProjectionMatrix();
    nodes.current.forEach((g, i) => {
      if (!g) return;
      const d = i - current.current,
        focus = Math.max(0, 1 - Math.abs(d));
      g.position.set(
        d * 1.24 + Math.sign(d) * (1 - focus) * 0.7,
        focus * 0.08,
        focus * 0.65 - Math.abs(d) * 0.12,
      );
      g.rotation.set(
        focus * tilt.current.x,
        (d === 0 ? 0 : Math.sign(d) * Math.min(1, Math.abs(d)) * 0.95) + focus * tilt.current.y,
        0,
      );
      g.visible = Math.abs(d) < 4.5;
    });
    // Animate the physical hinge directly, without React updates per frame.
    lids.current.forEach((g, i) => {
      if (g)
        g.rotation.y = i === Math.round(current.current) ? -opening.current * Math.PI * 0.75 : 0;
    });
    if (
      Math.abs(current.current - index) > 0.001 ||
      Math.abs(opening.current - (opened ? 1 : 0)) > 0.001 ||
      tilt.current.x !== targetX ||
      tilt.current.y !== targetY ||
      velocity.current.lengthSq() > 0
    )
      invalidate();
  });
  return (
    <>
      <Studio />
      {movies.map((m, i) => (
        <group
          key={m.id}
          ref={n => {
            nodes.current[i] = n;
          }}
          onPointerOver={e => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          }}
          onPointerMove={e => {
            e.stopPropagation();
            if (i === index && e.pointerType === 'mouse' && !reduced) {
              hover.current = true;
              const group = nodes.current[i];
              if (group) {
                group.worldToLocal(localPoint.current.copy(e.point));
                target.current.set(
                  (-T.MathUtils.clamp(localPoint.current.y / (H / 2), -1, 1) * Math.PI) / 60,
                  (T.MathUtils.clamp(localPoint.current.x / (W / 2), -1, 1) * Math.PI) / 36,
                );
              }
            }
            invalidate();
          }}
          onPointerOut={e => {
            // R3F emits out when crossing child meshes; keep hover if this case is still intersected.
            const group = nodes.current[i];
            const stillInside = e.intersections.some(hit => {
              let object: T.Object3D | null = hit.object;
              while (object) {
                if (object === group) return true;
                object = object.parent;
              }
              return false;
            });
            if (!stillInside) {
              if (i === index) {
                hover.current = false;
                target.current.set(0, 0);
              }
              document.body.style.cursor = '';
              invalidate();
            }
          }}
          onClick={e => {
            e.stopPropagation();
            i === index ? toggle() : select(i);
          }}
        >
          <MovieCase
            movie={m}
            hingeRef={n => {
              lids.current[i] = n;
            }}
          />
        </group>
      ))}
    </>
  );
}
class RenderBoundary extends Component<
  {
    children: ReactNode;
    fallback: ReactNode;
  },
  {
    failed: boolean;
  }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
export default function MovieCarousel3D({
  movies,
  initialIndex = 3,
  activeIndex,
  onActiveChange,
  onOpenMovie,
  onOpenChange,
}: MovieCarousel3DProps) {
  const [internal, setInternal] = useState(initialIndex),
    [opened, setOpened] = useState(false),
    [reduced, setReduced] = useState(false),
    [lost, setLost] = useState(false);
  const index = Math.max(0, Math.min(movies.length - 1, activeIndex ?? internal)),
    movie = movies[index];
  useEffect(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(q.matches);
    change();
    q.addEventListener('change', change);
    return () => {
      q.removeEventListener('change', change);
      document.body.style.cursor = '';
    };
  }, []);
  const setOpen = (v: boolean) => {
    setOpened(v);
    onOpenChange?.(v);
    if (v && movie) onOpenMovie?.(movie);
  };
  const select = (i: number) => {
    if (i === index) return;
    setOpen(false);
    setInternal(i);
    onActiveChange?.(i);
  };
  const fallback = (
    <div className="fallback">
      {movies.map((m, i) => (
        <button
          key={m.id}
          aria-pressed={i === index}
          onClick={() => select(i)}
          aria-label={`${m.title}, ${m.year}`}
        >
          <img src={m.poster} alt={m.title} />
        </button>
      ))}
    </div>
  );
  if (!movie) return null;
  return (
    <section className="showcase" aria-label="Movie cases">
      <div
        className="scene"
        tabIndex={0}
        role="group"
        aria-label={`${movie.title}. Use arrow keys to select a movie and Enter to open or close its case.`}
        onKeyDown={e => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ', 'Escape'].includes(e.key)) {
            e.preventDefault();
            if (e.key === 'Escape') setOpen(false);
            else if (e.key === 'Enter' || e.key === ' ') setOpen(!opened);
            else
              select(
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? movies.length - 1
                    : Math.max(
                        0,
                        Math.min(movies.length - 1, index + (e.key === 'ArrowRight' ? 1 : -1)),
                      ),
              );
          }
        }}
      >
        <span className="sr-only" aria-live="polite">
          {movie.title}, {movie.year}, {movie.director}. Case {opened ? 'open' : 'closed'}.
        </span>
        {lost ? (
          fallback
        ) : (
          <RenderBoundary fallback={fallback}>
            <Suspense fallback={fallback}>
              <Canvas
                shadows
                frameloop="demand"
                dpr={[1, 1.75]}
                camera={{ fov: 36, near: 0.1, far: 100 }}
                gl={{
                  antialias: true,
                  alpha: true,
                  toneMapping: T.NeutralToneMapping,
                  toneMappingExposure: 1,
                }}
                fallback={fallback}
                onCreated={({ gl }) => {
                  gl.toneMapping = T.NeutralToneMapping;
                  gl.toneMappingExposure = 1;
                  gl.domElement.addEventListener('webglcontextlost', () => setLost(true), {
                    once: true,
                  });
                }}
              >
                <Scene
                  movies={movies}
                  index={index}
                  opened={opened}
                  reduced={reduced}
                  select={select}
                  toggle={() => setOpen(!opened)}
                />
              </Canvas>
            </Suspense>
          </RenderBoundary>
        )}
      </div>
      <div className="movie-info">
        <p className="year">{movie.year}</p>
        <h1>{movie.title}</h1>
        <p>{movie.director}</p>
      </div>
    </section>
  );
}
