import { clampZoom } from "../lib/gestures";

type Props = { zoom: number; onZoom: (z: number) => void };

export function ZoomControls({ zoom, onZoom }: Props) {
  return (
    <div className="row" role="group" aria-label="Zoom">
      <button className="btn" aria-label="Zoom out" onClick={() => onZoom(clampZoom(zoom / 1.25))}>−</button>
      <button className="btn" aria-label="Reset zoom" onClick={() => onZoom(1)}>{Math.round(zoom * 100)}%</button>
      <button className="btn" aria-label="Zoom in" onClick={() => onZoom(clampZoom(zoom * 1.25))}>+</button>
    </div>
  );
}
