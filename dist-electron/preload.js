"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const api = {
    // Window controls
    minimize: () => electron_1.ipcRenderer.invoke('window:minimize'),
    maximize: () => electron_1.ipcRenderer.invoke('window:maximize'),
    close: () => electron_1.ipcRenderer.invoke('window:close'),
    isMaximized: () => electron_1.ipcRenderer.invoke('window:is-maximized'),
    onSummoned: (cb) => {
        const listener = () => cb();
        electron_1.ipcRenderer.on('anywhere-door:summoned', listener);
        return () => electron_1.ipcRenderer.removeListener('anywhere-door:summoned', listener);
    },
    onRoomsChanged: (cb) => {
        const listener = () => cb();
        electron_1.ipcRenderer.on('rooms:changed', listener);
        return () => electron_1.ipcRenderer.removeListener('rooms:changed', listener);
    },
    // Persistence
    loadState: () => electron_1.ipcRenderer.invoke('store:load'),
    saveState: (state) => electron_1.ipcRenderer.invoke('store:save', state),
    setHotkeyEnabled: (enabled) => electron_1.ipcRenderer.invoke('app:set-hotkey', enabled),
    // Windows integration
    discoverApps: (force) => electron_1.ipcRenderer.invoke('win:discover-apps', force),
    launchTarget: (target) => electron_1.ipcRenderer.invoke('win:launch-target', target),
    revealInExplorer: (targetPath) => electron_1.ipcRenderer.invoke('win:reveal-in-explorer', targetPath),
    getNativeIcon: (targetPath) => electron_1.ipcRenderer.invoke('win:get-native-icon', targetPath),
    getSpecialFolders: () => electron_1.ipcRenderer.invoke('win:get-special-folders'),
    getDrives: () => electron_1.ipcRenderer.invoke('win:get-drives'),
    listDir: (dirPath) => electron_1.ipcRenderer.invoke('win:list-dir', dirPath),
    scanRoomFiles: (room, folderPaths) => electron_1.ipcRenderer.invoke('win:scan-room-files', room, folderPaths),
    watchRoomFolders: (folderPaths) => electron_1.ipcRenderer.invoke('win:watch-rooms', folderPaths),
    searchWindowsIndex: (query) => electron_1.ipcRenderer.invoke('win:search-index', query),
    readFileBytes: (filePath, maxBytes) => electron_1.ipcRenderer.invoke('win:read-file-bytes', filePath, maxBytes),
    readTextExcerpt: (filePath, maxChars) => electron_1.ipcRenderer.invoke('win:read-text-excerpt', filePath, maxChars),
    // File/Folder pickers
    pickFiles: (options) => electron_1.ipcRenderer.invoke('dialog:pick-files', options),
    pickFolder: (title) => electron_1.ipcRenderer.invoke('dialog:pick-folder', title),
    // Network services (main-process proxy for suggestions, Wikimedia GIFs, Open-Meteo)
    fetchSuggestions: (engineKind, query, suggestionsUrlTemplate) => electron_1.ipcRenderer.invoke('net:suggest', engineKind, query, suggestionsUrlTemplate),
    searchWikimediaGifs: (query) => electron_1.ipcRenderer.invoke('net:wikimedia-gifs', query),
    geocodeOpenMeteo: (query) => electron_1.ipcRenderer.invoke('net:openmeteo-geocode', query),
    fetchOpenMeteoWeather: (lat, lon) => electron_1.ipcRenderer.invoke('net:openmeteo-weather', lat, lon),
};
electron_1.contextBridge.exposeInMainWorld('anywhereDoor', api);
