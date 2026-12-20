import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  net,
  protocol,
  Tray,
  nativeImage,
} from 'electron';
import { loadPersistedState, savePersistedState } from './store';
import {
  discoverInstalledApps,
  getDrives,
  getNativeIconDataUrl,
  getSpecialFolders,
  launchTarget,
  listDirectory,
  readFileBytes,
  readTextExcerpt,
  revealInExplorer,
  scanRoomFiles,
  searchWindowsIndex,
  setupRoomWatchers,
} from './windowsService';
import {
  fetchOpenMeteoWeather,
  fetchSuggestions,
  geocodeOpenMeteo,
  searchWikimediaGifs,
} from './netService';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'adfile',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let hotkeyEnabled = true;

function summonWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.setAlwaysOnTop(true);
  mainWindow.focus();
  mainWindow.setAlwaysOnTop(false);
  mainWindow.webContents.send('anywhere-door:summoned');
}

function registerGlobalHotkey(enabled: boolean) {
  hotkeyEnabled = enabled;
  globalShortcut.unregisterAll();
  if (!enabled) return true;
  try {
    return globalShortcut.register('CommandOrControl+Alt+Space', () => {
      summonWindow();
    });
  } catch (err) {
    console.error('Failed to register Ctrl+Alt+Space:', err);
    return false;
  }
}

function createTrayIcon() {
  try {
    // 16x16 BGRA bitmap for a crisp pink rounded badge tray icon
    const size = 16;
    const buf = Buffer.alloc(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const corner = (x < 2 || x > 13) && (y < 2 || y > 13);
        if (corner) {
          buf[idx] = 0; buf[idx + 1] = 0; buf[idx + 2] = 0; buf[idx + 3] = 0;
          continue;
        }
        const inner = x >= 4 && x <= 11 && y >= 3 && y <= 12;
        const knob = x >= 9 && x <= 10 && y >= 7 && y <= 8;
        if (inner && !knob) {
          // Warm ivory door (#fdf2f8 -> BGRA)
          buf[idx] = 0xf8; buf[idx + 1] = 0xf2; buf[idx + 2] = 0xfd; buf[idx + 3] = 0xff;
        } else {
          // Pink accent (#ec4899 -> BGRA)
          buf[idx] = 0x99; buf[idx + 1] = 0x48; buf[idx + 2] = 0xec; buf[idx + 3] = 0xff;
        }
      }
    }
    const icon = nativeImage.createFromBitmap(buf, { width: size, height: size });
    tray = new Tray(icon);
    tray.setToolTip('Anywhere Door (Ctrl+Alt+Space)');
    const menu = Menu.buildFromTemplate([
      { label: 'Open Anywhere Door', click: () => summonWindow() },
      { type: 'separator' },
      {
        label: 'Quit Anywhere Door',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on('click', () => summonWindow());
  } catch (err) {
    console.error('Tray creation warning:', err);
  }
}

function createWindow() {
  const isDev = process.env.VITE_DEV_SERVER === 'true';
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#f8f6f4',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error('Renderer failed to load:', code, desc);
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173').catch(() => {
      mainWindow?.loadFile(path.join(__dirname, '../dist/index.html'));
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function registerIpcHandlers() {
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('window:close', () => {
    mainWindow?.hide();
  });
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);

  ipcMain.handle('store:load', () => {
    const state = loadPersistedState();
    if (state && typeof state.hotkeyEnabled === 'boolean') {
      registerGlobalHotkey(state.hotkeyEnabled);
    }
    return state;
  });
  ipcMain.handle('store:save', (_e, state) => savePersistedState(state));
  ipcMain.handle('app:set-hotkey', (_e, enabled: boolean) => registerGlobalHotkey(enabled));

  ipcMain.handle('win:discover-apps', (_e, force?: boolean) => discoverInstalledApps(force));
  ipcMain.handle('win:launch-target', (_e, target: string) => launchTarget(target));
  ipcMain.handle('win:reveal-in-explorer', (_e, targetPath: string) => {
    revealInExplorer(targetPath);
    return true;
  });
  ipcMain.handle('win:get-native-icon', (_e, targetPath: string) => getNativeIconDataUrl(targetPath));
  ipcMain.handle('win:get-special-folders', () => getSpecialFolders());
  ipcMain.handle('win:get-drives', () => getDrives());
  ipcMain.handle('win:list-dir', (_e, dirPath: string) => listDirectory(dirPath));
  ipcMain.handle('win:scan-room-files', (_e, room: string, folderPaths: string[]) =>
    scanRoomFiles(room, folderPaths)
  );
  ipcMain.handle('win:watch-rooms', (_e, folderPaths: string[]) => {
    setupRoomWatchers(folderPaths, mainWindow);
    return true;
  });
  ipcMain.handle('win:search-index', (_e, query: string) => searchWindowsIndex(query));
  ipcMain.handle('win:read-file-bytes', (_e, filePath: string, maxBytes?: number) =>
    readFileBytes(filePath, maxBytes)
  );
  ipcMain.handle('win:read-text-excerpt', (_e, filePath: string, maxChars?: number) =>
    readTextExcerpt(filePath, maxChars)
  );

  ipcMain.handle('dialog:pick-files', async (_e, options) => {
    if (!mainWindow) return [];
    const res = await dialog.showOpenDialog(mainWindow, {
      title: options?.title || 'Select File',
      properties: options?.multi ? ['openFile', 'multiSelections'] : ['openFile'],
      filters: options?.filters,
    });
    return res.canceled ? [] : res.filePaths;
  });

  ipcMain.handle('dialog:pick-folder', async (_e, title?: string) => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: title || 'Select Folder',
      properties: ['openDirectory'],
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });

  ipcMain.handle(
    'net:suggest',
    (_e, engineKind: 'google' | 'bing' | 'custom', query: string, suggestionsUrlTemplate?: string) =>
      fetchSuggestions(engineKind, query, suggestionsUrlTemplate)
  );
  ipcMain.handle('net:wikimedia-gifs', (_e, query: string) => searchWikimediaGifs(query));
  ipcMain.handle('net:openmeteo-geocode', (_e, query: string) => geocodeOpenMeteo(query));
  ipcMain.handle('net:openmeteo-weather', (_e, lat: number, lon: number) =>
    fetchOpenMeteoWeather(lat, lon)
  );
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    summonWindow();
  });

  app.whenReady().then(() => {
    protocol.handle('adfile', (request) => {
      const url = new URL(request.url);
      const filePath = url.searchParams.get('path');
      if (!filePath) {
        return new Response('Missing path', { status: 400 });
      }
      return net.fetch(pathToFileURL(filePath).toString(), {
        headers: request.headers,
      });
    });

    registerIpcHandlers();
    createWindow();
    createTrayIcon();
    registerGlobalHotkey(hotkeyEnabled);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else summonWindow();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
  });
}
