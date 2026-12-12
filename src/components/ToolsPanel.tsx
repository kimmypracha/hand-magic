import { useState, type ReactNode } from "react";

const KEY = "magic.menuHidden";

/** The menu on the left of the screen. It can be hidden, and stays hidden until it is asked for again. */
export function ToolsPanel({ title, children }: { title: ReactNode; children: ReactNode }) {
  const [hidden, setHiddenState] = useState(() => localStorage.getItem(KEY) === "1");
  const setHidden = (v: boolean) => { setHiddenState(v); localStorage.setItem(KEY, v ? "1" : "0"); };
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
