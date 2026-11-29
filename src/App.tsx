import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { VersionContext, useStoredState } from './hooks';
import type { Version } from './data';
import Shell from './components/Shell';
import Home from './pages/Home';
import Missions from './pages/Missions';
import Resources from './pages/Resources';
import Spawns from './pages/Spawns';

const VERSIONS = ['asa', 'ase'] as const;

export default function App() {
  const [version, setVersion] = useStoredState<Version>('exodex.version', 'asa', VERSIONS);
  return (
    <VersionContext.Provider value={{ version, setVersion }}>
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Home />} />
            <Route path="missions/:map/:missionId?" element={<Missions />} />
            <Route path="resources/:map" element={<Resources />} />
            <Route path="spawns/:map" element={<Spawns />} />
            <Route path="missions" element={<Navigate to="/missions/gen1" replace />} />
            <Route path="resources" element={<Navigate to="/resources/gen1" replace />} />
            <Route path="spawns" element={<Navigate to="/spawns/gen1" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </VersionContext.Provider>
  );
}
