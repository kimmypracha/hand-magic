import { useEffect, useState } from "react";
import { Effects } from "./Effects";
import { HelpSheet } from "./components/HelpSheet";
import { useHandTracking } from "./lib/hands";

export default function App() {
  // The camera only turns on once the player asks for it.
  const [started, setStarted] = useState(false);
  const tracking = useHandTracking(started);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHelp(false);
      else if (e.key === "?") setHelp((h) => !h);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const camera = tracking.status === "error" ? `error (${tracking.error})` : tracking.status;

  return (
    <main className="app">
      {started && <Effects latest={tracking.latest} video={tracking.video} />}

      <header className="hud statusbar">
        <span className="brand">HAND MAGIC</span>
        <div className="right">
          {started && <span className={`muted-text camera-${tracking.status}`}>Camera: {camera}</span>}
          <a className="btn link-btn" href="guide.html" target="_blank" rel="noopener">Guide</a>
          <button className={`btn ${help ? "on" : ""}`} aria-expanded={help} onClick={() => setHelp((h) => !h)}>Hand signs</button>
        </div>
      </header>

      {!started && (
        <section className="hud welcome">
          <h1>Cast spells with your hands</h1>
          <p>
            Portals, lightning, magic circles, the time stone and more, drawn live over your camera.
            Your hands are tracked in this browser tab: the video never leaves your computer.
          </p>
          <p className="muted-text">Works best in Chrome or Safari, with good light and both hands in view. On a phone, prop it up an arm's length away.</p>
          <div className="row">
            <button className="btn primary" onClick={() => setStarted(true)}>Turn on camera</button>
            <a className="btn link-btn" href="guide.html">See every power</a>
          </div>
        </section>
      )}
      {started && tracking.status === "error" && (
        <section className="hud welcome">
          <h1>The camera did not start</h1>
          <p className="error">{tracking.error}</p>
          <p className="muted-text">Allow camera access for this page in your browser, then reload.</p>
        </section>
      )}
      {help && <HelpSheet onClose={() => setHelp(false)} />}
    </main>
  );
}
