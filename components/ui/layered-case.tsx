import type { Movie } from '@/lib/collection';
import './layered-case.css';

export type Method = 'crafted' | 'photographic' | 'hybrid';
export type Pose = 'front' | 'angled' | 'open';
export type Layers = {
  housing: boolean;
  artwork: boolean;
  gloss: boolean;
  wrap: boolean;
  shadow: boolean;
};
export const initialLayers: Layers = {
  housing: true,
  artwork: true,
  gloss: true,
  wrap: false,
  shadow: true,
};

function Mark() {
  return (
    <span className="format-mark">
      <i />
      Blu-ray Disc
    </span>
  );
}

export function LayeredCase({
  movie,
  method,
  pose,
  layers,
}: {
  movie: Movie;
  method: Method;
  pose: Pose;
  layers: Layers;
}) {
  const open = pose === 'open';
  const art = <img className="lc-poster" src={movie.poster} alt={movie.title} draggable="false" />;
  return (
    <div
      className={`lc lc-${method} lc-${pose}`}
      role="img"
      aria-label={`${movie.title}, ${pose} Blu-ray case, ${method} mockup`}
    >
      <div className="lc-fit">
        {layers.shadow && <div className="lc-shadow" />}
        <div className="lc-object">
          {open ? (
            <>
              <div className="lc-leaf lc-left">
                {layers.housing && (
                  <div className="lc-interior">
                    <div className="lc-frame" />
                  </div>
                )}
                {layers.artwork && <div className="lc-booklet">{art}</div>}
                {layers.housing && (
                  <>
                    <i className="lc-clip upper" />
                    <i className="lc-clip lower" />
                  </>
                )}
              </div>
              {layers.housing && <div className="lc-hinge" />}
              <div className="lc-leaf lc-right">
                {layers.housing && (
                  <div className="lc-interior">
                    <div className="lc-frame" />
                    <div className="lc-well" />
                  </div>
                )}
                <div className="lc-disc">
                  <div className="lc-disc-print">
                    <small>BLU-RAY DISC</small>
                    <b>{movie.title}</b>
                    <span>
                      {movie.director} · {movie.year}
                    </span>
                  </div>
                  <i className="lc-hub" />
                </div>
              </div>
            </>
          ) : (
            <>
              {layers.housing && (
                <>
                  <div className="lc-endcap top" />
                  <div className="lc-endcap bottom" />
                </>
              )}
              <div className="lc-spine">
                {layers.housing && <div className="lc-spine-plastic" />}
                {layers.artwork && <div className="lc-spine-print">{movie.title}</div>}
              </div>
              <div className="lc-front">
                {layers.housing && (
                  <div className="lc-plastic">
                    <Mark />
                  </div>
                )}
                {layers.artwork && <div className="lc-inlay">{art}</div>}
                {layers.gloss && <div className="lc-sleeve" />}
                {layers.wrap && <div className="lc-wrap" />}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
