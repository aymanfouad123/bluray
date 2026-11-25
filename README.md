# Discroom

The default view is a CSS 3D Blu-ray shelf: cases stand spine-out with vertical titles, the selected case swings round to show its poster, and you can slide its printed disc out with Show disc. The earlier Three.js carousel and layered case studio remain in `components/ui` for reference.

Run `pnpm dev` for local development and `pnpm build` for the type check and production bundle.

## Blu-ray shelf

`components/ui/blu-ray-shelf.tsx` drives one spring-backed position and writes per-case transforms straight to the DOM. Case proportions follow a 136 × 171.5 × 12.5 mm [Viva Elite single-disc case](https://www.duplication.com/viva-elite-cases/). Spine titles use `writing-mode: vertical-rl`. The pop-out disc reuses `Print` and `Hub` from `disc-cascade-carousel`. Poster URLs and attribution are in `public/posters/SOURCES.md`.

Drag, flick, sideways trackpad swipes, arrow keys, and the bottom controls all move the target. Use Show disc, or activate the selected case, to reveal the disc. Use Hide disc or Escape to tuck it away.

## Disc cascade (optional)

`components/ui/disc-cascade-carousel.tsx` is a standalone disc catalogue. A demo lives at `components/ui/disc-cascade-carousel.demo.tsx` and is not mounted by default.

## Mockup construction

`components/ui/layered-case.tsx` accepts a movie, method, pose and layer visibility. CSS defines the case dimensions in proportion to the Viva Elite case. The artwork sits on a 129 × 149 mm front panel.

- **Crafted CSS** uses molded edges, a drawn format mark and CSS-only film highlights.
- **Photographic** maps the supplied blue case photograph onto the front panel after perspective correction.
- **Hybrid** combines the photographed crown with a CSS body, dimensional edges and a separate sleeve-edge texture.
