import L from 'leaflet';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { clearBackground, getBackground, setBackground } from './bgStore';

// Wiki coordinates are latitude (0 top, 100 bottom) and longitude (0 left, 100 right).
// CRS.Simple has y pointing up, so latitude is negated.
export const toLatLng = (lat: number, lon: number) => L.latLng(-lat, lon);
const BOUNDS = L.latLngBounds([[-100, 0], [0, 100]]);

interface MapCtx { map: L.Map; renderer: L.Canvas }
const Ctx = createContext<MapCtx | null>(null);
export const useLeaflet = () => useContext(Ctx);

interface Props {
  /** Key for the viewer's custom background image, e.g. "gen1-ase". */
  backgroundKey: string;
  children?: ReactNode;
  className?: string;
  /** Initial view; defaults to the full grid. */
  focus?: { lat: number; lon: number; zoom: number } | null;
  compact?: boolean;
}

export default function MapCanvas({ backgroundKey, children, className, focus, compact }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const [ctx, setCtx] = useState<MapCtx | null>(null);
  const [cursor, setCursor] = useState<{ lat: number; lon: number } | null>(null);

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
    map.fitBounds(BOUNDS, { padding: [12, 12] });
    const renderer = L.canvas({ padding: 0.5 });
    drawGrid(map);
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

  return (
    <div className={`mapframe${compact ? ' is-compact' : ''} ${className ?? ''}`}>
      <div ref={el} className="mapcanvas" />
      {ctx && <Ctx.Provider value={ctx}>{children}<BackgroundLayer storeKey={backgroundKey} showControl={!compact} /></Ctx.Provider>}
      {!compact && (
        <div className="map-readout" aria-live="off">
          {cursor ? <>Lat {cursor.lat.toFixed(1)}  Lon {cursor.lon.toFixed(1)}</> : 'Point at the map for coordinates'}
        </div>
      )}
    </div>
  );
}

function drawGrid(map: L.Map) {
  const minor: L.LatLngExpression[][] = [];
  const major: L.LatLngExpression[][] = [];
  for (let v = 0; v <= 100; v += 5) {
    const target = v % 10 === 0 ? major : minor;
    target.push([toLatLng(v, 0), toLatLng(v, 100)]);
    target.push([toLatLng(0, v), toLatLng(100, v)]);
  }
  const pane = map.createPane('grid');
  pane.style.zIndex = '250';
  pane.style.pointerEvents = 'none';
  L.polyline(minor, { pane: 'grid', className: 'grid-minor', interactive: false, weight: 1 }).addTo(map);
  L.polyline(major, { pane: 'grid', className: 'grid-major', interactive: false, weight: 1 }).addTo(map);
  L.rectangle(BOUNDS, { pane: 'grid', className: 'grid-edge', fill: false, interactive: false, weight: 1.5 }).addTo(map);
  for (let v = 10; v < 100; v += 10) {
    L.marker(toLatLng(v, 0), { pane: 'grid', interactive: false, icon: L.divIcon({ className: 'grid-label grid-label-lat', html: String(v), iconSize: [24, 12], iconAnchor: [28, 6] }) }).addTo(map);
    L.marker(toLatLng(0, v), { pane: 'grid', interactive: false, icon: L.divIcon({ className: 'grid-label grid-label-lon', html: String(v), iconSize: [24, 12], iconAnchor: [12, 18] }) }).addTo(map);
  }
}

/** Optional image the viewer supplies, stretched over the 0–100 grid. Never uploaded anywhere. */
function BackgroundLayer({ storeKey, showControl }: { storeKey: string; showControl: boolean }) {
  const ctx = useLeaflet();
  const [url, setUrl] = useState<string | null>(null);
  const [opacity, setOpacity] = useState(0.55);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    let made: string | null = null;
    setUrl(null);
    getBackground(storeKey).then((blob) => {
      if (!live || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [storeKey]);

  useEffect(() => {
    if (!ctx || !url) return;
    const layer = L.imageOverlay(url, BOUNDS, { opacity, className: 'bg-image', interactive: false }).addTo(ctx.map);
    layer.bringToBack();
    return () => { layer.remove(); };
  }, [ctx, url, opacity]);

  if (!showControl) return null;

  const onFile = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Choose an image file.'); return; }
    const saved = await setBackground(storeKey, file);
    if (!saved) setError('Your browser blocked saving the image, so it will be gone after a reload.');
    setUrl((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(file); });
  };

  return (
    <div className="bg-control">
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      {url ? (
        <>
          <label className="bg-opacity">
            <span>Background</span>
            <input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
          </label>
          <button className="btn-quiet" onClick={() => { clearBackground(storeKey); setUrl(null); }}>Remove</button>
        </>
      ) : (
        <button className="btn-quiet" onClick={() => input.current?.click()} title="Use a map image of your own. It stays in this browser.">
          Add your own map image
        </button>
      )}
      {error && <p className="bg-error">{error}</p>}
    </div>
  );
}

/** Circle markers for many points on the shared canvas renderer. */
export function PointLayer({ points, color, radius = 3, label }: { points: [number, number][]; color: string; radius?: number; label?: string }) {
  const ctx = useLeaflet();
  useEffect(() => {
    if (!ctx) return;
    const group = L.layerGroup();
    for (const [lat, lon] of points) {
      const m = L.circleMarker(toLatLng(lat, lon), {
        renderer: ctx.renderer, radius, color: 'rgba(255,255,255,0.55)', weight: 0.8, fillColor: color, fillOpacity: 0.95,
      });
      if (label) m.bindTooltip(`${label}<br>Lat ${lat}  Lon ${lon}`, { direction: 'top', offset: [0, -4] });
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
      m.bindTooltip(p.label, { direction: 'top', offset: [0, -8] });
      if (onSelect) m.on('click', () => onSelect(p.key));
      group.addLayer(m);
    }
    group.addTo(ctx.map);
    return () => { group.remove(); };
  }, [ctx, pins, onSelect]);
  return null;
}

export interface Rect { bounds: [number, number, number, number]; color: string; dashed?: boolean; tooltip?: string }

export function RectLayer({ rects }: { rects: Rect[] }) {
  const ctx = useLeaflet();
  useEffect(() => {
    if (!ctx) return;
    const group = L.layerGroup();
    for (const r of rects) {
      const [lat1, lon1, lat2, lon2] = r.bounds;
      const rect = L.rectangle(L.latLngBounds(toLatLng(lat1, lon1), toLatLng(lat2, lon2)), {
        renderer: ctx.renderer, color: r.color, weight: 1, fillColor: r.color, fillOpacity: 0.45,
        dashArray: r.dashed ? '3 3' : undefined,
      });
      if (r.tooltip) rect.bindTooltip(r.tooltip, { sticky: true });
      group.addLayer(rect);
    }
    group.addTo(ctx.map);
    return () => { group.remove(); };
  }, [ctx, rects]);
  return null;
}
