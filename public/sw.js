// MV3 background service worker: opens Anywhere Door and ensures website/YouTube embeds work inside extension tabs.

const EMBED_STRIP_RULE_ID = 9001;
const YOUTUBE_REFERER_RULE_ID = 9002;
const VIMEO_REFERER_RULE_ID = 9003;
const SITE_DOC_HEADERS_RULE_ID = 9004;
const TAB_NESTED_STRIP_RULE_ID = 9010;
const TAB_YOUTUBE_REFERER_RULE_ID = 9011;
const TAB_DOC_HEADERS_RULE_ID = 9012;

const DOC_HEADER_DOMAINS = [
  'google.com',
  'google.co.in',
  'google.co.uk',
  'google.ca',
  'google.de',
  'google.fr',
  'google.com.au',
  'google.co.jp',
];

const STRIP_RESPONSE_HEADERS = [
  { header: 'x-frame-options', operation: 'remove' },
  { header: 'frame-options', operation: 'remove' },
  { header: 'content-security-policy', operation: 'remove' },
  { header: 'content-security-policy-report-only', operation: 'remove' },
  { header: 'cross-origin-opener-policy', operation: 'remove' },
  { header: 'cross-origin-embedder-policy', operation: 'remove' },
  { header: 'cross-origin-resource-policy', operation: 'remove' },
];

async function ensureDynamicEmbedRules() {
  if (!chrome.declarativeNetRequest?.updateDynamicRules) return;
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [
        EMBED_STRIP_RULE_ID,
        YOUTUBE_REFERER_RULE_ID,
        VIMEO_REFERER_RULE_ID,
        SITE_DOC_HEADERS_RULE_ID,
      ],
      addRules: [
        {
          id: EMBED_STRIP_RULE_ID,
          priority: 1,
          action: {
            type: 'modifyHeaders',
            responseHeaders: STRIP_RESPONSE_HEADERS,
          },
          condition: {
            urlFilter: '*',
            initiatorDomains: [chrome.runtime.id],
            resourceTypes: ['sub_frame'],
          },
        },
        {
          id: SITE_DOC_HEADERS_RULE_ID,
          priority: 2,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [
              { header: 'Sec-Fetch-Dest', operation: 'set', value: 'document' },
              { header: 'Sec-Fetch-Site', operation: 'set', value: 'none' },
            ],
          },
          condition: {
            requestDomains: DOC_HEADER_DOMAINS,
            initiatorDomains: [chrome.runtime.id],
            resourceTypes: ['sub_frame'],
          },
        },
        {
          id: YOUTUBE_REFERER_RULE_ID,
          priority: 2,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [
              { header: 'Referer', operation: 'set', value: 'https://anywheredoor.app/' },
            ],
          },
          condition: {
            requestDomains: ['youtube.com', 'youtube-nocookie.com', 'youtu.be'],
            initiatorDomains: [chrome.runtime.id],
            resourceTypes: ['sub_frame'],
          },
        },
        {
          id: VIMEO_REFERER_RULE_ID,
          priority: 2,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [
              { header: 'Referer', operation: 'set', value: 'https://player.vimeo.com/' },
            ],
          },
          condition: {
            requestDomains: ['vimeo.com', 'player.vimeo.com'],
            initiatorDomains: [chrome.runtime.id],
            resourceTypes: ['sub_frame'],
          },
        },
      ],
    });
  } catch {
    // ignore DNR edge cases
  }
}

async function syncTabScopedEmbedRules(extraTabId) {
  if (!chrome.declarativeNetRequest?.updateSessionRules) return;
  try {
    const extBase = chrome.runtime.getURL('index.html');
    const tabs = await chrome.tabs.query({ url: [`${extBase}*`, 'chrome://newtab/*'] });
    const tabIds = Array.from(
      new Set([
        ...tabs.map((t) => t.id).filter((id) => typeof id === 'number' && id >= 0),
        ...(typeof extraTabId === 'number' && extraTabId >= 0 ? [extraTabId] : []),
      ])
    );

    if (tabIds.length === 0) {
      await chrome.declarativeNetRequest.updateSessionRules({
        removeRuleIds: [
          TAB_NESTED_STRIP_RULE_ID,
          TAB_YOUTUBE_REFERER_RULE_ID,
          TAB_DOC_HEADERS_RULE_ID,
        ],
      });
      return;
    }

    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [
        TAB_NESTED_STRIP_RULE_ID,
        TAB_YOUTUBE_REFERER_RULE_ID,
        TAB_DOC_HEADERS_RULE_ID,
      ],
      addRules: [
        {
          id: TAB_NESTED_STRIP_RULE_ID,
          priority: 1,
          action: {
            type: 'modifyHeaders',
            responseHeaders: STRIP_RESPONSE_HEADERS,
          },
          condition: {
            urlFilter: '*',
            tabIds,
            resourceTypes: ['sub_frame'],
          },
        },
        {
          id: TAB_DOC_HEADERS_RULE_ID,
          priority: 2,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [
              { header: 'Sec-Fetch-Dest', operation: 'set', value: 'document' },
              { header: 'Sec-Fetch-Site', operation: 'set', value: 'none' },
            ],
          },
          condition: {
            requestDomains: DOC_HEADER_DOMAINS,
            tabIds,
            resourceTypes: ['sub_frame'],
          },
        },
        {
          id: TAB_YOUTUBE_REFERER_RULE_ID,
          priority: 3,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [
              { header: 'Referer', operation: 'set', value: 'https://anywheredoor.app/' },
            ],
          },
          condition: {
            requestDomains: ['youtube.com', 'youtube-nocookie.com', 'youtu.be'],
            tabIds,
            resourceTypes: ['sub_frame'],
          },
        },
      ],
    });
  } catch {
    // ignore DNR session rule edge cases
  }
}

async function ensureAllEmbedRules(extraTabId) {
  await Promise.all([ensureDynamicEmbedRules(), syncTabScopedEmbedRules(extraTabId)]);
}

chrome.runtime.onInstalled.addListener(() => {
  void ensureAllEmbedRules();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureAllEmbedRules();
});

chrome.tabs.onCreated.addListener((tab) => {
  const url = tab.pendingUrl || tab.url || '';
  if (url.startsWith(chrome.runtime.getURL('')) || url.startsWith('chrome://newtab')) {
    void ensureAllEmbedRules(tab.id);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  const url = changeInfo.url || '';
  if (url.startsWith(chrome.runtime.getURL('')) || url.startsWith('chrome://newtab')) {
    void ensureAllEmbedRules(tabId);
  }
});

chrome.tabs.onRemoved.addListener(() => {
  void syncTabScopedEmbedRules();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'ENSURE_EMBED_RULES') {
    void ensureAllEmbedRules(sender?.tab?.id).then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});

void ensureAllEmbedRules();

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('index.html');
  const tabs = await chrome.tabs.query({ url: [url, 'chrome://newtab/*'] });
  if (tabs.length > 0 && tabs[0].id != null) {
    await chrome.tabs.update(tabs[0].id, { active: true });
    if (tabs[0].windowId != null) {
      await chrome.windows.update(tabs[0].windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url });
});
