import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Crosshair, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { SmartIcon } from './SmartIcon';
import { buildSearchUrl } from '../utils/canvasMath';
import { groupSearchResults, searchLocalContent, type LocalSearchResult } from '../utils/localSearch';
import { requestExtensionBookmarks, subscribeExtensionBookmarks } from '../utils/bookmarkSync';
import { fetchWebSuggestions } from '../utils/webNetService';
import type { BookmarkNode, SearchEngine } from '../types/anywhere';

interface SearchBarCoreProps {
  initialEngineId?: string;
  onEngineChange?: (engineId: string) => void;
  autoFocus?: boolean;
  isPalette?: boolean;
  onClosePalette?: () => void;
  placeholder?: string;
}

export const SearchBarCore: React.FC<SearchBarCoreProps> = ({
  initialEngineId,
  onEngineChange,
  autoFocus = false,
  isPalette = false,
  onClosePalette,
  placeholder,
}) => {
  const {
    state,
    launchTarget,
    setActiveSpace,
    locateWidget,
    setActiveSearchEngine,
    addCustomEngine,
    removeSearchEngine,
  } = useAppState();

  const [query, setQuery] = useState('');
  const [engineMenuOpen, setEngineMenuOpen] = useState(false);
  const [addingEngine, setAddingEngine] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customSearchUrl, setCustomSearchUrl] = useState('');
  const [customSuggestUrl, setCustomSuggestUrl] = useState('');
  const [webSuggestions, setWebSuggestions] = useState<string[]>([]);
  const [liveBookmarks, setLiveBookmarks] = useState<BookmarkNode[]>([]);
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [localEngineId, setLocalEngineId] = useState<string>(
    initialEngineId || state.activeSearchEngineId || 'engine-anywhere'
  );

  useEffect(() => {
    if (initialEngineId) setLocalEngineId(initialEngineId);
    else if (state.activeSearchEngineId) setLocalEngineId(state.activeSearchEngineId);
  }, [initialEngineId, state.activeSearchEngineId]);

  const selectedEngineId = localEngineId;
  const selectedEngine: SearchEngine =
    state.searchEngines.find((e) => e.id === selectedEngineId) ?? state.searchEngines[0];

  useEffect(() => {
    if (autoFocus) {
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [autoFocus]);

  useEffect(() => {
    const unsub = subscribeExtensionBookmarks((nodes) => {
      setLiveBookmarks(nodes);
    });
    requestExtensionBookmarks();
    return unsub;
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) {
        setEngineMenuOpen(false);
        if (!isPalette) setFocused(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [isPalette]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || selectedEngine.kind === 'builtin-local') {
      setWebSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const engineType =
        selectedEngine.id === 'engine-google'
          ? 'google'
          : selectedEngine.id === 'engine-bing'
          ? 'bing'
          : 'custom';
      const list = await fetchWebSuggestions(
        engineType,
        trimmed,
        selectedEngine.suggestionsUrlTemplate
      );
      if (!cancelled) setWebSuggestions(list);
    }, 170);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, selectedEngine]);

  const localResults = useMemo(() => {
    if (selectedEngine.kind !== 'builtin-local' && !isPalette) return [];
    if (!query.trim() && !isPalette) return [];
    return searchLocalContent(query, state, liveBookmarks);
  }, [selectedEngine.kind, isPalette, query, state, liveBookmarks]);

  const groupedLocal = useMemo(() => groupSearchResults(localResults), [localResults]);
  const flatGroupedLocal = useMemo(
    () => groupedLocal.flatMap((g) => g.items),
    [groupedLocal]
  );

  const flatSelectableCount =
    selectedEngine.kind === 'builtin-local' ? flatGroupedLocal.length : webSuggestions.length;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, selectedEngineId]);

  const handleSelectEngine = (eng: SearchEngine) => {
    setLocalEngineId(eng.id);
    setActiveSearchEngine(eng.id);
    onEngineChange?.(eng.id);
    setEngineMenuOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 10);
  };

  const executeLocalResult = async (item: LocalSearchResult) => {
    if (item.kind === 'space' && item.spaceId) {
      setActiveSpace(item.spaceId);
    } else if (item.kind === 'widget' && item.spaceId && item.objectId) {
      locateWidget(item.spaceId, item.objectId);
    } else if (item.target) {
      await launchTarget(item.target);
    }
    setFocused(false);
    onClosePalette?.();
  };

  const submitWebSearch = async (textOverride?: string) => {
    const q = (textOverride ?? query).trim();
    if (!q) return;
    if (selectedEngine.kind === 'builtin-local') {
      if (flatGroupedLocal[activeIndex]) {
        await executeLocalResult(flatGroupedLocal[activeIndex]);
      } else {
        const fallback = state.searchEngines.find((e) => e.id === 'engine-google');
        if (fallback) {
          await launchTarget(buildSearchUrl(fallback.searchUrlTemplate, q));
        }
      }
      return;
    }
    const url = buildSearchUrl(selectedEngine.searchUrlTemplate, q);
    if (url) {
      await launchTarget(url);
      setFocused(false);
      onClosePalette?.();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatSelectableCount > 0) {
        setActiveIndex((i) => (i + 1) % flatSelectableCount);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatSelectableCount > 0) {
        setActiveIndex((i) => (i - 1 + flatSelectableCount) % flatSelectableCount);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedEngine.kind === 'builtin-local') {
        const chosen = flatGroupedLocal[activeIndex];
        if (chosen) executeLocalResult(chosen);
        else submitWebSearch();
      } else if (webSuggestions[activeIndex] && focused) {
        const chosenSuggestion = webSuggestions[activeIndex];
        setQuery(chosenSuggestion);
        submitWebSearch(chosenSuggestion);
      } else {
        submitWebSearch();
      }
    } else if (e.key === 'Escape') {
      setEngineMenuOpen(false);
      setFocused(false);
      onClosePalette?.();
    }
  };

  const handleCreateCustomEngine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customSearchUrl.trim()) return;
    const created = addCustomEngine({
      name: customName.trim(),
      searchUrlTemplate: customSearchUrl.trim(),
      suggestionsUrlTemplate: customSuggestUrl.trim() || undefined,
    });
    handleSelectEngine(created);
    setAddingEngine(false);
    setCustomName('');
    setCustomSearchUrl('');
    setCustomSuggestUrl('');
  };

  const showSuggestionsBox =
    (focused || isPalette) &&
    ((selectedEngine.kind === 'builtin-local' && (groupedLocal.length > 0 || query.trim().length > 0)) ||
      (selectedEngine.kind !== 'builtin-local' && webSuggestions.length > 0));

  const getEngineTargetForIcon = (eng: SearchEngine) => {
    if (eng.kind === 'builtin-local') return 'anywhere-door';
    if (eng.id === 'engine-google') return 'https://www.google.com';
    if (eng.id === 'engine-bing') return 'https://www.bing.com';
    return eng.searchUrlTemplate;
  };

  return (
    <div ref={wrapperRef} className={`ad-search-wrap ${isPalette ? 'is-palette' : ''}`}>
      <div className="ad-search-pill">
        <button
          type="button"
          className="ad-engine-trigger"
          onClick={(e) => {
            e.stopPropagation();
            setEngineMenuOpen((v) => !v);
          }}
          title={`Search engine: ${selectedEngine.name}`}
        >
          <SmartIcon
            kind="link"
            title={selectedEngine.name}
            target={getEngineTargetForIcon(selectedEngine)}
            customIconUrl={selectedEngine.iconUrl}
            size={20}
          />
          <ChevronDown size={14} className="ad-engine-chevron" />
        </button>

        <input
          ref={inputRef}
          type="text"
          className="ad-search-input"
          value={query}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setFocused(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            selectedEngine.kind === 'builtin-local'
              ? placeholder || 'Search websites, bookmarks, files, Spaces, widgets...'
              : `Search ${selectedEngine.name}...`
          }
        />

        <button
          type="button"
          className="ad-search-submit"
          onClick={() => submitWebSearch()}
          title="Search"
        >
          <Search size={16} />
        </button>
      </div>

      {engineMenuOpen && (
        <div className="ad-engine-dropdown" onMouseDown={(e) => e.stopPropagation()}>
          <div className="ad-engine-list">
            {state.searchEngines.map((eng) => (
              <div
                key={eng.id}
                className={`ad-engine-option ${eng.id === selectedEngine.id ? 'active' : ''}`}
              >
                <button
                  type="button"
                  className="ad-engine-option-btn"
                  onClick={() => handleSelectEngine(eng)}
                >
                  <SmartIcon
                    kind="link"
                    title={eng.name}
                    target={getEngineTargetForIcon(eng)}
                    customIconUrl={eng.iconUrl}
                    size={18}
                  />
                  <span>{eng.name}</span>
                </button>
                {eng.kind === 'custom' && (
                  <button
                    type="button"
                    className="ad-icon-ghost-btn"
                    onClick={() => removeSearchEngine(eng.id)}
                    title="Remove engine"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {!addingEngine ? (
            <button
              type="button"
              className="ad-engine-add-btn"
              onClick={() => setAddingEngine(true)}
            >
              <Plus size={14} /> Add custom engine
            </button>
          ) : (
            <form className="ad-engine-custom-form" onSubmit={handleCreateCustomEngine}>
              <input
                type="text"
                placeholder="Engine name (e.g. DuckDuckGo)"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                required
              />
              <input
                type="text"
                placeholder="URL or template (e.g. https://duckduckgo.com/?q={query})"
                value={customSearchUrl}
                onChange={(e) => setCustomSearchUrl(e.target.value)}
                required
              />
              <input
                type="text"
                placeholder="Suggestions URL (optional OpenSearch JSON)"
                value={customSuggestUrl}
                onChange={(e) => setCustomSuggestUrl(e.target.value)}
              />
              <div className="ad-row-actions">
                <button type="button" className="ad-btn-ghost" onClick={() => setAddingEngine(false)}>
                  Cancel
                </button>
                <button type="submit" className="ad-btn-primary">
                  Save
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {showSuggestionsBox && (
        <div className="ad-search-suggestions" onMouseDown={(e) => e.stopPropagation()}>
          {selectedEngine.kind === 'builtin-local' ? (
            groupedLocal.length === 0 ? (
              <div className="ad-search-empty">
                No local matches for "{query}".{' '}
                <button
                  type="button"
                  className="ad-link-inline"
                  onClick={() => {
                    const g = state.searchEngines.find((e) => e.id === 'engine-google');
                    if (g) launchTarget(buildSearchUrl(g.searchUrlTemplate, query));
                  }}
                >
                  Search Google instead
                </button>
              </div>
            ) : (
              (() => {
                let runningIdx = -1;
                return groupedLocal.map((grp) => (
                  <div key={grp.group} className="ad-search-group">
                    <div className="ad-search-group-title">{grp.group}</div>
                    {grp.items.map((item) => {
                      runningIdx += 1;
                      const isSel = runningIdx === activeIndex;
                      const currentIdx = runningIdx;
                      return (
                        <div
                          key={item.id}
                          className={`ad-search-item ${isSel ? 'selected' : ''}`}
                          onMouseEnter={() => setActiveIndex(currentIdx)}
                        >
                          <button
                            type="button"
                            className="ad-search-item-main"
                            onClick={() => executeLocalResult(item)}
                          >
                            <SmartIcon
                              kind={item.kind}
                              title={item.title}
                              target={item.target}
                              customIconUrl={item.customIconUrl}
                              size={20}
                            />
                            <div className="ad-search-item-text">
                              <span className="ad-search-item-title">{item.title}</span>
                              {item.subtitle && (
                                <span className="ad-search-item-sub">{item.subtitle}</span>
                              )}
                            </div>
                          </button>
                          <div className="ad-search-item-actions">
                            {item.kind === 'widget' && item.spaceId && item.objectId && (
                              <button
                                type="button"
                                className="ad-chip-btn"
                                title="Locate in Space"
                                onClick={() => executeLocalResult(item)}
                              >
                                <Crosshair size={13} /> Locate
                              </button>
                            )}
                            {item.target && (
                              <button
                                type="button"
                                className="ad-chip-btn"
                                title="Open"
                                onClick={() => executeLocalResult(item)}
                              >
                                <ExternalLink size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ));
              })()
            )
          ) : (
            <div className="ad-web-suggestions">
              {webSuggestions.map((s, idx) => (
                <button
                  key={`${s}-${idx}`}
                  type="button"
                  className={`ad-web-suggestion-row ${idx === activeIndex ? 'selected' : ''}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    setQuery(s);
                    submitWebSearch(s);
                  }}
                >
                  <Search size={13} opacity={0.55} />
                  <span>{s}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
