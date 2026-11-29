import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useAsync, useVersion } from '../hooks';
import {
  DIFFICULTIES, DIFFICULTY_LABEL, MAP_NAMES, formatDuration, formatNumber, loadLoot, loadMissions,
  type MapId, type Mission, type Version,
} from '../data';
import { LoadError, Loading, Notice, TypeGlyph, typeLabel } from '../components/Glyphs';
import MapCanvas, { PinLayer } from '../components/MapCanvas';
import { AsaLootView, AseLootView } from '../components/Loot';

export default function Missions() {
  const { map: mapParam, missionId } = useParams();
  const map = mapParam as MapId;
  const { version } = useVersion();
  const data = useAsync(() => loadMissions(map), [map]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');

  if (map !== 'gen1' && map !== 'gen2') return <Navigate to="/missions/gen1" replace />;

  const missions = data.status === 'ready' ? data.data.missions : [];
  const visible = missions.filter((m) => version === 'asa' || !m.asaOnly);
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
        <h1>{MAP_NAMES[map]} missions</h1>
        {version === 'asa' && map === 'gen2' && (
          <Notice tone="warn">The ARK Wiki has no Survival Ascended data for {MAP_NAMES.gen2} yet. Rewards below are from Survival Evolved.</Notice>
        )}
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
            <MissionDetail key={selected.id} map={map} mission={selected} version={version} />
          ) : data.status === 'ready' ? (
            <MissionOverview map={map} missions={visible} />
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

function MissionOverview({ map, missions }: { map: MapId; missions: Mission[] }) {
  const pins = missions.filter((m) => m.lat != null && m.lon != null)
    .map((m) => ({ lat: m.lat!, lon: m.lon!, label: m.name, key: m.id }));
  return (
    <div className="overview">
      <p className="overview-lede">Pick a mission to see its hexagon payout and loot at each difficulty.</p>
      {pins.length > 0 ? (
        <>
          <OverviewMap map={map} pins={pins} />
          <p className="muted small">Mission terminal positions use Survival Evolved coordinates.</p>
        </>
      ) : (
        <p className="muted">Missions on this map start from terminals, so they have no map positions.</p>
      )}
    </div>
  );
}

function OverviewMap({ map, pins }: { map: MapId; pins: { lat: number; lon: number; label: string; key: string }[] }) {
  const [go, setGo] = useState<string | null>(null);
  if (go) return <Navigate to={`/missions/${map}/${go}`} />;
  return (
    <MapCanvas backgroundKey={`${map}-ase`} className="overview-map">
      <PinLayer pins={pins} onSelect={setGo} />
    </MapCanvas>
  );
}

function MissionDetail({ map, mission: m, version }: { map: MapId; mission: Mission; version: Version }) {
  const lootVersion: Version | null = m.hasLoot[version] ? version : m.hasLoot.ase ? 'ase' : m.hasLoot.asa ? 'asa' : null;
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
            <span>{typeLabel(m.type)} mission{m.asaOnly ? ', ASA only' : ''}</span>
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
              <><dt>Location</dt><dd>{m.lat} / {m.lon}{version === 'asa' && <span className="muted small"> (ASE coordinates)</span>}</dd></>
            )}
          </dl>
          {focus && (
            <MapCanvas backgroundKey={`${map}-ase`} focus={focus} compact className="infobox-map">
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
            {lootVersion && lootVersion !== version && (
              <Notice tone="warn">The wiki has no {version.toUpperCase()} loot for this mission. Showing {lootVersion.toUpperCase()}.</Notice>
            )}
            {!lootVersion && <p className="muted">{m.lootNote ?? 'The wiki has no loot table for this mission yet.'}</p>}
            {lootVersion && loot.status === 'loading' && <Loading label="Loading loot" />}
            {loot.status === 'error' && <LoadError error={loot.error} />}
            {lootVersion === 'ase' && loot.status === 'ready' && loot.data.ase && <AseLootView sections={loot.data.ase} />}
            {lootVersion === 'asa' && loot.status === 'ready' && loot.data.asa && <AsaLootView loot={loot.data.asa} />}
          </section>

          <p className="source">
            Source: <a href={m.wikiUrl} target="_blank" rel="noreferrer">{m.name} on the ARK Wiki</a>
          </p>
        </div>
      </div>
    </article>
  );
}
