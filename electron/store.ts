import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

const CURRENT_SCHEMA_VERSION = 1;

export function getStorePath(): string {
  return path.join(app.getPath('userData'), 'anywhere-door-state.json');
}

export function migrateState(raw: any): any {
  if (!raw || typeof raw !== 'object') return null;
  const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 0;
  // Preserve all existing spaces, layouts, objects, pins, engines, tasks, notes on upgrade.
  const migrated = { ...raw };
  if (version < 1) {
    migrated.schemaVersion = CURRENT_SCHEMA_VERSION;
  }
  if (!Array.isArray(migrated.spaces)) {
    migrated.spaces = [];
  }
  // Ensure every space has camera, showDots, snapToGrid, gridSize, objects
  migrated.spaces = migrated.spaces.map((s: any) => ({
    showDots: true,
    snapToGrid: false,
    gridSize: 24,
    objects: [],
    ...s,
    camera: { x: 0, y: 0, zoom: 1, ...(s?.camera ?? {}) },
    background: {
      mode: migrated.themeMode ?? 'light',
      presetId: 'light-default',
      wallpaperType: 'none',
      ...(s?.background ?? {}),
    },
  }));
  return migrated;
}

export function loadPersistedState(): any | null {
  const filePath = getStorePath();
  try {
    if (!fs.existsSync(filePath)) return null;
    const text = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(text);
    return migrateState(parsed);
  } catch (err) {
    console.error('Failed to load state:', err);
    return null;
  }
}

export function savePersistedState(state: any): boolean {
  const filePath = getStorePath();
  const dir = path.dirname(filePath);
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload = JSON.stringify({ ...state, schemaVersion: CURRENT_SCHEMA_VERSION }, null, 2);
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, payload, 'utf-8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch (err) {
    console.error('Failed to save state:', err);
    return false;
  }
}
