import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAsync, useVersion } from '../hooks';
import {
  DIFFICULTIES, DIFFICULTY_LABEL, MAP_SHORT, formatChance, loadIndex, loadItems,
  type ItemIndex, type ItemRow,
} from '../data';
import { LoadError, Loading, Notice } from '../components/Glyphs';

const SUGGESTIONS = ['Tek Rifle', 'Rex Saddle', 'Fabricated Sniper Rifle', 'Riot Chestpiece', 'Electric Prod'];

export default function Home() {
  const [params, setParams] = useSearchParams();
  const item = params.get('item');
  const [query, setQuery] = useState(item ?? '');
  const items = useAsync(loadItems, []);
  const index = useAsync(loadIndex, []);

  const choose = (name: string) => {
    setQuery(name);
    setParams(name ? { item: name } : {}, { replace: false });
  };

  const matches = useMemo(() => {
    if (items.status !== 'ready') return [];
    const q = query.trim().toLowerCase();
    if (!q || q === item?.toLowerCase()) return [];
    const names = Object.keys(items.data.items);
    const starts = names.filter((n) => n.toLowerCase().startsWith(q));
    const contains = names.filter((n) => !n.toLowerCase().startsWith(q) && n.toLowerCase().includes(q));
    return [...starts, ...contains].slice(0, 12);
  }, [items, query, item]);

  return (
    <div className="page home">
      <section className="finder" aria-labelledby="finder-title">
        <h1 id="finder-title" className="finder-title">What are you farming?</h1>
        <p className="finder-lede">Type an item to see which Genesis missions drop it, and how often at Gamma, Beta and Alpha.</p>
        <form className="finder-form" role="search" onSubmit={(e) => { e.preventDefault(); if (matches[0]) choose(matches[0]); }}>
          <label htmlFor="item-q" className="sr-only">Item name</label>
          <input
            id="item-q"
            className="finder-input"
            value={query}
            autoComplete="off"
            placeholder="Item name, like Tek Rifle"
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        {items.status === 'loading' && query && <Loading label="Loading item list" />}
        {items.status === 'error' && <LoadError error={items.error} />}
        {matches.length > 0 && (
          <ul className="suggest" aria-label="Matching items">
            {matches.map((n) => <li key={n}><button onClick={() => choose(n)}>{n}</button></li>)}
          </ul>
        )}
        {!item && !query && (
          <p className="finder-try">
            Try{' '}
            {SUGGESTIONS.map((s, i) => (
              <span key={s}>
                <button className="link-button" onClick={() => choose(s)}>{s}</button>
                {i < SUGGESTIONS.length - 1 ? ', ' : '.'}
              </span>
            ))}
          </p>
        )}
      </section>

      {item && items.status === 'ready' && <ItemResults name={item} index={items.data} />}

      <section className="browse" aria-labelledby="browse-title">
        <h2 id="browse-title">Browse by map</h2>
        <div className="browse-grid">
          {index.status === 'ready' && index.data.maps.map((m) => (
            <article key={m.id} className="browse-map">
              <h3>{m.name}</h3>
              <ul>
                <li><Link to={`/missions/${m.id}`}>Missions</Link><span>{m.missions} missions</span></li>
                <li><Link to={`/resources/${m.id}`}>Resource map</Link><span>{m.resources.map((v) => v.toUpperCase()).join(', ')} data</span></li>
                <li><Link to={`/spawns/${m.id}`}>Creature spawns</Link><span>{m.spawns.map((v) => v.toUpperCase()).join(', ')} data</span></li>
              </ul>
            </article>
          ))}
        </div>
        {index.status === 'ready' && (
          <p className="browse-meta">
            Data imported from the ARK Wiki on {new Date(index.data.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.
          </p>
        )}
      </section>
    </div>
  );
}

function ItemResults({ name, index }: { name: string; index: ItemIndex }) {
  const { version, setVersion } = useVersion();
  const rows = index.items[name];
  if (!rows) return <Notice>No mission lists “{name}” as a reward.</Notice>;
  const v = version === 'asa' ? 1 : 0;
  const mine = rows.filter((r) => r[1] === v);
  const other = rows.length - mine.length;
  const sorted = [...mine].sort(v === 0
    ? (a, b) => b[4] - a[4] || b[3] - a[3] || b[2] - a[2]
    : (a, b) => (b[5] & 2) - (a[5] & 2) || index.missions[a[0]].name.localeCompare(index.missions[b[0]].name));

  return (
    <section className="results" aria-labelledby="results-title">
      <h2 id="results-title">{name}</h2>
      {mine.length === 0 ? (
        <Notice>
          No {version.toUpperCase()} mission rewards list this item.
          {other > 0 && <> It drops in {other} mission{other > 1 ? 's' : ''} on {version === 'asa' ? 'ASE' : 'ASA'}. <button className="link-button" onClick={() => setVersion(version === 'asa' ? 'ase' : 'asa')}>Switch to {version === 'asa' ? 'ASE' : 'ASA'}</button></>}
        </Notice>
      ) : (
        <>
          <p className="results-lede">
            {mine.length} mission{mine.length > 1 ? 's' : ''} on {version.toUpperCase()}.
            {v === 0
              ? ' Percentages are the chance per clear at each difficulty, worked out the same way as the ARK Wiki’s loot tables.'
              : ' The wiki lists ASA rewards without odds. A special drop means the mission drops it more often than usual.'}
          </p>
          <table className="results-table">
            <thead>
              <tr>
                <th scope="col">Mission</th>
                <th scope="col">Map</th>
                {v === 0 ? DIFFICULTIES.map((d) => <th scope="col" key={d} className={`num diff-${d}`}>{DIFFICULTY_LABEL[d]}</th>) : <th scope="col">Drop</th>}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => <ResultRow key={`${r[0]}-${r[1]}`} row={r} index={index} />)}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

function ResultRow({ row, index }: { row: ItemRow; index: ItemIndex }) {
  const m = index.missions[row[0]];
  const bp = row[5] & 1;
  return (
    <tr>
      <th scope="row"><Link to={`/missions/${m.map}/${m.id}`}>{m.name}</Link>{bp ? <span className="tag">Blueprint possible</span> : null}</th>
      <td>{MAP_SHORT[m.map]}</td>
      {row[1] === 0
        ? [row[2], row[3], row[4]].map((x, i) => <td key={i} className="num">{x ? formatChance(x / 10000) : <span className="muted">none</span>}</td>)
        : <td>{row[5] & 2 ? <strong className="featured">Special drop</strong> : 'Common pool'}</td>}
    </tr>
  );
}
