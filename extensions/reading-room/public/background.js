const PLUGIN_INFO = {
  ok: true,
  pluginId: 'room-reading',
  name: 'Anywhere Door Reading Room',
  version: chrome.runtime.getManifest().version,
  entryPath: 'index.html',
};

const recentlyRedirected = new Map();

function isLocalPdfUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  if (!rawUrl.toLowerCase().startsWith('file://')) return false;
  if (rawUrl.includes('#rr-native')) return false;
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'file:' && u.pathname.toLowerCase().endsWith('.pdf');
  } catch {
    return /\.pdf(?:[?#]|$)/i.test(rawUrl);
  }
}

function redirectLocalPdfTab(tabId, rawUrl) {
  if (!isLocalPdfUrl(rawUrl)) return;
  const now = Date.now();
  const prev = recentlyRedirected.get(tabId);
  if (prev && prev.url === rawUrl && now - prev.at < 3000) return;

  chrome.extension.isAllowedFileSchemeAccess((allowed) => {
    if (!allowed) return;
    recentlyRedirected.set(tabId, { url: rawUrl, at: Date.now() });
    const target = `${chrome.runtime.getURL('index.html')}?file=${encodeURIComponent(rawUrl)}`;
    chrome.tabs.update(tabId, { url: target }).catch(() => {});
  });
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const candidate = changeInfo.url || (changeInfo.status === 'loading' ? tab.url : undefined);
  if (candidate) redirectLocalPdfTab(tabId, candidate);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  recentlyRedirected.delete(tabId);
});

chrome.action.onClicked.addListener(() => {
  const url = chrome.runtime.getURL('index.html');
  chrome.tabs.create({ url });
});

chrome.runtime.onMessageExternal.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'ANYWHERE_DOOR_ROOM_PING') {
    sendResponse(PLUGIN_INFO);
    return true;
  }
  return false;
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'ANYWHERE_DOOR_ROOM_PING') {
    sendResponse(PLUGIN_INFO);
    return true;
  }
  return false;
});
