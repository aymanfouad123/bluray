'use client';

import * as React from 'react';

export type DiscCredit = {
  /** Small caps on the left, e.g. "Directed by". */
  label: string;
  /** Right-aligned. An array stacks one per line. */
  value: string | string[];
};

export type DiscReview = {
  /** Who said it, e.g. "The Evening Ledger". */
  source: string;
  quote: string;
  /** 0–5. Default 5. */
  stars?: number;
};

export type DiscPattern =
  'sunburst' | 'rings' | 'halftone' | 'horizon' | 'stripes' | 'eclipse' | 'mosaic';

export type DiscCascadeItem = {
  /** The film's title: the big serif headline, and the disc print unless `label` says otherwise. */
  title: string;
  credits?: DiscCredit[];
  reviews?: DiscReview[];
  /** Label art. Without one the label is generated from `pattern` and `palette`. */
  src?: string;
  alt?: string;
  /** Generated label pattern. Defaults by position. */
  pattern?: DiscPattern;
  /** Generated label colours: background, figure, accent. */
  palette?: [string, string, string];
  /** Text printed on the disc. Defaults to `title`; "" prints nothing. */
  label?: string;
  /** "arc" follows the top of the disc, "block" stacks it above the hub. */
  labelStyle?: 'arc' | 'block';
  /** Print colour on the disc. Defaults to black or white against the label. */
  ink?: string;
  /** Fine print round the bottom rim. Defaults to the credits run together. */
  fine?: string;
};

/** Small deterministic PRNG, so a label is the same on every render and every server. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Black or white print against a hex background. Anything unparseable gets white. */
export function inkFor(bg: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(bg.trim());
  if (!m) return '#ffffff';
  const h = m[1].length === 3 ? m[1].replace(/./g, c => c + c) : m[1];
  const lin = (i: number) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const L = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
  return L > 0.36 ? '#111111' : '#ffffff';
}

/** Greedy word wrap for the block label. A word longer than the line gets a line to itself. */
export function wrapLabel(text: string, max: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of text.trim().split(/\s+/)) {
    if (!w) continue;
    if (cur && (cur + ' ' + w).length > max) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Font size (in the 200-unit disc) for `chars` condensed caps across `room` units, capped at `max`. */
export function fitSize(chars: number, room: number, max: number): number {
  return Math.max(6, Math.min(max, room / (Math.max(chars, 1) * 0.56)));
}

/** The width `chars` condensed caps take at size `fs`. */
export function textWidth(chars: number, fs: number): number {
  return Math.max(chars, 1) * fs * 0.56;
}

export const PATTERNS: DiscPattern[] = [
  'horizon',
  'mosaic',
  'eclipse',
  'sunburst',
  'halftone',
  'rings',
  'stripes',
];

export const PALETTES: [string, string, string][] = [
  ['#1b1d1f', '#3f6b3a', '#c9d6c4'],
  ['#f2e3c6', '#d2452b', '#2a5d8f'],
  ['#141414', '#e9e4da', '#c8a24a'],
  ['#f0c94c', '#e8572b', '#2b2622'],
  ['#e9e6df', '#1d1d1d', '#d84b3c'],
  ['#2d3f7a', '#e8b4c8', '#f4efe6'],
  ['#d9e3df', '#16443f', '#f08a5d'],
];

const pad = (n: number) => (n < 10 ? '0' + n : '' + n);
const lines = (v: string | string[]) => (Array.isArray(v) ? v : [v]);

function wedge(a0: number, a1: number, r: number) {
  const p = (a: number) =>
    (100 + r * Math.cos(a)).toFixed(2) + ' ' + (100 + r * Math.sin(a)).toFixed(2);
  return 'M100 100L' + p(a0) + 'A' + r + ' ' + r + ' 0 0 1 ' + p(a1) + 'Z';
}

export function Art({
  pattern,
  pal,
  seed,
  uid,
}: {
  pattern: DiscPattern;
  pal: [string, string, string];
  seed: number;
  uid: string;
}) {
  const [bg, fg, ac] = pal;
  const r = rng(seed * 9973 + 17);
  const out: React.ReactNode[] = [<rect key="bg" width="200" height="200" fill={bg} />];
  if (pattern === 'sunburst') {
    const k = 28;
    for (let i = 0; i < k; i += 2)
      out.push(
        <path
          key={'w' + i}
          d={wedge((i / k) * Math.PI * 2, ((i + 1) / k) * Math.PI * 2, 142)}
          fill={fg}
        />,
      );
    out.push(<circle key="c" cx="100" cy="100" r="44" fill={ac} />);
    out.push(
      <circle
        key="c2"
        cx="100"
        cy="100"
        r="40.5"
        fill="none"
        stroke={bg}
        strokeWidth="1.6"
        strokeDasharray="2 3.5"
      />,
    );
  } else if (pattern === 'rings') {
    for (let rr = 100, i = 0; rr > 36; rr -= 7, i++)
      out.push(
        <circle key={'r' + i} cx="100" cy="100" r={rr} fill={i % 3 === 2 ? ac : i % 2 ? bg : fg} />,
      );
  } else if (pattern === 'halftone') {
    const fx = 50 + r() * 100;
    const fy = 30 + r() * 60;
    for (let y = 4; y < 200; y += 8)
      for (let x = 4 + ((y / 8) % 2) * 4; x < 200; x += 8) {
        const d = Math.hypot(x - fx, y - fy);
        const rad = Math.max(0, 3.9 - d / 34);
        if (rad > 0.3)
          out.push(<circle key={x + '-' + y} cx={x} cy={y} r={rad.toFixed(2)} fill={fg} />);
      }
    out.push(<circle key="s" cx={fx} cy={fy} r="16" fill={ac} />);
  } else if (pattern === 'horizon') {
    out.push(
      <linearGradient key="g" id={uid + 'sky'} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={bg} />
        <stop offset=".62" stopColor={ac} />
      </linearGradient>,
      <rect key="sky" width="200" height="200" fill={'url(#' + uid + 'sky)'} />,
      <circle key="sun" cx={60 + r() * 80} cy="112" r="20" fill="#f6efe0" opacity=".85" />,
    );
    let x = -4;
    let i = 0;
    while (x < 204) {
      const h = 18 + r() * 34;
      const w = 7 + r() * 9;
      if (r() > 0.45)
        out.push(<ellipse key={'t' + i} cx={x} cy={128 - h} rx={w} ry={w * 1.1} fill={fg} />);
      else
        out.push(
          <path
            key={'t' + i}
            d={
              'M' +
              x +
              ' ' +
              (130 - h * 1.35) +
              'L' +
              (x + w * 0.55) +
              ' 130L' +
              (x - w * 0.55) +
              ' 130Z'
            }
            fill={fg}
          />,
        );
      out.push(<rect key={'k' + i} x={x - 0.9} y={128 - h} width="1.8" height={h} fill={fg} />);
      x += w * (0.9 + r() * 0.8);
      i++;
    }
    out.push(<rect key="m" y="128" width="200" height="72" fill={fg} />);
    for (let j = 0; j < 40; j++)
      out.push(
        <circle
          key={'f' + j}
          cx={(r() * 200).toFixed(1)}
          cy={(132 + r() * 66).toFixed(1)}
          r={(0.6 + r() * 1.2).toFixed(2)}
          fill={ac}
          opacity=".8"
        />,
      );
  } else if (pattern === 'stripes') {
    const g: React.ReactNode[] = [];
    for (let i = -10; i < 20; i++)
      g.push(
        <rect
          key={'s' + i}
          x={i * 14}
          y="-60"
          width="7"
          height="320"
          fill={i % 4 === 0 ? ac : fg}
        />,
      );
    out.push(
      <g key="g" transform={'rotate(' + (20 + r() * 40).toFixed(1) + ' 100 100)'}>
        {g}
      </g>,
    );
  } else if (pattern === 'eclipse') {
    for (let j = 0; j < 70; j++)
      out.push(
        <circle
          key={'st' + j}
          cx={(r() * 200).toFixed(1)}
          cy={(r() * 200).toFixed(1)}
          r={(0.3 + r() * 0.9).toFixed(2)}
          fill={fg}
          opacity={(0.3 + r() * 0.7).toFixed(2)}
        />,
      );
    out.push(
      <circle
        key="halo"
        cx="100"
        cy="100"
        r="78"
        fill="none"
        stroke={ac}
        strokeWidth="1"
        opacity=".6"
      />,
      <circle key="moon" cx="100" cy="100" r="66" fill={fg} />,
      <circle key="bite" cx={118} cy={88} r="62" fill={bg} />,
      <circle
        key="ring"
        cx="100"
        cy="100"
        r="66"
        fill="none"
        stroke={ac}
        strokeWidth="1.4"
        strokeDasharray="1 3"
      />,
    );
  } else {
    const cols = [bg, fg, ac];
    for (let y = 0; y < 200; y += 20)
      for (let x = 0; x < 200; x += 20) {
        const c = cols[Math.floor(r() * 3)];
        const kind = r();
        out.push(<rect key={'q' + x + '-' + y} x={x} y={y} width="20" height="20" fill={c} />);
        if (kind > 0.7)
          out.push(
            <circle
              key={'o' + x + '-' + y}
              cx={x + 10}
              cy={y + 10}
              r="7"
              fill={cols[(cols.indexOf(c) + 1) % 3]}
            />,
          );
        else if (kind > 0.45)
          out.push(
            <path
              key={'p' + x + '-' + y}
              d={'M' + x + ' ' + y + 'h20L' + x + ' ' + (y + 20)}
              fill={cols[(cols.indexOf(c) + 2) % 3]}
            />,
          );
      }
  }
  return <>{out}</>;
}

export function Print({
  item,
  i,
  uid,
  mark,
  ink,
  halo,
}: {
  item: DiscCascadeItem;
  i: number;
  uid: string;
  mark: string;
  ink: string;
  halo: string;
}) {
  const label = (item.label ?? item.title).toUpperCase();
  const fine = (
    item.fine ??
    (item.credits ?? []).map(c => c.label + ' ' + lines(c.value).join(', ')).join('  ·  ')
  ).toUpperCase();
  const ring = (w: number) => ({
    stroke: halo,
    strokeWidth: item.src ? w * 0.4 : w,
    strokeLinejoin: 'round' as const,
    paintOrder: 'stroke' as const,
  });
  const stroke = ring(2.4);
  const small = ring(1.2);
  let headline: React.ReactNode = null;
  if (label && (item.labelStyle ?? 'arc') === 'arc') {
    const fs = fitSize(label.length, 226 * 0.86, 21);
    headline = (
      <text
        fill={ink}
        fontSize={fs.toFixed(2)}
        fontWeight="700"
        textAnchor="middle"
        textLength={textWidth(label.length, fs).toFixed(1)}
        lengthAdjust="spacingAndGlyphs"
        {...stroke}
      >
        <textPath href={'#' + uid + 'top'} startOffset="50%">
          {label}
        </textPath>
      </text>
    );
  } else if (label) {
    const ls = wrapLabel(label, 11).slice(0, 3);
    const fs = Math.min(
      fitSize(Math.max(...ls.map(l => l.length)), 112, 20),
      32 / (ls.length * 0.98),
    );
    const lh = fs * 0.98;
    const y0 = 58 - (ls.length - 1) * lh;
    headline = (
      <g fill={ink} fontSize={fs.toFixed(2)} fontWeight="700" {...stroke}>
        {ls.map((l, k) => {
          const y = y0 + k * lh;
          const room = 2 * Math.sqrt(Math.max(0, 86 * 86 - (100 - y + fs * 0.35) ** 2));
          return (
            <text
              key={k}
              x="100"
              y={y.toFixed(2)}
              textAnchor="middle"
              textLength={Math.min(textWidth(l.length, fs), room).toFixed(1)}
              lengthAdjust="spacingAndGlyphs"
            >
              {l}
            </text>
          );
        })}
      </g>
    );
  }
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" style={{ maxWidth: 'none' }}>
      <defs>
        <path id={uid + 'top'} d="M28 100a72 72 0 1 1 144 0" />
        <path id={uid + 'bot'} d="M14 100a86 86 0 0 0 172 0" />
      </defs>
      {headline}
      {fine ? (
        <text
          fill={ink}
          fontSize="5.2"
          letterSpacing=".7"
          textAnchor="middle"
          opacity=".86"
          {...small}
        >
          <textPath href={'#' + uid + 'bot'} startOffset="50%">
            {fine.length > 120 ? fine.slice(0, 118) + '…' : fine}
          </textPath>
        </text>
      ) : null}
      {mark ? (
        <text
          x="100"
          y="150"
          fill={ink}
          fontSize="10"
          fontWeight="800"
          letterSpacing="-.4"
          textAnchor="middle"
          {...small}
        >
          {mark}
        </text>
      ) : null}
      {item.src ? null : (
        <text
          x="100"
          y="64"
          fill={ink}
          fontSize="4"
          letterSpacing="1.2"
          textAnchor="middle"
          opacity=".6"
          transform="rotate(180 100 100)"
        >
          {'DISC ' + pad(i + 1)}
        </text>
      )}
    </svg>
  );
}

export function Hub({ uid }: { uid: string }) {
  return (
    <svg className="dcc-hub" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id={uid + 'metal'} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbfbfc" />
          <stop offset=".45" stopColor="#a9adb3" />
          <stop offset=".55" stopColor="#eef0f2" />
          <stop offset="1" stopColor="#8f949a" />
        </linearGradient>
      </defs>
      <circle
        cx="100"
        cy="100"
        r="35.5"
        fill="none"
        stroke={'url(#' + uid + 'metal)'}
        strokeWidth="4"
      />
      <circle
        cx="100"
        cy="100"
        r="25.5"
        fill="rgba(232,235,239,.82)"
        stroke="rgba(232,235,239,.82)"
        strokeWidth="16"
      />
      <circle
        cx="100"
        cy="100"
        r="17.6"
        fill="none"
        stroke="rgba(255,255,255,.95)"
        strokeWidth="1.4"
      />
      <circle cx="100" cy="100" r="22" fill="none" stroke="rgba(0,0,0,.12)" strokeWidth=".6" />
      <circle
        cx="100"
        cy="100"
        r="27"
        fill="none"
        stroke="rgba(255,255,255,.75)"
        strokeWidth="1.6"
      />
      <circle cx="100" cy="100" r="28.6" fill="none" stroke="rgba(0,0,0,.1)" strokeWidth=".6" />
      <circle cx="100" cy="100" r="33.3" fill="none" stroke="rgba(0,0,0,.16)" strokeWidth=".7" />
      <circle
        cx="100"
        cy="100"
        r="99.3"
        fill="none"
        stroke="rgba(255,255,255,.4)"
        strokeWidth="1.2"
      />
    </svg>
  );
}
