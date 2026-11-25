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

function Mark() {
  return (
    <span className="brs-mark" aria-hidden="true">
      <i />
      Blu-ray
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

  const metrics = () => {
    const h = motion.caseH;
    return {
      h,
      faceW: h * (136 / 171.5),
      depth: h * (12.5 / 171.5),
      gap: Math.max(5, h * 0.025),
    };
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
      widths[i] = depth + (faceW * 0.97 - depth) * open;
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
    };
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [active, n]);

  React.useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      // The exposed cover and disc occupy about 1.3 case heights across.
      // Reserve an extra margin for perspective and the focus indicators.
      motion.caseH = Math.max(
        0,
        Math.min(400, stage.clientHeight * 0.82, (stage.clientWidth - 32) / 1.52),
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
                  <span className="brs-endcap brs-endcap-right" />
                  <span className="brs-endcap brs-endcap-bot" />
                  <span className="brs-spine">
                    <span className="brs-spine-plastic" />
                    <span className="brs-spine-band">
                      <Mark />
                    </span>
                    <span className="brs-spine-print">
                      <span className="brs-spine-title">{movie.title}</span>
                    </span>
                  </span>
                  <span className="brs-face">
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
                    </span>
                    <span className="brs-gloss" />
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
