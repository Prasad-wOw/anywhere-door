"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.discoverInstalledApps = discoverInstalledApps;
exports.launchTarget = launchTarget;
exports.revealInExplorer = revealInExplorer;
exports.getNativeIconDataUrl = getNativeIconDataUrl;
exports.getSpecialFolders = getSpecialFolders;
exports.getDrives = getDrives;
exports.listDirectory = listDirectory;
exports.scanRoomFiles = scanRoomFiles;
exports.setupRoomWatchers = setupRoomWatchers;
exports.searchWindowsIndex = searchWindowsIndex;
exports.readFileBytes = readFileBytes;
exports.readTextExcerpt = readTextExcerpt;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_os_1 = __importDefault(require("node:os"));
const node_child_process_1 = require("node:child_process");
const electron_1 = require("electron");
const ROOM_EXTENSIONS = {
    reading: new Set(['.pdf', '.epub', '.txt', '.md', '.markdown', '.docx', '.rtf', '.doc', '.odt']),
    music: new Set(['.mp3', '.flac', '.wav', '.m4a', '.ogg', '.aac', '.opus', '.wma']),
    video: new Set(['.mp4', '.webm', '.mkv', '.mov', '.avi', '.m4v', '.wmv']),
    photo: new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.avif', '.ico']),
};
let cachedApps = null;
const iconCache = new Map();
const activeWatchers = [];
let watchDebounceTimer = null;
function runPowerShell(script, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        const wrapped = `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n${script}`;
        const encoded = Buffer.from(wrapped, 'utf16le').toString('base64');
        (0, node_child_process_1.execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
            if (err) {
                reject(new Error(stderr || err.message));
                return;
            }
            resolve(stdout.trim());
        });
    });
}
async function discoverInstalledApps(forceRefresh = false) {
    if (cachedApps && !forceRefresh)
        return cachedApps;
    const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$results = New-Object System.Collections.Generic.List[Object]
$seen = New-Object System.Collections.Generic.HashSet[string]

$shell = New-Object -ComObject WScript.Shell
$startDirs = @(
  "$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs",
  "$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs"
)

foreach ($dir in $startDirs) {
  if (Test-Path $dir) {
    Get-ChildItem -Path $dir -Filter '*.lnk' -Recurse | ForEach-Object {
      $name = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
      $lower = $name.ToLowerInvariant()
      if ($lower -match 'uninstall|readme|help|license|manual|website|remove|repair') { return }
      $sc = $shell.CreateShortcut($_.FullName)
      $target = $sc.TargetPath
      $iconLoc = $sc.IconLocation
      $iconPath = ''
      if ($iconLoc) {
        $parts = $iconLoc.Split(',')
        if ($parts[0] -and (Test-Path $parts[0])) { $iconPath = $parts[0] }
      }
      if (-not $iconPath -and $target -and (Test-Path $target)) { $iconPath = $target }
      if (-not $iconPath) { $iconPath = $_.FullName }
      if ($seen.Add($lower)) {
        $cat = ''
        $rel = $_.DirectoryName.Replace($dir, '').Trim('\\')
        if ($rel) { $cat = ($rel.Split('\\'))[0] }
        $results.Add([PSCustomObject]@{
          id = "lnk:" + $_.FullName
          name = $name
          target = $_.FullName
          launchType = 'path'
          exePath = $target
          iconSourcePath = $iconPath
          category = $cat
          source = 'start-menu'
        })
      }
    }
  }
}

Get-StartApps | ForEach-Object {
  $name = $_.Name
  $appId = $_.AppID
  if (-not $name -or -not $appId) { return }
  $lower = $name.ToLowerInvariant()
  if ($lower -match 'uninstall|readme|help') { return }
  if ($seen.Add($lower)) {
    $isPath = ($appId -match '^[A-Za-z]:\\\\') -and (Test-Path $appId)
    $results.Add([PSCustomObject]@{
      id = "appx:" + $appId
      name = $name
      target = if ($isPath) { $appId } else { "shell:AppsFolder\\" + $appId }
      launchType = if ($isPath) { 'path' } else { 'appx' }
      exePath = if ($isPath) { $appId } else { '' }
      iconSourcePath = if ($isPath) { $appId } else { '' }
      category = 'Apps'
      source = 'appx'
    })
  }
}

$results | Sort-Object name | ConvertTo-Json -Compress -Depth 3
`;
    try {
        const raw = await runPowerShell(psScript, 20000);
        if (!raw) {
            cachedApps = [];
            return [];
        }
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        cachedApps = list.filter((a) => a && a.name && a.target);
        return cachedApps;
    }
    catch (err) {
        console.error('discoverInstalledApps error:', err);
        return cachedApps ?? [];
    }
}
async function launchTarget(target) {
    try {
        if (!target)
            return { ok: false, error: 'Empty target' };
        if (/^https?:\/\//i.test(target) || /^mailto:/i.test(target)) {
            await electron_1.shell.openExternal(target);
            return { ok: true };
        }
        if (target.startsWith('shell:AppsFolder\\')) {
            const child = (0, node_child_process_1.spawn)('explorer.exe', [target], { detached: true, stdio: 'ignore' });
            child.unref();
            return { ok: true };
        }
        const errStr = await electron_1.shell.openPath(target);
        if (errStr) {
            return { ok: false, error: errStr };
        }
        return { ok: true };
    }
    catch (err) {
        return { ok: false, error: err?.message ?? String(err) };
    }
}
function revealInExplorer(targetPath) {
    if (node_fs_1.default.existsSync(targetPath)) {
        electron_1.shell.showItemInFolder(targetPath);
    }
}
async function getNativeIconDataUrl(targetPath) {
    if (!targetPath || targetPath.startsWith('shell:'))
        return null;
    if (iconCache.has(targetPath)) {
        return iconCache.get(targetPath);
    }
    try {
        if (!node_fs_1.default.existsSync(targetPath))
            return null;
        const img = await electron_1.app.getFileIcon(targetPath, { size: 'large' });
        if (img.isEmpty())
            return null;
        const dataUrl = img.toDataURL();
        iconCache.set(targetPath, dataUrl);
        return dataUrl;
    }
    catch {
        return null;
    }
}
function getSpecialFolders() {
    const home = node_os_1.default.homedir();
    const safeGet = (name, fallback) => {
        try {
            return electron_1.app.getPath(name);
        }
        catch {
            return fallback;
        }
    };
    return [
        { name: 'Desktop', path: safeGet('desktop', node_path_1.default.join(home, 'Desktop')) },
        { name: 'Documents', path: safeGet('documents', node_path_1.default.join(home, 'Documents')) },
        { name: 'Downloads', path: safeGet('downloads', node_path_1.default.join(home, 'Downloads')) },
        { name: 'Pictures', path: safeGet('pictures', node_path_1.default.join(home, 'Pictures')) },
        { name: 'Music', path: safeGet('music', node_path_1.default.join(home, 'Music')) },
        { name: 'Videos', path: safeGet('videos', node_path_1.default.join(home, 'Videos')) },
        { name: 'Home', path: home },
    ];
}
async function getDrives() {
    try {
        const raw = await runPowerShell(`Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Root } | ForEach-Object { [PSCustomObject]@{ name = $_.Name + ':'; path = $_.Root; label = $_.Description } } | ConvertTo-Json -Compress`);
        if (!raw)
            return [{ name: 'C:', path: 'C:\\' }];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [parsed];
    }
    catch {
        return [{ name: 'C:', path: 'C:\\' }];
    }
}
async function listDirectory(dirPath) {
    const entries = await node_fs_1.default.promises.readdir(dirPath, { withFileTypes: true });
    const results = await Promise.all(entries.map(async (entry) => {
        const fullPath = node_path_1.default.join(dirPath, entry.name);
        try {
            const stat = await node_fs_1.default.promises.stat(fullPath);
            return {
                name: entry.name,
                path: fullPath,
                isDirectory: entry.isDirectory(),
                size: stat.size,
                mtimeMs: stat.mtimeMs,
                ctimeMs: stat.ctimeMs,
                ext: entry.isDirectory() ? '' : node_path_1.default.extname(entry.name).toLowerCase(),
            };
        }
        catch {
            return {
                name: entry.name,
                path: fullPath,
                isDirectory: entry.isDirectory(),
                size: 0,
                mtimeMs: 0,
                ctimeMs: 0,
                ext: entry.isDirectory() ? '' : node_path_1.default.extname(entry.name).toLowerCase(),
            };
        }
    }));
    results.sort((a, b) => {
        if (a.isDirectory !== b.isDirectory)
            return a.isDirectory ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
    return results;
}
async function scanRoomFiles(room, folderPaths, maxFiles = 500) {
    const exts = ROOM_EXTENSIONS[room];
    if (!exts)
        return [];
    const collected = [];
    const seen = new Set();
    async function walk(dir, depth) {
        if (depth > 4 || collected.length >= maxFiles)
            return;
        let items;
        try {
            items = await node_fs_1.default.promises.readdir(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const item of items) {
            if (collected.length >= maxFiles)
                break;
            if (item.name.startsWith('.') || item.name === 'node_modules')
                continue;
            const full = node_path_1.default.join(dir, item.name);
            if (item.isDirectory()) {
                await walk(full, depth + 1);
            }
            else {
                const ext = node_path_1.default.extname(item.name).toLowerCase();
                if (exts.has(ext) && !seen.has(full)) {
                    seen.add(full);
                    try {
                        const stat = await node_fs_1.default.promises.stat(full);
                        collected.push({
                            name: item.name,
                            path: full,
                            ext,
                            size: stat.size,
                            mtimeMs: stat.mtimeMs,
                            ctimeMs: stat.ctimeMs,
                        });
                    }
                    catch {
                        // ignore inaccessible file
                    }
                }
            }
        }
    }
    for (const folder of folderPaths) {
        if (folder && node_fs_1.default.existsSync(folder)) {
            await walk(folder, 0);
        }
    }
    return collected;
}
function setupRoomWatchers(folderPaths, mainWindow) {
    while (activeWatchers.length > 0) {
        const w = activeWatchers.pop();
        try {
            w?.close();
        }
        catch {
            // ignore
        }
    }
    const uniqueFolders = Array.from(new Set(folderPaths)).filter((p) => p && node_fs_1.default.existsSync(p));
    for (const folder of uniqueFolders) {
        try {
            const watcher = node_fs_1.default.watch(folder, { recursive: true }, () => {
                if (watchDebounceTimer)
                    clearTimeout(watchDebounceTimer);
                watchDebounceTimer = setTimeout(() => {
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('rooms:changed');
                    }
                }, 500);
            });
            activeWatchers.push(watcher);
        }
        catch {
            // Recursive watch may fail on certain virtual folders
        }
    }
}
async function searchWindowsIndex(query) {
    const clean = query.trim().replace(/'/g, "''").replace(/[%_\[\]]/g, '');
    if (clean.length < 2)
        return [];
    const psScript = `
$ErrorActionPreference = 'Stop'
$conn = New-Object System.Data.OleDb.OleDbConnection("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';")
$conn.Open()
$cmd = $conn.CreateCommand()
$cmd.CommandText = "SELECT TOP 20 System.ItemName, System.ItemPathDisplay, System.ItemTypeText, System.Size FROM SystemIndex WHERE System.ItemName LIKE '%${clean}%' ORDER BY System.DateModified DESC"
$reader = $cmd.ExecuteReader()
$rows = New-Object System.Collections.Generic.List[Object]
while ($reader.Read()) {
  $p = $reader["System.ItemPathDisplay"]
  if ($p -and -not ($p -match '^\\\\')) {
    $rows.Add([PSCustomObject]@{
      name = [string]$reader["System.ItemName"]
      path = [string]$p
      typeText = [string]$reader["System.ItemTypeText"]
      size = if ($reader["System.Size"] -is [DBNull]) { 0 } else { [long]$reader["System.Size"] }
    })
  }
}
$reader.Close()
$conn.Close()
$rows | ConvertTo-Json -Compress
`;
    try {
        const raw = await runPowerShell(psScript, 4000);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [parsed];
    }
    catch {
        return [];
    }
}
async function readFileBytes(filePath, maxBytes = 25 * 1024 * 1024) {
    try {
        const stat = await node_fs_1.default.promises.stat(filePath);
        if (stat.size > maxBytes) {
            const fd = await node_fs_1.default.promises.open(filePath, 'r');
            const buf = Buffer.alloc(maxBytes);
            await fd.read(buf, 0, maxBytes, 0);
            await fd.close();
            return new Uint8Array(buf);
        }
        const buf = await node_fs_1.default.promises.readFile(filePath);
        return new Uint8Array(buf);
    }
    catch {
        return null;
    }
}
async function readTextExcerpt(filePath, maxChars = 2500) {
    try {
        const fd = await node_fs_1.default.promises.open(filePath, 'r');
        const buf = Buffer.alloc(maxChars * 2);
        const { bytesRead } = await fd.read(buf, 0, buf.length, 0);
        await fd.close();
        return buf.subarray(0, bytesRead).toString('utf-8').slice(0, maxChars);
    }
    catch {
        return '';
    }
}
