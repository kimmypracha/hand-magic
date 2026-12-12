// Every power in the guide: what it looks like, who it comes from, and how to cast it, step by step.
import type { Picture } from "./HandPicture";

export type Step = { pic: Picture; text: string };
export type Power = {
  id: string;
  name: string;
  hero: string;
  /** Which button in the menu starts it without hand signs. */
  button?: string;
  steps: Step[];
  tips?: string[];
  /** Still being worked on: may not respond reliably. */
  unsteady?: boolean;
};

const ONE: [number, number] = [100, 128];
const L: [number, number] = [58, 128], R: [number, number] = [142, 128];

export const POWERS: Power[] = [
  {
    id: "portal", name: "Sling ring portal", hero: "Doctor Strange", button: "Portal",
    steps: [
      { pic: { hands: [{ shape: "two", at: L, left: true }, { shape: "two", at: R }] }, text: "Hold up two fingers on both hands." },
      { pic: { hands: [{ shape: "two", at: L, left: true, faded: true }, { shape: "two", at: R }], arrows: [{ kind: "circle", at: [146, 44], r: 32 }] },
        text: "Keep the left hand still and swirl the right one round, once or twice. A portal of sparks opens where you drew." },
    ],
  },
  {
    id: "time", name: "Eye of Agamotto: rewind", hero: "Doctor Strange", button: "Rewind",
    steps: [
      { pic: { hands: [{ shape: "open", at: [100, 128], roll: 0.55 }, { shape: "open", at: [100, 128], left: true, roll: 0.55 }] },
        text: "Wrists together, hands open like a flower." },
      { pic: { hands: [{ shape: "open", at: [100, 128], roll: 0.95 }, { shape: "open", at: [100, 128], left: true, roll: 0.15 }], arrows: [{ kind: "circle", at: [100, 70], r: 46, turn: 1.1 * Math.PI }] },
        text: "Turn them together until the green circle closes." },
      { pic: { hands: [{ shape: "open", at: ONE, roll: -0.4 }], arrows: [{ kind: "circle", at: [100, 76], r: 50, turn: -0.9 * Math.PI }] },
        text: "Part your hands. Turn one open hand like a dial to go back up to 12 seconds; turn it back to return. A left fist ends it." },
    ],
  },
  {
    id: "circle", name: "Magic circles", hero: "Doctor Strange", button: "Magic circles",
    steps: [{ pic: { hands: [{ shape: "open", at: L, left: true }, { shape: "open", at: R }] }, text: "Both palms open, apart. Hold until the ring fills. The circles tilt as you turn your hands." }],
  },
  {
    id: "mirror", name: "Mirror dimension", hero: "Doctor Strange", button: "Mirror dimension",
    steps: [
      { pic: { hands: [{ shape: "open", at: [92, 128], left: true }, { shape: "open", at: [108, 128] }] }, text: "Press your palms together." },
      { pic: { hands: [{ shape: "open", at: [100, 138], left: true, size: 0.34 }, { shape: "open", at: [100, 76], size: 0.34 }], arrows: [{ kind: "line", from: [150, 70], to: [150, 18] }, { kind: "line", from: [150, 84], to: [150, 134] }] },
        text: "Pull them apart, one up and one down. The world folds; it shatters when it ends." },
    ],
  },
  {
    id: "orb", name: "Energy orb", hero: "Sorcerer", button: "Energy orb",
    steps: [{ pic: { hands: [{ shape: "gyan", at: ONE }] }, text: "Touch thumb and index finger, other fingers straight. Pinch to charge it." }],
  },
  {
    id: "lightning", name: "Lightning", hero: "Thor", button: "Lightning",
    steps: [
      { pic: { hands: [{ shape: "sword", at: ONE }] }, text: "Right hand: index and middle finger tight together." },
      { pic: { hands: [{ shape: "open", at: ONE }], arrows: [{ kind: "burst", at: [100, 26], r: 22 }] }, text: "Throw your hand open. Open both palms and the bolts join your hands." },
    ],
  },
  {
    id: "chaos", name: "Chaos magic", hero: "Scarlet Witch", button: "Chaos magic",
    steps: [{ pic: { hands: [{ shape: "horns", at: L, left: true }, { shape: "horns", at: R }] }, text: "Index and little finger up on both hands. Bring your hands together to gather the power." }],
  },
  {
    id: "web", name: "Web shooter", hero: "Spider-Man", button: "Web",
    steps: [{ pic: { hands: [{ shape: "horns", at: ONE }], arrows: [{ kind: "line", from: [120, 50], to: [175, 18] }] }, text: "Index and little finger up on one hand. Webs fly where your hand points; keep holding for more." }],
  },
  {
    id: "shield", name: "Shield", hero: "Captain America", button: "Shield",
    steps: [
      { pic: { hands: [{ shape: "peace", at: ONE }] }, text: "Right hand: two fingers spread wide." },
      { pic: { hands: [{ shape: "peace", at: [70, 128] }], arrows: [{ kind: "line", from: [95, 70], to: [180, 70] }] }, text: "Swipe fast to throw it. It bounces and comes back." },
    ],
  },
  {
    id: "repulsor", name: "Repulsor blast", hero: "Iron Man", button: "Repulsor",
    steps: [{ pic: { hands: [{ shape: "open", at: ONE }], arrows: [{ kind: "push", at: [100, 80] }] }, text: "Hold one palm still, then push it straight at the camera. Push again to fire again." }],
  },
  {
    id: "pulse", name: "Vibranium pulse", hero: "Black Panther", button: "Vibranium pulse",
    steps: [{ pic: { hands: [{ shape: "fist", at: [84, 128], roll: 0.35 }, { shape: "fist", at: [116, 128], left: true, roll: 0.35 }] }, text: "Cross your fists in front of you." }],
  },
  {
    id: "clones", name: "Illusions", hero: "Loki", button: "Illusions",
    steps: [{ pic: { hands: [{ shape: "shaka", at: ONE }] }, text: "Thumb and little finger out. Ghostly copies of you step out to both sides." }],
  },
  {
    id: "gauntlet", name: "Infinity Gauntlet and the snap", hero: "Thanos", button: "Infinity Gauntlet",
    steps: [
      { pic: { hands: [{ shape: "fist", at: ONE }], arrows: [{ kind: "line", from: [150, 120], to: [150, 50] }] }, text: "Hold up your right fist for a second. The gauntlet forms." },
      { pic: { hands: [{ shape: "snap", at: ONE }], arrows: [{ kind: "burst", at: [96, 38], r: 22 }] }, text: "Press your thumb on your middle fingertip, then snap. You turn to dust, then come back." },
    ],
  },
  {
    id: "void", name: "The Void", hero: "Thunderbolts*", button: "Void",
    steps: [
      { pic: { hands: [{ shape: "open", at: [92, 128], left: true }, { shape: "open", at: [108, 128] }] }, text: "Press your palms together." },
      { pic: { hands: [{ shape: "open", at: [40, 128], left: true }, { shape: "open", at: [160, 128] }], arrows: [{ kind: "line", from: [85, 18], to: [20, 18] }, { kind: "line", from: [115, 18], to: [180, 18] }] },
        text: "Spread your arms wide, sideways. Darkness pours out of you." },
      { pic: { hands: [{ shape: "open", at: [70, 128] }], arrows: [{ kind: "line", from: [100, 70], to: [180, 70] }] }, text: "Open hands push the darkness further; a fast sweep sends a wave of shadow. A left fist brings the light back." },
    ],
  },
  {
    id: "rings", name: "Ten Rings", hero: "Shang-Chi", button: "Shang-Chi: Ten Rings", unsteady: true,
    steps: [
      { pic: { hands: [{ shape: "fist", at: [80, 128], left: true }, { shape: "fist", at: [120, 128] }] }, text: "Hold your fists together." },
      { pic: { hands: [{ shape: "fist", at: [45, 128], left: true }, { shape: "fist", at: [155, 128] }], arrows: [{ kind: "line", from: [85, 60], to: [30, 60] }, { kind: "line", from: [115, 60], to: [170, 60] }] },
        text: "Pull them apart: five rings slide onto each forearm." },
      { pic: { hands: [{ shape: "fist", at: [70, 128] }], arrows: [{ kind: "line", from: [100, 75], to: [180, 75] }] }, text: "Punch to throw a ring, open the hand to call it back, circle a fist to whirl them. Fist into the other palm takes them off." },
    ],
  },
];

/** Signs that work at any time, whatever is playing. */
export const BASICS: Step[] = [
  { pic: { hands: [{ shape: "fist", at: ONE, left: true }] }, text: "Left fist: put away the magic that is playing. Lowering your hands for a few seconds does it too." },
  { pic: { hands: [{ shape: "pinch", at: L, left: true }, { shape: "pinch", at: R }], arrows: [{ kind: "line", from: [90, 18], to: [20, 18] }, { kind: "line", from: [110, 18], to: [180, 18] }] }, text: "Pinch with both hands and pull apart to make a magic bigger, push together to shrink it." },
  { pic: { hands: [{ shape: "thumbsUp", at: ONE }] }, text: "Thumbs up: next colour." },
  { pic: { hands: [{ shape: "point", at: ONE }] }, text: "Point: draw glowing lines in the air while nothing is playing." },
  { pic: { hands: [{ shape: "open", at: ONE }], arrows: [{ kind: "burst", at: [100, 60], r: 30 }] }, text: "Right fist, then open it fast: a shockwave." },
];
