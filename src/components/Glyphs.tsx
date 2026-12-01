// Original line glyphs for mission types. Drawn here, not taken from the game.
import type { ReactNode } from 'react';

export function HexMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="hexmark">
      <polygon points="12,1.5 21.5,7 21.5,17 12,22.5 2.5,17 2.5,7" />
    </svg>
  );
}

const PATHS: Record<string, ReactNode> = {
  race: <path d="M6 21V4m0 0h11l-2 4 2 4H6" />,
  hunt: <><circle cx="12" cy="12" r="7" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></>,
  gauntlet: <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />,
  escort: <><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></>,
  retrieve: <><path d="M12 3l3 6 6 .8-4.5 4.2 1.1 6L12 17l-5.6 3 1.1-6L3 9.8 9 9z" /></>,
  gather: <><path d="M5 9h14l-1.5 11h-11z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></>,
  fishing: <><path d="M7 3v9a5 5 0 0 0 10 0" /><path d="M17 12l-2-2" /></>,
  basketball: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c-3 3-3 13 0 16M12 4c3 3 3 13 0 16" /></>,
  boss: <><path d="M4 18l2-10 4 4 2-7 2 7 4-4 2 10z" /></>,
  glitch: <><path d="M4 7h7M14 7h6M4 12h4M11 12h9M4 17h10M17 17h3" /></>,
  outpost: <><path d="M4 20V9l4-3 4 3 4-3 4 3v11z" /><path d="M10 20v-5h4v5" /></>,
  maze: <><path d="M4 4h16v16H4zM8 4v8h4M16 8v12M8 16h4" /></>,
  experiment: <><path d="M9 3h6M10 3v6l-5 10h14L14 9V3" /></>,
  shmup: <><path d="M12 3l3 9-3 2-3-2zM6 18l6-4 6 4" /></>,
  'life support': <><path d="M3 12h4l2-5 3 10 2-5h7" /></>,
};

export function TypeGlyph({ type, size = 18 }: { type: string | null; size?: number }) {
  const content = (type && PATHS[type]) ?? <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="glyph"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {content}
    </svg>
  );
}

export function typeLabel(type: string | null): string {
  if (!type) return 'Mission';
  if (type === 'shmup') return 'Shoot-em-up';
  return type.charAt(0).toUpperCase() + type.slice(1);
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  return <div className={`notice notice-${tone}`} role="note">{children}</div>;
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return <p className="loading" aria-live="polite">{label}…</p>;
}

export function LoadError({ error }: { error: string }) {
  return <Notice tone="warn">{error}. Refresh the page to try again.</Notice>;
}

// Line icons for the site's tools: shared by the rail and the home page.
const TOOL_PATHS = {
  finder: <><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5.5 5.5" /></>,
  calculator: <path d="M4 20h16M6.5 20v-6M11 20V8M15.5 20v-9M20 20V4" />,
  missions: <><polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" /><circle cx="12" cy="12" r="2.6" /></>,
  resources: <><path d="M12 3l6.5 6L12 21 5.5 9z" /><path d="M5.5 9h13M9.5 9L12 21l2.5-12" /></>,
  spawns: <><path d="M12 21c-2.6 0-4.2-1.5-4.2-3.6 0-2.4 2.1-4.9 4.2-4.9s4.2 2.5 4.2 4.9c0 2.1-1.6 3.6-4.2 3.6z" /><path d="M12 11V3.5M9 12.2L4 6.5M15 12.2l5-5.7" /></>,
};
export type ToolName = keyof typeof TOOL_PATHS;

export function ToolGlyph({ name, size = 20 }: { name: ToolName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="glyph"
      fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {TOOL_PATHS[name]}
    </svg>
  );
}
