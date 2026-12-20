"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const electron_1 = require("electron");
const store_1 = require("./store");
const windowsService_1 = require("./windowsService");
const netService_1 = require("./netService");
electron_1.protocol.registerSchemesAsPrivileged([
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
let mainWindow = null;
let tray = null;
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
function registerGlobalHotkey(enabled) {
    hotkeyEnabled = enabled;
    electron_1.globalShortcut.unregisterAll();
    if (!enabled)
        return true;
    try {
        return electron_1.globalShortcut.register('CommandOrControl+Alt+Space', () => {
            summonWindow();
        });
    }
    catch (err) {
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
                    buf[idx] = 0;
                    buf[idx + 1] = 0;
                    buf[idx + 2] = 0;
                    buf[idx + 3] = 0;
                    continue;
                }
                const inner = x >= 4 && x <= 11 && y >= 3 && y <= 12;
                const knob = x >= 9 && x <= 10 && y >= 7 && y <= 8;
                if (inner && !knob) {
                    // Warm ivory door (#fdf2f8 -> BGRA)
                    buf[idx] = 0xf8;
                    buf[idx + 1] = 0xf2;
                    buf[idx + 2] = 0xfd;
                    buf[idx + 3] = 0xff;
                }
                else {
                    // Pink accent (#ec4899 -> BGRA)
                    buf[idx] = 0x99;
                    buf[idx + 1] = 0x48;
                    buf[idx + 2] = 0xec;
                    buf[idx + 3] = 0xff;
                }
            }
        }
        const icon = electron_1.nativeImage.createFromBitmap(buf, { width: size, height: size });
        tray = new electron_1.Tray(icon);
        tray.setToolTip('Anywhere Door (Ctrl+Alt+Space)');
        const menu = electron_1.Menu.buildFromTemplate([
            { label: 'Open Anywhere Door', click: () => summonWindow() },
            { type: 'separator' },
            {
                label: 'Quit Anywhere Door',
                click: () => {
                    isQuitting = true;
                    electron_1.app.quit();
                },
            },
        ]);
        tray.setContextMenu(menu);
        tray.on('click', () => summonWindow());
    }
    catch (err) {
        console.error('Tray creation warning:', err);
    }
}
function createWindow() {
    const isDev = process.env.VITE_DEV_SERVER === 'true';
    mainWindow = new electron_1.BrowserWindow({
        width: 1380,
        height: 880,
        minWidth: 960,
        minHeight: 640,
        frame: false,
        titleBarStyle: 'hidden',
        backgroundColor: '#f8f6f4',
        show: true,
        webPreferences: {
            preload: node_path_1.default.join(__dirname, 'preload.js'),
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
            mainWindow?.loadFile(node_path_1.default.join(__dirname, '../dist/index.html'));
        });
    }
    else {
        mainWindow.loadFile(node_path_1.default.join(__dirname, '../dist/index.html'));
    }
}
function registerIpcHandlers() {
    electron_1.ipcMain.handle('window:minimize', () => mainWindow?.minimize());
    electron_1.ipcMain.handle('window:maximize', () => {
        if (!mainWindow)
            return false;
        if (mainWindow.isMaximized())
            mainWindow.unmaximize();
        else
            mainWindow.maximize();
        return mainWindow.isMaximized();
    });
    electron_1.ipcMain.handle('window:close', () => {
        mainWindow?.hide();
    });
    electron_1.ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);
    electron_1.ipcMain.handle('store:load', () => {
        const state = (0, store_1.loadPersistedState)();
        if (state && typeof state.hotkeyEnabled === 'boolean') {
            registerGlobalHotkey(state.hotkeyEnabled);
        }
        return state;
    });
    electron_1.ipcMain.handle('store:save', (_e, state) => (0, store_1.savePersistedState)(state));
    electron_1.ipcMain.handle('app:set-hotkey', (_e, enabled) => registerGlobalHotkey(enabled));
    electron_1.ipcMain.handle('win:discover-apps', (_e, force) => (0, windowsService_1.discoverInstalledApps)(force));
    electron_1.ipcMain.handle('win:launch-target', (_e, target) => (0, windowsService_1.launchTarget)(target));
    electron_1.ipcMain.handle('win:reveal-in-explorer', (_e, targetPath) => {
        (0, windowsService_1.revealInExplorer)(targetPath);
        return true;
    });
    electron_1.ipcMain.handle('win:get-native-icon', (_e, targetPath) => (0, windowsService_1.getNativeIconDataUrl)(targetPath));
    electron_1.ipcMain.handle('win:get-special-folders', () => (0, windowsService_1.getSpecialFolders)());
    electron_1.ipcMain.handle('win:get-drives', () => (0, windowsService_1.getDrives)());
    electron_1.ipcMain.handle('win:list-dir', (_e, dirPath) => (0, windowsService_1.listDirectory)(dirPath));
    electron_1.ipcMain.handle('win:scan-room-files', (_e, room, folderPaths) => (0, windowsService_1.scanRoomFiles)(room, folderPaths));
    electron_1.ipcMain.handle('win:watch-rooms', (_e, folderPaths) => {
        (0, windowsService_1.setupRoomWatchers)(folderPaths, mainWindow);
        return true;
    });
    electron_1.ipcMain.handle('win:search-index', (_e, query) => (0, windowsService_1.searchWindowsIndex)(query));
    electron_1.ipcMain.handle('win:read-file-bytes', (_e, filePath, maxBytes) => (0, windowsService_1.readFileBytes)(filePath, maxBytes));
    electron_1.ipcMain.handle('win:read-text-excerpt', (_e, filePath, maxChars) => (0, windowsService_1.readTextExcerpt)(filePath, maxChars));
    electron_1.ipcMain.handle('dialog:pick-files', async (_e, options) => {
        if (!mainWindow)
            return [];
        const res = await electron_1.dialog.showOpenDialog(mainWindow, {
            title: options?.title || 'Select File',
            properties: options?.multi ? ['openFile', 'multiSelections'] : ['openFile'],
            filters: options?.filters,
        });
        return res.canceled ? [] : res.filePaths;
    });
    electron_1.ipcMain.handle('dialog:pick-folder', async (_e, title) => {
        if (!mainWindow)
            return null;
        const res = await electron_1.dialog.showOpenDialog(mainWindow, {
            title: title || 'Select Folder',
            properties: ['openDirectory'],
        });
        return res.canceled ? null : res.filePaths[0] ?? null;
    });
    electron_1.ipcMain.handle('net:suggest', (_e, engineKind, query, suggestionsUrlTemplate) => (0, netService_1.fetchSuggestions)(engineKind, query, suggestionsUrlTemplate));
    electron_1.ipcMain.handle('net:wikimedia-gifs', (_e, query) => (0, netService_1.searchWikimediaGifs)(query));
    electron_1.ipcMain.handle('net:openmeteo-geocode', (_e, query) => (0, netService_1.geocodeOpenMeteo)(query));
    electron_1.ipcMain.handle('net:openmeteo-weather', (_e, lat, lon) => (0, netService_1.fetchOpenMeteoWeather)(lat, lon));
}
const gotSingleInstanceLock = electron_1.app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
    electron_1.app.quit();
}
else {
    electron_1.app.on('second-instance', () => {
        summonWindow();
    });
    electron_1.app.whenReady().then(() => {
        electron_1.protocol.handle('adfile', (request) => {
            const url = new URL(request.url);
            const filePath = url.searchParams.get('path');
            if (!filePath) {
                return new Response('Missing path', { status: 400 });
            }
            return electron_1.net.fetch((0, node_url_1.pathToFileURL)(filePath).toString(), {
                headers: request.headers,
            });
        });
        registerIpcHandlers();
        createWindow();
        createTrayIcon();
        registerGlobalHotkey(hotkeyEnabled);
        electron_1.app.on('activate', () => {
            if (electron_1.BrowserWindow.getAllWindows().length === 0)
                createWindow();
            else
                summonWindow();
        });
    });
    electron_1.app.on('before-quit', () => {
        isQuitting = true;
        electron_1.globalShortcut.unregisterAll();
    });
}
