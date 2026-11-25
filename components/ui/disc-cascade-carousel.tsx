'use client';

import * as React from 'react';
import {
  Art,
  Hub,
  inkFor,
  PALETTES,
  PATTERNS,
  Print,
  type DiscCascadeItem,
  type DiscCredit,
  type DiscPattern,
  type DiscReview,
} from './disc-art';

export type DiscNavLink = { label: string; href?: string };

export type { DiscCascadeItem, DiscCredit, DiscPattern, DiscReview };
export { Art, Hub, Print, inkFor, PALETTES, PATTERNS };

export type DiscCascadeCarouselProps = {
  items: DiscCascadeItem[];
  /** Root height. **Must be a definite length.** */
  height?: string;
  /** Diameter of the chosen disc, any CSS length. */
  discSize?: string;
  /** Step along the line, as a fraction of the disc. */
  spacing?: number;
  /** How far each step climbs, as a fraction of the disc. */
  rise?: number;
  /** How far each step comes toward you, as a fraction of the disc. */
  depth?: number;
  /** Turn of the chosen disc about its vertical axis, degrees. */
  yaw?: number;
  /** Extra turn per step along the line, degrees. */
  fan?: number;
  /** Lean of every disc, degrees. */
  tilt?: number;
  /** Degrees a disc rolls per step travelled. */
  roll?: number;
  /** Seconds per idle revolution of the chosen disc. 0 stops it. */
  spin?: number;
  /** Strength of the moving glint, 0–1. */
  sheen?: number;
  bounce?: number;
  duration?: number;
  loop?: boolean;
  /** Milliseconds between automatic moves. 0 (default) is off. */
  autoplay?: number;
  /** Wordmark at the top centre. "" hides it. Also printed small on generated discs. */
  brand?: string;
  nav?: DiscNavLink[];
  /** Which nav link is current. */
  navActive?: number;
  /** Label of the jump-to menu after the nav. "" hides it. */
  indexLabel?: string;
  /** The credits block. */
  details?: boolean;
  /** The press quotes. */
  reviews?: boolean;
  /** Prev / counter / next. */
  controls?: boolean;
  /** Bottom-left hint. "" hides it. */
  hint?: string;
  /** A hairline frame inset from the edge. */
  frame?: boolean;
  /** Root background, any CSS colour or gradient. */
  background?: string;
  /** Text and hairlines. Defaults to the theme's foreground. */
  color?: string;
  /** Headline and quotes. */
  serif?: string;
  /** Nav, credits and controls. */
  sans?: string;
  /** Disc print. */
  display?: string;
  /** A stylesheet to load for the fonts, e.g. a Google Fonts URL. Nothing loads by default. */
  fontHref?: string | null;
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  /** Clicking (or Enter on) the disc that's already chosen. */
  onSelect?: (item: DiscCascadeItem, index: number) => void;
  ariaLabel?: string;
  className?: string;
};

// #region motion
export function wrapIndex(i: number, n: number): number {
  if (n <= 0) return 0;
  return ((i % n) + n) % n;
}

/** The slide showing at a position. Without looping, a drag past an end still means the end slide. */
export function indexAt(pos: number, n: number, loop: boolean): number {
  if (n <= 0) return 0;
  const i = Math.round(pos);
  return loop ? wrapIndex(i, n) : Math.min(Math.max(i, 0), n - 1);
}

/** Signed distance from the position to slide i, in slides. Looping takes the short way round. */
export function offsetOf(i: number, pos: number, n: number, loop: boolean): number {
  const d = i - pos;
  return loop && n > 0 ? d - n * Math.round(d / n) : d;
}

/** Past either end the line still follows a drag, at a third of the speed. */
export function rubber(pos: number, n: number): number {
  if (pos < 0) return pos / 3;
  if (pos > n - 1) return n - 1 + (pos - (n - 1)) / 3;
  return pos;
}

/** Natural frequency and damping ratios from a framer-style bounce and duration. */
export function springOf(
  bounce: number,
  duration: number,
): { omega: number; slide: number; tilt: number } {
  const b = Math.min(Math.max(bounce, 0), 0.9);
  return { omega: (2 * Math.PI) / Math.max(duration, 0.1), slide: 1 - b / 2, tilt: 1 - b };
}

/** One semi-implicit Euler step, sub-stepped so a long frame can't blow it up. */
export function springStep(
  x: number,
  v: number,
  target: number,
  omega: number,
  zeta: number,
  dt: number,
): number[] {
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let k = 0; k < steps; k++) {
    v += (-omega * omega * (x - target) - 2 * zeta * omega * v) * h;
    x += v * h;
  }
  return [x, v];
}

/** Where a released drag comes to rest: about a fifth of a second of the flick, at most three slides on. */
export function releaseTarget(pos: number, velocity: number, n: number, loop: boolean): number {
  const here = Math.round(pos);
  let t = Math.round(pos + velocity * 0.2);
  t = Math.min(Math.max(t, here - 3), here + 3);
  return loop ? t : Math.min(Math.max(t, 0), n - 1);
}

/** The nearest position showing slide i, from where the target is now. */
export function targetFor(i: number, target: number, n: number, loop: boolean): number {
  if (!loop) return Math.min(Math.max(i, 0), n - 1);
  const here = Math.round(target);
  let d = i - wrapIndex(here, n);
  d -= n * Math.round(d / n);
  return here + d;
}

export type PoseConfig = {
  spacing: number;
  rise: number;
  depth: number;
  yaw: number;
  fan: number;
  roll: number;
};

/**
 * A disc's pose. `dx` is its distance from the sliding line, `d` from the
 * trailing spring. Position follows the line; depth, turn and roll follow the
 * trailing spring, which is what makes the discs swing.
 */
export function poseOf(dx: number, d: number, c: PoseConfig) {
  const near = Math.min(d, 2.2);
  return {
    x: dx * c.spacing,
    y: -dx * c.rise,
    z: near * c.depth,
    yaw: c.yaw + d * c.fan,
    roll: d * c.roll,
    zIndex: 100 + Math.round(d * 10),
    opacity: d < -2.5 ? Math.max(0, 1 - (-d - 2.5) / 1.2) : 1,
    hidden: dx < -4 || dx > 2.8,
  };
}
// #endregion

const CSS =
  '.dcc-root{position:relative;overflow:hidden;width:100%;container-type:inline-size;' +
  'color:var(--color-foreground,#1a1a1a);user-select:none;-webkit-user-select:none;touch-action:pan-y;' +
  'outline:none;-webkit-tap-highlight-color:transparent;--dcc-pad:clamp(16px,3.6cqw,44px)}' +
  '.dcc-root:focus-visible{box-shadow:inset 0 0 0 2px var(--color-primary,#171717)}' +
  '.dcc-root[data-dragging],.dcc-root[data-dragging] .dcc-slide{cursor:grabbing}' +
  '.dcc-frame{position:absolute;inset:calc(var(--dcc-pad) * .45);pointer-events:none;z-index:1;' +
  'border:1px solid color-mix(in oklab,currentColor 14%,transparent)}' +
  '.dcc-stage{position:absolute;left:50%;top:52%;width:var(--dcc-s);aspect-ratio:1/1;' +
  'transform:translate(-50%,-50%);perspective:calc(var(--dcc-s) * 3.2)}' +
  '.dcc-slide{position:absolute;inset:0;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;' +
  'border-radius:50%;cursor:pointer;will-change:transform;transform-style:preserve-3d;' +
  '-webkit-tap-highlight-color:transparent;outline:none}' +
  '.dcc-tilt{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .5s cubic-bezier(.2,.7,.2,1)}' +
  '.dcc-slide[data-active] .dcc-tilt{transform:translateZ(var(--dcc-lift,0px)) ' +
  'rotateX(calc(var(--dcc-py,0) * -12deg)) rotateY(calc(var(--dcc-px,0) * 12deg))}' +
  '.dcc-slide[data-active]:hover{--dcc-lift:calc(var(--dcc-s) * .05)}' +
  '.dcc-shade{position:absolute;inset:0;border-radius:50%;pointer-events:none;' +
  'transform:translate3d(0,7%,-18px) scale(.97);' +
  'background:radial-gradient(circle closest-side,transparent 30%,rgba(0,0,0,.2) 52%,rgba(0,0,0,.1) 80%,transparent 100%)}' +
  '.dcc-edge,.dcc-disc{position:absolute;inset:0;border-radius:50%;' +
  '-webkit-mask:radial-gradient(circle closest-side,transparent 16.6%,#000 17.1%);' +
  'mask:radial-gradient(circle closest-side,transparent 16.6%,#000 17.1%)}' +
  '.dcc-edge{transform:translateZ(-4px);background:linear-gradient(160deg,#d7d9dc,#8d9196 55%,#c4c7cb)}' +
  '.dcc-disc{overflow:hidden;background:#cfd2d6;' +
  'box-shadow:inset 0 0 0 1px rgba(255,255,255,.28),inset 0 0 0 2px rgba(0,0,0,.08)}' +
  '.dcc-roll,.dcc-idle{position:absolute;inset:0;border-radius:50%}' +
  '.dcc-roll{transform:rotate(var(--dcc-roll,0deg))}' +
  '.dcc-root[data-spin] .dcc-idle{animation:dcc-spin var(--dcc-spin) linear infinite;animation-play-state:paused}' +
  '.dcc-root[data-spin] .dcc-slide[data-active] .dcc-idle{animation-play-state:running}' +
  '.dcc-root[data-dragging] .dcc-slide .dcc-idle{animation-play-state:paused}' +
  '@keyframes dcc-spin{to{transform:rotate(1turn)}}' +
  '.dcc-idle>img{position:absolute;inset:0;width:100%;height:100%;max-width:none;display:block;object-fit:cover}' +
  '.dcc-idle>svg,.dcc-hub{position:absolute;inset:0;width:100%;height:100%;max-width:none;display:block;overflow:visible}' +
  '.dcc-hub{pointer-events:none}' +
  '.dcc-sheen{position:absolute;inset:0;border-radius:50%;pointer-events:none;mix-blend-mode:screen;opacity:var(--dcc-sheen);' +
  'background:conic-gradient(from calc(var(--dcc-glint,0deg) + var(--dcc-px,0) * 70deg),' +
  'transparent 0deg,rgba(255,255,255,.5) 16deg,transparent 38deg,transparent 140deg,' +
  'rgba(150,215,255,.32) 168deg,rgba(255,170,225,.32) 186deg,rgba(255,236,170,.26) 200deg,transparent 224deg,transparent 360deg),' +
  'radial-gradient(circle at 32% 24%,rgba(255,255,255,.3),transparent 46%)}' +
  '.dcc-slide:focus-visible .dcc-disc{box-shadow:inset 0 0 0 3px var(--color-background,#fff),inset 0 0 0 6px var(--color-primary,#171717)}' +
  '.dcc-nav{position:absolute;top:calc(var(--dcc-pad) * .9);left:50%;transform:translateX(-50%);z-index:5;' +
  'display:flex;align-items:center;gap:clamp(12px,1.8cqw,22px);font-size:12px;white-space:nowrap}' +
  '.dcc-brand{font-weight:800;font-size:15px;letter-spacing:-.04em;margin-right:clamp(6px,1.4cqw,18px)}' +
  '.dcc-link{position:relative;color:inherit;text-decoration:none;opacity:.6;transition:opacity .2s;padding:4px 0}' +
  '.dcc-link:hover,.dcc-link[aria-current]{opacity:1}' +
  '.dcc-link[aria-current]::after{content:"";position:absolute;left:50%;bottom:-5px;width:3px;height:3px;margin-left:-1.5px;' +
  'border-radius:50%;background:currentColor}' +
  '.dcc-menu{position:relative}' +
  '.dcc-menubtn{display:inline-flex;align-items:center;gap:4px;margin:0;padding:4px 0;border:0;background:none;' +
  'color:inherit;font:inherit;cursor:pointer;opacity:.6;transition:opacity .2s}' +
  '.dcc-menubtn:hover,.dcc-menubtn[aria-expanded=true]{opacity:1}' +
  '.dcc-menubtn svg{transition:transform .25s}.dcc-menubtn[aria-expanded=true] svg{transform:rotate(180deg)}' +
  '.dcc-list{position:absolute;top:calc(100% + 10px);left:50%;transform:translateX(-50%);min-width:240px;margin:0;' +
  'padding:6px;list-style:none;border-radius:10px;' +
  'background:color-mix(in oklab,var(--color-background,#fff) 86%,transparent);' +
  'border:1px solid color-mix(in oklab,currentColor 12%,transparent);' +
  '-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 12px 32px -12px rgba(0,0,0,.28);' +
  'animation:dcc-drop .22s cubic-bezier(.2,.7,.2,1) both}' +
  '@keyframes dcc-drop{from{opacity:0;transform:translate(-50%,-6px)}}' +
  '.dcc-opt{display:flex;align-items:baseline;gap:10px;width:100%;margin:0;padding:7px 10px;border:0;border-radius:6px;' +
  'background:none;color:inherit;font:inherit;font-size:12px;text-align:left;cursor:pointer}' +
  '.dcc-opt:hover,.dcc-opt:focus-visible{outline:none;background:color-mix(in oklab,currentColor 8%,transparent)}' +
  '.dcc-opt[aria-current] .dcc-optt{font-weight:600}' +
  '.dcc-optn{font-size:10px;opacity:.45;font-variant-numeric:tabular-nums}' +
  '.dcc-opty{margin-left:auto;font-size:10px;opacity:.45}' +
  '.dcc-head{position:absolute;top:var(--dcc-pad);left:var(--dcc-pad);z-index:4;width:clamp(170px,21cqw,290px);pointer-events:none}' +
  '.dcc-title{margin:0 0 10px;font-weight:400;font-size:clamp(20px,2.5cqw,34px);line-height:.98;' +
  'letter-spacing:-.01em;text-transform:uppercase;text-wrap:balance}' +
  '.dcc-dl{margin:0}' +
  '.dcc-row{display:flex;justify-content:space-between;gap:12px;padding:5px 0 6px;' +
  'border-top:1px solid color-mix(in oklab,currentColor 55%,transparent)}' +
  '.dcc-row dt{font-size:7.5px;line-height:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;opacity:.75}' +
  '.dcc-row dd{margin:0;font-size:10.5px;line-height:13px;text-align:right}' +
  '.dcc-row dd span{display:block}' +
  '.dcc-in{animation:dcc-in .8s cubic-bezier(.2,.7,.1,1) both;animation-delay:calc(var(--i,0) * 60ms)}' +
  '@keyframes dcc-in{from{opacity:0;transform:translateY(12px);filter:blur(5px)}}' +
  '.dcc-revs{position:absolute;bottom:calc(var(--dcc-pad) * 1.1);left:50%;transform:translateX(-50%);z-index:4;' +
  'display:flex;gap:clamp(24px,7cqw,96px);pointer-events:none}' +
  '.dcc-rev{width:clamp(130px,15cqw,200px);text-align:center}' +
  '.dcc-stars{font-size:8px;letter-spacing:3px;margin-bottom:6px}' +
  '.dcc-src{font-size:6.5px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;margin-bottom:4px}' +
  '.dcc-quote{margin:0;font-size:clamp(13px,1.35cqw,17px);line-height:1.02;text-transform:uppercase;text-wrap:balance}' +
  '.dcc-ctl{position:absolute;right:var(--dcc-pad);bottom:var(--dcc-pad);z-index:5;display:flex;align-items:center;gap:10px}' +
  '.dcc-btn{display:grid;place-items:center;width:34px;height:34px;margin:0;padding:0;border-radius:999px;' +
  'border:1px solid color-mix(in oklab,currentColor 22%,transparent);background:none;color:inherit;cursor:pointer;' +
  'transition:background .2s,opacity .2s,transform .2s}' +
  '.dcc-btn:hover:not(:disabled){background:color-mix(in oklab,currentColor 8%,transparent)}' +
  '.dcc-btn:active:not(:disabled){transform:scale(.9)}' +
  '.dcc-btn:disabled{opacity:.28;cursor:default}' +
  '.dcc-btn:focus-visible,.dcc-menubtn:focus-visible,.dcc-link:focus-visible{outline:2px solid currentColor;outline-offset:3px}' +
  '.dcc-count{font-size:11px;letter-spacing:.08em;font-variant-numeric:tabular-nums;min-width:58px;text-align:center}' +
  '.dcc-count b{font-weight:600}' +
  '.dcc-hint{position:absolute;left:var(--dcc-pad);bottom:var(--dcc-pad);z-index:4;font-size:9px;letter-spacing:.18em;' +
  'text-transform:uppercase;opacity:.45;pointer-events:none;line-height:34px}' +
  '.dcc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
  '@container (max-width:720px){.dcc-link{display:none}.dcc-rev+.dcc-rev{display:none}.dcc-hint{display:none}' +
  '.dcc-head{width:clamp(150px,44cqw,230px);top:calc(var(--dcc-pad) * 3.2)}.dcc-row:nth-child(n+3){display:none}}' +
  '@container (max-width:420px){.dcc-revs{bottom:calc(var(--dcc-pad) * 4.4)}}' +
  '@media (prefers-reduced-motion:reduce){.dcc-root .dcc-idle{animation:none}.dcc-in,.dcc-list{animation:none}' +
  '.dcc-tilt,.dcc-btn,.dcc-link,.dcc-menubtn svg{transition:none}}';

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
      style={{ maxWidth: 'none' }}
    >
      <path d={dir < 0 ? 'M19 12H5m6-6-6 6 6 6' : 'M5 12h14m-6-6 6 6-6 6'} />
    </svg>
  );
}

function Caret() {
  return (
    <svg
      width="9"
      height="9"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ maxWidth: 'none' }}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

const pad = (n: number) => (n < 10 ? '0' + n : '' + n);
const lines = (v: string | string[]) => (Array.isArray(v) ? v : [v]);

export default function DiscCascadeCarousel({
  items,
  height = '100svh',
  discSize = 'clamp(170px, min(50vmin, 38vw), 420px)',
  spacing = 1.02,
  rise = 0.24,
  depth = 0.42,
  yaw = 22,
  fan = -10,
  tilt = -6,
  roll = 110,
  spin = 24,
  sheen = 0.6,
  bounce = 0.22,
  duration = 0.9,
  loop = false,
  autoplay = 0,
  brand = '',
  nav = [],
  navActive = 0,
  indexLabel = 'Index',
  details = true,
  reviews = true,
  controls = true,
  hint = 'Drag to browse',
  frame = true,
  color,
  background = 'color-mix(in oklab, var(--color-foreground, #000) 5%, var(--color-background, #fff))',
  serif = '"Instrument Serif", "Bodoni Moda", Didot, "Times New Roman", serif',
  sans = '"Inter", ui-sans-serif, system-ui, sans-serif',
  display = '"Oswald", "Bebas Neue", Impact, "Arial Narrow", sans-serif',
  fontHref = null,
  index,
  defaultIndex = 2,
  onIndexChange,
  onSelect,
  ariaLabel = 'Film catalogue',
  className = '',
}: DiscCascadeCarouselProps) {
  const n = items.length;
  const start = Math.min(Math.max(Math.round(index ?? defaultIndex), 0), Math.max(n - 1, 0));
  const [active, setActive] = React.useState(start);
  const [dragging, setDragging] = React.useState(false);
  const [stopped, setStopped] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [visible, setVisible] = React.useState(true);
  const [menu, setMenu] = React.useState(false);

  const uid = 'dcc' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const rootRef = React.useRef(null as HTMLDivElement | null);
  const stageRef = React.useRef(null as HTMLDivElement | null);
  const menuRef = React.useRef(null as HTMLDivElement | null);
  const slideRefs = React.useRef([] as (HTMLButtonElement | null)[]);

  const E = React.useRef({
    a: start,
    va: 0,
    b: start,
    vb: 0,
    target: start,
    raf: 0,
    last: 0,
    size: 300,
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
  const cfg = React.useRef({
    n,
    loop,
    spacing,
    rise,
    depth,
    yaw,
    fan,
    tilt,
    roll,
    bounce,
    duration,
  });
  cfg.current = { n, loop, spacing, rise, depth, yaw, fan, tilt, roll, bounce, duration };
  const cb = React.useRef({ onIndexChange, active });
  cb.current = { onIndexChange, active };

  const styleFor = (i: number, a: number, b: number) => {
    const c = cfg.current;
    const p = poseOf(offsetOf(i, a, c.n, c.loop), offsetOf(i, b, c.n, c.loop), c);
    return {
      transform:
        'translate3d(calc(' +
        p.x.toFixed(4) +
        ' * var(--dcc-s)), calc(' +
        p.y.toFixed(4) +
        ' * var(--dcc-s)), calc(' +
        p.z.toFixed(4) +
        ' * var(--dcc-s))) rotateZ(' +
        c.tilt +
        'deg) rotateY(' +
        p.yaw.toFixed(3) +
        'deg) rotateX(8deg)',
      roll: p.roll.toFixed(2) + 'deg',
      glint: (p.yaw * 3 + p.x * 40).toFixed(1) + 'deg',
      zIndex: p.zIndex,
      opacity: p.opacity,
      hidden: p.hidden || p.opacity <= 0,
    };
  };

  const paint = () => {
    for (let i = 0; i < slideRefs.current.length; i++) {
      const el = slideRefs.current[i];
      if (!el) continue;
      const t = styleFor(i, E.a, E.b);
      el.style.transform = t.transform;
      el.style.zIndex = '' + t.zIndex;
      el.style.opacity = t.opacity < 1 ? t.opacity.toFixed(3) : '';
      el.style.visibility = t.hidden ? 'hidden' : '';
      el.style.setProperty('--dcc-roll', t.roll);
      el.style.setProperty('--dcc-glint', t.glint);
    }
  };

  const frame_ = (now: number) => {
    const dt = Math.min((now - (E.last || now)) / 1000, 1 / 20);
    E.last = now;
    const c = cfg.current;
    const s = springOf(c.bounce, c.duration);
    if (E.reduced && !E.drag) {
      E.a = E.b = E.target;
      E.va = E.vb = 0;
    } else {
      if (!E.drag) [E.a, E.va] = springStep(E.a, E.va, E.target, s.omega, s.slide, dt);
      [E.b, E.vb] = springStep(E.b, E.vb, E.a, s.omega * 1.05, s.tilt, dt);
    }
    paint();
    const settled =
      !E.drag &&
      Math.abs(E.a - E.target) < 1e-3 &&
      Math.abs(E.va) < 1e-2 &&
      Math.abs(E.b - E.a) < 1e-3 &&
      Math.abs(E.vb) < 1e-2;
    if (settled) {
      E.a = E.b = E.target;
      E.va = E.vb = 0;
      paint();
      E.raf = 0;
      E.last = 0;
      return;
    }
    E.raf = requestAnimationFrame(frame_);
  };

  const kick = () => {
    if (!E.raf) E.raf = requestAnimationFrame(frame_);
  };

  const setTarget = (t: number) => {
    const c = cfg.current;
    if (!c.n) return;
    E.target = c.loop ? t : Math.min(Math.max(t, 0), c.n - 1);
    const i = indexAt(E.target, c.n, c.loop);
    if (i !== cb.current.active) {
      setActive(i);
      cb.current.onIndexChange?.(i);
    }
    kick();
  };

  const goTo = (i: number) => setTarget(targetFor(i, E.target, cfg.current.n, cfg.current.loop));
  const step = (by: number) => setTarget(Math.round(E.target) + by);

  React.useEffect(() => {
    if (index == null || !n) return;
    if (wrapIndex(Math.round(E.target), n) !== wrapIndex(index, n)) goTo(wrapIndex(index, n));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, n]);

  React.useEffect(() => {
    if (n && !loop && E.target > n - 1) setTarget(n - 1);
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, loop, spacing, rise, depth, yaw, fan, tilt, roll]);

  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => {
      E.reduced = mq.matches;
    };
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [E]);

  React.useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      E.size = el.offsetWidth || 300;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [E]);

  React.useEffect(() => () => cancelAnimationFrame(E.raf), [E]);

  React.useEffect(() => {
    if (!fontHref) return;
    const exists = Array.from(document.querySelectorAll('link[rel=stylesheet]')).some(
      l => (l as HTMLLinkElement).href === fontHref,
    );
    if (exists) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = fontHref;
    link.setAttribute('data-disc-cascade-font', '');
    document.head.appendChild(link);
  }, [fontHref]);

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
        setStopped(true);
        step(Math.sign(E.wheel));
        E.wheel = 0;
        E.stepAt = now;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [E]);

  React.useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [menu]);

  React.useEffect(() => {
    const el = rootRef.current;
    if (!el || !autoplay) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting && !document.hidden));
    io.observe(el);
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [autoplay]);

  const playing = autoplay > 0 && n > 1 && !stopped && !focused && !dragging && !menu && visible;
  React.useEffect(() => {
    if (!playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setTimeout(() => {
      const c = cfg.current;
      if (!c.loop && Math.round(E.target) >= c.n - 1) goTo(0);
      else step(1);
    }, autoplay);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, active, autoplay]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !n) return;
    if ((e.target as Element).closest('[data-dcc-ui]')) return;
    E.drag = {
      id: e.pointerId,
      x0: e.clientX,
      pos0: E.a,
      moved: false,
      samples: [{ t: e.timeStamp, x: e.clientX }],
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && !E.drag?.moved) {
      const st = stageRef.current?.getBoundingClientRect();
      const root = rootRef.current;
      if (st && root) {
        const cx = Math.max(-1, Math.min(1, (e.clientX - (st.left + st.width / 2)) / st.width));
        const cy = Math.max(-1, Math.min(1, (e.clientY - (st.top + st.height / 2)) / st.height));
        root.style.setProperty('--dcc-px', cx.toFixed(3));
        root.style.setProperty('--dcc-py', cy.toFixed(3));
      }
    }
    const d = E.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      d.x0 = e.clientX;
      d.pos0 = E.a;
      E.va = 0;
      rootRef.current?.setPointerCapture(e.pointerId);
      setDragging(true);
      setStopped(true);
    }
    const c = cfg.current;
    const raw = d.pos0 - (e.clientX - d.x0) / (E.size * c.spacing);
    E.a = c.loop ? raw : rubber(raw, c.n);
    d.samples.push({ t: e.timeStamp, x: e.clientX });
    if (d.samples.length > 6) d.samples.shift();
    const i = indexAt(E.a, c.n, c.loop);
    if (i !== cb.current.active) {
      setActive(i);
      cb.current.onIndexChange?.(i);
    }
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
    const v =
      e.type === 'pointercancel'
        ? 0
        : (-(last.x - first.x) / ms / (E.size * cfg.current.spacing)) * 1000;
    E.va = v;
    setTarget(releaseTarget(E.a, v, cfg.current.n, cfg.current.loop));
  };
  const onPointerLeave = () => {
    rootRef.current?.style.setProperty('--dcc-px', '0');
    rootRef.current?.style.setProperty('--dcc-py', '0');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && menu) {
      setMenu(false);
      return;
    }
    if ((e.target as Element).closest('[data-dcc-menu]')) return;
    let handled = true;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step(1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step(-1);
    else if (e.key === 'Home') goTo(0);
    else if (e.key === 'End') goTo(n - 1);
    else handled = false;
    if (handled) {
      e.preventDefault();
      setStopped(true);
    }
  };

  const onSlideClick = (i: number) => {
    if (E.clickBlock) return;
    setStopped(true);
    if (i === active) onSelect?.(items[i], i);
    else goTo(i);
  };

  const atStart = !loop && active <= 0;
  const atEnd = !loop && active >= n - 1;
  const current = items[active];
  const quotes = (current?.reviews ?? []).slice(0, 2);
  const year = current?.credits?.find(c => /year/i.test(c.label));

  return (
    <div
      ref={rootRef}
      className={'dcc-root ' + className}
      style={
        {
          height,
          background,
          color,
          fontFamily: sans,
          ['--dcc-s' as string]: discSize,
          ['--dcc-sheen' as string]: '' + sheen,
          ['--dcc-spin' as string]: spin + 's',
        } as React.CSSProperties
      }
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      data-dragging={dragging ? '' : undefined}
      data-spin={spin > 0 ? '' : undefined}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerLeave}
      onFocus={() => setFocused(true)}
      onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <style>{CSS}</style>
      {frame ? <div className="dcc-frame" aria-hidden="true" /> : null}

      {brand || nav.length || (indexLabel && n > 1) ? (
        <nav className="dcc-nav" data-dcc-ui="" aria-label="Catalogue">
          {brand ? <span className="dcc-brand">{brand}</span> : null}
          {nav.map((l, k) =>
            l.href ? (
              <a
                key={k}
                className="dcc-link"
                href={l.href}
                aria-current={k === navActive ? 'page' : undefined}
              >
                {l.label}
              </a>
            ) : (
              <span
                key={k}
                className="dcc-link"
                aria-current={k === navActive ? 'true' : undefined}
              >
                {l.label}
              </span>
            ),
          )}
          {indexLabel && n > 1 ? (
            <div className="dcc-menu" ref={menuRef} data-dcc-menu="">
              <button
                type="button"
                className="dcc-menubtn"
                aria-haspopup="true"
                aria-expanded={menu}
                aria-controls={uid + 'list'}
                onClick={() => setMenu(m => !m)}
              >
                {indexLabel} <Caret />
              </button>
              {menu ? (
                <ul className="dcc-list" id={uid + 'list'} style={{ fontFamily: sans }}>
                  {items.map((it, k) => {
                    const y = it.credits?.find(c => /year/i.test(c.label));
                    return (
                      <li key={k}>
                        <button
                          type="button"
                          className="dcc-opt"
                          aria-current={k === active ? 'true' : undefined}
                          onClick={() => {
                            setStopped(true);
                            setMenu(false);
                            goTo(k);
                          }}
                        >
                          <span className="dcc-optn">{pad(k + 1)}</span>
                          <span className="dcc-optt">{it.title}</span>
                          {y ? <span className="dcc-opty">{lines(y.value)[0]}</span> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
        </nav>
      ) : null}

      {details && current ? (
        <div className="dcc-head" key={'h' + active} aria-hidden="true">
          <h2 className="dcc-title dcc-in" style={{ fontFamily: serif }}>
            {current.title}
          </h2>
          {current.credits?.length ? (
            <dl className="dcc-dl">
              {current.credits.map((c, k) => (
                <div
                  className="dcc-row dcc-in"
                  key={k}
                  style={{ ['--i' as string]: k + 1 } as React.CSSProperties}
                >
                  <dt>{c.label}</dt>
                  <dd>
                    {lines(c.value).map((v, j) => (
                      <span key={j}>{v}</span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      ) : null}

      <div ref={stageRef} className="dcc-stage">
        {items.map((item, i) => {
          const t = styleFor(i, E.a, E.b);
          const isActive = i === active;
          const pal = item.palette ?? PALETTES[i % PALETTES.length];
          const ink = item.ink ?? (item.src ? '#ffffff' : inkFor(pal[0]));
          const id = uid + 'd' + i;
          return (
            <button
              key={i}
              ref={el => {
                slideRefs.current[i] = el;
              }}
              type="button"
              className="dcc-slide"
              data-active={isActive ? '' : undefined}
              tabIndex={isActive ? 0 : -1}
              aria-roledescription="slide"
              aria-label={i + 1 + ' of ' + n + ': ' + item.title}
              aria-current={isActive ? 'true' : undefined}
              onClick={() => onSlideClick(i)}
              style={
                {
                  transform: t.transform,
                  zIndex: t.zIndex,
                  opacity: t.opacity < 1 ? t.opacity : undefined,
                  visibility: t.hidden ? 'hidden' : undefined,
                  ['--dcc-roll' as string]: t.roll,
                  ['--dcc-glint' as string]: t.glint,
                } as React.CSSProperties
              }
            >
              <span className="dcc-tilt">
                <span className="dcc-shade" />
                <span className="dcc-edge" />
                <span className="dcc-disc">
                  <span className="dcc-roll">
                    <span className="dcc-idle" style={{ fontFamily: display }}>
                      {item.src ? (
                        <img
                          src={item.src}
                          alt={item.alt ?? item.title}
                          draggable={false}
                          loading={Math.abs(i - start) > 3 ? 'lazy' : undefined}
                          decoding="async"
                          width={600}
                          height={600}
                          style={{ maxWidth: 'none' }}
                        />
                      ) : (
                        <svg
                          viewBox="0 0 200 200"
                          role="img"
                          aria-label={item.alt ?? item.title}
                          style={{ maxWidth: 'none' }}
                        >
                          <Art
                            pattern={item.pattern ?? PATTERNS[i % PATTERNS.length]}
                            pal={pal}
                            seed={i + 1}
                            uid={id}
                          />
                        </svg>
                      )}
                      <Print
                        item={item}
                        i={i}
                        uid={id}
                        mark={brand}
                        ink={ink}
                        halo={item.src ? 'rgba(0,0,0,.45)' : pal[0]}
                      />
                    </span>
                  </span>
                  <Hub uid={id} />
                  <span className="dcc-sheen" />
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {reviews && quotes.length ? (
        <div className="dcc-revs" key={'r' + active} aria-hidden="true">
          {quotes.map((q, k) => {
            const stars = Math.max(0, Math.min(5, Math.round(q.stars ?? 5)));
            return (
              <figure
                className="dcc-rev dcc-in"
                key={k}
                style={{ margin: 0, ['--i' as string]: k + 3 } as React.CSSProperties}
              >
                <div className="dcc-stars">{'★'.repeat(stars) + '☆'.repeat(5 - stars)}</div>
                <figcaption className="dcc-src">{q.source}</figcaption>
                <blockquote className="dcc-quote" style={{ fontFamily: serif }}>
                  {'“' + q.quote + '”'}
                </blockquote>
              </figure>
            );
          })}
        </div>
      ) : null}

      {hint ? (
        <div className="dcc-hint" aria-hidden="true">
          {hint}
        </div>
      ) : null}

      {controls && n > 1 ? (
        <div className="dcc-ctl" data-dcc-ui="">
          <button
            type="button"
            className="dcc-btn"
            aria-label="Previous film"
            disabled={atStart}
            onClick={() => {
              setStopped(true);
              step(-1);
            }}
          >
            <Arrow dir={-1} />
          </button>
          <span className="dcc-count" aria-hidden="true">
            <b>{pad(active + 1)}</b> / {pad(n)}
          </span>
          <button
            type="button"
            className="dcc-btn"
            aria-label="Next film"
            disabled={atEnd}
            onClick={() => {
              setStopped(true);
              step(1);
            }}
          >
            <Arrow dir={1} />
          </button>
        </div>
      ) : null}

      <div className="dcc-sr" aria-live="polite" aria-atomic="true">
        {current
          ? 'Film ' +
            (active + 1) +
            ' of ' +
            n +
            ': ' +
            current.title +
            (year ? ', ' + lines(year.value)[0] : '')
          : ''}
      </div>
    </div>
  );
}
