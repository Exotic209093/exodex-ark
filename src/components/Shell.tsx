import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useVersion } from '../hooks';
import { MAP_NAMES, type MapId, type Version } from '../data';
import { HexMark } from './Glyphs';

const SECTIONS = [
  { path: 'missions', label: 'Missions' },
  { path: 'resources', label: 'Resource maps' },
  { path: 'spawns', label: 'Creature spawns' },
] as const;

export default function Shell() {
  const { version, setVersion } = useVersion();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [, section, mapParam] = location.pathname.split('/');
  const currentMap: MapId = mapParam === 'gen2' ? 'gen2' : 'gen1';
  const inSection = SECTIONS.some((s) => s.path === section);

  useEffect(() => setOpen(false), [location.pathname]);

  const pickMap = (map: MapId) => navigate(`/${inSection ? section : 'missions'}/${map}`);

  return (
    <div className="shell">
      <header className="rail">
        <div className="rail-top">
          <NavLink to="/" className="brand" aria-label="ExoDex Ark home">
            <HexMark />
            <span>ExoDex<span className="brand-sub">Ark</span></span>
          </NavLink>
          <button className="rail-menu" aria-expanded={open} aria-controls="rail-body" onClick={() => setOpen(!open)}>
            {open ? 'Close' : 'Menu'}
          </button>
        </div>
        <div id="rail-body" className={`rail-body${open ? ' is-open' : ''}`}>
          <nav aria-label="Sections">
            <NavLink to="/" end className="rail-link">Item finder</NavLink>
            {SECTIONS.map((s) => (
              <NavLink key={s.path} to={`/${s.path}/${currentMap}`} className={() => `rail-link${section === s.path ? ' active' : ''}`}>
                {s.label}
              </NavLink>
            ))}
          </nav>

          <fieldset className="rail-group">
            <legend>Map</legend>
            <div className="segmented segmented-stack">
              {(['gen1', 'gen2'] as MapId[]).map((m) => (
                <button key={m} aria-pressed={inSection && currentMap === m} onClick={() => pickMap(m)}>
                  {MAP_NAMES[m]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="rail-group">
            <legend>Game version</legend>
            <div className="segmented">
              {(['asa', 'ase'] as Version[]).map((v) => (
                <button key={v} aria-pressed={version === v} onClick={() => setVersion(v)} title={v === 'asa' ? 'ARK: Survival Ascended' : 'ARK: Survival Evolved'}>
                  {v.toUpperCase()}
                </button>
              ))}
            </div>
            <p className="rail-hint">{version === 'asa' ? 'Survival Ascended' : 'Survival Evolved'}</p>
          </fieldset>

          <footer className="rail-foot">
            <p>
              Data from the <a href="https://ark.wiki.gg/" target="_blank" rel="noreferrer">ARK Wiki</a> contributors,
              under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>.
            </p>
            <p>Fan-made. Not affiliated with Studio Wildcard.</p>
          </footer>
        </div>
      </header>
      <main className="stage" id="main">
        <Outlet />
      </main>
    </div>
  );
}
