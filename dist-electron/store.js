"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getStorePath = getStorePath;
exports.migrateState = migrateState;
exports.loadPersistedState = loadPersistedState;
exports.savePersistedState = savePersistedState;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const electron_1 = require("electron");
const CURRENT_SCHEMA_VERSION = 1;
function getStorePath() {
    return node_path_1.default.join(electron_1.app.getPath('userData'), 'anywhere-door-state.json');
}
function migrateState(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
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
    migrated.spaces = migrated.spaces.map((s) => ({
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
function loadPersistedState() {
    const filePath = getStorePath();
    try {
        if (!node_fs_1.default.existsSync(filePath))
            return null;
        const text = node_fs_1.default.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(text);
        return migrateState(parsed);
    }
    catch (err) {
        console.error('Failed to load state:', err);
        return null;
    }
}
function savePersistedState(state) {
    const filePath = getStorePath();
    const dir = node_path_1.default.dirname(filePath);
    try {
        if (!node_fs_1.default.existsSync(dir)) {
            node_fs_1.default.mkdirSync(dir, { recursive: true });
        }
        const payload = JSON.stringify({ ...state, schemaVersion: CURRENT_SCHEMA_VERSION }, null, 2);
        const tmpPath = `${filePath}.tmp`;
        node_fs_1.default.writeFileSync(tmpPath, payload, 'utf-8');
        node_fs_1.default.renameSync(tmpPath, filePath);
        return true;
    }
    catch (err) {
        console.error('Failed to save state:', err);
        return false;
    }
}
