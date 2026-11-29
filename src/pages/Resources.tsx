import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAsync, useMaps } from '../hooks';
import { loadMissions, loadResources, type MapId, type ResourceArea } from '../data';
import { LoadError, Loading } from '../components/Glyphs';
import MapCanvas, { PinLayer, PointLayer, areaFit, type Pin } from '../components/MapCanvas';
import { colorFor } from '../components/palette';
import AreaTabs from '../components/AreaTabs';

const DEFAULT_LAYERS = ['metal-rich', 'crystal', 'obsidian', 'oil-rock', 'black-pearl', 'obelisk-blue', 'obelisk-green', 'obelisk-red'];

export default function Resources() {
  const map = useParams().map as MapId;
  const maps = useMaps();
  const info = maps?.find((m) => m.id === map);
  const res = useAsync(() => loadResources(map), [map]);
  const missions = useAsync(() => (info?.missions ? loadMissions(map) : Promise.resolve(null)), [map, info?.missions]);
  const [areaId, setAreaId] = useState('main');
  if (maps && !info) return <Navigate to="/resources/the-island" replace />;

  const areas = res.status === 'ready' ? res.data.areas : [];
  const area = areas.find((a) => a.id === areaId) ?? areas[0];
  const pins: Pin[] = missions.status === 'ready' && missions.data && area?.id === 'main'
    ? missions.data.missions.filter((m) => m.lat != null && m.lon != null).map((m) => ({ lat: m.lat!, lon: m.lon!, label: m.name, key: m.id }))
    : [];

  return (
    <div className="page mapview">
      <header className="page-head">
        <h1>{info?.name ?? ''} resource map</h1>
        <AreaTabs areas={areas} active={area?.id} onPick={setAreaId} />
      </header>
      {res.status === 'loading' && <Loading />}
      {res.status === 'error' && <LoadError error={res.error} />}
      {area && <ResourceView key={`${map}-${area.id}`} map={map} area={area} source={res.status === 'ready' ? res.data.source : ''} missionPins={pins} />}
    </div>
  );
}

function ResourceView({ map, area, source, missionPins }: { map: MapId; area: ResourceArea; source: string; missionPins: Pin[] }) {
  const navigate = useNavigate();
  const { layers } = area;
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
      <MapCanvas backgrounds={area.backgrounds} fit={area.id === 'main' ? null : areaFit(area.backgrounds)} className="mapview-map">
        {drawn.map((d) => <PointLayer key={d.id} points={d.points} color={d.color} label={d.name} />)}
        {showMissions && <PinLayer pins={missionPins} onSelect={(id) => navigate(`/missions/${map}/${id}`)} />}
      </MapCanvas>
    </div>
  );
}
