import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useAsync, useMaps } from '../hooks';
import { loadSpawns, type MapId, type SpawnRegion } from '../data';
import { LoadError, Loading } from '../components/Glyphs';
import MapCanvas, { PointLayer, SpawnLayer, areaFit, type SpawnShape } from '../components/MapCanvas';
import { RARITY, colorFor, rarityLevel } from '../components/palette';
import AreaTabs from '../components/AreaTabs';

export default function Spawns() {
  const map = useParams().map as MapId;
  const maps = useMaps();
  const info = maps?.find((m) => m.id === map);
  const spawns = useAsync(() => loadSpawns(map), [map]);
  const [areaId, setAreaId] = useState('main');
  if (maps && !info) return <Navigate to="/spawns/the-island" replace />;

  const areas = spawns.status === 'ready' ? spawns.data.areas : [];
  const area = areas.find((a) => a.id === areaId) ?? areas[0];

  return (
    <div className="page mapview">
      <header className="page-head">
        <h1>{info?.name ?? ''} creature spawns</h1>
        <AreaTabs areas={areas} active={area?.id} onPick={setAreaId} />
      </header>
      {spawns.status === 'loading' && <Loading />}
      {spawns.status === 'error' && <LoadError error={spawns.error} />}
      {area && spawns.status === 'ready' && (
        <SpawnView key={`${map}-${area.id}`} region={area} source={spawns.data.source} />
      )}
    </div>
  );
}

function SpawnView({ region, source }: { region: SpawnRegion; source: string }) {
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
    for (const s of region.spawners) for (const [i] of s.creatures) c[i] += s.areas.reduce((a, x) => a + x.rects.length + x.points.length, 0);
    return c;
  }, [region]);

  const alwaysUntameable = creature != null && region.untameable.includes(creature);

  const shapes = useMemo<SpawnShape[]>(() => {
    if (idx < 0) return [];
    const out: { shape: SpawnShape; level: number }[] = [];
    for (const s of region.spawners) {
      const hit = s.creatures.find(([i]) => i === idx);
      if (!hit) continue;
      for (const a of s.areas) {
        const amount = hit[1] * a.frequency;
        const note = a.untameable ? '\nCreatures here are not tameable' : alwaysUntameable ? '\nUntameable' : '';
        for (const r of a.rects) {
          const level = rarityLevel(amount, Math.abs((r[2] - r[0]) * (r[3] - r[1])) || 1);
          out.push({ level, shape: { bounds: r, color: RARITY[level].color, dashed: a.untameable, tooltip: `${RARITY[level].label}\nFrom Lat ${r[0]}, Lon ${r[1]}\nTo Lat ${r[2]}, Lon ${r[3]}${note}` } });
        }
        for (const p of a.points) {
          const level = rarityLevel(amount, null);
          out.push({ level, shape: { bounds: p, color: RARITY[level].color, dashed: a.untameable, tooltip: `${RARITY[level].label}\nLat ${p[0]}, Lon ${p[1]}${note}` } });
        }
      }
    }
    // Rarest first, so common areas draw on top.
    return out.sort((x, y) => x.level - y.level).map((o) => o.shape);
  }, [region, idx, alwaysUntameable]);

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
          {alwaysUntameable && <p className="legend-note">{creature} is untameable.</p>}
          {[...RARITY].reverse().map((b) => <p key={b.label}><span className="swatch" style={{ background: b.color }} />{b.label}</p>)}
          <p><span className="swatch swatch-dashed" />Dashed outline: not tameable at that spot</p>
          <p className="muted small">Rarity uses the same formula as the ARK Wiki spawn maps: spawn chance × spawn frequency for the area.</p>
        </div>
        <p className="source">Source: <a href={source} target="_blank" rel="noreferrer">ARK Wiki spawn map</a></p>
      </aside>
      <MapCanvas backgrounds={region.backgrounds} fit={region.id === 'main' ? null : areaFit(region.backgrounds)} className="mapview-map">
        <SpawnLayer shapes={shapes} />
        {region.markers.filter((m) => markersOn.has(m.id)).map((m) => (
          <PointLayer key={m.id} points={m.parts.flatMap((p) => p.points)} color={colorFor(m, region.markers.indexOf(m) + 3)} radius={5} label={m.name} />
        ))}
      </MapCanvas>
      {idx < 0 && <p className="map-hint">Pick a creature to see where it spawns.</p>}
    </div>
  );
}
