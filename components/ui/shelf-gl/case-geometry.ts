import * as T from 'three';
import {
  ART_H,
  ART_X_RIGHT,
  ART_Y_BOT,
  ART_Y_TOP,
  CASE_D,
  CASE_H,
  CASE_MM,
  CASE_W,
  CROWN_H,
  JACKET_Z,
  MM,
  RIGHT_RIM,
  SEAM_GAP,
} from './constants';

export type CaseGeometrySet = {
  /** Single watertight translucent blue C-shell with unbroken arched spine & right clamshell seam. */
  outerShell: T.BufferGeometry;
  /** Internal opaque deep-cobalt ribs, alignment tabs, clasp lugs, and core tray refracted through shell. */
  innerStructure: T.BufferGeometry;
  /** Continuous U-shaped wrapped jacket (group 0 = front w/ hinge furrow, group 1 = curved spine, group 2 = back). */
  wrapJacket: T.BufferGeometry;
  /** Fine curved clear-polypropylene heat-weld seam beads along top & bottom of sleeve pocket. */
  sleeveRim: T.BufferGeometry;
  /** Embossed Blu-ray Disc emblem plane hugging the front blue crown. */
  crownLogo: T.BufferGeometry;
  dispose: () => void;
};

type ContourPt = {
  x: number;
  y: number;
  /** 1 along the continuous rounded spine cap edges, 0 elsewhere. */
  spineWeight: number;
  /** 1 along the inner recessed artwork pocket rim, 0 on outer perimeter. */
  innerWeight: number;
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Samples the closed counter-clockwise 2D C-shaped silhouette of the Viva Elite Blu-ray shell:
 * tall crown across top, rounded right rim with thumb-opening cutout, bottom lip, and recessed
 * artwork pocket cutout — with smoothly rounded corners everywhere for clean analytical lofting.
 */
function buildShellContour(): ContourPt[] {
  const halfW = CASE_W / 2;
  const halfH = CASE_H / 2;
  const rOuter = CASE_MM.outerCornerRadius * MM;
  const rSpineTop = CASE_MM.spineCornerRadius * MM;
  const rSpineBot = 2.15 * MM;
  const rInner = 2.2 * MM;
  // Must exceed outerBevelXY (~0.75 mm) so the inward bevel offset never folds at the spine-to-pocket step
  const rStep = 1.15 * MM;

  const innerTop = ART_Y_TOP;
  const innerBot = ART_Y_BOT;
  const innerRight = ART_X_RIGHT;

  const scoopHalfH = (CASE_MM.thumbScoopHeight * MM) / 2;
  const scoopDepth = CASE_MM.thumbScoopDepth * MM;
  const scoopCenterY = -2 * MM;
  const scoopBot = scoopCenterY - scoopHalfH;
  const scoopTop = scoopCenterY + scoopHalfH;
  const scoopRamp = 6 * MM;

  // Build strict CCW 2D path starting from bottom-left spine corner moving rightward along bottom.
  const path = new T.Path();
  path.moveTo(-halfW + rSpineBot, -halfH);

  // Outer bottom edge -> bottom-right rounded corner
  path.lineTo(halfW - rOuter, -halfH);
  path.quadraticCurveTo(halfW, -halfH, halfW, -halfH + rOuter);

  // Outer right edge with molded thumb-opening cutout scoop
  path.lineTo(halfW, scoopBot - scoopRamp);
  path.bezierCurveTo(
    halfW,
    scoopBot - scoopRamp * 0.25,
    halfW - scoopDepth,
    scoopBot + scoopRamp * 0.15,
    halfW - scoopDepth,
    scoopBot + scoopRamp * 0.7,
  );
  path.lineTo(halfW - scoopDepth, scoopTop - scoopRamp * 0.7);
  path.bezierCurveTo(
    halfW - scoopDepth,
    scoopTop - scoopRamp * 0.15,
    halfW,
    scoopTop + scoopRamp * 0.25,
    halfW,
    scoopTop + scoopRamp,
  );

  // Upper outer right edge -> top-right rounded corner
  path.lineTo(halfW, halfH - rOuter);
  path.quadraticCurveTo(halfW, halfH, halfW - rOuter, halfH);

  // Outer top crown edge -> top-left rounded spine corner
  path.lineTo(-halfW + rSpineTop, halfH);
  path.quadraticCurveTo(-halfW, halfH, -halfW, halfH - rSpineTop);

  // Left spine crown edge -> subtle rounded step into inner crown underside
  path.lineTo(-halfW, innerTop + rStep);
  path.quadraticCurveTo(-halfW, innerTop, -halfW + rStep, innerTop);

  // Inner crown underside -> inner top-right rounded corner
  path.lineTo(innerRight - rInner, innerTop);
  path.quadraticCurveTo(innerRight, innerTop, innerRight, innerTop - rInner);

  // Inner right rim -> inner bottom-right rounded corner
  path.lineTo(innerRight, innerBot + rInner);
  path.quadraticCurveTo(innerRight, innerBot, innerRight - rInner, innerBot);

  // Inner bottom lip -> subtle rounded step back to left spine bottom edge
  path.lineTo(-halfW + rStep, innerBot);
  path.quadraticCurveTo(-halfW, innerBot, -halfW, innerBot - rStep);

  // Left spine bottom edge -> bottom-left rounded spine corner
  path.lineTo(-halfW, -halfH + rSpineBot);
  path.quadraticCurveTo(-halfW, -halfH, -halfW + rSpineBot, -halfH);

  // Dense curve sampling + subdivide straight spans so the spine-barrel -> clamshell-seam blend
  // stays tightly localized within ~6 mm of the spine rather than stretching across long edges.
  const raw = path.getPoints(22);
  const maxSegLen = 3.5 * MM;
  const deduped: T.Vector2[] = [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    const prev = deduped[deduped.length - 1];
    if (!prev) {
      deduped.push(p);
      continue;
    }
    const dist = prev.distanceTo(p);
    if (dist < 1e-4) continue;
    if (dist > maxSegLen) {
      const steps = Math.ceil(dist / maxSegLen);
      for (let k = 1; k <= steps; k++) {
        deduped.push(new T.Vector2().lerpVectors(prev, p, k / steps));
      }
    } else {
      deduped.push(p);
    }
  }
  if (deduped.length > 2 && deduped[0].distanceToSquared(deduped[deduped.length - 1]) < 1e-8) {
    deduped.pop();
  }

  // Classify each perimeter vertex cleanly into outer-spine vs inner-pocket vs outer-clamshell.
  return deduped.map((p, idx) => {
    const prev = deduped[(idx - 1 + deduped.length) % deduped.length];
    const next = deduped[(idx + 1) % deduped.length];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    // Outward 2D normal for CCW contour = (+ty, -tx)
    const nx = ty / tLen;
    const ny = -tx / tLen;

    // Inner pocket edge: faces downward on crown underside, leftward on inner right rim, or upward on bottom lip.
    const nearInnerCrown = p.y <= innerTop + 0.9 * MM && p.y >= innerTop - 0.9 * MM && ny < -0.2;
    const nearInnerBot = p.y >= innerBot - 0.9 * MM && p.y <= innerBot + 0.9 * MM && ny > 0.2;
    const nearInnerRight =
      p.x >= innerRight - 0.9 * MM &&
      p.x <= innerRight + 0.9 * MM &&
      p.y <= innerTop + 0.6 * MM &&
      p.y >= innerBot - 0.6 * MM &&
      nx < -0.2;
    const inInnerCorner =
      p.x > innerRight - rInner - 0.6 * MM &&
      p.x <= innerRight + 0.6 * MM &&
      ((p.y >= innerTop - rInner - 0.6 * MM && p.y <= innerTop + 0.6 * MM && nx < 0 && ny < 0) ||
        (p.y >= innerBot - 0.6 * MM && p.y <= innerBot + rInner + 0.6 * MM && nx < 0 && ny > 0));
    const innerRaw = nearInnerCrown || nearInnerBot || nearInnerRight || inInnerCorner ? 1 : 0;

    // Smoothly taper inner weight right at the left spine-to-pocket corner step
    const innerWeight = innerRaw * smoothstep(-halfW, -halfW + 1.8 * MM, p.x);

    // Continuous unbroken arched spine cap on the left edge (blends cleanly over ~6 mm along top/bottom).
    const spineProximity = 1 - smoothstep(-halfW + 1.6 * MM, -halfW + 7.2 * MM, p.x);
    const spineWeight = spineProximity * (1 - innerWeight);

    return { x: p.x, y: p.y, spineWeight, innerWeight };
  });
}

/**
 * Builds a single watertight, manifold Viva Elite translucent C-shell:
 * - Left spine crown & bottom cap form a continuous smoothly arched polypropylene barrel
 *   (zero center seam slicing down the spine!).
 * - Top, right (with thumb scoop), and bottom outer edges have crisp 1.05 mm molded bevels
 *   plus a realistic recessed clamshell parting groove at z = 0.
 * - Inner pocket edges step cleanly down onto the wrapped artwork jacket with smooth bevels.
 */
function buildOuterShell(): T.BufferGeometry {
  const contour = buildShellContour();
  const n = contour.length;

  const halfD = CASE_D / 2;
  const outerBevelXY = CASE_MM.shellBevel * MM * 0.72;
  const outerBevelZ = CASE_MM.shellBevel * MM * 0.92;
  const innerBevelXY = 0.42 * MM;
  const innerBevelZ = 0.52 * MM;
  const seamHalf = SEAM_GAP / 2;
  const seamDepth = 0.52 * MM;
  const spinePillow = 0.24 * MM;

  // Compute smooth mitered outward normals for every contour vertex.
  const normals2D: { nx: number; ny: number; miter: number }[] = [];
  for (let i = 0; i < n; i++) {
    const pPrev = contour[(i - 1 + n) % n];
    const pCurr = contour[i];
    const pNext = contour[(i + 1) % n];

    const e1x = pCurr.x - pPrev.x;
    const e1y = pCurr.y - pPrev.y;
    const l1 = Math.hypot(e1x, e1y) || 1;
    const n1x = e1y / l1;
    const n1y = -e1x / l1;

    const e2x = pNext.x - pCurr.x;
    const e2y = pNext.y - pCurr.y;
    const l2 = Math.hypot(e2x, e2y) || 1;
    const n2x = e2y / l2;
    const n2y = -e2x / l2;

    let mx = n1x + n2x;
    let my = n1y + n2y;
    const mLen = Math.hypot(mx, my);
    if (mLen < 1e-5) {
      mx = n1x;
      my = n1y;
    } else {
      mx /= mLen;
      my /= mLen;
    }
    const dot = Math.max(0.65, mx * n1x + my * n1y);
    const miter = Math.min(1.38, 1 / dot);
    normals2D.push({ nx: mx, ny: my, miter });
  }

  // Evaluate profile (outwardXYOffset, z) at station index s in [0 .. STATIONS - 1]
  // moving from front flat face edge (s = 0, z = +halfD) to back flat face edge (s = STATIONS-1, z = -halfD).
  const BEVEL_STEPS = 4; // 0..4 front bevel, 5..9 mid wall/seam, 10..14 back bevel -> 15 stations
  const STATIONS = BEVEL_STEPS * 2 + 7; // 15 stations

  function sampleProfile(s: number, spineW: number, innerW: number): { off: number; z: number } {
    // 1. Clamshell outer edge profile (bevel -> front wall -> recessed seam groove -> back wall -> bevel)
    let offOuter = 0;
    let zOuter = 0;
    if (s <= BEVEL_STEPS) {
      const a = (s / BEVEL_STEPS) * (Math.PI / 2); // 0 (front cap) -> pi/2 (outer wall)
      offOuter = -outerBevelXY * (1 - Math.sin(a));
      zOuter = halfD - outerBevelZ * (1 - Math.cos(a));
    } else if (s === BEVEL_STEPS + 1) {
      offOuter = 0;
      zOuter = seamHalf + 0.14 * MM;
    } else if (s === BEVEL_STEPS + 2) {
      offOuter = -0.06 * MM;
      zOuter = seamHalf;
    } else if (s === BEVEL_STEPS + 3) {
      offOuter = -seamDepth;
      zOuter = 0;
    } else if (s === BEVEL_STEPS + 4) {
      offOuter = -0.06 * MM;
      zOuter = -seamHalf;
    } else if (s === BEVEL_STEPS + 5) {
      offOuter = 0;
      zOuter = -(seamHalf + 0.14 * MM);
    } else {
      const bs = s - (BEVEL_STEPS + 6); // 0..BEVEL_STEPS
      const a = (bs / BEVEL_STEPS) * (Math.PI / 2); // 0 (outer wall) -> pi/2 (back cap)
      offOuter = -outerBevelXY * (1 - Math.cos(a));
      zOuter = -halfD + outerBevelZ * (1 - Math.sin(a));
    }

    // 2. Continuous unbroken rounded spine barrel profile (smooth elliptical dome across full Z, zero seam!)
    const u = s / (STATIONS - 1); // 0 (front) -> 1 (back)
    const theta = u * Math.PI; // 0 -> pi
    // Slightly squared-superellipse Z distribution for sturdy Blu-ray spine shoulder + soft center crown
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const zSpine = halfD * cosT;
    const spineBevelIn = outerBevelXY * 1.05;
    // Smooth arch from -spineBevelIn at front/back faces out to +spinePillow at spine center
    // Plus a barely-perceptible central molded dimple (-0.06mm) catching twin overhead highlights like Photo 1!
    const centerDimple = -0.055 * MM * Math.exp(-Math.pow(cosT / 0.22, 2));
    const offSpine =
      -spineBevelIn + (spineBevelIn + spinePillow) * Math.pow(sinT, 0.72) + centerDimple;

    // 3. Inner pocket rim profile (crisp smaller bevel, smooth wall, no clamshell seam)
    let offInner = 0;
    let zInner = 0;
    if (s <= BEVEL_STEPS) {
      const a = (s / BEVEL_STEPS) * (Math.PI / 2);
      offInner = -innerBevelXY * (1 - Math.sin(a));
      zInner = halfD - innerBevelZ * (1 - Math.cos(a));
    } else if (s >= STATIONS - 1 - BEVEL_STEPS) {
      const bs = s - (STATIONS - 1 - BEVEL_STEPS);
      const a = (bs / BEVEL_STEPS) * (Math.PI / 2);
      offInner = -innerBevelXY * (1 - Math.cos(a));
      zInner = -halfD + innerBevelZ * (1 - Math.sin(a));
    } else {
      const midT = (s - BEVEL_STEPS) / (STATIONS - 1 - BEVEL_STEPS * 2);
      offInner = 0;
      zInner = (halfD - innerBevelZ) * (1 - 2 * midT);
    }

    // Blend cleanly between outer clamshell, unbroken spine barrel, and inner pocket rim
    const offA = offOuter * (1 - spineW) + offSpine * spineW;
    const zA = zOuter * (1 - spineW) + zSpine * spineW;
    return {
      off: offA * (1 - innerW) + offInner * innerW,
      z: zA * (1 - innerW) + zInner * innerW,
    };
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  // --- A. Lofted side wall (bevels + spine barrel + parting groove + inner pocket walls) ---
  const ringPts: { x: number; y: number; z: number }[][] = [];
  for (let s = 0; s < STATIONS; s++) {
    const ring: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < n; i++) {
      const c = contour[i];
      const n2 = normals2D[i];
      const { off, z } = sampleProfile(s, c.spineWeight, c.innerWeight);
      ring.push({
        x: c.x + n2.nx * off * n2.miter,
        y: c.y + n2.ny * off * n2.miter,
        z,
      });
    }
    ringPts.push(ring);
  }

  // Analytical smooth outward normals for every lofted wall vertex
  const wallBase = positions.length / 3;
  for (let s = 0; s < STATIONS; s++) {
    const sPrev = Math.max(0, s - 1);
    const sNext = Math.min(STATIONS - 1, s + 1);
    for (let i = 0; i < n; i++) {
      const p = ringPts[s][i];
      const pPrevI = ringPts[s][(i - 1 + n) % n];
      const pNextI = ringPts[s][(i + 1) % n];
      const pPrevS = ringPts[sPrev][i];
      const pNextS = ringPts[sNext][i];

      // Contour tangent V along +i (CCW)
      const vx = pNextI.x - pPrevI.x;
      const vy = pNextI.y - pPrevI.y;
      const vz = pNextI.z - pPrevI.z;

      // Profile tangent U along +s (front -> back)
      const ux = pNextS.x - pPrevS.x;
      const uy = pNextS.y - pPrevS.y;
      const uz = pNextS.z - pPrevS.z;

      // Outward normal = normalize(U x V)
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;

      // Snap exact front/back cap boundary normals to ±Z for seamless flat-to-bevel reflection
      if (s === 0) {
        nx = 0;
        ny = 0;
        nz = 1;
      } else if (s === STATIONS - 1) {
        nx = 0;
        ny = 0;
        nz = -1;
      } else {
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
      }

      positions.push(p.x, p.y, p.z);
      normals.push(nx, ny, nz);
    }
  }

  for (let s = 0; s < STATIONS - 1; s++) {
    for (let i = 0; i < n; i++) {
      const iNext = (i + 1) % n;
      const a = wallBase + s * n + i;
      const b = wallBase + s * n + iNext;
      const d = wallBase + (s + 1) * n + i;
      const e = wallBase + (s + 1) * n + iNext;
      // Verified CCW outward winding: (a, d, e) and (a, e, b)
      indices.push(a, d, e, a, e, b);
    }
  }

  // --- B. Front flat face (z = +halfD) and Back flat face (z = -halfD) ---
  const frontLoop2D = ringPts[0].map(p => new T.Vector2(p.x, p.y));
  const capTris = T.ShapeUtils.triangulateShape(frontLoop2D, []);

  // Front cap
  const frontBase = positions.length / 3;
  for (let i = 0; i < n; i++) {
    const p = ringPts[0][i];
    positions.push(p.x, p.y, p.z);
    normals.push(0, 0, 1);
  }
  for (const [i0, i1, i2] of capTris) {
    indices.push(frontBase + i0, frontBase + i1, frontBase + i2);
  }

  // Back cap (reversed winding, -Z normal)
  const backBase = positions.length / 3;
  for (let i = 0; i < n; i++) {
    const p = ringPts[STATIONS - 1][i];
    positions.push(p.x, p.y, p.z);
    normals.push(0, 0, -1);
  }
  for (const [i0, i1, i2] of capTris) {
    indices.push(backBase + i0, backBase + i2, backBase + i1);
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Merge an array of BufferGeometries into one clean non-indexed geometry. */
function mergeSimpleGeometries(geometries: T.BufferGeometry[]): T.BufferGeometry {
  const nonIndexed = geometries.map(g => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIndexed) totalVerts += g.attributes.position.count;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const g of nonIndexed) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    positions.set(pos.array as Float32Array, offset * 3);
    normals.set(norm.array as Float32Array, offset * 3);
    offset += pos.count;
  }

  for (let i = 0; i < geometries.length; i++) {
    if (nonIndexed[i] !== geometries[i]) nonIndexed[i].dispose();
    geometries[i].dispose();
  }

  const merged = new T.BufferGeometry();
  merged.setAttribute('position', new T.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new T.BufferAttribute(normals, 3));
  return merged;
}

/**
 * Internal opaque deep-cobalt structural details inside the translucent shell:
 * - Solid tray core behind the artwork pocket (prevents light leaking behind poster)
 * - Molded upper crown internal clasp tabs & vertical bay ribs (visible through the top crown like INSIDE!)
 * - Spine-cap internal living-hinge web (gives authentic hollow-vs-wall thickness depth on spine domes)
 * - Bottom alignment tabs + right-edge snap-lock lugs flanking the thumb scoop
 */
function buildInnerStructure(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [];

  const addBox = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const b = new T.BoxGeometry(w, h, d);
    b.translate(x, y, z);
    parts.push(b);
  };

  // 1. Solid inner core behind the wrapped artwork pocket (inset cleanly from jacket & corners)
  const coreW = CASE_W - RIGHT_RIM - 2.8 * MM;
  const coreH = ART_H - 1.2 * MM;
  const coreD = JACKET_Z * 2 - 1.2 * MM;
  addBox(coreW, coreH, coreD, -CASE_W / 2 + coreW / 2 + 1.4 * MM, (ART_Y_TOP + ART_Y_BOT) / 2, 0);

  // 2. Upper crown internal structural molding (creates authentic translucent depth flanking the logo!)
  const crownCenterY = ART_Y_TOP + CROWN_H * 0.5;
  const topTabY = CASE_H / 2 - 3.2 * MM;
  // Two horizontal top clasp notches (visible right under the top bevel)
  addBox(22 * MM, 2.2 * MM, CASE_D * 0.44, -29 * MM, topTabY, 0);
  addBox(22 * MM, 2.2 * MM, CASE_D * 0.44, 29 * MM, topTabY, 0);
  // Subtle vertical internal wall ribs framing the central logo bay
  addBox(1.8 * MM, CROWN_H - 4.2 * MM, CASE_D * 0.36, -24 * MM, crownCenterY, 0);
  addBox(1.8 * MM, CROWN_H - 4.2 * MM, CASE_D * 0.36, 24 * MM, crownCenterY, 0);
  // Horizontal inner double-wall ledge just above the artwork pocket
  addBox(CASE_W - 11 * MM, 1.8 * MM, CASE_D * 0.48, -1.5 * MM, ART_Y_TOP + 1.9 * MM, 0);

  // 3. Spine-cap internal living-hinge web (gives authentic thicker inner dark wall inside blue spine domes)
  addBox(2.2 * MM, CROWN_H - 5.2 * MM, CASE_D * 0.34, -CASE_W / 2 + 2.8 * MM, crownCenterY, 0);

  // 4. Bottom internal alignment tabs & double-wall rim rib
  const botTabY = -CASE_H / 2 + 1.75 * MM;
  addBox(24 * MM, 1.5 * MM, CASE_D * 0.44, -24 * MM, botTabY, 0);
  addBox(24 * MM, 1.5 * MM, CASE_D * 0.44, 24 * MM, botTabY, 0);
  addBox(CASE_W - 14 * MM, 1.1 * MM, CASE_D * 0.36, -2 * MM, ART_Y_BOT - 1.1 * MM, 0);

  // 5. Right-edge internal snap-lock clasp lugs & channel rails flanking the thumb scoop
  const rightRailX = CASE_W / 2 - RIGHT_RIM * 0.52;
  addBox(1.4 * MM, 44 * MM, CASE_D * 0.4, rightRailX, 46 * MM, 0);
  addBox(1.4 * MM, 44 * MM, CASE_D * 0.4, rightRailX, -48 * MM, 0);
  // Subtle thicker clasp latches just above & below thumb opening
  addBox(2.0 * MM, 7.5 * MM, CASE_D * 0.52, rightRailX, 27 * MM, 0);
  addBox(2.0 * MM, 7.5 * MM, CASE_D * 0.52, rightRailX, -31 * MM, 0);

  return mergeSimpleGeometries(parts);
}

/**
 * Continuous U-shaped paper jacket + clear film surface:
 * Wraps smoothly from Back -> Back-left fillet -> Spine -> Front-left fillet -> Living-hinge furrow -> Front.
 *
 * The subtle living-hinge indentation (~0.16 mm dip 2.6 mm right of the front-left spine shoulder)
 * produces the signature vertical folded-plastic specular ribbon seen in real Blu-ray product photography.
 *
 * Material groups:
 *  - group 0: Front poster face (direct TMDB poster UV 0..1)
 *  - group 1: Curved spine + fillets (per-movie vertical spine UV 0..1)
 *  - group 2: Back cover (dark tinted back UV 0..1)
 */
function buildWrapJacket(): T.BufferGeometry {
  const yTop = ART_Y_TOP - 0.1 * MM;
  const yBot = ART_Y_BOT + 0.1 * MM;
  const xRight = ART_X_RIGHT - 0.1 * MM;
  // Slightly recessed inside outer spine cap so blue crown & bottom foot overhang cleanly around spine
  const xLeft = -CASE_W / 2 + 0.28 * MM;
  const zFace = JACKET_Z;
  const rFillet = Math.min(CASE_MM.jacketFillet * MM, zFace * 0.48);

  type ProfilePt = { x: number; z: number };
  const pts: ProfilePt[] = [];

  // Segment A: Back cover (xRight -> xLeft + rFillet at z = -zFace)
  const backStart = 0;
  const backSteps = 4;
  for (let i = 0; i <= backSteps; i++) {
    const t = i / backSteps;
    pts.push({
      x: xRight + (xLeft + rFillet - xRight) * t,
      z: -zFace,
    });
  }
  const spineStart = pts.length - 1;

  // Segment B: Back-left quarter-circle fillet
  const filletSegs = 8;
  for (let i = 1; i <= filletSegs; i++) {
    const a = -Math.PI / 2 - (Math.PI / 2) * (i / filletSegs);
    pts.push({
      x: xLeft + rFillet + Math.cos(a) * rFillet,
      z: -zFace + rFillet + Math.sin(a) * rFillet,
    });
  }

  // Segment C: Spine face with gentle outward pillow bow (0.28 mm) for realistic soft-film sheen
  const spineSegs = 8;
  const zMin = -zFace + rFillet;
  const zMax = zFace - rFillet;
  const pillow = 0.28 * MM;
  for (let i = 1; i < spineSegs; i++) {
    const t = i / spineSegs;
    const z = zMin + (zMax - zMin) * t;
    const bow = Math.sin(t * Math.PI) * pillow;
    pts.push({ x: xLeft - bow, z });
  }

  // Segment D: Front-left quarter-circle fillet
  for (let i = 0; i <= filletSegs; i++) {
    const a = Math.PI - (Math.PI / 2) * (i / filletSegs);
    pts.push({
      x: xLeft + rFillet + Math.cos(a) * rFillet,
      z: zFace - rFillet + Math.sin(a) * rFillet,
    });
  }
  const frontStart = pts.length - 1;

  // Segment E: Front cover with realistic living-hinge furrow near left edge (x in [xFront0, xRight])
  const xFront0 = xLeft + rFillet;
  const hingeCenter = xFront0 + CASE_MM.hingeGrooveOffset * MM;
  const hingeSigma = 0.95 * MM;
  const hingeDepth = 0.16 * MM;

  // Higher sampling density over the first 7.5 mm to resolve the silky hinge crease smoothly
  const hingeZoneEnd = xFront0 + 7.5 * MM;
  const hingeSamples = 12;
  for (let i = 1; i <= hingeSamples; i++) {
    const x = xFront0 + ((hingeZoneEnd - xFront0) * i) / hingeSamples;
    const d = (x - hingeCenter) / hingeSigma;
    const dip = hingeDepth * Math.exp(-d * d);
    pts.push({ x, z: zFace - dip });
  }
  const flatSteps = 6;
  for (let i = 1; i <= flatSteps; i++) {
    const x = hingeZoneEnd + ((xRight - hingeZoneEnd) * i) / flatSteps;
    pts.push({ x, z: zFace });
  }
  const frontEnd = pts.length - 1;

  // Compute smooth outward 2D normals along continuous profile
  const profileNormals: { nx: number; nz: number }[] = pts.map((_, idx) => {
    const prev = pts[Math.max(0, idx - 1)];
    const next = pts[Math.min(pts.length - 1, idx + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const nx = -tz;
    const nz = tx;
    const len = Math.hypot(nx, nz) || 1;
    return { nx: nx / len, nz: nz / len };
  });

  // Vertical rows (analytical AO is computed per-pixel in shader, so 2 rows is razor-clean & fast!)
  const yFracs = [0, 1];
  const rows = yFracs.length;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const geometry = new T.BufferGeometry();

  const appendStrip = (startIdx: number, endIdx: number, materialIndex: number) => {
    const arcLen: number[] = [0];
    for (let i = startIdx + 1; i <= endIdx; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dz = pts[i].z - pts[i - 1].z;
      arcLen.push(arcLen[arcLen.length - 1] + Math.hypot(dx, dz));
    }
    const totalArc = arcLen[arcLen.length - 1] || 1;

    const baseVert = positions.length / 3;
    const cols = endIdx - startIdx + 1;

    for (let r = 0; r < rows; r++) {
      const v = yFracs[r];
      const y = yBot + (yTop - yBot) * v;

      for (let c = 0; c < cols; c++) {
        const pi = startIdx + c;
        const p = pts[pi];
        const n = profileNormals[pi];
        positions.push(p.x, y, p.z);
        normals.push(n.nx, 0, n.nz);
        uvs.push(arcLen[c] / totalArc, v);
      }
    }

    const indexStart = indices.length;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = baseVert + r * cols + c;
        const b = baseVert + r * cols + (c + 1);
        const d = baseVert + (r + 1) * cols + c;
        const e = baseVert + (r + 1) * cols + (c + 1);
        indices.push(a, b, e, a, e, d);
      }
    }

    geometry.addGroup(indexStart, indices.length - indexStart, materialIndex);
  };

  appendStrip(frontStart, frontEnd, 0);
  appendStrip(spineStart, frontStart, 1);
  appendStrip(backStart, spineStart, 2);

  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Fine curved clear-polypropylene heat-weld lip beads wrapping across the top & bottom edges
 * of the sleeve pocket (front + curved spine shoulder), catching a crisp translucent specular hairline
 * right beneath the blue crown and above the bottom rim like real welded Blu-ray pockets.
 */
function buildSleeveRim(): T.BufferGeometry {
  const xRight = ART_X_RIGHT - 1.6 * MM;
  const xLeft = -CASE_W / 2 + 0.28 * MM;
  const zFace = JACKET_Z + 0.06 * MM;
  const rFillet = Math.min(CASE_MM.jacketFillet * MM, JACKET_Z * 0.48);

  const pathPts: T.Vector3[] = [];
  // Spine center -> front-left fillet -> front right edge
  const spineSegs = 4;
  for (let i = 0; i <= spineSegs; i++) {
    const t = i / spineSegs;
    const z = (-JACKET_Z + rFillet) * (1 - t) + (JACKET_Z - rFillet) * t;
    const bow = Math.sin(t * Math.PI) * 0.28 * MM;
    pathPts.push(new T.Vector3(xLeft - bow - 0.05 * MM, 0, z));
  }
  const filletSegs = 6;
  for (let i = 1; i <= filletSegs; i++) {
    const a = Math.PI - (Math.PI / 2) * (i / filletSegs);
    pathPts.push(
      new T.Vector3(
        xLeft + rFillet + Math.cos(a) * (rFillet + 0.05 * MM),
        0,
        JACKET_Z - rFillet + Math.sin(a) * (rFillet + 0.05 * MM),
      ),
    );
  }
  pathPts.push(new T.Vector3(xRight, 0, zFace));

  const curve = new T.CatmullRomCurve3(pathPts, false, 'centripetal', 0.25);
  const topBead = new T.TubeGeometry(curve, 36, 0.22 * MM, 6, false);
  topBead.translate(0, ART_Y_TOP - 0.26 * MM, 0);

  const botBead = new T.TubeGeometry(curve, 36, 0.2 * MM, 6, false);
  botBead.translate(0, ART_Y_BOT + 0.26 * MM, 0);

  return mergeSimpleGeometries([topBead, botBead]);
}

/** Embossed Blu-ray Disc emblem plane hugging the front blue crown cleanly. */
function buildCrownLogo(): T.BufferGeometry {
  const g = new T.PlaneGeometry(32.5 * MM, 12.1 * MM);
  g.translate(0, ART_Y_TOP + CROWN_H * 0.5, CASE_D / 2 + 0.05 * MM);
  return g;
}

export function createCaseGeometries(): CaseGeometrySet {
  const outerShell = buildOuterShell();
  const innerStructure = buildInnerStructure();
  const wrapJacket = buildWrapJacket();
  const sleeveRim = buildSleeveRim();
  const crownLogo = buildCrownLogo();

  return {
    outerShell,
    innerStructure,
    wrapJacket,
    sleeveRim,
    crownLogo,
    dispose() {
      outerShell.dispose();
      innerStructure.dispose();
      wrapJacket.dispose();
      sleeveRim.dispose();
      crownLogo.dispose();
    },
  };
}
