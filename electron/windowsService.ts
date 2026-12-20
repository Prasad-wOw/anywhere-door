import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { app, shell, BrowserWindow } from 'electron';

export interface DiscoveredApp {
  id: string;
  name: string;
  target: string;
  launchType: 'path' | 'appx';
  exePath?: string;
  iconSourcePath?: string;
  category?: string;
  source: 'start-menu' | 'appx' | 'registry';
}

const ROOM_EXTENSIONS: Record<string, Set<string>> = {
  reading: new Set(['.pdf', '.epub', '.txt', '.md', '.markdown', '.docx', '.rtf', '.doc', '.odt']),
  music: new Set(['.mp3', '.flac', '.wav', '.m4a', '.ogg', '.aac', '.opus', '.wma']),
  video: new Set(['.mp4', '.webm', '.mkv', '.mov', '.avi', '.m4v', '.wmv']),
  photo: new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.avif', '.ico']),
};

let cachedApps: DiscoveredApp[] | null = null;
const iconCache = new Map<string, string>();
const activeWatchers: fs.FSWatcher[] = [];
let watchDebounceTimer: NodeJS.Timeout | null = null;

function runPowerShell(script: string, timeoutMs = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    const wrapped = `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n${script}`;
    const encoded = Buffer.from(wrapped, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr || err.message));
          return;
        }
        resolve(stdout.trim());
      }
    );
  });
}

export async function discoverInstalledApps(forceRefresh = false): Promise<DiscoveredApp[]> {
  if (cachedApps && !forceRefresh) return cachedApps;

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
    const list: DiscoveredApp[] = Array.isArray(parsed) ? parsed : [parsed];
    cachedApps = list.filter((a) => a && a.name && a.target);
    return cachedApps;
  } catch (err) {
    console.error('discoverInstalledApps error:', err);
    return cachedApps ?? [];
  }
}

export async function launchTarget(target: string): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!target) return { ok: false, error: 'Empty target' };
    if (/^https?:\/\//i.test(target) || /^mailto:/i.test(target)) {
      await shell.openExternal(target);
      return { ok: true };
    }
    if (target.startsWith('shell:AppsFolder\\')) {
      const child = spawn('explorer.exe', [target], { detached: true, stdio: 'ignore' });
      child.unref();
      return { ok: true };
    }
    const errStr = await shell.openPath(target);
    if (errStr) {
      return { ok: false, error: errStr };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message ?? String(err) };
  }
}

export function revealInExplorer(targetPath: string): void {
  if (fs.existsSync(targetPath)) {
    shell.showItemInFolder(targetPath);
  }
}

export async function getNativeIconDataUrl(targetPath: string): Promise<string | null> {
  if (!targetPath || targetPath.startsWith('shell:')) return null;
  if (iconCache.has(targetPath)) {
    return iconCache.get(targetPath)!;
  }
  try {
    if (!fs.existsSync(targetPath)) return null;
    const img = await app.getFileIcon(targetPath, { size: 'large' });
    if (img.isEmpty()) return null;
    const dataUrl = img.toDataURL();
    iconCache.set(targetPath, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

export function getSpecialFolders() {
  const home = os.homedir();
  const safeGet = (name: Parameters<typeof app.getPath>[0], fallback: string) => {
    try {
      return app.getPath(name);
    } catch {
      return fallback;
    }
  };
  return [
    { name: 'Desktop', path: safeGet('desktop', path.join(home, 'Desktop')) },
    { name: 'Documents', path: safeGet('documents', path.join(home, 'Documents')) },
    { name: 'Downloads', path: safeGet('downloads', path.join(home, 'Downloads')) },
    { name: 'Pictures', path: safeGet('pictures', path.join(home, 'Pictures')) },
    { name: 'Music', path: safeGet('music', path.join(home, 'Music')) },
    { name: 'Videos', path: safeGet('videos', path.join(home, 'Videos')) },
    { name: 'Home', path: home },
  ];
}

export async function getDrives(): Promise<{ name: string; path: string; label?: string }[]> {
  try {
    const raw = await runPowerShell(
      `Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Root } | ForEach-Object { [PSCustomObject]@{ name = $_.Name + ':'; path = $_.Root; label = $_.Description } } | ConvertTo-Json -Compress`
    );
    if (!raw) return [{ name: 'C:', path: 'C:\\' }];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [{ name: 'C:', path: 'C:\\' }];
  }
}

export async function listDirectory(dirPath: string) {
  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  const results = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dirPath, entry.name);
      try {
        const stat = await fs.promises.stat(fullPath);
        return {
          name: entry.name,
          path: fullPath,
          isDirectory: entry.isDirectory(),
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          ctimeMs: stat.ctimeMs,
          ext: entry.isDirectory() ? '' : path.extname(entry.name).toLowerCase(),
        };
      } catch {
        return {
          name: entry.name,
          path: fullPath,
          isDirectory: entry.isDirectory(),
          size: 0,
          mtimeMs: 0,
          ctimeMs: 0,
          ext: entry.isDirectory() ? '' : path.extname(entry.name).toLowerCase(),
        };
      }
    })
  );
  results.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
  return results;
}

export async function scanRoomFiles(
  room: string,
  folderPaths: string[],
  maxFiles = 500
): Promise<Array<{ name: string; path: string; ext: string; size: number; mtimeMs: number; ctimeMs: number }>> {
  const exts = ROOM_EXTENSIONS[room];
  if (!exts) return [];

  const collected: Array<{ name: string; path: string; ext: string; size: number; mtimeMs: number; ctimeMs: number }> = [];
  const seen = new Set<string>();

  async function walk(dir: string, depth: number) {
    if (depth > 4 || collected.length >= maxFiles) return;
    let items: fs.Dirent[];
    try {
      items = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const item of items) {
      if (collected.length >= maxFiles) break;
      if (item.name.startsWith('.') || item.name === 'node_modules') continue;
      const full = path.join(dir, item.name);
      if (item.isDirectory()) {
        await walk(full, depth + 1);
      } else {
        const ext = path.extname(item.name).toLowerCase();
        if (exts.has(ext) && !seen.has(full)) {
          seen.add(full);
          try {
            const stat = await fs.promises.stat(full);
            collected.push({
              name: item.name,
              path: full,
              ext,
              size: stat.size,
              mtimeMs: stat.mtimeMs,
              ctimeMs: stat.ctimeMs,
            });
          } catch {
            // ignore inaccessible file
          }
        }
      }
    }
  }

  for (const folder of folderPaths) {
    if (folder && fs.existsSync(folder)) {
      await walk(folder, 0);
    }
  }

  return collected;
}

export function setupRoomWatchers(folderPaths: string[], mainWindow: BrowserWindow | null) {
  while (activeWatchers.length > 0) {
    const w = activeWatchers.pop();
    try {
      w?.close();
    } catch {
      // ignore
    }
  }

  const uniqueFolders = Array.from(new Set(folderPaths)).filter((p) => p && fs.existsSync(p));
  for (const folder of uniqueFolders) {
    try {
      const watcher = fs.watch(folder, { recursive: true }, () => {
        if (watchDebounceTimer) clearTimeout(watchDebounceTimer);
        watchDebounceTimer = setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('rooms:changed');
          }
        }, 500);
      });
      activeWatchers.push(watcher);
    } catch {
      // Recursive watch may fail on certain virtual folders
    }
  }
}

export async function searchWindowsIndex(query: string): Promise<Array<{ name: string; path: string; typeText: string; size: number }>> {
  const clean = query.trim().replace(/'/g, "''").replace(/[%_\[\]]/g, '');
  if (clean.length < 2) return [];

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
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

export async function readFileBytes(filePath: string, maxBytes = 25 * 1024 * 1024): Promise<Uint8Array | null> {
  try {
    const stat = await fs.promises.stat(filePath);
    if (stat.size > maxBytes) {
      const fd = await fs.promises.open(filePath, 'r');
      const buf = Buffer.alloc(maxBytes);
      await fd.read(buf, 0, maxBytes, 0);
      await fd.close();
      return new Uint8Array(buf);
    }
    const buf = await fs.promises.readFile(filePath);
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export async function readTextExcerpt(filePath: string, maxChars = 2500): Promise<string> {
  try {
    const fd = await fs.promises.open(filePath, 'r');
    const buf = Buffer.alloc(maxChars * 2);
    const { bytesRead } = await fd.read(buf, 0, buf.length, 0);
    await fd.close();
    return buf.subarray(0, bytesRead).toString('utf-8').slice(0, maxChars);
  } catch {
    return '';
  }
}
