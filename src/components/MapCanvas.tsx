import L from 'leaflet';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { assetUrl, type Background, type Point } from '../data';

// Wiki coordinates are latitude (0 top, 100 bottom) and longitude (0 left, 100 right).
// CRS.Simple has y pointing up, so latitude is negated.
export const toLatLng = (lat: number, lon: number) => L.latLng(-lat, lon);
const BOUNDS = L.latLngBounds([[-100, 0], [0, 100]]);

interface MapCtx { map: L.Map; renderer: L.Canvas }
const Ctx = createContext<MapCtx | null>(null);
export const useLeaflet = () => useContext(Ctx);

interface Props {
  /** Map images from the wiki; the first is shown by default. */
  backgrounds: Background[];
  children?: ReactNode;
  className?: string;
  /** Initial view; defaults to the full map. */
  focus?: { lat: number; lon: number; zoom: number } | null;
  /** Initial view as [[lat1, lon1], [lat2, lon2]], e.g. a Fjordur realm. */
  fit?: [[number, number], [number, number]] | null;
  compact?: boolean;
}

/** The smallest background, which for a sub-area (a realm) frames just that area. */
export function areaFit(backgrounds: Background[]): Props['fit'] {
  const size = (b: Background) => Math.abs((b.bounds[1][0] - b.bounds[0][0]) * (b.bounds[1][1] - b.bounds[0][1]));
  const smallest = [...backgrounds].sort((a, b) => size(a) - size(b))[0];
  return smallest && size(smallest) < 9000 ? smallest.bounds : null;
}

export default function MapCanvas({ backgrounds, children, className, focus, fit, compact }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const [ctx, setCtx] = useState<MapCtx | null>(null);
  const [cursor, setCursor] = useState<{ lat: number; lon: number } | null>(null);
  const [bgId, setBgId] = useState<string | null>(null);
  const [grid, setGrid] = useState(false);
  const bg = backgrounds.find((b) => b.id === bgId) ?? backgrounds[0] ?? null;

  useEffect(() => {
    if (!el.current) return;
    const map = L.map(el.current, {
      crs: L.CRS.Simple,
      minZoom: compact ? 0 : 1,
      maxZoom: 7,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      attributionControl: false,
      maxBounds: BOUNDS.pad(0.15),
      maxBoundsViscosity: 0.8,
      zoomControl: !compact,
      scrollWheelZoom: !compact,
    });
    map.fitBounds(BOUNDS, { padding: [8, 8] });
    const renderer = L.canvas({ padding: 0.5 });
    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      const lat = -e.latlng.lat;
      const lon = e.latlng.lng;
      setCursor(lat >= 0 && lat <= 100 && lon >= 0 && lon <= 100 ? { lat, lon } : null);
    });
    map.on('mouseout', () => setCursor(null));
    setCtx({ map, renderer });
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el.current);
    return () => { ro.disconnect(); map.remove(); setCtx(null); };
  }, [compact]);

  useEffect(() => {
    if (ctx && focus) ctx.map.setView(toLatLng(focus.lat, focus.lon), focus.zoom);
  }, [ctx, focus?.lat, focus?.lon, focus?.zoom]);

  const fitKey = fit ? fit.flat().join(',') : '';
  useEffect(() => {
    if (!ctx || !fit) return;
    ctx.map.fitBounds(L.latLngBounds(toLatLng(fit[0][0], fit[0][1]), toLatLng(fit[1][0], fit[1][1])), { padding: [8, 8] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, fitKey]);

  // Map image.
  useEffect(() => {
    if (!ctx || !bg) return;
    const [[lat1, lon1], [lat2, lon2]] = bg.bounds;
    const layer = L.imageOverlay(assetUrl(bg.src), L.latLngBounds(toLatLng(lat1, lon1), toLatLng(lat2, lon2)), {
      className: 'map-image', interactive: false,
    }).addTo(ctx.map);
    layer.bringToBack();
    return () => { layer.remove(); };
  }, [ctx, bg?.src, bg?.bounds]);

  // Coordinate grid: always when there is no image, optional over an image.
  useEffect(() => {
    if (!ctx || (bg && !grid)) return;
    const layer = gridLayer();
    layer.addTo(ctx.map);
    return () => { layer.remove(); };
  }, [ctx, bg, grid]);

  return (
    <div className={`mapframe${compact ? ' is-compact' : ''} ${className ?? ''}`}>
      <div ref={el} className="mapcanvas" />
      {ctx && <Ctx.Provider value={ctx}>{children}</Ctx.Provider>}
      {!compact && (
        <>
          <div className="map-controls">
            {backgrounds.length > 1 && (
              <div className="segmented" role="group" aria-label="Map style">
                {backgrounds.map((b) => (
                  <button key={b.id} aria-pressed={b === bg} onClick={() => setBgId(b.id)}>{b.label}</button>
                ))}
              </div>
            )}
            {bg && (
              <label className="map-toggle">
                <input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} /> Grid
              </label>
            )}
          </div>
          <div className="map-readout" aria-live="off">
            {cursor ? <>Lat {cursor.lat.toFixed(1)}  Lon {cursor.lon.toFixed(1)}</> : 'Point at the map for coordinates'}
          </div>
        </>
      )}
    </div>
  );
}

function gridLayer(): L.LayerGroup {
  const group = L.layerGroup();
  const minor: L.LatLngExpression[][] = [];
  const major: L.LatLngExpression[][] = [];
  for (let v = 0; v <= 100; v += 5) {
    const target = v % 10 === 0 ? major : minor;
    target.push([toLatLng(v, 0), toLatLng(v, 100)]);
    target.push([toLatLng(0, v), toLatLng(100, v)]);
  }
  group.addLayer(L.polyline(minor, { className: 'grid-minor', interactive: false, weight: 1 }));
  group.addLayer(L.polyline(major, { className: 'grid-major', interactive: false, weight: 1 }));
  for (let v = 10; v < 100; v += 10) {
    group.addLayer(L.marker(toLatLng(v, 0), { interactive: false, icon: L.divIcon({ className: 'grid-label', html: String(v), iconSize: [24, 12], iconAnchor: [28, 6] }) }));
    group.addLayer(L.marker(toLatLng(0, v), { interactive: false, icon: L.divIcon({ className: 'grid-label', html: String(v), iconSize: [24, 12], iconAnchor: [12, 18] }) }));
  }
  return group;
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Circle markers for many points on the shared canvas renderer. */
export function PointLayer({ points, color, radius = 3.5, label }: { points: Point[]; color: string; radius?: number; label?: string }) {
  const ctx = useLeaflet();
  useEffect(() => {
    if (!ctx) return;
    const group = L.layerGroup();
    for (const [lat, lon, name] of points) {
      const m = L.circleMarker(toLatLng(lat, lon), {
        renderer: ctx.renderer, radius, color: 'rgba(0,0,0,0.75)', weight: 1, fillColor: color, fillOpacity: 1,
      });
      const title = name ?? label;
      if (title) m.bindTooltip(`${escapeHtml(title)}<br>Lat ${lat}  Lon ${lon}`, { direction: 'top', offset: [0, -4] });
      group.addLayer(m);
    }
    group.addTo(ctx.map);
    return () => { group.remove(); };
  }, [ctx, points, color, radius, label]);
  return null;
}

export interface Pin { lat: number; lon: number; label: string; key: string; active?: boolean }

/** Hexagon pins for missions. */
export function PinLayer({ pins, onSelect }: { pins: Pin[]; onSelect?: (key: string) => void }) {
  const ctx = useLeaflet();
  useEffect(() => {
    if (!ctx) return;
    const group = L.layerGroup();
    for (const p of pins) {
      const icon = L.divIcon({
        className: `pin${p.active ? ' is-active' : ''}`,
        html: '<svg viewBox="0 0 24 24"><polygon points="12,2 21,7 21,17 12,22 3,17 3,7"/></svg>',
        iconSize: p.active ? [26, 26] : [16, 16],
      });
      const m = L.marker(toLatLng(p.lat, p.lon), { icon, title: p.label, keyboard: !!onSelect, zIndexOffset: p.active ? 1000 : 0 });
      m.bindTooltip(escapeHtml(p.label), { direction: 'top', offset: [0, -8] });
      if (onSelect) m.on('click', () => onSelect(p.key));
      group.addLayer(m);
    }
    group.addTo(ctx.map);
    return () => { group.remove(); };
  }, [ctx, pins, onSelect]);
  return null;
}

/** A spawn shape: a rectangle [lat1, lon1, lat2, lon2] or a point [lat, lon]. */
export interface SpawnShape { bounds: [number, number, number, number] | [number, number]; color: string; dashed?: boolean; tooltip?: string }

export function SpawnLayer({ shapes }: { shapes: SpawnShape[] }) {
  const ctx = useLeaflet();
  useEffect(() => {
    if (!ctx) return;
    const group = L.layerGroup();
    for (const s of shapes) {
      const style = {
        renderer: ctx.renderer, color: s.color, weight: 2, opacity: 0.9, fillColor: s.color, fillOpacity: 0.55,
        dashArray: s.dashed ? '4 3' : undefined,
      };
      const b = s.bounds;
      const layer = b.length === 4
        ? L.rectangle(L.latLngBounds(toLatLng(b[0], b[1]), toLatLng(b[2], b[3])), style)
        : L.circleMarker(toLatLng(b[0], b[1]), { ...style, radius: 6, color: '#000', weight: 1 });
      if (s.tooltip) layer.bindTooltip(escapeHtml(s.tooltip).replace(/\n/g, '<br>'), { sticky: true });
      group.addLayer(layer);
    }
    group.addTo(ctx.map);
    return () => { group.remove(); };
  }, [ctx, shapes]);
  return null;
}
