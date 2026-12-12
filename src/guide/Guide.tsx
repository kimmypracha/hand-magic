// The guide page: every power as a card, with a picture of the effect and drawings of each step.
import { useMemo, useState } from "react";
import { HandPicture } from "./HandPicture";
import { BASICS, POWERS, type Power, type Step } from "./powers";

const HEROES = [...new Set(POWERS.map((p) => p.hero))];

function Steps({ steps, name }: { steps: Step[]; name: string }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={i}>
          <HandPicture {...s.pic} label={`${name}, step ${i + 1}`} />
          <p><b>{steps.length > 1 ? `${i + 1}. ` : ""}</b>{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

function Card({ p }: { p: Power }) {
  const [picture, setPicture] = useState(true);
  return (
    <article className="hud card" id={p.id}>
      {picture && <img src={`guide/${p.id}.jpg`} alt={`What ${p.name} looks like`} loading="lazy" onError={() => setPicture(false)} />}
      <div className="card-body">
        <header>
          <h2>{p.name}</h2>
          <span className="chip">{p.hero}</span>
        </header>
        {p.unsteady && <p className="unsteady">Still being tuned: it may not respond every time.</p>}
        <Steps steps={p.steps} name={p.name} />
        {p.button && <p className="muted-text">No luck with the signs? The <b>{p.button}</b> button in the menu starts it too.</p>}
      </div>
    </article>
  );
}

export function Guide() {
  const [hero, setHero] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return POWERS.filter((p) => (!hero || p.hero === hero) && (!q || `${p.name} ${p.hero}`.toLowerCase().includes(q)));
  }, [hero, query]);

  return (
    <main className="guide">
      <header className="guide-head">
        <div>
          <p className="eyebrow">HAND MAGIC</p>
          <h1>Every power, and how to cast it</h1>
          <p className="lead">Hold each sign steadily in front of the camera, in good light. One magic plays at a time: put it away with a <b>left fist</b> before the next.</p>
        </div>
        <a className="btn primary back" href="./">Back to the magic</a>
      </header>

      <div className="filters" role="group" aria-label="Find a power">
        <input type="search" placeholder="Search powers or heroes" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search powers or heroes" />
        <button className={`btn ${hero === null ? "on" : ""}`} aria-pressed={hero === null} onClick={() => setHero(null)}>All</button>
        {HEROES.map((h) => <button key={h} className={`btn ${hero === h ? "on" : ""}`} aria-pressed={hero === h} onClick={() => setHero(hero === h ? null : h)}>{h}</button>)}
      </div>

      <section className="cards" aria-label="Powers">
        {shown.map((p) => <Card key={p.id} p={p} />)}
        {!shown.length && <p className="muted-text">No power matches that.</p>}
      </section>

      <section className="hud basics" aria-labelledby="basics">
        <h2 id="basics">Works any time</h2>
        <Steps steps={BASICS} name="Basics" />
      </section>
    </main>
  );
}
