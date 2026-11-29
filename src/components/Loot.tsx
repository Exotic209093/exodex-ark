import { useId, useState } from 'react';
import { formatPercent, type AsaLoot, type LootEntry, type LootSection, type LootSet, type Range } from '../data';

const COLLAPSE_AT = 20;

const rangeText = (r: Range | null, unit = '') => (r == null ? null : r.min === r.max ? `${r.min}${unit}` : `${r.min}–${r.max}${unit}`);

function entryLabel(e: LootEntry): string {
  const kind = e.blueprint === 'item' ? 'Items, never blueprints' : e.blueprint === 'blueprint' ? 'Blueprints only' : 'Item or blueprint';
  const qty = e.quantity && (e.quantity.max > 1) ? `, stacks of ${rangeText(e.quantity)}` : '';
  return kind + qty;
}

export function AseLootView({ sections }: { sections: LootSection[] }) {
  const [tab, setTab] = useState(() => sections.findIndex((s) => s.difficulty.toLowerCase() === 'alpha'));
  const [filter, setFilter] = useState('');
  const baseId = useId();
  const active = sections[tab < 0 ? 0 : tab];
  const f = filter.trim().toLowerCase();

  return (
    <div className="loot-ase">
      <div className="tabs" role="tablist" aria-label="Difficulty">
        {sections.map((s, i) => {
          const d = s.difficulty.toLowerCase();
          const selected = s === active;
          return (
            <button key={s.difficulty} role="tab" id={`${baseId}-t${i}`} aria-controls={`${baseId}-p`} aria-selected={selected}
              className={`tab diff-${d}`} onClick={() => setTab(i)}>
              {s.difficulty}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${baseId}-p`} aria-labelledby={`${baseId}-t${sections.indexOf(active)}`} className="tabpanel">
        <dl className="loot-summary">
          <div><dt>Loot rolls per clear</dt><dd>{rangeText(active.rolls)}</dd></div>
          {active.quality && <div><dt>Quality multiplier</dt><dd>{rangeText(active.quality, '×')}</dd></div>}
        </dl>
        <label className="sr-only" htmlFor={`${baseId}-f`}>Filter items</label>
        <input id={`${baseId}-f`} className="input loot-filter" placeholder="Filter items in this table" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <p className="muted small">Odds are per roll: the chance the pool is picked, times the entry, times the item. They come from the wiki’s loot weights.</p>
        {active.sets.map((set, i) => <SetBlock key={i} index={i} set={set} filter={f} />)}
      </div>
    </div>
  );
}

function SetBlock({ set, index, filter }: { set: LootSet; index: number; filter: string }) {
  const itemCount = set.entries.reduce((a, e) => a + e.items.length, 0);
  const picks = rangeText(set.entryRolls);
  return (
    <section className="loot-set">
      <h4>
        Pool {index + 1}
        <span className="loot-set-meta">
          Picked on {formatPercent(set.share)} of rolls. Draws {picks} entr{set.entryRolls.max > 1 ? 'ies' : 'y'}{set.unique ? ' with no repeats' : ''}. {itemCount} items.
        </span>
      </h4>
      {set.entries.map((e, i) => <EntryBlock key={i} entry={e} setShare={set.share} filter={filter} />)}
    </section>
  );
}

function EntryBlock({ entry, setShare, filter }: { entry: LootEntry; setShare: number; filter: string }) {
  const [open, setOpen] = useState(false);
  const items = filter ? entry.items.filter((it) => it.name.toLowerCase().includes(filter)) : entry.items;
  if (filter && items.length === 0) return null;
  const long = !filter && items.length > COLLAPSE_AT;
  const shown = long && !open ? items.slice(0, 8) : items;
  return (
    <div className="loot-entry">
      <p className="loot-entry-head">
        <span>{entryLabel(entry)}</span>
        <span className="muted">{formatPercent(entry.share)} of this pool{entry.quality != null ? `, quality ${entry.quality}×` : ''}</span>
      </p>
      <ul className="loot-items">
        {shown.map((it) => (
          <li key={it.name}>
            <span>{it.name}</span>
            <span className="num">{formatPercent(setShare * entry.share * it.share)}</span>
          </li>
        ))}
      </ul>
      {long && (
        <button className="btn-quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Show fewer' : `Show all ${items.length} items`}
        </button>
      )}
    </div>
  );
}

export function AsaLootView({ loot }: { loot: AsaLoot }) {
  return (
    <div className="loot-asa">
      <p className="muted small">The wiki lists Survival Ascended rewards without a per-difficulty split or odds. Higher difficulties give better quality.</p>
      <section className="loot-set">
        <h4>Drops more often here</h4>
        {loot.signature.map((b) => <Bucket key={b.label} label={b.label === 'Featured' ? null : b.label} items={b.items} open />)}
        {loot.alwaysBlueprint.length > 0 && <Bucket label="Always a blueprint" items={loot.alwaysBlueprint} open />}
      </section>
      {loot.common.length > 0 && (
        <section className="loot-set">
          <h4>Shared mission pool<span className="loot-set-meta">Items most missions can drop.</span></h4>
          {loot.common.map((b) => <Bucket key={b.label} label={b.label} items={b.items} />)}
        </section>
      )}
    </div>
  );
}

function Bucket({ label, items, open = false }: { label: string | null; items: string[]; open?: boolean }) {
  if (!label) return <ul className="loot-items loot-items-plain">{items.map((n) => <li key={n}><span>{n}</span></li>)}</ul>;
  return (
    <details className="bucket" open={open}>
      <summary>{label}<span className="count">{items.length}</span></summary>
      <ul className="loot-items loot-items-plain">{items.map((n) => <li key={n}><span>{n}</span></li>)}</ul>
    </details>
  );
}
