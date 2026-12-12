import { useState, type ReactNode } from "react";

const KEY = "magic.menuHidden";

/** Phones: the menu would cover the whole camera picture. */
export const smallScreen = () => matchMedia("(max-width: 700px), (max-height: 500px)").matches;

/**
 * The menu on the left of the screen (a sheet at the bottom on phones). It can be hidden, and stays
 * hidden until it is asked for again. On phones it starts hidden.
 */
export function ToolsPanel({ title, children }: { title: ReactNode; children: ReactNode }) {
  const [hidden, setHiddenState] = useState(() => smallScreen() || localStorage.getItem(KEY) === "1");
  // A phone's choice is not remembered, so the desktop keeps its own.
  const setHidden = (v: boolean) => { setHiddenState(v); if (!smallScreen()) localStorage.setItem(KEY, v ? "1" : "0"); };
  if (hidden) {
    return <div className="hud tools-hidden"><button className="btn" aria-expanded={false} onClick={() => setHidden(false)}>Show menu</button></div>;
  }
  return (
    <div className="hud tools">
      <div className="tools-head">
        <span className="eyebrow">{title}</span>
        <button className="btn" aria-expanded onClick={() => setHidden(true)}>Hide</button>
      </div>
      {children}
    </div>
  );
}
