import type { AreaRef } from '../data';

/** Switch between a map's areas (e.g. Fjordur's realms). Renders nothing for single-area maps. */
export default function AreaTabs({ areas, active, onPick }: { areas: AreaRef[]; active?: string; onPick: (id: string) => void }) {
  if (areas.length < 2) return null;
  return (
    <div className="segmented area-tabs" role="group" aria-label="Map area">
      {areas.map((a) => (
        <button key={a.id} aria-pressed={a.id === active} onClick={() => onPick(a.id)}>{a.label}</button>
      ))}
    </div>
  );
}
