'use client';

import * as React from 'react';
import type { Movie } from '@/lib/collection';
import { indexAt } from '@/lib/carousel-math';
import ShelfStageGL, { type PosterFitMode } from './shelf-gl/ShelfStageGL';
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
  const [dragging, setDragging] = React.useState(false);
  const [posterFit, setPosterFit] = React.useState<PosterFitMode>('bleed');

  const select = React.useCallback(
    (index: number) => {
      const next = indexAt(index, n, false);
      if (!n || next === active) return;
      if (controlledIndex == null) setSelectedIndex(next);
      onIndexChange?.(next);
    },
    [active, controlledIndex, n, onIndexChange],
  );

  React.useLayoutEffect(() => {
    if (controlledIndex == null && selectedIndex !== active) setSelectedIndex(active);
  }, [active, controlledIndex, selectedIndex]);

  // Load Paper display fonts once (Instrument Serif + DM Sans)
  React.useEffect(() => {
    const href =
      'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=DM+Sans:opsz,wght@9..40,400;9..40,600;9..40,700&display=swap';
    if (document.querySelector('link[data-brs-font]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.setAttribute('data-brs-font', '');
    document.head.appendChild(link);
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || !n) return;
    let next: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = active + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = active - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    else return;

    e.preventDefault();
    select(next);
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
      <ShelfStageGL
        movies={movies}
        activeIndex={active}
        posterFit={posterFit}
        onSelect={select}
        onDraggingChange={setDragging}
      />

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

      <footer className="brs-ctl">
        <div className="brs-fit" role="group" aria-label="Poster fit mode">
          <button
            type="button"
            className="brs-fit-btn"
            aria-pressed={posterFit === 'bleed'}
            onClick={() => setPosterFit('bleed')}
          >
            Edge bleed
          </button>
          <button
            type="button"
            className="brs-fit-btn"
            aria-pressed={posterFit === 'stretch'}
            onClick={() => setPosterFit('stretch')}
          >
            Stretch width
          </button>
        </div>

        {current ? (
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
            (current.year ? ', ' + current.year : '')
          : ''}
      </div>
    </div>
  );
}
