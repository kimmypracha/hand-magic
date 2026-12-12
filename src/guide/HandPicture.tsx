// Small drawings of hands making a sign, with arrows for the movement. Drawn from the same
// hand model the tests use, so the drawings match what the camera looks for.
import { makeHand } from "../lib/testHands";

type Thumb = "out" | "up" | "folded" | "index" | "middle";
const SHAPES: Record<string, [string, Thumb, number?]> = {
  open: ["1111", "out"], fist: ["0000", "folded"], sword: ["1100", "folded", -0.5], peace: ["1100", "folded", 3],
  two: ["1100", "folded", 1], gyan: ["5111", "index"], horns: ["1001", "folded"], shaka: ["0001", "out"],
  point: ["1000", "folded"], thumbsUp: ["0000", "up"], snap: ["1511", "middle"], pinch: ["5000", "index"],
};
export type Shape = keyof typeof SHAPES;

/** `at` is the wrist, in a 200 by 140 picture. `left` draws the player's left hand. */
export type DrawnHand = { shape: Shape; at: [number, number]; left?: boolean; roll?: number; size?: number; faded?: boolean };
export type Arrow =
  | { kind: "line"; from: [number, number]; to: [number, number] }
  | { kind: "circle"; at: [number, number]; r: number; turn?: number }
  | { kind: "burst"; at: [number, number]; r?: number }
  | { kind: "push"; at: [number, number] };
export type Picture = { hands: DrawnHand[]; arrows?: Arrow[] };

const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

function Hand({ shape, at, left, roll = 0, size = 0.46, faded }: DrawnHand) {
  const [bend, thumb, spread] = SHAPES[shape];
  // The model is the player's right hand as they see it on screen (mirrored); the left is its mirror image.
  const pts = makeHand(bend, { thumb, spread: spread ?? 1, size, roll: left ? -roll : roll })
    .map((p) => ({ x: at[0] + (left ? -p.x : p.x), y: at[1] + p.y, z: p.z ?? 0 }));
  const palm = [0, 1, 5, 9, 13, 17].map((i) => `${pts[i].x},${pts[i].y}`).join(" ");
  const w = 15 * size / 0.46;
  // Curled fingers fold behind the palm, so they are drawn first and darker.
  const order = FINGERS.map((f, i) => ({ f, i, depth: Math.min(...f.map((k) => pts[k].z)) })).sort((a, b) => a.depth - b.depth);
  return (
    <g className={`hand ${faded ? "faded" : ""}`}>
      {order.filter((o) => o.depth < -15 * size / 0.46).map(({ f, i }) => (
        <polyline key={i} className="finger back" points={f.map((k) => `${pts[k].x},${pts[k].y}`).join(" ")} strokeWidth={w} />
      ))}
      <polygon className="palm" points={palm} strokeWidth={w} />
      {order.filter((o) => o.depth >= -15 * size / 0.46).map(({ f, i }) => (
        <polyline key={i} className="finger" points={f.map((k) => `${pts[k].x},${pts[k].y}`).join(" ")} strokeWidth={w} />
      ))}
    </g>
  );
}

function head(x: number, y: number, angle: number) {
  const a = 0.5, l = 9;
  return `M${x + Math.cos(angle + Math.PI - a) * l},${y + Math.sin(angle + Math.PI - a) * l} L${x},${y} L${x + Math.cos(angle + Math.PI + a) * l},${y + Math.sin(angle + Math.PI + a) * l}`;
}

function ArrowMark({ a }: { a: Arrow }) {
  if (a.kind === "line") {
    const [x1, y1] = a.from, [x2, y2] = a.to;
    return <path className="arrow" d={`M${x1},${y1} L${x2},${y2} ${head(x2, y2, Math.atan2(y2 - y1, x2 - x1))}`} />;
  }
  if (a.kind === "circle") {
    const [x, y] = a.at, turn = a.turn ?? 1.6 * Math.PI, end = -Math.PI / 2 + turn;
    const ex = x + Math.cos(end) * a.r, ey = y + Math.sin(end) * a.r;
    return <path className="arrow" d={`M${x},${y - a.r} A${a.r},${a.r} 0 ${turn > Math.PI ? 1 : 0} 1 ${ex},${ey} ${head(ex, ey, end + Math.PI / 2)}`} />;
  }
  if (a.kind === "burst") {
    const [x, y] = a.at, r = a.r ?? 16;
    return <g className="burst">{Array.from({ length: 8 }, (_, i) => {
      const t = (i / 8) * Math.PI * 2;
      return <line key={i} x1={x + Math.cos(t) * r * 0.55} y1={y + Math.sin(t) * r * 0.55} x2={x + Math.cos(t) * r} y2={y + Math.sin(t) * r} />;
    })}</g>;
  }
  const [x, y] = a.at;
  return <g className="arrow">{[8, 15, 22].map((r) => <circle key={r} cx={x} cy={y} r={r} opacity={1 - r / 30} />)}</g>;
}

export function HandPicture({ hands, arrows = [], label }: Picture & { label: string }) {
  return (
    <svg className="hand-picture" viewBox="0 0 200 140" role="img" aria-label={label}>
      {hands.map((h, i) => <Hand key={i} {...h} />)}
      {arrows.map((a, i) => <ArrowMark key={i} a={a} />)}
    </svg>
  );
}
