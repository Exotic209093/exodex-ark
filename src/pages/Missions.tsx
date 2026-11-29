import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useAsync, useMaps } from '../hooks';
import {
  DIFFICULTIES, DIFFICULTY_LABEL, formatDuration, formatNumber, loadLoot, loadMissions, loadResources,
  type Background, type MapId, type Mission,
} from '../data';
import { LoadError, Loading, TypeGlyph, typeLabel } from '../components/Glyphs';
import MapCanvas, { PinLayer } from '../components/MapCanvas';
import { LootView } from '../components/Loot';

/** The map's main-area backgrounds, for mission location maps. */
function useBackgrounds(map: MapId): Background[] {
  const res = useAsync(() => loadResources(map), [map]);
  return res.status === 'ready' ? res.data.areas[0]?.backgrounds ?? [] : [];
}

export default function Missions() {
  const { map: mapParam, missionId } = useParams();
  const map = mapParam as MapId;
  const maps = useMaps();
  const data = useAsync(() => loadMissions(map), [map]);
  const backgrounds = useBackgrounds(map);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');

  const info = maps?.find((m) => m.id === map);
  if (maps && (!info || info.missions === 0)) return <Navigate to="/missions/gen1" replace />;

  const missions = data.status === 'ready' ? data.data.missions : [];
  const visible = missions;
  const types = [...new Set(visible.map((m) => m.type).filter(Boolean))] as string[];
  const q = query.trim().toLowerCase();
  const filtered = visible.filter((m) =>
    (!type || m.type === type) &&
    (!q || m.name.toLowerCase().includes(q) || m.description?.toLowerCase().includes(q) || m.hostiles.some((h) => h.toLowerCase().includes(q))));
  const groups = groupMissions(filtered);
  const selected = missions.find((m) => m.id === missionId) ?? null;

  return (
    <div className={`page missions${selected ? ' has-selection' : ''}`}>
      <header className="page-head">
        <h1>{info?.name ?? ''} missions</h1>
      </header>

      <div className="missions-body">
        <aside className="mission-list" aria-label="Mission list">
          <div className="list-tools">
            <label className="sr-only" htmlFor="mq">Search missions</label>
            <input id="mq" className="input" placeholder="Search missions or creatures" value={query} onChange={(e) => setQuery(e.target.value)} />
            <label className="sr-only" htmlFor="mt">Mission type</label>
            <select id="mt" className="input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All types</option>
              {types.sort().map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
            </select>
          </div>
          {data.status === 'loading' && <Loading />}
          {data.status === 'error' && <LoadError error={data.error} />}
          {data.status === 'ready' && filtered.length === 0 && <p className="muted pad">No missions match. Clear the search or pick another type.</p>}
          {groups.map(([group, list]) => (
            <section key={group} className="list-group">
              <h2>{group}<span className="count">{list.length}</span></h2>
              <ul>
                {list.map((m) => (
                  <li key={m.id}>
                    <Link to={`/missions/${map}/${m.id}`} className={`list-row${m.id === missionId ? ' active' : ''}`} aria-current={m.id === missionId ? 'page' : undefined}>
                      <TypeGlyph type={m.type} />
                      <span className="list-name">{m.name}</span>
                      {m.hexagons.alpha != null && <span className="list-hex" title="Alpha hexagons">{formatNumber(m.hexagons.alpha)}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </aside>

        <section className="mission-detail" aria-live="polite">
          {selected ? (
            <MissionDetail key={selected.id} map={map} mission={selected} backgrounds={backgrounds} />
          ) : data.status === 'ready' ? (
            <MissionOverview map={map} missions={visible} backgrounds={backgrounds} />
          ) : null}
        </section>
      </div>
    </div>
  );
}

function groupMissions(list: Mission[]): [string, Mission[]][] {
  const groups = new Map<string, Mission[]>();
  for (const m of list) {
    const key = m.biome && m.biome !== 'Genesis Simulation' && m.biome !== 'Genesis Ship mainframe' ? m.biome : typeLabel(m.type);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(m);
  }
  return [...groups];
}

function MissionOverview({ map, missions, backgrounds }: { map: MapId; missions: Mission[]; backgrounds: Background[] }) {
  const pins = useMemo(() => missions.filter((m) => m.lat != null && m.lon != null)
    .map((m) => ({ lat: m.lat!, lon: m.lon!, label: m.name, key: m.id })), [missions]);
  return (
    <div className="overview">
      <p className="overview-lede">Pick a mission to see its hexagon payout and loot at each difficulty.</p>
      {pins.length > 0 ? (
        <OverviewMap map={map} pins={pins} backgrounds={backgrounds} />
      ) : (
        <p className="muted">Missions on this map start from terminals, so they have no map positions.</p>
      )}
    </div>
  );
}

function OverviewMap({ map, pins, backgrounds }: { map: MapId; pins: { lat: number; lon: number; label: string; key: string }[]; backgrounds: Background[] }) {
  const [go, setGo] = useState<string | null>(null);
  if (go) return <Navigate to={`/missions/${map}/${go}`} />;
  return (
    <MapCanvas backgrounds={backgrounds} className="overview-map">
      <PinLayer pins={pins} onSelect={setGo} />
    </MapCanvas>
  );
}

function MissionDetail({ map, mission: m, backgrounds }: { map: MapId; mission: Mission; backgrounds: Background[] }) {
  const loot = useAsync(() => loadLoot(map, m.id), [map, m.id]);
  const [copied, setCopied] = useState(false);
  const command = m.spi ? `cheat spi ${m.spi}` : null;
  const focus = useMemo(() => (m.lat != null && m.lon != null ? { lat: m.lat, lon: m.lon, zoom: 3 } : null), [m.lat, m.lon]);
  const pins = useMemo(() => (focus ? [{ lat: focus.lat, lon: focus.lon, label: m.name, key: m.id, active: true }] : []), [focus, m.name, m.id]);

  const copy = async () => {
    if (!command) return;
    try { await navigator.clipboard.writeText(command); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  };

  const players = m.maxPlayers == null ? null : m.maxPlayers === 1 ? 'Solo' : m.maxPlayers >= 99 ? 'Server cap' : `1–${m.maxPlayers}`;

  return (
    <article className="detail">
      <Link to={`/missions/${map}`} className="back-link">All missions</Link>
      <h2 className="detail-title">{m.name}</h2>

      <div className="detail-layout">
        <aside className="infobox" aria-label="Mission facts">
          <div className="infobox-head">
            <TypeGlyph type={m.type} size={22} />
            <span>{typeLabel(m.type)} mission</span>
          </div>
          <table className="infobox-table">
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Reward</span></th>
                {DIFFICULTIES.map((d) => <th scope="col" key={d} className={`diff-${d}`}>{DIFFICULTY_LABEL[d]}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Hexagons</th>
                {DIFFICULTIES.map((d) => <td key={d} className="hex">{formatNumber(m.hexagons[d]) ?? '–'}</td>)}
              </tr>
              {DIFFICULTIES.some((d) => m.firstBonus[d] != null) && (
                <tr>
                  <th scope="row">First clear</th>
                  {DIFFICULTIES.map((d) => <td key={d}>{m.firstBonus[d] != null ? `+${formatNumber(m.firstBonus[d])}` : '–'}</td>)}
                </tr>
              )}
              {DIFFICULTIES.some((d) => m.timeLimit[d] != null) && (
                <tr>
                  <th scope="row">Time limit</th>
                  {DIFFICULTIES.map((d) => <td key={d}>{formatDuration(m.timeLimit[d]) ?? '–'}</td>)}
                </tr>
              )}
            </tbody>
          </table>
          <dl className="infobox-facts">
            {m.biome && <><dt>Biome</dt><dd>{m.biome}</dd></>}
            {players && <><dt>Players</dt><dd>{players}</dd></>}
            {m.worldBuff && <><dt>World buff</dt><dd>{m.worldBuff}</dd></>}
            {m.lat != null && m.lon != null && (
              <><dt>Location</dt><dd>{m.lat} / {m.lon}</dd></>
            )}
          </dl>
          {focus && (
            <MapCanvas backgrounds={backgrounds} focus={focus} compact className="infobox-map">
              <PinLayer pins={pins} />
            </MapCanvas>
          )}
          {command && (
            <div className="cmd">
              <code>{command}</code>
              <button className="btn-quiet" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
            </div>
          )}
        </aside>

        <div className="detail-main">
          {m.description && <p className="detail-desc">{m.description}</p>}
          {(m.target || m.hostiles.length > 0) && (
            <dl className="facts">
              {m.target && <><dt>Target</dt><dd>{m.target}</dd></>}
              {m.hostiles.length > 0 && <><dt>Hostiles</dt><dd>{m.hostiles.join(', ')}</dd></>}
            </dl>
          )}

          <section className="loot" aria-labelledby="loot-title">
            <h3 id="loot-title">Loot</h3>
            {!m.hasLoot && <p className="muted">{m.lootNote ?? 'The wiki has no loot table for this mission yet.'}</p>}
            {m.hasLoot && loot.status === 'loading' && <Loading label="Loading loot" />}
            {loot.status === 'error' && <LoadError error={loot.error} />}
            {m.hasLoot && loot.status === 'ready' && loot.data.sections && <LootView sections={loot.data.sections} />}
          </section>

          <p className="source">
            Source: <a href={m.wikiUrl} target="_blank" rel="noreferrer">{m.name} on the ARK Wiki</a>
          </p>
        </div>
      </div>
    </article>
  );
}
