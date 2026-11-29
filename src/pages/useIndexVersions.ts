import { useAsync } from '../hooks';
import { loadIndex, type MapId, type Version } from '../data';

/** Which game versions the importer produced for a map feature; null while loading. */
export function useIndexVersions(map: MapId, feature: 'spawns' | 'resources'): Version[] | null {
  const index = useAsync(loadIndex, []);
  if (index.status === 'error') return [];
  if (index.status !== 'ready') return null;
  return index.data.maps.find((m) => m.id === map)?.[feature] ?? [];
}
