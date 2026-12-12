# Hand Magic

Cast movie-style spells with your hands, live in the browser: fire portals, lightning, magic circles,
a time-rewinding green circle, the Infinity Gauntlet snap and more. Everything is drawn over your
webcam picture in real time.

Your hands are tracked inside the browser tab. The video is never uploaded anywhere.

## Play

**Online:** https://kimmypracha.github.io/hand-magic/

**On your own computer:** you need [Node 20+](https://nodejs.org).

```bash
npm install
npm run dev
```

Open the address it prints (http://localhost:5173), click **Turn on camera** and allow camera access.
Press **?** or **Hand signs** for a quick list, or open the [guide with pictures](https://kimmypracha.github.io/hand-magic/guide.html) (`guide.html`). Works best in Chrome or Safari, in good light, with both hands in view. On a phone, prop it up
an arm's length away; the menu opens from **Show menu** at the bottom.

## A few to try

| Do this | You get |
|---|---|
| Two fingers up on both hands, keep the left still and swirl the right one | A portal of fire sparks |
| Wrists together, hands open like a flower, then turn them | The green time circle. Then turn one open hand like a dial to rewind up to 12 seconds |
| Right hand: index and middle finger tight together, then throw the hand open | Lightning. Open both palms and the bolts join your hands |
| Hold up a right fist for a second, then snap | Infinity Gauntlet, then you turn to dust |
| Both palms up, apart | Magic circles that tilt with your hands |
| One palm above the other, pull apart | Mirror dimension |
| Left fist | Put the magic away |

**The Void:** press your palms together, then spread your arms wide sideways. Darkness pours out of you;
open hands push it further and a fast sweep sends a wave of shadow.

**Shang-Chi's Ten Rings:** hold your fists together, then pull them apart, and five rings slide onto each
forearm. Punch (across the screen or at the camera) to throw one, open that hand to call them back,
circle a fist to whirl them round it. A fist pressed into the other palm takes them off.

The buttons on the left start every effect without hand signs.

## Share it online

`npm run deploy` builds the site and publishes it to the `gh-pages` branch, which GitHub Pages serves.
Or `npm run build` makes a static site in `dist/`. It uses relative paths, so it works from any host. Camera access needs **https** (or localhost), which GitHub Pages, Netlify and
Vercel all give you.

## How it works

- [MediaPipe](https://ai.google.dev/edge/mediapipe) (Google) finds 21 points on each hand and cuts
  you out from the background. Its models download from Google's servers on first use.
- `src/lib/gestures.ts`, `cast.ts` and `rituals.ts` turn those points into signs and movements.
- The effects are hand-written: WebGL2 shaders in `src/effects/energyOrb.ts`, and HTML Canvas 2D
  for the rest of `src/effects/`.
- React and Vite around it.

```bash
npm test     # sign and spell logic
npm run build
```

Built with Claude Code. A fan project, not affiliated with Marvel or Disney. MIT licensed, see [LICENSE](LICENSE).
