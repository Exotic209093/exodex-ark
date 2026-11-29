// Mission loot, laid out like the ARK Wiki: difficulty tabs, then an Overview
// (special drops + common drops by category) and a Details tab (raw pools).
import { useId, useState } from 'react';
import { useStoredState } from '../hooks';
import {
  formatChance, formatPercent,
  type Chance, type LootEntry, type LootSection, type Range,
} from '../data';

const DIFFS = ['gamma', 'beta', 'alpha'] as const;
const VIEWS = ['overview', 'details'] as const;
type View = (typeof VIEWS)[number];

const rangeText = (r: Range | null, unit = '') => (r == null ? null : r.min === r.max ? `${r.min}${unit}` : `${r.min}–${r.max}${unit}`);

export function LootView({ sections }: { sections: LootSection[] }) {
  const [diff, setDiff] = useStoredState<(typeof DIFFS)[number]>('exodex.difficulty', 'alpha', DIFFS);
  const [view, setView] = useStoredState<View>('exodex.lootView', 'overview', VIEWS);
  const id = useId();
  const active = sections.find((s) => s.difficulty.toLowerCase() === diff) ?? sections[sections.length - 1];

  return (
    <div className="lootbox">
      <div className="tabs" role="tablist" aria-label="Difficulty">
        {sections.map((s) => {
          const d = s.difficulty.toLowerCase() as (typeof DIFFS)[number];
          return (
            <button key={d} role="tab" aria-selected={s === active} aria-controls={`${id}-panel`}
              className={`tab diff-${d}`} onClick={() => setDiff(d)}>
              {s.difficulty}
            </button>
          );
        })}
      </div>
      <div className="subtabs" role="tablist" aria-label="Loot view">
        {VIEWS.map((v) => (
          <button key={v} role="tab" aria-selected={view === v} aria-controls={`${id}-panel`}
            className="subtab" onClick={() => setView(v)}>
            {v === 'overview' ? 'Overview' : 'Details'}
          </button>
        ))}
      </div>
      <div className="lootbox-body" role="tabpanel" id={`${id}-panel`}>
        {view === 'overview' ? <Overview section={active} /> : <Details section={active} />}
      </div>
    </div>
  );
}

function Overview({ section }: { section: LootSection }) {
  const { special, bumped, common, itemsPerClear } = section.overview;
  return (
    <>
      <p className="loot-intro">
        On average {itemsPerClear} item{itemsPerClear === 1 ? '' : 's'} per clear
        {section.quality && <>, quality {rangeText(section.quality, '×')}</>}.
      </p>
      {(special.length > 0 || bumped.length > 0) && (
        <>
          <h4 className="loot-heading">Special drops:</h4>
          {special.length > 0 && (
            <>
              <p>The following items do not usually drop in missions of this type:</p>
              <ChanceList items={special} />
            </>
          )}
          {bumped.length > 0 && (
            <>
              <p>The following items drop more often than in other missions of this type, with the following percentage chances:</p>
              <ChanceList items={bumped} />
            </>
          )}
        </>
      )}
      {common.length > 0 && (
        <>
          <h4 className="loot-heading">Commonly found elsewhere:</h4>
          <p>The following items drop also in most other missions on the map with the following percentage chances:</p>
          {common.map((g) => g.label ? (
            <details key={g.label} className="loot-group">
              <summary><strong>{g.label}</strong> <em>(chance overall {formatChance(g.chance)})</em></summary>
              <ChanceList items={g.items} />
            </details>
          ) : <ChanceList key="all" items={g.items} />)}
        </>
      )}
    </>
  );
}

function ChanceList({ items }: { items: Chance[] }) {
  return (
    <ul className="chance-list">
      {items.map((it) => (
        <li key={it.name}><span className="chance">{formatChance(it.chance)}</span> {it.name}</li>
      ))}
    </ul>
  );
}

function entryLabel(e: LootEntry): string {
  const kind = e.blueprint === 'item' ? 'items, never blueprints' : e.blueprint === 'blueprint' ? 'blueprints only' : 'item or blueprint';
  const qty = e.quantity && e.quantity.max > 1 ? `, ${rangeText(e.quantity)} per stack` : '';
  return kind + qty;
}

function Details({ section }: { section: LootSection }) {
  return (
    <>
      <p className="loot-intro">
        {rangeText(section.rolls)} roll{section.rolls.max === 1 ? '' : 's'} per clear
        {section.quality && <>, quality {rangeText(section.quality, '×')}</>}.
        {' '}{section.sets.length} item set{section.sets.length === 1 ? '' : 's'}:
      </p>
      {section.sets.map((set, i) => (
        <div key={i} className="detail-set">
          <h4 className="loot-heading">
            {formatPercent(set.share)} chance: {set.name}
          </h4>
          <p className="muted small">
            Picks {rangeText(set.entryRolls)} entr{set.entryRolls.max > 1 ? 'ies' : 'y'}
            {set.unique ? ', each only once' : ''}.
          </p>
          {set.entries.map((e, j) => <DetailEntry key={j} entry={e} />)}
        </div>
      ))}
    </>
  );
}

function DetailEntry({ entry }: { entry: LootEntry }) {
  const [open, setOpen] = useState(entry.items.length <= 20);
  return (
    <details className="loot-group" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>
        <strong>{formatPercent(entry.share)}</strong> {entryLabel(entry)}
        {entry.quality != null && <>, quality {entry.quality}×</>}
        <span className="muted"> ({entry.items.length} item{entry.items.length === 1 ? '' : 's'} in this sub-pool)</span>
      </summary>
      {open && (
        <ul className="chance-list">
          {entry.items.map((it) => <li key={it.name}><span className="chance">{formatPercent(it.share)}</span> {it.name}</li>)}
        </ul>
      )}
    </details>
  );
}
