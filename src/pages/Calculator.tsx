import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAsync, useStoredState } from '../hooks';
import { loadCreatures, type CreatureData } from '../data';
import { LoadError, Loading } from '../components/Glyphs';
import {
  DEFAULT_IMPRINT, OFFICIAL, SINGLEPLAYER, STAT, formatStat, parseStat, solveWild, statValue,
  type CalcSpecies, type Creature, type Origin,
} from '../statCalc';

const STAT_NAMES: Record<number, string> = {
  0: 'Health', 1: 'Stamina', 2: 'Torpidity', 3: 'Oxygen', 4: 'Food', 7: 'Weight', 8: 'Melee Damage', 9: 'Movement Speed',
};
const ORIGINS = ['wild', 'tamed', 'bred'] as const;
const MODES = ['points', 'values'] as const;
const SERVERS = ['official', 'singleplayer'] as const;
type Mode = (typeof MODES)[number];

/** Per-stat inputs, keyed by stat index. Kept as text so fields can be blank while typing. */
type Inputs = Record<number, { wild: string; dom: string; value: string; add: string }>;
const emptyRow = { wild: '', dom: '', value: '', add: '' };
const toInt = (s: string) => { const n = Math.floor(Number(s)); return Number.isFinite(n) && n > 0 ? n : 0; };
const clampPct = (s: string) => { const n = Number(s); return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) / 100 : 0; };

export default function Calculator() {
  const data = useAsync(loadCreatures, []);
  const [params, setParams] = useSearchParams();
  const id = params.get('dino') ?? 'rex';

  if (data.status === 'loading') return <div className="page"><Loading /></div>;
  if (data.status === 'error') return <div className="page"><LoadError error={data.error} /></div>;
  const creatures = data.data.creatures;
  const species = creatures.find((c) => c.id === id) ?? creatures.find((c) => c.id === 'rex') ?? creatures[0];

  return (
    <div className="page calc">
      <header className="page-head">
        <h1>Dino stat calculator</h1>
        <p className="page-lede">Enter a creature’s stats as level points or as the values you see in game, then plan where its next level-ups go. ARK: Survival Evolved maths, official settings by default.</p>
      </header>
      <CreaturePicker creatures={creatures} current={species} onPick={(c) => setParams({ dino: c.id }, { replace: true })} />
      <CalcBody key={species.id} species={species} />
      <p className="source">
        Creature stat values from <a href={data.data.source.url} target="_blank" rel="noreferrer">{data.data.source.name}</a> ({data.data.license}), game data {data.data.version}.
      </p>
    </div>
  );
}

function CreaturePicker({ creatures, current, onPick }: { creatures: CreatureData[]; current: CreatureData; onPick: (c: CreatureData) => void }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const q = query.trim().toLowerCase();
  const matches = q ? creatures.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 12) : [];
  return (
    <div className="calc-picker">
      <label htmlFor="dino-q" className="calc-label">Creature</label>
      <div className="picker">
        <input
          id="dino-q"
          className="input picker-input"
          value={open ? query : current.name}
          placeholder="Search creatures"
          autoComplete="off"
          onFocus={() => { setOpen(true); setQuery(''); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && matches[0]) { onPick(matches[0]); setOpen(false); (e.target as HTMLInputElement).blur(); } }}
        />
        {open && matches.length > 0 && (
          <ul className="picker-list" role="listbox">
            {matches.map((c) => (
              <li key={c.id}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(c); setOpen(false); }}>{c.name}</button></li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function CalcBody({ species }: { species: CreatureData }) {
  const [origin, setOrigin] = useStoredState<Origin>('exodex.calc.origin', 'tamed', ORIGINS);
  const [mode, setMode] = useStoredState<Mode>('exodex.calc.mode', 'points', MODES);
  const [serverId, setServerId] = useStoredState<(typeof SERVERS)[number]>('exodex.calc.server', 'official', SERVERS);
  const [te, setTe] = useState('100');
  const [imprint, setImprint] = useState('100');
  const [target, setTarget] = useState('');
  const [inputs, setInputs] = useState<Inputs>({});

  const server = serverId === 'official' ? OFFICIAL : SINGLEPLAYER;
  const calcSpecies: CalcSpecies = { stats: species.stats, tbhm: species.tbhm, imprint: species.imprint ?? DEFAULT_IMPRINT, flyer: species.flyer };
  const creature: Creature = { origin, te: clampPct(te), imprint: clampPct(imprint) };
  const tamed = origin !== 'wild';
  const stats = species.shown.filter((s) => s !== STAT.torpidity);
  const showTorpor = mode === 'values' && species.shown.includes(STAT.torpidity);

  const set = (s: number, key: keyof Inputs[number], v: string) =>
    setInputs((prev) => ({ ...prev, [s]: { ...(prev[s] ?? emptyRow), [key]: v } }));

  const rows = useMemo(() => stats.map((s) => {
    const row = inputs[s] ?? emptyRow;
    const dom = tamed ? toInt(row.dom) : 0;
    const add = tamed ? toInt(row.add) : 0;
    let wild: number | null;
    let current: number | null;
    let exact = true;
    if (mode === 'points') {
      wild = toInt(row.wild);
      current = statValue(calcSpecies, s, wild, dom, creature, server);
    } else {
      const v = parseStat(s, row.value);
      if (v == null) { wild = null; current = null; }
      else {
        const solved = solveWild(calcSpecies, s, v, dom, creature, server);
        wild = solved.points; exact = solved.exact; current = v;
      }
    }
    const planned = wild != null && tamed ? statValue(calcSpecies, s, wild, dom + add, creature, server) : null;
    const canLevel = tamed && !(s === STAT.speed && species.flyer);
    return { s, row, wild, dom, add, current, planned, exact, canLevel };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [inputs, mode, origin, te, imprint, serverId, species]);

  const wildSum = rows.reduce((a, r) => a + (r.wild ?? 0), 0);
  const domSum = rows.reduce((a, r) => a + r.dom, 0);
  const addSum = rows.reduce((a, r) => a + r.add, 0);
  const level = 1 + wildSum + domSum;
  const targetLevel = toInt(target);

  // Torpidity has no level-ups and takes one point per wild level, so it gives the true wild level.
  const torporRow = inputs[STAT.torpidity] ?? emptyRow;
  const torporValue = showTorpor ? parseStat(STAT.torpidity, torporRow.value) : null;
  const torporSolve = torporValue != null ? solveWild(calcSpecies, STAT.torpidity, torporValue, 0, creature, server) : null;

  return (
    <>
      <section className="calc-setup" aria-label="Creature setup">
        <fieldset className="calc-field">
          <legend className="calc-label">Creature is</legend>
          <div className="segmented">
            {ORIGINS.map((o) => <button key={o} type="button" aria-pressed={origin === o} onClick={() => setOrigin(o)}>{o === 'wild' ? 'Wild' : o === 'tamed' ? 'Tamed' : 'Bred'}</button>)}
          </div>
        </fieldset>
        {origin === 'tamed' && (
          <label className="calc-field">
            <span className="calc-label">Taming effectiveness</span>
            <span className="unit-input"><input className="input" inputMode="decimal" value={te} onChange={(e) => setTe(e.target.value)} /><span>%</span></span>
          </label>
        )}
        {origin === 'bred' && (
          <label className="calc-field">
            <span className="calc-label">Imprinting</span>
            <span className="unit-input"><input className="input" inputMode="decimal" value={imprint} onChange={(e) => setImprint(e.target.value)} /><span>%</span></span>
          </label>
        )}
        <fieldset className="calc-field">
          <legend className="calc-label">I know its</legend>
          <div className="segmented">
            <button type="button" aria-pressed={mode === 'points'} onClick={() => setMode('points')}>Stat points</button>
            <button type="button" aria-pressed={mode === 'values'} onClick={() => setMode('values')}>Stat values</button>
          </div>
        </fieldset>
        <fieldset className="calc-field">
          <legend className="calc-label">Server</legend>
          <div className="segmented">
            <button type="button" aria-pressed={serverId === 'official'} onClick={() => setServerId('official')}>Official</button>
            <button type="button" aria-pressed={serverId === 'singleplayer'} onClick={() => setServerId('singleplayer')} title="Single player with the in-game Singleplayer Settings option on">Single player</button>
          </div>
        </fieldset>
      </section>

      <table className="calc-table">
        <thead>
          <tr>
            <th scope="col">Stat</th>
            <th scope="col" className="num">Wild points</th>
            {tamed && <th scope="col" className="num">Level-ups</th>}
            <th scope="col" className="num">{mode === 'values' ? 'In-game value' : 'Value'}</th>
            {tamed && <th scope="col" className="num calc-plan">Add points</th>}
            {tamed && <th scope="col" className="num calc-plan">After</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.s}>
              <th scope="row">{STAT_NAMES[r.s]}</th>
              <td className="num">
                {mode === 'points'
                  ? <NumInput label={`${STAT_NAMES[r.s]} wild points`} value={r.row.wild} onChange={(v) => set(r.s, 'wild', v)} />
                  : <span className={r.exact ? '' : 'calc-warn'} title={r.exact ? undefined : 'No whole number of points gives this value. Check taming effectiveness, imprinting and level-ups.'}>
                      {r.wild ?? '–'}{!r.exact && r.wild != null ? ' ?' : ''}
                    </span>}
              </td>
              {tamed && (
                <td className="num">
                  {r.canLevel
                    ? <NumInput label={`${STAT_NAMES[r.s]} level-ups`} value={r.row.dom} onChange={(v) => set(r.s, 'dom', v)} />
                    : <span className="muted" title="Flyers can't level movement speed on ASE">–</span>}
                </td>
              )}
              <td className="num">
                {mode === 'values'
                  ? <input className="input num-input value-input" inputMode="decimal" aria-label={`${STAT_NAMES[r.s]} value`} placeholder={r.s === STAT.melee || r.s === STAT.speed ? '%' : ''} value={r.row.value} onChange={(e) => set(r.s, 'value', e.target.value)} />
                  : <strong>{formatStat(r.s, r.current)}</strong>}
              </td>
              {tamed && (
                <td className="num calc-plan">
                  {r.canLevel ? <NumInput label={`${STAT_NAMES[r.s]} points to add`} value={r.row.add} onChange={(v) => set(r.s, 'add', v)} /> : <span className="muted">–</span>}
                </td>
              )}
              {tamed && (
                <td className="num calc-plan">
                  <strong>{formatStat(r.s, r.planned)}</strong>
                  {r.add > 0 && r.planned != null && r.current != null && <span className="calc-delta">+{formatStat(r.s, r.planned - r.current)}</span>}
                </td>
              )}
            </tr>
          ))}
          {showTorpor && (
            <tr className="calc-torpor">
              <th scope="row">Torpidity</th>
              <td className="num">{torporSolve?.points ?? '–'}</td>
              {tamed && <td className="num"><span className="muted">–</span></td>}
              <td className="num">
                <input className="input num-input value-input" inputMode="decimal" aria-label="Torpidity value" value={torporRow.value} onChange={(e) => set(STAT.torpidity, 'value', e.target.value)} />
              </td>
              {tamed && <td colSpan={2} className="muted small">Optional. Gives the true wild level.</td>}
            </tr>
          )}
        </tbody>
      </table>

      <section className="calc-summary" aria-label="Level summary">
        <dl>
          <div><dt>Level now</dt><dd>{level}</dd></div>
          <div><dt>Wild points</dt><dd>{wildSum}</dd></div>
          {tamed && <div><dt>Level-ups</dt><dd>{domSum}</dd></div>}
          {tamed && <div><dt>Level after plan</dt><dd>{level + addSum}</dd></div>}
          {torporSolve?.points != null && (
            <div>
              <dt>Wild level from torpidity</dt>
              <dd>
                {torporSolve.points + 1}
                {torporSolve.points > wildSum && <span className="muted small"> ({torporSolve.points - wildSum} wild points not entered above)</span>}
                {torporSolve.points < wildSum && <span className="calc-warn small"> (fewer than the wild points above; check the values)</span>}
              </dd>
            </div>
          )}
        </dl>
        {tamed && (
          <label className="calc-field calc-target">
            <span className="calc-label">Target level (optional)</span>
            <input className="input" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="e.g. 450" />
            {targetLevel > 0 && (
              <span className={level + addSum > targetLevel ? 'calc-warn' : 'muted'}>
                {targetLevel - level - addSum >= 0 ? `${targetLevel - level - addSum} points left to place` : `${level + addSum - targetLevel} points over the target`}
              </span>
            )}
          </label>
        )}
        <button type="button" className="btn-quiet" onClick={() => { setInputs({}); setTarget(''); }}>Clear stats</button>
      </section>
      {mode === 'values' && rows.some((r) => !r.exact) && (
        <p className="calc-note">A <span className="calc-warn">?</span> means no whole number of points gives that value. Check the taming effectiveness, imprinting, level-ups and server setting.</p>
      )}
    </>
  );
}

function NumInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <input className="input num-input" inputMode="numeric" aria-label={label} value={value} placeholder="0"
      onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))} />
  );
}
