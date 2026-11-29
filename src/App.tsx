import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import Shell from './components/Shell';
import Home from './pages/Home';
import Missions from './pages/Missions';
import Resources from './pages/Resources';
import Spawns from './pages/Spawns';

export default function App() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="missions/:map/:missionId?" element={<Missions />} />
          <Route path="resources/:map" element={<Resources />} />
          <Route path="spawns/:map" element={<Spawns />} />
          <Route path="missions" element={<Navigate to="/missions/gen1" replace />} />
          <Route path="resources" element={<Navigate to="/resources/the-island" replace />} />
          <Route path="spawns" element={<Navigate to="/spawns/the-island" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
