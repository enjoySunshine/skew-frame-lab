import { describe, it } from "vitest";
import { Geom } from "../../src/Num";
import { Polygon } from "../../src/Op";
import { Group } from "../../src/Pt";
import { matchBaseline, renderImage } from "./_visual";

const SIZE = 300;
const SCALE = 55; // px per world unit
const CENTER = SIZE / 2;

/**
 * The skewed board on the stage: a 4x2 rectangle centered on the origin,
 * rotated so its corners sit at these 4-decimal coordinates.
 */
const board = () =>
  Group.fromArray([
    [-0.7071, -2.1213],
    [2.1213, 0.7071],
    [0.7071, 2.1213],
    [-2.1213, -0.7071],
  ]);

/** Distance from a pixel-space point to a segment, plus length along it. */
function segHit(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { d: number; along: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const t = len === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / (len * len);
  const tc = Math.max(0, Math.min(1, t));
  return {
    d: Math.hypot(px - (ax + tc * dx), py - (ay + tc * dy)),
    along: t * len,
  };
}

/**
 * The page the cutter checks: the board as a thin dark line, the tight frame
 * (area 8) as a green stroke hugging the board's edges, and the axis-aligned
 * box (area 18) as a dashed gray square. The slack between the two frames —
 * the 10 units of fabric sent back — is tinted red, the kept 8 green. The
 * (2,2) marker sits in the returned ring, (0,0) at the board's center.
 *
 * The green frame is drawn wider than the dark board line on purpose: the two
 * coincide, so the board sits centered on the frame. If `tightBoundingBox`
 * ever drifts off the board's edges, the green peeks out lopsided.
 */
function skewFramePage(): ReturnType<typeof renderImage> {
  const pts = board();
  const tight = Polygon.tightBoundingBox(pts);
  const axis = Geom.boundingBox(pts);

  const toPx = (p: ArrayLike<number>): [number, number] => [
    CENTER + p[0] * SCALE,
    CENTER - p[1] * SCALE,
  ];
  const tightEdges = Polygon.lines(tight, true).map((e) => [
    ...toPx(e[0]),
    ...toPx(e[1]),
  ]);
  const [lo, hi] = [toPx(axis[0]), toPx(axis[1])];
  const boxCorners: Array<[number, number]> = [
    [lo[0], lo[1]],
    [hi[0], lo[1]],
    [hi[0], hi[1]],
    [lo[0], hi[1]],
  ];
  const boxEdges = boxCorners.map((c, i) => [...c, ...boxCorners[(i + 1) % 4]]);
  const marker = (wx: number, wy: number) => toPx([wx, wy]);
  const offBoard = marker(2, 2);
  const center = marker(0, 0);

  return renderImage(SIZE, SIZE, (px, py) => {
    const x = px + 0.5;
    const y = py + 0.5;
    const wx = (x - CENTER) / SCALE;
    const wy = (CENTER - y) / SCALE;

    // fabric fills: kept tight frame, returned slack, or bare stage
    let c: number[];
    if (Polygon.hasIntersectPoint(tight, [wx, wy])) {
      c = [231, 242, 231];
    } else if (
      wx >= axis[0][0] &&
      wx <= axis[1][0] &&
      wy >= axis[0][1] &&
      wy <= axis[1][1]
    ) {
      c = [246, 227, 227];
    } else {
      c = [255, 255, 255];
    }

    // the axis-aligned box, dashed
    for (const [ax, ay, bx, by] of boxEdges) {
      const { d, along } = segHit(x, y, ax, ay, bx, by);
      if (d <= 0.75 && along >= 0 && along <= Math.hypot(bx - ax, by - ay)) {
        if (Math.floor(along / 7) % 2 === 0) c = [96, 96, 96];
      }
    }

    // the tight frame, then the board's thin line centered on it
    for (const [ax, ay, bx, by] of tightEdges) {
      const { d } = segHit(x, y, ax, ay, bx, by);
      if (d <= 1.5) c = [88, 160, 104];
      if (d <= 0.75) c = [40, 40, 40];
    }

    // markers: (2,2) off the board in the returned ring, (0,0) at the center
    if (Math.hypot(x - offBoard[0], y - offBoard[1]) <= 3) c = [200, 45, 45];
    if (Math.hypot(x - center[0], y - center[1]) <= 3) c = [35, 35, 35];

    return c;
  });
}

describe("Skew frame visual", () => {
  it("draws the tight frame hugging the board inside the dashed axis box", async () => {
    await matchBaseline("skew-frame-board", skewFramePage());
  });
});
