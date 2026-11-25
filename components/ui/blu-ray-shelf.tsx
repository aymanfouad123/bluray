'use client';

import * as React from 'react';
import { spring } from '@/lib/spring';
import type { Movie } from '@/lib/collection';
import { Hub, Print, releaseTarget, rubber, type DiscCascadeItem } from './disc-cascade-carousel';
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
        <span className="brs-disc-spin">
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
  const start = Math.min(
    Math.max(Math.round(controlledIndex ?? initialIndex), 0),
    Math.max(n - 1, 0),
  );
  const [active, setActive] = React.useState(start);
  const [discOut, setDiscOut] = React.useState(true);
  const [dragging, setDragging] = React.useState(false);
  const [settled, setSettled] = React.useState(true);

  const uid = 'brs' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const rowRef = React.useRef<HTMLDivElement | null>(null);
  const caseRefs = React.useRef<(HTMLButtonElement | null)[]>([]);

  const E = React.useRef({
    pos: start,
    vel: 0,
    target: start,
    raf: 0,
    last: 0,
    caseH: 320,
    reduced: false,
    drag: null as null | {
      id: number;
      x0: number;
      pos0: number;
      moved: boolean;
      samples: { t: number; x: number }[];
    },
    clickBlock: false,
    wheel: 0,
    wheelAt: 0,
    stepAt: 0,
  }).current;

  const cb = React.useRef({ onIndexChange, active });
  cb.current = { onIndexChange, active };

  const metrics = () => {
    const h = E.caseH;
    // Proportions from Viva Elite 136 × 171.5 × 12.5 mm, with a slightly
    // thicker shelf spine so vertical titles stay readable.
    const faceW = h * (136 / 171.5);
    const depth = h * (12.5 / 171.5);
    const spineW = Math.max(depth * 1.85, h * 0.085);
    const gap = Math.max(4, h * 0.018);
    return { faceW, spineW, depth, gap, h };
  };

  const paint = () => {
    const row = rowRef.current;
    if (!row || !n) return;
    const { faceW, spineW, depth, gap, h } = metrics();
    const pos = E.pos;
    const widths: number[] = [];
    const openness: number[] = [];

    for (let i = 0; i < n; i++) {
      const d = Math.abs(i - pos);
      const open = easeOut(Math.max(0, 1 - d));
      openness[i] = open;
      // Occupancy grows from spine strip → nearly full cover as it turns
      widths[i] = spineW + (faceW * 0.92 - spineW) * open;
    }

    const starts: number[] = [];
    let cursor = 0;
    for (let i = 0; i < n; i++) {
      starts[i] = cursor;
      cursor += widths[i] + gap;
    }

    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, n - 1);
    const t = pos - i0;
    const focus0 = starts[i0] + widths[i0] * (0.15 + 0.35 * openness[i0]);
    const focus1 = starts[i1] + widths[i1] * (0.15 + 0.35 * openness[i1]);
    const focus = focus0 * (1 - t) + focus1 * t;
    const total = cursor - gap;

    row.style.width = total.toFixed(2) + 'px';
    row.style.height = h.toFixed(2) + 'px';
    row.style.setProperty('--brs-case-h', h.toFixed(2) + 'px');
    row.style.transform = 'translate3d(calc(50% - ' + focus.toFixed(2) + 'px), -50%, 0)';

    for (let i = 0; i < n; i++) {
      const el = caseRefs.current[i];
      if (!el) continue;
      const open = openness[i];
      // Spine faces the camera at 90°; selected eases toward a shallow cover angle
      const yaw = 90 - 72 * open;
      const lift = open * h * 0.035;
      const z = open * h * 0.1;
      el.style.width = faceW.toFixed(2) + 'px';
      el.style.height = h.toFixed(2) + 'px';
      el.style.left = starts[i].toFixed(2) + 'px';
      el.style.zIndex = '' + (20 + Math.round(open * 80) + i);
      el.style.setProperty('--brs-open', open.toFixed(4));
      el.style.setProperty('--brs-yaw', yaw.toFixed(3) + 'deg');
      el.style.setProperty('--brs-lift', lift.toFixed(2) + 'px');
      el.style.setProperty('--brs-z', z.toFixed(2) + 'px');
      el.style.setProperty('--brs-depth', depth.toFixed(2) + 'px');
      el.style.setProperty('--brs-spine-w', spineW.toFixed(2) + 'px');
      el.style.setProperty('--brs-face-w', faceW.toFixed(2) + 'px');
      el.style.opacity = '';
      if (open > 0.55) el.dataset.active = '';
      else delete el.dataset.active;
    }
  };

  const frame_ = (now: number) => {
    const dt = Math.min((now - (E.last || now)) / 1000, 1 / 20);
    E.last = now;
    if (E.reduced && !E.drag) {
      E.pos = E.target;
      E.vel = 0;
    } else if (!E.drag) {
      [E.pos, E.vel] = spring(E.pos, E.vel, E.target, dt, 13);
    }
    paint();
    const done = !E.drag && Math.abs(E.pos - E.target) < 1e-3 && Math.abs(E.vel) < 1e-2;
    if (done) {
      E.pos = E.target;
      E.vel = 0;
      paint();
      E.raf = 0;
      E.last = 0;
      setSettled(true);
      return;
    }
    E.raf = requestAnimationFrame(frame_);
  };

  const kick = () => {
    setSettled(false);
    if (!E.raf) E.raf = requestAnimationFrame(frame_);
  };

  const announce = (i: number) => {
    if (i !== cb.current.active) {
      setActive(i);
      cb.current.onIndexChange?.(i);
      setDiscOut(true);
    }
  };

  const setTarget = (t: number) => {
    if (!n) return;
    E.target = Math.min(Math.max(t, 0), n - 1);
    announce(Math.round(E.target));
    kick();
  };

  const goTo = (i: number) => setTarget(Math.min(Math.max(i, 0), n - 1));
  const step = (by: number) => setTarget(Math.round(E.target) + by);

  React.useEffect(() => {
    if (controlledIndex == null || !n) return;
    if (Math.round(E.target) !== controlledIndex) goTo(controlledIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controlledIndex, n]);

  React.useEffect(() => {
    if (n && E.target > n - 1) setTarget(n - 1);
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => {
      E.reduced = mq.matches;
    };
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [E]);

  React.useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.clientHeight || 320;
      E.caseH = Math.min(440, Math.max(200, h * 0.82));
      paint();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [E, n]);

  React.useEffect(() => () => cancelAnimationFrame(E.raf), [E]);

  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      const now = performance.now();
      if (now - E.wheelAt > 160) E.wheel = 0;
      E.wheelAt = now;
      E.wheel += e.deltaX;
      if (Math.abs(E.wheel) > 50 && now - E.stepAt > 320) {
        step(Math.sign(E.wheel));
        E.wheel = 0;
        E.stepAt = now;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [E]);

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

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !n) return;
    if ((e.target as Element).closest('[data-brs-ui]')) return;
    E.drag = {
      id: e.pointerId,
      x0: e.clientX,
      pos0: E.pos,
      moved: false,
      samples: [{ t: e.timeStamp, x: e.clientX }],
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = E.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      d.x0 = e.clientX;
      d.pos0 = E.pos;
      E.vel = 0;
      rootRef.current?.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    const { faceW, spineW } = metrics();
    const stepPx = spineW * 0.55 + faceW * 0.2;
    const raw = d.pos0 - (e.clientX - d.x0) / stepPx;
    E.pos = rubber(raw, n);
    d.samples.push({ t: e.timeStamp, x: e.clientX });
    if (d.samples.length > 6) d.samples.shift();
    announce(Math.round(E.pos));
    kick();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = E.drag;
    if (!d || d.id !== e.pointerId) return;
    E.drag = null;
    if (!d.moved) return;
    setDragging(false);
    E.clickBlock = true;
    window.setTimeout(() => {
      E.clickBlock = false;
    }, 0);
    const first = d.samples[0];
    const last = d.samples[d.samples.length - 1];
    const ms = Math.max(last.t - first.t, 1);
    const { faceW, spineW } = metrics();
    const stepPx = spineW * 0.55 + faceW * 0.2;
    const v = e.type === 'pointercancel' ? 0 : (-(last.x - first.x) / ms / stepPx) * 1000;
    E.vel = v;
    setTarget(releaseTarget(E.pos, v, n, false));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    let handled = true;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step(1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step(-1);
    else if (e.key === 'Home') goTo(0);
    else if (e.key === 'End') goTo(n - 1);
    else if (e.key === 'Enter' || e.key === ' ') {
      setDiscOut(v => !v);
    } else handled = false;
    if (handled) e.preventDefault();
  };

  const onCaseClick = (i: number) => {
    if (E.clickBlock) return;
    if (i === active) setDiscOut(v => !v);
    else goTo(i);
  };

  const current = movies[active];
  const atStart = active <= 0;
  const atEnd = active >= n - 1;
  const showDisc = discOut && settled && !dragging;

  return (
    <div
      ref={rootRef}
      className={'brs-root ' + className}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      data-dragging={dragging ? '' : undefined}
      data-reduced={E.reduced ? '' : undefined}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <header className="brs-top">
        <strong className="brs-brand">Discroom</strong>
        <span className="brs-eyebrow">Engineering shelf</span>
      </header>

      {current ? (
        <div className="brs-credits" key={'c' + active} aria-hidden="true">
          <h2 className="brs-title brs-in">{current.title}</h2>
          <dl className="brs-dl">
            {current.director ? (
              <div
                className="brs-row brs-in"
                style={{ ['--i' as string]: 1 } as React.CSSProperties}
              >
                <dt>Directed by</dt>
                <dd>{current.director}</dd>
              </div>
            ) : null}
            {current.year ? (
              <div
                className="brs-row brs-in"
                style={{ ['--i' as string]: 2 } as React.CSSProperties}
              >
                <dt>Year</dt>
                <dd>{current.year}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}

      <div ref={stageRef} className="brs-stage">
        <div className="brs-shadow-rail" aria-hidden="true" />
        <div ref={rowRef} className="brs-row">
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
                data-active={isActive ? '' : undefined}
                tabIndex={isActive ? 0 : -1}
                aria-roledescription="slide"
                aria-label={
                  i + 1 + ' of ' + n + ': ' + movie.title + (movie.year ? ', ' + movie.year : '')
                }
                aria-current={isActive ? 'true' : undefined}
                onClick={() => onCaseClick(i)}
                style={{ ['--brs-accent' as string]: movie.accent } as React.CSSProperties}
              >
                <span className="brs-object">
                  <span className="brs-endcap brs-endcap-top" />
                  <span className="brs-endcap brs-endcap-bot" />
                  <span className="brs-spine">
                    <span className="brs-spine-plastic" />
                    <span className="brs-spine-band">
                      <Mark />
                      <span className="brs-num">{pad(i + 1)}</span>
                    </span>
                    <span className="brs-spine-print">
                      <span className="brs-spine-title">{movie.title}</span>
                      <span className="brs-spine-meta">
                        {[movie.director, movie.year].filter(Boolean).join(' · ')}
                      </span>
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
                        loading={Math.abs(i - start) > 3 ? 'lazy' : undefined}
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

      <div className="brs-hint" aria-hidden="true">
        Drag · ← → · Enter for disc
      </div>

      {n > 1 ? (
        <div className="brs-ctl" data-brs-ui="">
          <button
            type="button"
            className="brs-btn"
            aria-label="Previous film"
            disabled={atStart}
            onClick={() => step(-1)}
          >
            <Arrow dir={-1} />
          </button>
          <span className="brs-count" aria-hidden="true">
            <b>{pad(active + 1)}</b> / {pad(n)}
          </span>
          <button
            type="button"
            className="brs-btn"
            aria-label="Next film"
            disabled={atEnd}
            onClick={() => step(1)}
          >
            <Arrow dir={1} />
          </button>
        </div>
      ) : null}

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
