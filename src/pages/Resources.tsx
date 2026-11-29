import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAsync, useVersion } from '../hooks';
import { MAP_NAMES, loadMissions, loadResources, type MapId, type MarkerLayer } from '../data';
import { LoadError, Loading, Notice } from '../components/Glyphs';
import MapCanvas, { PinLayer, PointLayer } from '../components/MapCanvas';
import { colorFor } from '../components/palette';

const DEFAULT_LAYERS = ['metal-rich', 'crystal', 'obsidian', 'oil-rock', 'black-pearl'];

export default function Resources() {
  const map = useParams().map as MapId;
  const { version } = useVersion();
  const res = useAsync(() => loadResources(map, 'ase'), [map]);
  const missions = useAsync(() => loadMissions(map), [map]);
  if (map !== 'gen1' && map !== 'gen2') return <Navigate to="/resources/gen1" replace />;

  return (
    <div className="page mapview">
      <header className="page-head">
        <h1>{MAP_NAMES[map]} resource map</h1>
        {version === 'asa' && (
          <Notice tone="warn">
            The ARK Wiki only maps resource nodes for Survival Evolved on this map. Positions below are ASE and will not line up exactly with the ASA map.
          </Notice>
        )}
      </header>
      {res.status === 'loading' && <Loading />}
      {res.status === 'error' && <LoadError error={res.error} />}
      {res.status === 'ready' && (
        <ResourceView
          key={map}
          map={map}
          layers={res.data.layers}
          source={res.data.source}
          missionPins={missions.status === 'ready'
            ? missions.data.missions.filter((m) => m.lat != null && m.lon != null).map((m) => ({ lat: m.lat!, lon: m.lon!, label: m.name, key: m.id }))
            : []}
        />
      )}
    </div>
  );
}

function ResourceView({ map, layers, source, missionPins }: {
  map: MapId; layers: MarkerLayer[]; source: string; missionPins: { lat: number; lon: number; label: string; key: string }[];
}) {
  const navigate = useNavigate();
  const [on, setOn] = useState<Set<string>>(() => {
    const defaults = layers.filter((l) => DEFAULT_LAYERS.includes(l.id)).map((l) => l.id);
    return new Set(defaults.length ? defaults : layers.slice(0, 3).map((l) => l.id));
  });
  const [caves, setCaves] = useState(true);
  const [showMissions, setShowMissions] = useState(false);
  const cycles = useMemo(() => [...new Set(layers.flatMap((l) => l.parts.map((p) => p.tag).filter((t): t is string => !!t && t.startsWith('rot'))))].sort(), [layers]);
  const cycleLabel = (tag: string) => layers.flatMap((l) => l.parts).find((p) => p.tag === tag)?.label ?? tag;
  const [cycle, setCycle] = useState('all');
  const hasCaves = layers.some((l) => l.parts.some((p) => p.tag === 'cave'));

  const toggle = (id: string) => setOn((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const drawn = useMemo(() => layers.map((l, i) => ({ l, i })).filter(({ l }) => on.has(l.id)).map(({ l, i }) => {
    const points = l.parts.filter((p) => {
      if (p.tag === 'cave') return caves;
      if (p.tag?.startsWith('rot')) return cycle === 'all' || cycle === p.tag;
      return true;
    }).flatMap((p) => p.points);
    return { id: `${l.id}-${caves}-${cycle}`, name: l.name, color: colorFor(l, i), points };
  }), [layers, on, caves, cycle]);

  return (
    <div className="mapview-body">
      <aside className="layer-panel" aria-label="Map layers">
        <div className="layer-actions">
          <button className="btn-quiet" onClick={() => setOn(new Set(layers.map((l) => l.id)))}>Show all</button>
          <button className="btn-quiet" onClick={() => setOn(new Set())}>Hide all</button>
        </div>
        <ul className="layer-list">
          {layers.map((l, i) => (
            <li key={l.id}>
              <label className="layer-row">
                <input type="checkbox" checked={on.has(l.id)} onChange={() => toggle(l.id)} />
                <span className="swatch" style={{ background: colorFor(l, i) }} />
                <span className="layer-name">{l.name}</span>
                <span className="count">{l.total}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="layer-options">
          {hasCaves && (
            <label className="layer-row"><input type="checkbox" checked={caves} onChange={(e) => setCaves(e.target.checked)} /><span className="layer-name">Include cave nodes</span></label>
          )}
          {cycles.length > 0 && (
            <label className="stack-label">
              <span>Space asteroids</span>
              <select className="input" value={cycle} onChange={(e) => setCycle(e.target.value)}>
                <option value="all">Every cycle</option>
                {cycles.map((c) => <option key={c} value={c}>{cycleLabel(c)}</option>)}
              </select>
              <span className="muted small">Asteroid nodes in Space change with the active cycle.</span>
            </label>
          )}
          {missionPins.length > 0 && (
            <label className="layer-row"><input type="checkbox" checked={showMissions} onChange={(e) => setShowMissions(e.target.checked)} /><span className="layer-name">Mission terminals</span></label>
          )}
        </div>
        <p className="source">Source: <a href={source} target="_blank" rel="noreferrer">ARK Wiki resource map</a></p>
      </aside>
      <MapCanvas backgroundKey={`${map}-ase`} className="mapview-map">
        {drawn.map((d) => <PointLayer key={d.id} points={d.points} color={d.color} label={d.name} />)}
        {showMissions && <PinLayer pins={missionPins} onSelect={(id) => navigate(`/missions/${map}/${id}`)} />}
      </MapCanvas>
    </div>
  );
}
