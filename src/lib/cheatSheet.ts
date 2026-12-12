// Every gesture in one place: the Help sheet and the "what the camera sees" label use it.
import type { Pose } from "./gestures";

export const POSES: Record<Pose, { icon: string; name: string }> = {
  open: { icon: "🖐", name: "Open palm" },
  fist: { icon: "✊", name: "Fist" },
  point: { icon: "☝️", name: "Point" },
  peace: { icon: "✌️", name: "Peace" },
  sword: { icon: "🤞", name: "Sword seal" },
  gyan: { icon: "👌", name: "Gyan mudra" },
  horns: { icon: "🤘", name: "Index and little finger" },
  thumbsUp: { icon: "👍", name: "Thumbs up" },
  shaka: { icon: "🤙", name: "Shaka" },
  three: { icon: "3️⃣", name: "Three fingers" },
  other: { icon: "✋", name: "Ready" },
};

export type Entry = { icon: string; sign: string; does: string };
export type Section = { title: string; note?: string; entries: Entry[] };

const sign = (pose: Pose, does: string, name = POSES[pose].name): Entry => ({ icon: POSES[pose].icon, sign: name, does });

export const CHEAT_SHEET: Section[] = [
  {
    title: "Start and stop",
    note: "Hold a sign for a moment. Each magic starts with its own sign or movement.",
    entries: [
      sign("fist", "Put away the magic that is playing", "Left fist"),
      { icon: "🙌⬇", sign: "Lower your hands", does: "Also puts it away, after a moment" },
    ],
  },
  {
    title: "Hand signs",
    note: "Hold the sign until its ring fills. One magic plays at a time: other signs do nothing until you put it away with a left fist, lower your hands, or it ends by itself.",
    entries: [
      sign("sword", "Lightning. With your right hand, hold index and middle finger tight together, then throw your hand open", "Sword seal, then open"),
      sign("gyan", "Energy orb. Touch thumb and index, other fingers straight"),
      sign("horns", "Shoot webs where your hand points. Keep holding for more", "Index and little finger, one hand"),
      { icon: "🤘🤘", sign: "Index and little finger, both hands", does: "Chaos magic: burning palms in red smoke that trails behind your hands. Bring them together to gather the power" },
      { icon: "🖐🖐", sign: "Both palms up, apart", does: "Magic circles on your palms. They tilt as you turn your hands" },
      sign("peace", "A shield, with your right hand. Spread the two fingers wide. Swipe fast to throw it: it bounces and comes back"),
      sign("shaka", "Illusions: ghostly copies of you"),
      { icon: "🙅", sign: "Cross your fists", does: "Vibranium pulse" },
    ],
  },
  {
    title: "Movements",
    entries: [
      { icon: "✌️✌️◯", sign: "Two fingers up on both hands, then swirl the right one", does: "A portal of fire, like with a sling ring. Keep the left hand still and go round once or twice" },
      { icon: "👐↻", sign: "Wrists together, hands open like a flower, then turn them", does: "The green time circle. Then use one open hand: turn it like a dial to rewind up to 12 seconds, and turn it back to return" },
      { icon: "🙏↕", sign: "One palm above the other, pull apart", does: "Mirror dimension. It shatters when it ends" },
      { icon: "🙏↔", sign: "Palms together, then spread your arms wide", does: "The Void: darkness pours out of you. Open hands push it further, a fast sweep sends a wave of shadow" },
      { icon: "✊", sign: "Right fist held up for a second", does: "Infinity Gauntlet. A left fist takes it off" },
      { icon: "🫰", sign: "Snap, with the gauntlet on", does: "You turn to dust, then come back. Press thumb on middle fingertip until it says Snap!, then snap" },
      { icon: "🖐➜", sign: "Hold one palm still, then push it at the camera", does: "Repulsor blast. Push again to fire again" },
    ],
  },
  {
    title: "Shang-Chi: Ten Rings",
    note: "Put the rings on first. While they are on, other magic waits, and a left fist does not take them off.",
    entries: [
      { icon: "✊✊↔", sign: "Fists together, then pull them apart", does: "Five rings slide onto each forearm" },
      { icon: "👊💨", sign: "Punch, across the screen or at the camera", does: "Throw a ring. It flies, stops and hangs in the air" },
      sign("open", "Call that arm's rings back", "Open the hand"),
      { icon: "✊◯", sign: "Circle a fist", does: "The rings whirl round it" },
      { icon: "🤜🖐", sign: "Fist pressed into the other palm", does: "The kung fu salute: take the rings off" },
    ],
  },
  {
    title: "Play with it",
    entries: [
      { icon: "🤏🤏", sign: "Pinch with both hands", does: "Stretch a string of light. Pull to grow the effect, push to shrink it" },
      { icon: "🖐🖐", sign: "Both palms open, during lightning", does: "The bolts connect your hands. With one hand they strike out in every direction" },
      { icon: "✊🖐", sign: "Right fist, then open", does: "Shockwave" },
      sign("point", "Draw glowing lines in the air"),
      { icon: "🤏", sign: "Pinch", does: "Charge the energy orb" },
      sign("thumbsUp", "Next colour"),
    ],
  },



  {
    title: "Keyboard",
    entries: [
      { icon: "?", sign: "Question mark", does: "Open or close this sheet" },
    ],
  },
];
