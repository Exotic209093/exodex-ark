import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useAsync, useVersion } from '../hooks';
import { MAP_NAMES, formatPercent, loadSpawns, type MapId, type SpawnRegion, type Version } from '../data';
import { LoadError, Loading, Notice } from '../components/Glyphs';
import MapCanvas, { PointLayer, RectLayer, type Rect } from '../components/MapCanvas';
import { SPAWN_BUCKETS, bucketFor, colorFor } from '../components/palette';
import { useIndexVersions } from './useIndexVersions';

export default function Spawns() {
  const map = useParams().map as MapId;
  const { version } = useVersion();
  const available = useIndexVersions(map, 'spawns');
  const dataVersion: Version | null = available ? (available.includes(version) ? version : available[0] ?? null) : null;
  const spawns = useAsync(() => (dataVersion ? loadSpawns(map, dataVersion) : Promise.resolve(null)), [map, dataVersion]);
  const [areaId, setAreaId] = useState('main');
  if (map !== 'gen1' && map !== 'gen2') return <Navigate to="/spawns/gen1" replace />;

  const areas = spawns.status === 'ready' && spawns.data ? spawns.data.areas : [];
  const area = areas.find((a) => a.id === areaId) ?? areas[0];

  return (
    <div className="page mapview">
      <header className="page-head">
        <h1>{MAP_NAMES[map]} creature spawns</h1>
        {dataVersion && dataVersion !== version && (
          <Notice tone="warn">The ARK Wiki has no {version.toUpperCase()} spawn data for this map. Showing {dataVersion.toUpperCase()}.</Notice>
        )}
        {areas.length > 1 && (
          <div className="segmented" role="group" aria-label="Map area">
            {areas.map((a) => <button key={a.id} aria-pressed={a === area} onClick={() => setAreaId(a.id)}>{a.label}</button>)}
          </div>
        )}
      </header>
      {(spawns.status === 'loading' || !available) && <Loading />}
      {spawns.status === 'error' && <LoadError error={spawns.error} />}
      {area && spawns.status === 'ready' && spawns.data && (
        <SpawnView key={`${map}-${dataVersion}-${area.id}`} region={area} bgKey={`${map}-${dataVersion}${area.id === 'main' ? '' : `-${area.id}`}`} source={spawns.data.source} />
      )}
    </div>
  );
}

function SpawnView({ region, bgKey, source }: { region: SpawnRegion; bgKey: string; source: string }) {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const creature = params.get('creature');
  const idx = creature ? region.creatures.indexOf(creature) : -1;
  const [markersOn, setMarkersOn] = useState<Set<string>>(new Set());
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    listRef.current?.querySelector('.creature-row.active')?.scrollIntoView({ block: 'nearest' });
  }, [idx]);

  const counts = useMemo(() => {
    const c = new Array(region.creatures.length).fill(0);
    for (const s of region.spawners) for (const [i] of s.creatures) c[i] += s.areas.reduce((a, x) => a + x.rects.length, 0);
    return c;
  }, [region]);

  const rects = useMemo<Rect[]>(() => {
    if (idx < 0) return [];
    const out: Rect[] = [];
    for (const s of region.spawners) {
      const hit = s.creatures.find(([i]) => i === idx);
      if (!hit) continue;
      const b = bucketFor(hit[1]);
      for (const a of s.areas) for (const r of a.rects) {
        out.push({ bounds: r, color: b.color, dashed: a.untameable, tooltip: `${creature}: about ${formatPercent(hit[1])} of spawns here${a.untameable ? ' (untameable)' : ''}` });
      }
    }
    // Draw common areas last so they sit on top.
    return out.sort((x, y) => SPAWN_BUCKETS.findIndex((b) => b.color === x.color) - SPAWN_BUCKETS.findIndex((b) => b.color === y.color));
  }, [region, idx, creature]);

  const q = query.trim().toLowerCase();
  const list = region.creatures.map((name, i) => ({ name, i })).filter((c) => !q || c.name.toLowerCase().includes(q));
  const pick = (name: string) => setParams(name ? { creature: name } : {}, { replace: true });

  return (
    <div className="mapview-body">
      <aside className="layer-panel" aria-label="Creatures">
        <label className="sr-only" htmlFor="cq">Search creatures</label>
        <input id="cq" className="input" placeholder="Search creatures" value={query} onChange={(e) => setQuery(e.target.value)} />
        <ul className="creature-list" ref={listRef}>
          {list.map((c) => (
            <li key={c.name}>
              <button className={`creature-row${c.i === idx ? ' active' : ''}`} aria-pressed={c.i === idx} onClick={() => pick(c.i === idx ? '' : c.name)}>
                <span>{c.name}</span><span className="count">{counts[c.i]}</span>
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="muted pad">No creature matches “{query}”.</li>}
        </ul>
        {region.markers.length > 0 && (
          <div className="layer-options">
            {region.markers.map((m, i) => (
              <label key={m.id} className="layer-row">
                <input type="checkbox" checked={markersOn.has(m.id)} onChange={() => setMarkersOn((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })} />
                <span className="swatch" style={{ background: colorFor(m, i + 3) }} />
                <span className="layer-name">{m.name}</span><span className="count">{m.total}</span>
              </label>
            ))}
          </div>
        )}
        <div className="legend" aria-label="Legend">
          {SPAWN_BUCKETS.map((b) => <p key={b.label}><span className="swatch" style={{ background: b.color }} />{b.label}</p>)}
          <p><span className="swatch swatch-dashed" />Dashed outline: untameable spawns</p>
          <p className="muted small">Percentages are the creature’s share of what that spawn zone produces.</p>
        </div>
        <p className="source">Source: <a href={source} target="_blank" rel="noreferrer">ARK Wiki spawn map</a></p>
      </aside>
      <MapCanvas backgroundKey={bgKey} className="mapview-map">
        <RectLayer rects={rects} />
        {region.markers.filter((m) => markersOn.has(m.id)).map((m, i) => (
          <PointLayer key={m.id} points={m.parts.flatMap((p) => p.points)} color={colorFor(m, i + 3)} radius={5} label={m.name} />
        ))}
      </MapCanvas>
      {idx < 0 && <p className="map-hint">Pick a creature to see where it spawns.</p>}
    </div>
  );
}
