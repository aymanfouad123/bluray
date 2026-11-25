'use client';

import * as React from 'react';
import { spring } from '@/lib/spring';
import type { Movie } from '@/lib/collection';
import { indexAt, releaseTarget, rubber } from './disc-cascade-carousel';
import { Hub, Print, type DiscCascadeItem } from './disc-art';
import './blu-ray-shelf.css';

export type BluRayShelfProps = {
  movies: Movie[];
  initialIndex?: number;
  index?: number;
  onIndexChange?: (index: number) => void;
  ariaLabel?: string;
  className?: string;
};

const pad = (n: number) => (n < 10 ? '0' + n : '' + n);

function easeOut(t: number) {
  return 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 2.4);
}

function Arrow({ dir }: { dir: -1 | 1 }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={dir < 0 ? 'M19 12H5m6-6-6 6 6 6' : 'M5 12h14m-6-6 6 6-6 6'} />
    </svg>
  );
}

function Mark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={'brs-mark' + (compact ? ' brs-mark-compact' : '')} aria-hidden="true">
      <svg className="brs-mark-disc" viewBox="0 0 24 14" fill="none" aria-hidden="true">
        <ellipse cx="8" cy="7" rx="6.2" ry="5.4" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M14.2 3.2c1.5.9 2.5 2.2 2.5 3.8s-1 2.9-2.5 3.8"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M17.2 2.2c2 1.2 3.3 2.9 3.3 4.8s-1.3 3.6-3.3 4.8"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <span className="brs-mark-text">{compact ? 'Blu-ray' : 'Blu-ray Disc'}</span>
    </span>
  );
}

function CaseDisc({
  movie,
  index,
  uid,
  out,
}: {
  movie: Movie;
  index: number;
  uid: string;
  out: boolean;
}) {
  const item: DiscCascadeItem = {
    title: movie.title,
    src: movie.poster,
    fine: [movie.director, movie.year].filter(Boolean).join(' · '),
    ink: '#ffffff',
  };
  return (
    <div className="brs-disc" data-out={out ? '' : undefined} aria-hidden="true">
      <span className="brs-disc-edge" />
      <span className="brs-disc-face">
        <span className="brs-disc-print">
          <img src={movie.poster} alt="" draggable={false} decoding="async" />
          <Print
            item={item}
            i={index}
            uid={uid + 'd' + index}
            mark=""
            ink="#ffffff"
            halo="rgba(0,0,0,.45)"
          />
        </span>
        <Hub uid={uid + 'd' + index} />
        <span className="brs-disc-sheen" />
      </span>
    </div>
  );
}

export default function BluRayShelf({
  movies,
  initialIndex = 2,
  index: controlledIndex,
  onIndexChange,
  ariaLabel = 'Blu-ray shelf',
  className = '',
}: BluRayShelfProps) {
  const n = movies.length;
  const [selectedIndex, setSelectedIndex] = React.useState(initialIndex);
  const active = indexAt(controlledIndex ?? selectedIndex, n, false);
  const current = movies[active];
  const [discMovie, setDiscMovie] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [settled, setSettled] = React.useState(true);
  const discOut = !!current && discMovie === current.id;
  const showDisc = discOut && settled && !dragging;

  const uid = 'brs' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const rowRef = React.useRef<HTMLDivElement | null>(null);
  const caseRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const followFocus = React.useRef<number | null>(null);
  const motion = React.useRef({
    pos: active,
    vel: 0,
    target: active,
    raf: 0,
    last: 0,
    caseH: 240,
    reduced: false,
    drag: null as null | {
      id: number;
      x0: number;
      y0: number;
      pos0: number;
      moved: boolean;
      samples: { t: number; x: number }[];
    },
    clickBlock: false,
    wheel: 0,
    wheelAt: 0,
    stepAt: -Infinity,
  }).current;

  const tilt = React.useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    glare: 0,
    vg: 0,
    targetX: 0,
    targetY: 0,
    targetGlare: 0,
    mx: 30,
    my: 20,
    raf: 0,
    last: 0,
  }).current;

  // mm proportions at Blu-ray height 171.5: header 19.3, bottom 3.2, side rims 3.5,
  // art window 99.3×149 (2:3), face ~106.3, depth 12.5.
  const metrics = () => {
    const h = motion.caseH;
    return {
      h,
      faceW: h * (106.3 / 171.5),
      depth: h * (12.5 / 171.5),
      gap: Math.max(5, h * 0.028),
    };
  };

  const writeTilt = (index: number) => {
    const el = caseRefs.current[index];
    if (!el) return;
    el.style.setProperty('--brs-tilt-x', tilt.x.toFixed(3) + 'deg');
    el.style.setProperty('--brs-tilt-y', tilt.y.toFixed(3) + 'deg');
    el.style.setProperty('--brs-glare', tilt.glare.toFixed(3));
    el.style.setProperty('--mx', tilt.mx.toFixed(1) + '%');
    el.style.setProperty('--my', tilt.my.toFixed(1) + '%');
  };

  const clearTilt = (index: number) => {
    const el = caseRefs.current[index];
    if (!el) return;
    el.style.removeProperty('--brs-tilt-x');
    el.style.removeProperty('--brs-tilt-y');
    el.style.removeProperty('--brs-glare');
    el.style.removeProperty('--mx');
    el.style.removeProperty('--my');
  };

  const stopTilt = () => {
    cancelAnimationFrame(tilt.raf);
    tilt.raf = 0;
    tilt.last = 0;
  };

  const tiltFrame = (now: number) => {
    const dt = Math.min((now - (tilt.last || now)) / 1000, 1 / 20);
    tilt.last = now;
    [tilt.x, tilt.vx] = spring(tilt.x, tilt.vx, tilt.targetX, dt, 16);
    [tilt.y, tilt.vy] = spring(tilt.y, tilt.vy, tilt.targetY, dt, 16);
    [tilt.glare, tilt.vg] = spring(tilt.glare, tilt.vg, tilt.targetGlare, dt, 12);
    writeTilt(active);
    const settledTilt =
      Math.abs(tilt.x - tilt.targetX) < 0.01 &&
      Math.abs(tilt.y - tilt.targetY) < 0.01 &&
      Math.abs(tilt.glare - tilt.targetGlare) < 0.005 &&
      Math.abs(tilt.vx) < 0.02 &&
      Math.abs(tilt.vy) < 0.02 &&
      Math.abs(tilt.vg) < 0.01;
    if (settledTilt) {
      tilt.x = tilt.targetX;
      tilt.y = tilt.targetY;
      tilt.glare = tilt.targetGlare;
      tilt.vx = 0;
      tilt.vy = 0;
      tilt.vg = 0;
      writeTilt(active);
      stopTilt();
      return;
    }
    tilt.raf = requestAnimationFrame(tiltFrame);
  };

  const animateTilt = () => {
    if (motion.reduced) {
      tilt.x = 0;
      tilt.y = 0;
      tilt.vx = 0;
      tilt.vy = 0;
      tilt.glare = 0.35;
      tilt.vg = 0;
      tilt.targetX = 0;
      tilt.targetY = 0;
      tilt.targetGlare = 0.35;
      tilt.mx = 28;
      tilt.my = 18;
      writeTilt(active);
      stopTilt();
      return;
    }
    if (!tilt.raf) tilt.raf = requestAnimationFrame(tiltFrame);
  };

  const resetTilt = () => {
    tilt.targetX = 0;
    tilt.targetY = 0;
    tilt.targetGlare = 0;
    animateTilt();
  };

  const paint = () => {
    const row = rowRef.current;
    if (!row || !n) return;
    const { faceW, depth, gap, h } = metrics();
    const pos = motion.pos;
    const bounded = Math.min(Math.max(pos, 0), n - 1);
    const starts: number[] = [];
    const widths: number[] = [];
    const openness: number[] = [];
    let cursor = 0;

    for (let i = 0; i < n; i++) {
      starts[i] = cursor;
      const open = easeOut(Math.max(0, 1 - Math.abs(i - bounded)));
      openness[i] = open;
      widths[i] = depth + (faceW * 1.04 - depth) * open;
      cursor += widths[i] + gap;
    }

    const first = Math.floor(bounded);
    const next = Math.min(first + 1, n - 1);
    const fraction = bounded - first;
    const center = (i: number) => starts[i] + widths[i] / 2;
    const elasticOffset = Math.tanh(pos - bounded) * (faceW * 0.24);
    const focus = center(first) * (1 - fraction) + center(next) * fraction + elasticOffset;

    row.style.height = h + 'px';
    row.style.setProperty('--brs-depth', depth + 'px');
    row.style.setProperty('--brs-face-w', faceW + 'px');
    row.style.setProperty('--brs-reveal-offset', -faceW * 0.27 + 'px');
    row.style.transform = 'translate3d(' + -focus + 'px, -50%, 0)';

    for (let i = 0; i < n; i++) {
      const el = caseRefs.current[i];
      if (!el) continue;
      const open = openness[i];
      el.style.left = starts[i] + 'px';
      el.style.zIndex = String(1 + Math.round(open * 20));
      el.style.setProperty('--brs-open', String(open));
      el.style.setProperty('--brs-yaw', 90 - 77 * open + 'deg');
      el.style.setProperty('--brs-lift', open * h * 0.025 + 'px');
      // Bring the extended disc clear of the neighboring spines at the selected yaw.
      el.style.setProperty('--brs-z', open * h * 0.38 + 'px');
    }
  };

  const stop = () => {
    cancelAnimationFrame(motion.raf);
    motion.raf = 0;
    motion.last = 0;
  };

  const finish = () => {
    stop();
    motion.pos = motion.target;
    motion.vel = 0;
    paint();
    setSettled(true);
  };

  const frame = (now: number) => {
    const dt = Math.min((now - (motion.last || now)) / 1000, 1 / 20);
    motion.last = now;
    [motion.pos, motion.vel] = spring(motion.pos, motion.vel, motion.target, dt, 13);
    if (Math.abs(motion.pos - motion.target) < 1e-3 && Math.abs(motion.vel) < 1e-2) {
      finish();
      return;
    }
    paint();
    motion.raf = requestAnimationFrame(frame);
  };

  const animate = () => {
    if (motion.reduced || (motion.pos === motion.target && motion.vel === 0)) {
      finish();
    } else if (!motion.raf) {
      setSettled(false);
      motion.raf = requestAnimationFrame(frame);
    }
  };

  const select = (index: number) => {
    const next = indexAt(index, n, false);
    if (!n || next === active) return;
    if (controlledIndex == null) setSelectedIndex(next);
    onIndexChange?.(next);
  };

  React.useLayoutEffect(() => {
    if (motion.drag?.moved) {
      motion.drag = null;
      motion.vel = 0;
      setDragging(false);
    }
    motion.pos = Math.min(Math.max(motion.pos, 0), Math.max(n - 1, 0));
    motion.target = active;
    paint();
    animate();
    return stop;
  }, [active, n]);

  React.useLayoutEffect(() => {
    setDiscMovie(null);
    clearTilt(active);
    tilt.x = 0;
    tilt.y = 0;
    tilt.vx = 0;
    tilt.vy = 0;
    tilt.glare = motion.reduced ? 0.35 : 0;
    tilt.vg = 0;
    tilt.targetX = 0;
    tilt.targetY = 0;
    tilt.targetGlare = motion.reduced ? 0.35 : 0;
    tilt.mx = 28;
    tilt.my = 18;
    writeTilt(active);
    if (followFocus.current === active && stageRef.current?.contains(document.activeElement)) {
      caseRefs.current[active]?.focus({ preventScroll: true });
    }
    followFocus.current = null;
  }, [active, current?.id]);

  React.useLayoutEffect(() => {
    if (controlledIndex == null && selectedIndex !== active) setSelectedIndex(active);
  }, [active, controlledIndex, selectedIndex]);

  React.useLayoutEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      motion.reduced = mq.matches;
      if (motion.reduced && !motion.drag?.moved) finish();
      if (motion.reduced) {
        tilt.targetX = 0;
        tilt.targetY = 0;
        tilt.targetGlare = 0.35;
        tilt.mx = 28;
        tilt.my = 18;
        animateTilt();
      } else {
        resetTilt();
      }
    };
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [active, n]);

  React.useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      // Slimmer 2:3 face + disc reveal need less horizontal budget than the old 136mm case.
      motion.caseH = Math.max(
        0,
        Math.min(400, stage.clientHeight * 0.82, (stage.clientWidth - 32) / 1.35),
      );
      paint();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [n]);

  React.useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      if (n < 2 || motion.drag || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const direction = Math.sign(e.deltaX);
      if (indexAt(active + direction, n, false) === active) return;
      e.preventDefault();
      const now = performance.now();
      if (now - motion.wheelAt > 160) motion.wheel = 0;
      motion.wheelAt = now;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? stage.clientWidth : 1;
      motion.wheel += e.deltaX * unit;
      if (Math.abs(motion.wheel) > 50 && now - motion.stepAt > 250) {
        select(active + Math.sign(motion.wheel));
        motion.wheel = 0;
        motion.stepAt = now;
      }
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [active, controlledIndex, n, onIndexChange]);

  React.useEffect(() => {
    const onBlur = () => resetTilt();
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      stopTilt();
    };
  }, [active]);

  // Load display fonts once
  React.useEffect(() => {
    const href =
      'https://fonts.googleapis.com/css2?family=Instrument+Serif&family=DM+Sans:opsz,wght@9..40,400;9..40,600;9..40,700&display=swap';
    if (document.querySelector('link[data-brs-font]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.setAttribute('data-brs-font', '');
    document.head.appendChild(link);
  }, []);

  const toggleDisc = () => {
    if (current) setDiscMovie(discOut ? null : current.id);
  };

  const pixelsPerCase = () => {
    const { faceW, depth, gap } = metrics();
    return Math.max(1, depth + faceW * 0.2 + gap);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0 || n < 2) return;
    motion.clickBlock = false;
    motion.drag = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      pos0: motion.pos,
      moved: false,
      samples: [{ t: e.timeStamp, x: e.clientX }],
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = motion.drag;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x0;
    if (!drag.moved) {
      if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(e.clientY - drag.y0)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.moved = true;
      drag.pos0 = motion.pos;
      stop();
      setDiscMovie(null);
      setDragging(true);
      resetTilt();
    }
    const position = drag.pos0 - dx / pixelsPerCase();
    motion.pos = motion.reduced ? indexAt(position, n, false) : rubber(position, n);
    drag.samples.push({ t: e.timeStamp, x: e.clientX });
    if (drag.samples.length > 6) drag.samples.shift();
    paint();
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = motion.drag;
    if (!drag || drag.id !== e.pointerId) return;
    motion.drag = null;
    if (!drag.moved) return;
    setDragging(false);
    motion.clickBlock = true;
    window.setTimeout(() => {
      motion.clickBlock = false;
    }, 0);
    const last = drag.samples[drag.samples.length - 1];
    const first = drag.samples.find(sample => last.t - sample.t <= 100) ?? last;
    const elapsed = Math.max(last.t - first.t, 1);
    const released = e.type === 'pointerup';
    const velocity =
      released && !motion.reduced && e.timeStamp - last.t < 100
        ? ((first.x - last.x) / elapsed / pixelsPerCase()) * 1000
        : 0;
    const releasedPosition = motion.pos;
    motion.vel = velocity;
    motion.target = active;
    animate();
    if (released) select(releaseTarget(releasedPosition, velocity, n, false));
  };

  const onFacePointerMove = (e: React.PointerEvent<HTMLElement>, index: number) => {
    if (index !== active || motion.reduced || motion.drag?.moved || e.pointerType !== 'mouse')
      return;
    const face = e.currentTarget;
    const rect = face.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    tilt.targetX = -ny * 7;
    tilt.targetY = nx * 11;
    tilt.targetGlare = 1;
    tilt.mx = ((nx + 1) / 2) * 100;
    tilt.my = ((ny + 1) / 2) * 100;
    animateTilt();
  };

  const onFacePointerLeave = (index: number) => {
    if (index !== active) return;
    resetTilt();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || !n) return;
    if (e.key === 'Escape' && discOut) {
      e.preventDefault();
      setDiscMovie(null);
      return;
    }
    const startsOnCase = (e.target as HTMLElement).closest('.brs-case') !== null;
    if (!startsOnCase && e.target !== e.currentTarget) return;
    let next: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = active + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = active - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    else if (!startsOnCase && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      toggleDisc();
      return;
    } else return;

    e.preventDefault();
    if (indexAt(next, n, false) === active) return;
    followFocus.current = startsOnCase ? indexAt(next, n, false) : null;
    select(next);
  };

  const onCaseClick = (i: number) => {
    if (motion.clickBlock) return;
    if (i === active) toggleDisc();
    else select(i);
  };

  return (
    <div
      className={'brs-root ' + className}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      data-dragging={dragging ? '' : undefined}
      onKeyDown={onKeyDown}
    >
      <header className="brs-top">
        <strong className="brs-brand">Discroom</strong>
      </header>

      <div className="brs-credits">
        {current ? (
          <>
            <h1 className="brs-title">{current.title}</h1>
            <dl className="brs-dl">
              {current.director ? (
                <div className="brs-credit">
                  <dt>Directed by</dt>
                  <dd>{current.director}</dd>
                </div>
              ) : null}
              {current.year ? (
                <div className="brs-credit">
                  <dt>Year</dt>
                  <dd>{current.year}</dd>
                </div>
              ) : null}
            </dl>
          </>
        ) : null}
      </div>

      <div
        ref={stageRef}
        className="brs-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onPointerLeave={e => {
          if (!motion.drag?.moved && motion.drag?.id === e.pointerId) motion.drag = null;
        }}
      >
        {n === 0 ? <p className="brs-empty">No films on the shelf.</p> : null}
        <div className="brs-shadow-rail" aria-hidden="true" />
        <div ref={rowRef} className="brs-track" data-revealed={showDisc ? '' : undefined}>
          {movies.map((movie, i) => {
            const isActive = i === active;
            return (
              <button
                key={movie.id}
                ref={el => {
                  caseRefs.current[i] = el;
                }}
                type="button"
                className="brs-case"
                tabIndex={isActive ? 0 : -1}
                aria-roledescription="slide"
                aria-label={
                  isActive
                    ? (discOut ? 'Hide disc for ' : 'Show disc for ') + movie.title
                    : 'Select ' + movie.title
                }
                aria-expanded={isActive ? discOut : undefined}
                aria-current={isActive ? 'true' : undefined}
                onClick={() => onCaseClick(i)}
                style={{ ['--brs-accent' as string]: movie.accent } as React.CSSProperties}
              >
                <span className="brs-object">
                  <span className="brs-back" />
                  <span className="brs-endcap brs-endcap-top" />
                  <span className="brs-endcap brs-endcap-right">
                    <span className="brs-insert-edge" />
                  </span>
                  <span className="brs-endcap brs-endcap-bot" />
                  <span className="brs-spine">
                    <span className="brs-spine-plastic" />
                    <span className="brs-spine-band">
                      <Mark compact />
                    </span>
                    <span className="brs-spine-art">
                      <img
                        className="brs-spine-poster"
                        src={movie.poster}
                        alt=""
                        draggable={false}
                        decoding="async"
                        loading={Math.abs(i - active) > 3 ? 'lazy' : undefined}
                      />
                      <span className="brs-spine-shade" />
                      <span className="brs-spine-print">
                        <span className="brs-spine-title">{movie.title}</span>
                        {movie.year ? <span className="brs-spine-year">{movie.year}</span> : null}
                      </span>
                    </span>
                    <span className="brs-spine-gloss" />
                    <span className="brs-spine-dim" />
                  </span>
                  <span
                    className="brs-face"
                    onPointerMove={e => onFacePointerMove(e, i)}
                    onPointerLeave={() => onFacePointerLeave(i)}
                  >
                    <span className="brs-plastic">
                      <Mark />
                    </span>
                    <span className="brs-inlay">
                      <img
                        className="brs-poster"
                        src={movie.poster}
                        alt=""
                        draggable={false}
                        decoding="async"
                        loading={Math.abs(i - active) > 3 ? 'lazy' : undefined}
                      />
                      <span className="brs-vignette" />
                    </span>
                    <span className="brs-gloss" />
                    <span className="brs-glare" />
                    <span className="brs-sheen" />
                    <span className="brs-wrap" />
                    <span className="brs-face-dim" />
                  </span>
                  {isActive ? <CaseDisc movie={movie} index={i} uid={uid} out={showDisc} /> : null}
                </span>
                <span className="brs-case-shadow" />
              </button>
            );
          })}
        </div>
      </div>

      <footer className="brs-ctl">
        {current ? (
          <>
            <button
              type="button"
              className="brs-btn brs-toggle"
              aria-expanded={discOut}
              onClick={toggleDisc}
            >
              {discOut ? 'Hide disc' : 'Show disc'}
            </button>
            <div className="brs-nav">
              {n > 1 ? (
                <button
                  type="button"
                  className="brs-btn"
                  aria-label="Previous film"
                  aria-disabled={active === 0}
                  onClick={() => select(active - 1)}
                >
                  <Arrow dir={-1} />
                </button>
              ) : null}
              <span className="brs-count" aria-hidden="true">
                <b>{pad(active + 1)}</b> / {pad(n)}
              </span>
              {n > 1 ? (
                <button
                  type="button"
                  className="brs-btn"
                  aria-label="Next film"
                  aria-disabled={active === n - 1}
                  onClick={() => select(active + 1)}
                >
                  <Arrow dir={1} />
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </footer>

      <div className="brs-sr" aria-live="polite" aria-atomic="true">
        {current
          ? 'Film ' +
            (active + 1) +
            ' of ' +
            n +
            ': ' +
            current.title +
            (current.year ? ', ' + current.year : '') +
            (showDisc ? ', disc out' : '')
          : ''}
      </div>
    </div>
  );
}
