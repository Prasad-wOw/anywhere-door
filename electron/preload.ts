import { contextBridge, ipcRenderer } from 'electron';

const api = {
  // Window controls
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onSummoned: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('anywhere-door:summoned', listener);
    return () => ipcRenderer.removeListener('anywhere-door:summoned', listener);
  },
  onRoomsChanged: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('rooms:changed', listener);
    return () => ipcRenderer.removeListener('rooms:changed', listener);
  },

  // Persistence
  loadState: () => ipcRenderer.invoke('store:load'),
  saveState: (state: any) => ipcRenderer.invoke('store:save', state),
  setHotkeyEnabled: (enabled: boolean) => ipcRenderer.invoke('app:set-hotkey', enabled),

  // Windows integration
  discoverApps: (force?: boolean) => ipcRenderer.invoke('win:discover-apps', force),
  launchTarget: (target: string) => ipcRenderer.invoke('win:launch-target', target),
  revealInExplorer: (targetPath: string) => ipcRenderer.invoke('win:reveal-in-explorer', targetPath),
  getNativeIcon: (targetPath: string) => ipcRenderer.invoke('win:get-native-icon', targetPath),
  getSpecialFolders: () => ipcRenderer.invoke('win:get-special-folders'),
  getDrives: () => ipcRenderer.invoke('win:get-drives'),
  listDir: (dirPath: string) => ipcRenderer.invoke('win:list-dir', dirPath),
  scanRoomFiles: (room: string, folderPaths: string[]) =>
    ipcRenderer.invoke('win:scan-room-files', room, folderPaths),
  watchRoomFolders: (folderPaths: string[]) => ipcRenderer.invoke('win:watch-rooms', folderPaths),
  searchWindowsIndex: (query: string) => ipcRenderer.invoke('win:search-index', query),
  readFileBytes: (filePath: string, maxBytes?: number) =>
    ipcRenderer.invoke('win:read-file-bytes', filePath, maxBytes),
  readTextExcerpt: (filePath: string, maxChars?: number) =>
    ipcRenderer.invoke('win:read-text-excerpt', filePath, maxChars),

  // File/Folder pickers
  pickFiles: (options?: {
    title?: string;
    filters?: Array<{ name: string; extensions: string[] }>;
    multi?: boolean;
  }) => ipcRenderer.invoke('dialog:pick-files', options),
  pickFolder: (title?: string) => ipcRenderer.invoke('dialog:pick-folder', title),

  // Network services (main-process proxy for suggestions, Wikimedia GIFs, Open-Meteo)
  fetchSuggestions: (
    engineKind: 'google' | 'bing' | 'custom',
    query: string,
    suggestionsUrlTemplate?: string
  ) => ipcRenderer.invoke('net:suggest', engineKind, query, suggestionsUrlTemplate),
  searchWikimediaGifs: (query: string) => ipcRenderer.invoke('net:wikimedia-gifs', query),
  geocodeOpenMeteo: (query: string) => ipcRenderer.invoke('net:openmeteo-geocode', query),
  fetchOpenMeteoWeather: (lat: number, lon: number) =>
    ipcRenderer.invoke('net:openmeteo-weather', lat, lon),
};

contextBridge.exposeInMainWorld('anywhereDoor', api);
export type AnywhereDoorAPI = typeof api;
