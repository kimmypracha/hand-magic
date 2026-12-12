import { useEffect, useRef } from "react";
import { CHEAT_SHEET } from "../lib/cheatSheet";

export function HelpSheet({ onClose }: { onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus(); }, []);

  return (
    <section className="hud help" role="dialog" aria-label="Hand sign cheat sheet">
      <header>
        <h2>Hand sign cheat sheet</h2>
        <div className="row">
          <a className="btn link-btn" href="guide.html" target="_blank" rel="noopener">Guide with pictures</a>
          <button ref={close} className="btn" onClick={onClose}>Close</button>
        </div>
      </header>
      <div className="help-grid">
        {CHEAT_SHEET.map((s) => (
          <div key={s.title} className="help-section">
            <h3 className="eyebrow">{s.title}</h3>
            {s.note && <p className="muted-text">{s.note}</p>}
            <dl>
              {s.entries.map((e) => (
                <div key={e.sign}>
                  <dt><span className="help-icon" aria-hidden="true">{e.icon}</span>{e.sign}</dt>
                  <dd>{e.does}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
