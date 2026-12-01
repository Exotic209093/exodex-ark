import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useMaps } from '../hooks';
import { HexMark, ToolGlyph } from './Glyphs';

const SECTIONS = [
  { path: 'missions', label: 'Missions' },
  { path: 'resources', label: 'Resource maps' },
  { path: 'spawns', label: 'Creature spawns' },
] as const;
type Section = (typeof SECTIONS)[number]['path'];

export default function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const maps = useMaps();
  const [open, setOpen] = useState(false);
  const [, sectionParam, mapParam] = location.pathname.split('/');
  const section = SECTIONS.find((s) => s.path === sectionParam)?.path ?? null;
  const [lastMap, setLastMap] = useState('the-island');
  const currentMap = section && mapParam ? mapParam : lastMap;

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => { if (section && mapParam) setLastMap(mapParam); }, [section, mapParam]);

  const hasMissions = (id: string) => (maps?.find((m) => m.id === id)?.missions ?? 0) > 0;
  const linkFor = (s: Section) => `/${s}/${s === 'missions' && !hasMissions(currentMap) ? 'gen1' : currentMap}`;
  const pickMap = (id: string) => {
    const target: Section = section === 'missions' && !hasMissions(id) ? 'resources' : section ?? 'resources';
    navigate(`/${target}/${id}`);
  };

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
            <NavLink to="/" end className="rail-link"><ToolGlyph name="finder" />Item finder</NavLink>
            {SECTIONS.map((s) => (
              <NavLink key={s.path} to={linkFor(s.path)} className={() => `rail-link${section === s.path ? ' active' : ''}`}>
                <ToolGlyph name={s.path} />{s.label}
              </NavLink>
            ))}
            <NavLink to="/calculator" className="rail-link"><ToolGlyph name="calculator" />Dino calculator</NavLink>
          </nav>

          <label className="rail-group">
            <span className="rail-legend">Current map</span>
            <select className="input" value={currentMap} onChange={(e) => pickMap(e.target.value)} disabled={!maps}>
              {(maps ?? []).map((m) => (
                <option key={m.id} value={m.id}>{m.name}{section === 'missions' && !m.missions ? ' (no missions)' : ''}</option>
              ))}
            </select>
          </label>

          <footer className="rail-foot">
            <p>All data is for ARK: Survival Evolved.</p>
            <p>
              Data from the <a href="https://ark.wiki.gg/" target="_blank" rel="noreferrer">ARK Wiki</a> contributors,
              under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>.
            </p>
            <p>Map images © Studio Wildcard. Fan-made and not affiliated with Studio Wildcard.</p>
          </footer>
        </div>
      </header>
      <main className="stage" id="main">
        <Outlet />
      </main>
    </div>
  );
}
