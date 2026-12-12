// Hand-tracked magic: the camera picture with spells drawn over it, cast by hand signs and movements.
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { HandLayer, type FrameInfo } from "./components/HandLayer";
import { ToolsPanel } from "./components/ToolsPanel";
import { ZoomControls } from "./components/ZoomControls";
import { EnergyOrb, ORB_COLORS, type OrbColor } from "./effects/energyOrb";
import { conducts, SpellCanvas, type Spell } from "./effects/spells";
import { TimeBuffer } from "./effects/timeBuffer";
import { CastDetector, type SignHand } from "./lib/cast";
import { PersonCutter } from "./lib/person";
import { dist, fingertipCenter, handPose, handScale, palmCenter, toScreen, TwoHandZoom, type Hand, type Pt } from "./lib/gestures";
import type { HandsFrame } from "./lib/hands";
import { useMagic } from "./lib/magic";
import { TenRings } from "./lib/shangChi";
import { VoidPowers, WAVE_MS } from "./lib/void";
import { Stage, type Show } from "./lib/stage";

type Props = {
  latest: MutableRefObject<HandsFrame>;
  video: MutableRefObject<HTMLVideoElement | null>;
};

/** Zoom that both the two-hand pinch (in the render loop) and the buttons can change. */
function useZoom(apply: (z: number) => void) {
  const [zoom, setZoomState] = useState(1);
  const current = useRef(1);
  const zoomer = useRef(new TwoHandZoom());
  const setZoom = (z: number) => {
    if (z === current.current) return;
    current.current = z;
    setZoomState(z);
    apply(z);
  };
  /** Call every frame. Returns true while both hands are zooming. */
  const updateZoom = (hands: FrameInfo["hands"]) => {
    const points = hands.filter((h) => h.pinch.pinching && handPose(h.shape, h.pts) !== "fist").map((h) => h.pinchAt);
    setZoom(zoomer.current.update(points, current.current));
    return zoomer.current.active;
  };
  return { zoom, setZoom, updateZoom };
}

const SPELLS: [Spell, string][] = [["orb", "Energy orb"], ["circle", "Magic circles"], ["lightning", "Lightning"],
  ["chaos", "Chaos magic"], ["repulsor", "Repulsor"], ["shield", "Shield"]];
const COLORS = Object.keys(ORB_COLORS) as OrbColor[];
type Action = "web" | "gauntlet" | "snap" | "portal" | "mirror" | "time" | "pulse" | "clones";
const ACTIONS: [Action, string][] = [["portal", "Portal"], ["web", "Web"], ["gauntlet", "Infinity Gauntlet"], ["snap", "Snap"], ["mirror", "Mirror dimension"], ["time", "Rewind"], ["pulse", "Vibranium pulse"], ["clones", "Illusions"]];

const HEROES: [Show, string][] = [["void", "Void"], ["rings", "Shang-Chi: Ten Rings"]];

const NAMES = { ...Object.fromEntries([...SPELLS, ...ACTIONS, ...HEROES]), rings: "Ten Rings", wave: "Shockwave" } as Record<Show, string>;
const HINTS: Partial<Record<Show, string>> = {
  gauntlet: "Now snap your fingers", time: "Turn one open hand to rewind · Left fist to end",
  void: "Open hands push the dark out · Sweep a hand for a wave · Left fist to end",
  rings: "Punch to throw · Open hand calls them back · Circle a fist · Fist to palm to take them off",
};
const REWIND_MS = 6000; // there and back, from the button
const BLAST_STAY_MS = 5000; // the repulsor powers down this long after a push
const isSpell = (name: Show | null): name is Spell => SPELLS.some(([id]) => id === name);

/** An open hand with its wrist at x, y, for powers started with a button. */
function restingHand(x: number, y: number): Hand {
  const h: Hand = Array.from({ length: 21 }, () => ({ x, y: y - 60 }));
  h[0] = { x, y };
  [5, 9, 13, 17].forEach((i, k) => { h[i] = { x: x - 28 + k * 19, y: y - 86 }; });
  h[2] = { x: x - 45, y: y - 45 };
  return h;
}

export function Effects({ latest, video }: Props) {
  const magic = useMagic();
  const canvas = useRef<HTMLCanvasElement>(null);
  const spellCanvas = useRef<HTMLCanvasElement>(null);
  const orb = useRef<EnergyOrb | null>(null);
  const spells = useRef<SpellCanvas | null>(null);
  const [spell, setSpell] = useState<Spell>("circle");
  // Each spell keeps its own colour.
  const [colors, setColors] = useState<Record<Spell, OrbColor>>({ orb: "violet", circle: "ember", lightning: "azure", chaos: "crimson", repulsor: "azure", shield: "azure" });
  const color = colors[spell];
  const setColor = (c: OrbColor) => setColors((all) => ({ ...all, [spell]: c }));
  const caster = useRef(new CastDetector());
  const person = useRef<PersonCutter | null>(null);
  const past = useRef(new TimeBuffer());
  const tenRings = useRef(new TenRings());
  const darkness = useRef(new VoidPowers());
  const lastFrame = useRef(performance.now());
  /** Decides what may play: one magic at a time. */
  const stage = useRef(new Stage());
  /** The magic on the stage, for the panel. */
  const [playing, setPlaying] = useState<Show | null>(null);
  const rewindAt = useRef(-Infinity);
  /** How far back the picture is now. It glides after the hand, because a trembling hand would shake time. */
  const timeBack = useRef(0);
  const gauntletUntil = useRef(0);
  /** How far the mirror dimension had opened when it broke. */
  const mirrorAt = useRef(0);
  /** The latest frame, so the buttons know where the hands are. */
  const frame = useRef<FrameInfo | null>(null);
  /** The spell just cast, shown for a moment. The id restarts the animation. */
  const [shout, setShout] = useState({ text: "", id: 0 });
  const [error, setError] = useState("");
  const { zoom, setZoom, updateZoom } = useZoom(() => {}); // applied every frame below

  useEffect(() => {
    const p = new PersonCutter();
    person.current = p;
    // Without it the snap still works, but it takes the whole room.
    p.load().catch((e) => console.warn("No person cut-out:", e));
    return () => p.close();
  }, []);

  useEffect(() => {
    spells.current = new SpellCanvas(spellCanvas.current!);
    try {
      const o = new EnergyOrb(canvas.current!);
      orb.current = o;
      o.setPower(false);
      o.start();
      const onResize = () => o.resize();
      window.addEventListener("resize", onResize);
      return () => { window.removeEventListener("resize", onResize); o.dispose(); };
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const announce = (text: string) => setShout((s) => ({ text, id: s.id + 1 }));

  /**
   * Put a magic on the stage. Whatever was there is wiped first, so nothing is ever mixed.
   * The buttons have no hand, so they use an open hand in the middle of the screen.
   */
  const start = (show: Show, from: { hand?: Hand; at?: Pt; radius?: number; way?: 1 | -1; total?: number } = {}) => {
    const f = frame.current, s = spells.current, now = performance.now();
    if (!f || !s) return;
    const h = from.hand ?? f.hands[0]?.pts ?? restingHand(f.width / 2, f.height * 0.7);
    const size = handScale(h), at = from.at ?? palmCenter(h);
    const wearing = stage.current.show === "gauntlet" && show === "snap";
    s.clear(wearing ? "gauntlet" : from.hand && (show === "time" || show === "portal") ? show : undefined);
    gauntletUntil.current = wearing ? now + 1500 : 0;
    orb.current?.clear();
    stage.current.start(show, now, from.total);
    rewindAt.current = -Infinity;
    if (isSpell(show)) {
      setSpell(show);
      if (from.hand && (show === "lightning" || show === "orb")) s.shockwave(at, size * (show === "lightning" ? 7 : 3));
    } else if (show === "web") s.heroes.web(h, f.width, f.height);
    else if (show === "pulse") s.heroes.pulse(at, size);
    else if (show === "wave") s.shockwave(at, size * 6);
    else if (show === "snap") {
      s.heroes.snap(h);
      person.current?.begin(video.current, now);
    } else if (show === "portal") {
      const size = f.height * 0.27;
      s.openPortal(from.at ?? { x: f.width / 2, y: f.height * 0.45 }, from.radius ?? size, from.way);
    } else if (show === "time" && !from.hand) rewindAt.current = now;
    else if (show === "rings") tenRings.current.reset();
    else if (show === "void") { darkness.current.reset(); person.current?.begin(video.current, now); }
    announce(NAMES[show]);
  };

  const putAway = () => {
    const now = performance.now();
    stage.current.finish(now);
    spells.current?.portal.close(now);
  };

  const onFrame = (info: FrameInfo) => {
    const { hands, cover, width, height } = info;
    frame.current = info;
    const now = performance.now(), st = stage.current, c = caster.current;
    const dt = Math.min(0.1, (now - lastFrame.current) / 1000);
    lastFrame.current = now;
    const { poses, sides, thumbsUp, burst, stopped } = magic.update(hands, true);
    // Shang-Chi fights with his fists, so a left fist does not take the rings off: the salute does.
    if (stopped && !st.playing("rings", now)) putAway();
    const zooming = updateZoom(hands);
    const rightHand = sides.indexOf("right");

    // While a magic plays, the hands can only go on with that one.
    const going = (show: Show) => st.playing(show, now);
    const only = st.free(now) ? undefined : going("web") ? "web" : going("repulsor") ? "blast" : going("gauntlet") ? "snap" : going("time") ? "time" : going("rings") ? "rings" : null;
    const signHands: SignHand[] = hands.map((h, i) => ({ pts: h.pts, shape: h.shape, pose: poses[i], side: sides[i] }));
    const cast = zooming ? null : c.update(signHands, now, only);
    // A small swirl still opens a portal you could walk through.
    const swirl = c.sling.trace && { ...c.sling.trace, radius: Math.min(height * 0.42, Math.max(height * 0.24, c.sling.trace.radius * 1.15)) };
    if (cast) {
      const { hand, at } = cast, radius = cast.spell === "portal" ? swirl?.radius : undefined;
      if (cast.spell === "blast") {
        if (only !== "blast") start("repulsor", { hand, total: BLAST_STAY_MS });
        st.extend(now, BLAST_STAY_MS);
        spells.current?.heroes.blast(at, handScale(hand));
      } else if (cast.spell === "web" && only === "web") {
        st.extend(now, 4000);
        spells.current?.heroes.web(hand, width, height);
      } else start(cast.spell, { hand, at, radius, way: swirl?.way });
    } else if (burst && only === undefined && c.idle(now) && rightHand >= 0) start("wave", { hand: hands[rightHand].pts });
    // From the button, without a hand to lead it, time goes there and back once.
    if (going("time") && !c.time && now - rewindAt.current > REWIND_MS) st.finish(now);
    const rings = tenRings.current, ringsOn = going("rings"), dark = darkness.current;
    if (going("void") && dark.update(signHands, now, dt)) spells.current?.ringAt(dark.wave!.at, dark.wave!.size * 3);
    if (ringsOn && rings.update(signHands, width, height, now, dt)) putAway();
    st.update(now, hands.length);
    if (st.show !== playing) setPlaying(st.show);

    const live = st.show && !st.leaving(now) && isSpell(st.show) ? st.show : null;
    const spellColor: OrbColor = st.show === "rings" ? "azure" : st.show === "void" ? "violet" : colors[live ?? spell];
    if (thumbsUp && live) setColor(COLORS[(COLORS.indexOf(color) + 1) % COLORS.length]);

    const all = hands.map((h, i) => ({ pts: h.pts, pose: poses[i] }));
    // Stretching the string resizes the effect, so keep it going although the hands are pinching.
    const casting = !live ? [] : zooming ? all.map((h) => ({ ...h, pose: "open" as const })) : all;
    // Turning back time: by turning one hand, or all the way there and back from the button.
    const replay = now - rewindAt.current;
    const middle = restingHand(width / 2, height * 0.7);
    const held3 = !going("time") ? null : c.time ?? (replay < REWIND_MS
      ? { back: Math.sin((replay / REWIND_MS) * Math.PI), at: palmCenter(middle), size: handScale(middle), hand: middle } : null);
    if (!held3) past.current.record(video.current, now); // the past stays still while you look at it
    timeBack.current = held3 ? timeBack.current + (held3.back - timeBack.current) * 0.2 : 0;
    const back = timeBack.current < 0.005 ? 0 : timeBack.current;
    const then = held3 && past.current.at(back);
    const forming = zooming ? null : c.seal.forming;

    spells.current?.draw({
      width, height, spell: isSpell(st.show) ? st.show : null, zoom, hands: casting,
      holder: casting[rightHand] ?? casting[0] ?? null,
      // It stays on for the snap itself, then comes off.
      gauntlet: {
        hand: hands[rightHand]?.pts ?? null, on: going("gauntlet") || (st.show === "snap" && gauntletUntil.current > now),
        surge: st.show === "snap" ? 1 : going("gauntlet") ? c.charge?.progress ?? 0 : 0,
      },
      time: held3 ? { back, at: held3.at, size: held3.size, hand: held3.hand, seconds: then?.seconds ?? 0, grow: 1, turn: 0 }
        : forming && { back: 0, seconds: 0, at: forming.at, size: forming.size, hand: null, grow: 0.12 + forming.progress * 0.88, turn: forming.turn },
      color: ORB_COLORS[spellColor],
      pointing: st.free(now) ? all : [],
      swirl: zooming ? null : swirl,
      string: zooming && live ? [hands[0].pinchAt, hands[1].pinchAt] : null,
      charge: zooming ? null : c.charge ?? (ringsOn && rings.saluteAt && rings.salute > 0.15 ? { progress: rings.salute, at: rings.saluteAt, label: "Take off the rings" } : null),
      rings: st.show === "rings" || c.suitUp.forming ? {
        rings: st.show === "rings" ? rings : null, forming: c.suitUp.forming, strength: st.strength("rings", now),
        hands: { left: hands[sides.indexOf("left")]?.pts, right: hands[sides.indexOf("right")]?.pts },
      } : null,
    });
    // The portal keeps its own time.
    const hole = spells.current?.hole ?? null;
    if (hole) st.extend(now, 900);
    else if (st.show === "portal") st.finish(now);

    // The orb's shader also draws the camera behind every spell.
    const o = orb.current;
    if (!o) return;
    o.setColor(spellColor);
    const jolt = () => (Math.random() - 0.5) * 22 * (spells.current?.lightning.shake ?? 0);
    o.setVideo(then && back > 0 ? then.frame : video.current, { ...cover, ox: cover.ox + jolt(), oy: cover.oy + jolt() });
    o.setHole(hole);
    const cutter = person.current;
    if (st.show === "snap" || st.show === "void") cutter?.follow(video.current, now);
    else cutter?.learn(video.current, now);
    // With nobody found, the Void pours from a shape at the bottom middle instead.
    o.setCut(cutter?.ready && !(st.show === "void" && !cutter.seesPerson) ? cutter.data : null);
    // The mirror dimension does not fade: it breaks.
    const shatter = st.exit("mirror", now);
    if (!shatter) mirrorAt.current = st.strength("mirror", now);
    o.setRoom({
      dust: st.strength("snap", now),
      mirror: shatter ? mirrorAt.current : st.strength("mirror", now), shatter,
      clones: st.strength("clones", now),
      time: st.strength("time", now),
      void: st.strength("void", now),
    });
    const voidOn = st.show === "void", wave = voidOn ? dark.wave : null, waveAge = wave ? (now - wave.born) / WAVE_MS : 0;
    o.setVoid(voidOn ? [dark.reach.right, dark.reach.left] : [],
      wave ? { at: wave.at, radius: Math.hypot(width, height) * (1 - (1 - waveAge) ** 2) * 0.9, strength: 1 - waveAge } : null);
    o.setChaos(live !== "chaos" ? [] : (["right", "left"] as const).map((side) => {
      const i = sides.indexOf(side), h = casting[i];
      if (!h || h.pose === "fist") return null;
      const size = handScale(h.pts), at = palmCenter(h.pts);
      return { at, size: size * zoom, arm: { x: (h.pts[0].x - h.pts[9].x) / size, y: (h.pts[0].y - h.pts[9].y) / size } };
    }));
    // The right hand holds the orb, so the left one is free to stop it.
    const hand = hands[rightHand] ?? hands[0];
    o.setPower(live === "orb" && !!hand);
    const sources = live === "lightning" ? casting.filter(conducts) : [];
    o.setLightning(spells.current?.lightning.flash ?? 0);
    if (sources.length) {
      // One hand holds the burst in its palm; two hands hold it between them, and the gap sets its size.
      const [a, b] = sources.map((h) => palmCenter(h.pts));
      o.setTarget(b ? (a.x + b.x) / 2 : a.x, b ? (a.y + b.y) / 2 : a.y);
      o.setZoom(b && !zooming ? zoom * Math.min(1.8, Math.max(0.5, dist(a, b) / (height * 0.55))) : zoom);
    } else if (hand) {
      const p = toScreen(fingertipCenter(hand.raw), cover);
      o.setTarget(p.x, p.y);
      o.setZoom(zoom);
      o.setCharge(hand.pinch.pinching);
    }
  };

  return (
    <>
      <canvas ref={canvas} className="fill" aria-label="Energy orb effect" />
      <canvas ref={spellCanvas} className="fill" aria-label="Magic circles and lightning" />
      {/* Hidden layer: tracks pinches and gives positions; the shader draws the camera itself. */}
      <div style={{ opacity: 0 }}><HandLayer latest={latest} video={video} videoOpacity={0} skeleton={false} onFrame={onFrame} /></div>
      <div className="shout" aria-live="polite">{shout.text && <span key={shout.id}>{shout.text}</span>}</div>
      {playing && <div className="now-playing"><b>{NAMES[playing]}</b> · {HINTS[playing] ?? "Left fist to put it away"}</div>}
      <ToolsPanel title={<>EFFECTS<span className="keys"> · PRESS ? FOR ALL HAND SIGNS</span></>}>
        <p className="muted-text how-to">
          Hold a sign until its ring fills. For a portal, hold up two fingers on both hands and swirl the right one. To rewind, join your wrists and turn your hands, then use one hand. 🤘 for webs, 🤘🤘 for chaos magic. Hold up a right fist for the Infinity Gauntlet, then snap your fingers. For the Void, press your palms together, then spread your arms wide. For Shang-Chi's Ten Rings, hold your fists together, then pull them apart. One magic plays at a time: put it away before the next.
        </p>
        <div className="row" role="group" aria-label="Spell">
          {SPELLS.map(([id, label]) => (
            <button key={id} className={`btn ${playing === id ? "on" : ""}`} aria-pressed={playing === id} onClick={() => start(id)}>{label}</button>
          ))}
        </div>
        <div className="row" role="group" aria-label="Powers">
          {ACTIONS.map(([id, label]) => <button key={id} className={`btn ${playing === id ? "on" : ""}`} aria-pressed={playing === id} onClick={() => start(id)}>{label}</button>)}
        </div>
        <div className="row" role="group" aria-label="Heroes">
          {HEROES.map(([id, label]) => <button key={id} className={`btn ${playing === id ? "on" : ""}`} aria-pressed={playing === id} onClick={() => start(id)}>{label}</button>)}
        </div>
        <div className="row">
          <button className="btn primary" disabled={!playing} onClick={putAway}>Put away</button>
          <button className={`btn ${magic.swap ? "on" : ""}`} aria-pressed={magic.swap} onClick={() => magic.setSwap(!magic.swap)}>Swap hands</button>
        </div>
        <p className="muted-text">{magic.seen || "No hands in view"}</p>
        <ZoomControls zoom={zoom} onZoom={setZoom} />
        <div className="row">
          {COLORS.map((c) => (
            <button key={c} className={`btn ${color === c ? "on" : ""}`} aria-pressed={color === c} onClick={() => setColor(c)}>
              {c[0].toUpperCase() + c.slice(1)}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
      </ToolsPanel>
    </>
  );
}
