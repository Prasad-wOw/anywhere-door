import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import { DOMParser as PmDOMParser, DOMSerializer } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Placeholder from '@tiptap/extension-placeholder';
import { Markdown } from 'tiptap-markdown';
import {
  AlertTriangle,
  Bold,
  Check,
  CheckSquare,
  ChevronRight,
  Code,
  FilePlus2,
  Folder,
  FolderPlus,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeft,
  Pencil,
  Quote,
  Search,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Unlink,
  X,
} from 'lucide-react';
import type { CanvasObject, NoteDocument, NoteFolder } from '../../types/anywhere';
import { useAppState } from '../../state/AppStateContext';
import { NOTE_PAPER_STYLES } from '../../data/themes';
import { uid } from '../../utils/fileUrl';
import {
  CodeBlockSyntaxHighlight,
  compactListHtmlForClipboard,
  looksLikeMarkdown,
  normalizeMarkdownForClipboard,
} from '../../utils/noteMarkdown';

interface SlashCommandItem {
  id: string;
  label: string;
  keywords: string;
  run: (editor: any, helpers: { openLinkBar: () => void }) => void;
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  { id: 'h1', label: 'Heading 1', keywords: 'h1 heading title', run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run() },
  { id: 'h2', label: 'Heading 2', keywords: 'h2 heading subtitle', run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { id: 'h3', label: 'Heading 3', keywords: 'h3 heading', run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  { id: 'p', label: 'Paragraph', keywords: 'paragraph text plain', run: (e) => e.chain().focus().setParagraph().run() },
  { id: 'todo', label: 'Checklist', keywords: 'todo checklist task', run: (e) => e.chain().focus().toggleTaskList().run() },
  { id: 'bullet', label: 'Bulleted List', keywords: 'bullet list ul', run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: 'ordered', label: 'Numbered List', keywords: 'numbered ordered list ol', run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: 'quote', label: 'Quote', keywords: 'blockquote quote', run: (e) => e.chain().focus().toggleBlockquote().run() },
  { id: 'code', label: 'Code Block', keywords: 'code block snippet', run: (e) => e.chain().focus().toggleCodeBlock().run() },
  { id: 'divider', label: 'Divider', keywords: 'hr divider line', run: (e) => e.chain().focus().setHorizontalRule().run() },
  { id: 'table', label: 'Table (3x3)', keywords: 'table grid', run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { id: 'bold', label: 'Bold', keywords: 'bold strong', run: (e) => e.chain().focus().toggleBold().run() },
  { id: 'italic', label: 'Italic', keywords: 'italic em', run: (e) => e.chain().focus().toggleItalic().run() },
  { id: 'underline', label: 'Underline', keywords: 'underline', run: (e) => e.chain().focus().toggleUnderline().run() },
  { id: 'highlight', label: 'Highlight', keywords: 'highlight mark', run: (e) => e.chain().focus().toggleHighlight().run() },
  { id: 'strike', label: 'Strikethrough', keywords: 'strike strikethrough', run: (e) => e.chain().focus().toggleStrike().run() },
  {
    id: 'link',
    label: 'Link',
    keywords: 'link url href',
    run: (_e, helpers) => helpers.openLinkBar(),
  },
];

function collectDescendantFolderIds(rootId: string, allFolders: NoteFolder[]): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of allFolders) {
      if (f.parentId && result.has(f.parentId) && !result.has(f.id)) {
        result.add(f.id);
        added = true;
      }
    }
  }
  return result;
}

const DEFAULT_LEGACY_HINT = 'Start writing... Type `/` or `\\` for blocks.';

/* ---------------- NOTES WIDGET (DARK MODE ONLY, MULTI-FOLDER) ---------------- */
export const NoteWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject } = useAppState();
  const cfg = obj.widgetConfig || {};

  const folders: NoteFolder[] = useMemo(
    () =>
      Array.isArray(cfg.folders) && cfg.folders.length > 0
        ? cfg.folders
        : [{ id: 'fld-personal', name: 'Notes', parentId: null, createdAt: 1 }],
    [cfg.folders]
  );

  const notes: NoteDocument[] = useMemo(() => {
    if (Array.isArray(cfg.notes) && cfg.notes.length > 0) return cfg.notes;
    const legacyMd =
      typeof cfg.markdown === 'string' && cfg.markdown.trim() !== DEFAULT_LEGACY_HINT
        ? cfg.markdown
        : '';
    return [
      {
        id: 'note-default-1',
        folderId: folders[0]?.id ?? null,
        title: obj.title === 'Apple Notes' || !obj.title ? 'Quick Note' : obj.title,
        markdown: legacyMd,
        paperStyle: 'dark',
        updatedAt: Date.now(),
      },
    ];
  }, [cfg.notes, cfg.markdown, folders, obj.title]);

  const [sidebarOpen, setSidebarOpen] = useState(cfg.sidebarOpen !== false);
  const [activeFolderId, setActiveFolderId] = useState<string | 'all'>(
    cfg.activeFolderId || 'all'
  );
  const [activeNoteId, setActiveNoteId] = useState<string>(
    cfg.activeNoteId || notes[0]?.id || ''
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [, setSelectionTick] = useState(0);

  // Inline folder/subfolder/rename prompt state (replaces window.prompt)
  const [folderDraft, setFolderDraft] = useState<{
    mode: 'new-folder' | 'new-subfolder' | 'rename-folder';
    targetId: string | null;
    value: string;
  } | null>(null);

  // Inline link prompt state (replaces window.prompt)
  const [linkBar, setLinkBar] = useState<{ open: boolean; url: string }>({
    open: false,
    url: 'https://',
  });
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'note' | 'folder' | 'table';
    id?: string;
    title: string;
    detail?: string;
  } | null>(null);

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? notes[0];
  const paper = NOTE_PAPER_STYLES.dark;

  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    from: number;
    index: number;
    left: number;
    top: number;
  }>({ open: false, query: '', from: 0, index: 0, left: 16, top: 80 });

  const widgetRef = useRef<HTMLDivElement | null>(null);
  const slashMenuRef = useRef<HTMLDivElement | null>(null);
  const saveTimer = useRef<number | null>(null);
  const pendingSaveRef = useRef<{ noteId: string; markdown: string } | null>(null);
  const isProgrammaticSyncRef = useRef(false);

  // Keep fresh state refs so debounced saves & TipTap handlers never use stale closures
  const latestRef = useRef({
    spaceId: activeSpace.id,
    objectId: obj.id,
    cfg,
    folders,
    notes,
    activeNote,
    activeFolderId,
  });
  latestRef.current = {
    spaceId: activeSpace.id,
    objectId: obj.id,
    cfg,
    folders,
    notes,
    activeNote,
    activeFolderId,
  };

  const patchCfg = (patch: Record<string, any>) => {
    const cur = latestRef.current;
    const nextCfg = {
      ...cur.cfg,
      folders: patch.folders ?? cur.folders,
      notes: patch.notes ?? cur.notes,
      paperStyle: 'dark',
      ...patch,
    };
    cur.cfg = nextCfg;
    if (patch.folders) cur.folders = patch.folders;
    if (patch.notes) cur.notes = patch.notes;
    updateObject(cur.spaceId, cur.objectId, { widgetConfig: nextCfg });
  };

  const flushPendingSave = () => {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const pending = pendingSaveRef.current;
    if (!pending) {
      setSaveState('saved');
      return;
    }
    pendingSaveRef.current = null;
    const cur = latestRef.current;
    const nextNotes = cur.notes.map((n) =>
      n.id === pending.noteId ? { ...n, markdown: pending.markdown, updatedAt: Date.now() } : n
    );
    patchCfg({ notes: nextNotes });
    setSaveState('saved');
  };

  const filteredCommands = useMemo(() => {
    const q = slashState.query.trim().toLowerCase();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.keywords.includes(q)
    );
  }, [slashState.query]);

  const slashStateRef = useRef(slashState);
  slashStateRef.current = slashState;
  const filteredCommandsRef = useRef(filteredCommands);
  filteredCommandsRef.current = filteredCommands;
  const editorRef = useRef<any>(null);

  const openLinkBar = () => {
    const ed = editorRef.current;
    const existingHref = ed?.getAttributes?.('link')?.href || 'https://';
    setLinkBar({ open: true, url: existingHref });
  };

  const executeSlash = (cmd: SlashCommandItem) => {
    const ed = editorRef.current;
    if (!ed) return;
    const s = slashStateRef.current;
    const to = ed.state.selection.from;
    const from = Math.max(0, Math.min(s.from, to));
    ed.chain().focus().deleteRange({ from, to }).run();
    cmd.run(ed, { openLinkBar });
    setSlashState((prev) => ({ ...prev, open: false, query: '', index: 0 }));
  };

  const executeSlashRef = useRef(executeSlash);
  executeSlashRef.current = executeSlash;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      Highlight,
      Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder: 'Start writing... Type / or \\ for blocks',
      }),
      CodeBlockSyntaxHighlight,
      Markdown.configure({
        html: true,
        tightLists: true,
        bulletListMarker: '-',
        breaks: false,
        transformPastedText: true,
        transformCopiedText: true,
      }),
    ],
    content: activeNote?.markdown || '',
    editorProps: {
      clipboardTextSerializer: (slice) => {
        const ser = editorRef.current?.storage?.markdown?.serializer;
        if (!ser) return '';
        return normalizeMarkdownForClipboard(ser.serialize(slice.content));
      },
      handlePaste: (view, event) => {
        const dt = event.clipboardData;
        if (!dt) return false;
        const text = dt.getData('text/plain') || '';
        const html = dt.getData('text/html') || '';
        const ed = editorRef.current;
        if (!ed || !text) return false;
        if (html.includes('data-pm-slice')) return false;
        const hasRichHtml =
          Boolean(html) &&
          /<(h[1-6]|ul|ol|table|blockquote|strong|b|em|i|a\s|pre|code)\b/i.test(html);
        if (looksLikeMarkdown(text) && !hasRichHtml) {
          event.preventDefault();
          const normalized = text.replace(/\r\n?/g, '\n');
          const parsedHtml = ed.storage.markdown?.parser?.parse?.(normalized) ?? normalized;
          const wrapper = document.createElement('div');
          wrapper.innerHTML = parsedHtml;
          const slice = PmDOMParser.fromSchema(view.state.schema).parseSlice(wrapper, {
            preserveWhitespace: true,
          });
          view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
          return true;
        }
        return false;
      },
      handleDOMEvents: {
        copy: (view, event) => {
          if (view.state.selection.empty || !event.clipboardData) return false;
          const ed = editorRef.current;
          const ser = ed?.storage?.markdown?.serializer;
          if (!ser) return false;
          event.preventDefault();
          const slice = view.state.selection.content();
          const mdText = normalizeMarkdownForClipboard(ser.serialize(slice.content));
          const container = document.createElement('div');
          container.appendChild(
            DOMSerializer.fromSchema(view.state.schema).serializeFragment(slice.content)
          );
          const cleanHtml = compactListHtmlForClipboard(container.innerHTML);
          event.clipboardData.setData('text/plain', mdText);
          event.clipboardData.setData('text/html', cleanHtml);
          return true;
        },
        cut: (view, event) => {
          if (view.state.selection.empty || !event.clipboardData) return false;
          const ed = editorRef.current;
          const ser = ed?.storage?.markdown?.serializer;
          if (!ser) return false;
          event.preventDefault();
          const slice = view.state.selection.content();
          const mdText = normalizeMarkdownForClipboard(ser.serialize(slice.content));
          const container = document.createElement('div');
          container.appendChild(
            DOMSerializer.fromSchema(view.state.schema).serializeFragment(slice.content)
          );
          const cleanHtml = compactListHtmlForClipboard(container.innerHTML);
          event.clipboardData.setData('text/plain', mdText);
          event.clipboardData.setData('text/html', cleanHtml);
          view.dispatch(view.state.tr.deleteSelection().scrollIntoView());
          return true;
        },
        blur: () => {
          flushPendingSave();
          return false;
        },
      },
      handleKeyDown: (_view, event) => {
        const s = slashStateRef.current;
        const cmds = filteredCommandsRef.current;

        if (s.open && cmds.length > 0) {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setSlashState((prev) => ({ ...prev, index: (prev.index + 1) % cmds.length }));
            return true;
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            setSlashState((prev) => ({
              ...prev,
              index: (prev.index - 1 + cmds.length) % cmds.length,
            }));
            return true;
          }
          if (event.key === 'Enter' || event.key === 'Tab') {
            event.preventDefault();
            const cmd = cmds[s.index] || cmds[0];
            if (cmd) executeSlashRef.current(cmd);
            return true;
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            setSlashState((prev) => ({ ...prev, open: false, query: '', index: 0 }));
            return true;
          }
        }

        // Indent / outdent inside nested bullet, numbered, or checklist items via Tab / Shift+Tab
        if (event.key === 'Tab' && editorRef.current) {
          const ed = editorRef.current;
          if (ed.isActive('taskItem')) {
            event.preventDefault();
            if (event.shiftKey) {
              ed.chain().focus().liftListItem('taskItem').run();
            } else {
              ed.chain().focus().sinkListItem('taskItem').run();
            }
            return true;
          }
          if (ed.isActive('listItem')) {
            event.preventDefault();
            if (event.shiftKey) {
              ed.chain().focus().liftListItem('listItem').run();
            } else {
              ed.chain().focus().sinkListItem('listItem').run();
            }
            return true;
          }
        }

        return false;
      },
      handleClick: (_view, _pos, event) => {
        const target = event.target as HTMLElement | null;
        const anchor = target?.closest('a');
        if (anchor && (event.ctrlKey || event.metaKey)) {
          const href = anchor.getAttribute('href');
          if (href) {
            window.open(href, '_blank', 'noopener,noreferrer');
            return true;
          }
        }
        return false;
      },
    },
    onSelectionUpdate: () => {
      setSelectionTick((t) => (t + 1) % 10000);
    },
    onTransaction: () => {
      setSelectionTick((t) => (t + 1) % 10000);
    },
    onUpdate: ({ editor: ed }) => {
      if (isProgrammaticSyncRef.current) return;

      const { state } = ed;
      const { $from } = state.selection;
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
      const match = textBefore.match(/(?:^|\s)([/\\])([a-zA-Z0-9]*)$/);
      if (match) {
        const triggerLen = match[1].length + match[2].length;
        const from = state.selection.from - triggerLen;
        let menuLeft = 16;
        let menuTop = 100;
        if (widgetRef.current) {
          try {
            const wRect = widgetRef.current.getBoundingClientRect();
            const coords = ed.view.coordsAtPos(state.selection.from);
            menuLeft = Math.max(
              10,
              Math.min(Math.max(10, wRect.width - 220), coords.left - wRect.left)
            );
            const below = coords.bottom - wRect.top + 6;
            menuTop =
              below + 190 <= wRect.height
                ? below
                : Math.max(40, coords.top - wRect.top - 196);
          } catch {
            // fallback to default coords
          }
        }
        setSlashState((prev) => ({
          open: true,
          query: match[2],
          from,
          index: prev.open && prev.query === match[2] ? prev.index : 0,
          left: Math.round(menuLeft),
          top: Math.round(menuTop),
        }));
      } else if (slashStateRef.current.open) {
        setSlashState((prev) => ({ ...prev, open: false }));
      }

      const md = ed.storage.markdown?.getMarkdown?.() ?? '';
      const targetId = latestRef.current.activeNote?.id;
      if (!targetId) return;
      pendingSaveRef.current = { noteId: targetId, markdown: md };
      setSaveState('saving');
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        flushPendingSave();
      }, 180);
    },
  });

  editorRef.current = editor;

  // Keep selected slash item scrolled into view
  useEffect(() => {
    if (!slashState.open || !slashMenuRef.current) return;
    const activeEl = slashMenuRef.current.querySelector('.ad-slash-item.selected');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [slashState.open, slashState.index]);

  // Sync editor content cleanly when switching notes
  useEffect(() => {
    if (!editor || !activeNote) return;
    const targetMd =
      activeNote.markdown === DEFAULT_LEGACY_HINT ? '' : activeNote.markdown || '';
    const currentMd = editor.storage.markdown?.getMarkdown?.() ?? '';
    if (currentMd !== targetMd) {
      isProgrammaticSyncRef.current = true;
      editor.commands.setContent(targetMd, false);
      isProgrammaticSyncRef.current = false;
    }
    setSlashState((prev) => ({ ...prev, open: false }));
  }, [editor, activeNote?.id]);

  // Flush unsaved edits cleanly on unmount, page hide, or unload (auto-save guarantee)
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushPendingSave();
    };
    const onUnload = () => flushPendingSave();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
      const pending = pendingSaveRef.current;
      if (pending) {
        pendingSaveRef.current = null;
        const cur = latestRef.current;
        const nextNotes = cur.notes.map((n) =>
          n.id === pending.noteId ? { ...n, markdown: pending.markdown, updatedAt: Date.now() } : n
        );
        updateObject(cur.spaceId, cur.objectId, {
          widgetConfig: { ...cur.cfg, folders: cur.folders, notes: nextNotes, paperStyle: 'dark' },
        });
      }
    };
  }, [updateObject]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isFullscreen]);

  const visibleNotes = useMemo(() => {
    let list = notes;
    if (activeFolderId !== 'all') {
      const allowed = collectDescendantFolderIds(activeFolderId, folders);
      list = list.filter((n) => n.folderId && allowed.has(n.folderId));
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (n) => n.title.toLowerCase().includes(q) || n.markdown.toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, folders, activeFolderId, searchQuery]);

  const commitFolderDraft = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!folderDraft) return;
    const trimmed = folderDraft.value.trim();
    if (!trimmed) {
      setFolderDraft(null);
      return;
    }
    flushPendingSave();
    if (folderDraft.mode === 'rename-folder' && folderDraft.targetId) {
      const nextFolders = latestRef.current.folders.map((f) =>
        f.id === folderDraft.targetId ? { ...f, name: trimmed } : f
      );
      patchCfg({ folders: nextFolders });
    } else {
      const parentId = folderDraft.mode === 'new-subfolder' ? folderDraft.targetId : null;
      const created: NoteFolder = {
        id: uid('nf'),
        name: trimmed,
        parentId,
        createdAt: Date.now(),
      };
      if (parentId) {
        setExpandedFolders((p) => ({ ...p, [parentId]: true }));
      }
      patchCfg({
        folders: [...latestRef.current.folders, created],
        activeFolderId: created.id,
      });
      setActiveFolderId(created.id);
    }
    setFolderDraft(null);
  };

  const deleteFolder = (folderId: string) => {
    flushPendingSave();
    const cur = latestRef.current;
    const toRemove = collectDescendantFolderIds(folderId, cur.folders);
    const remainingFolders = cur.folders.filter((f) => !toRemove.has(f.id));
    const fallbackFolderId = remainingFolders[0]?.id ?? null;
    const updatedNotes = cur.notes.map((n) =>
      n.folderId && toRemove.has(n.folderId) ? { ...n, folderId: fallbackFolderId } : n
    );
    const nextFolderSel = toRemove.has(String(activeFolderId)) ? 'all' : activeFolderId;
    patchCfg({
      folders: remainingFolders,
      notes: updatedNotes,
      activeFolderId: nextFolderSel,
    });
    setActiveFolderId(nextFolderSel);
  };

  const createNewNote = (explicitFolderId?: string | null) => {
    flushPendingSave();
    const cur = latestRef.current;
    const resolvedFolderId =
      explicitFolderId !== undefined
        ? explicitFolderId
        : cur.activeFolderId === 'all'
        ? cur.folders[0]?.id ?? null
        : cur.activeFolderId;
    const created: NoteDocument = {
      id: uid('note'),
      folderId: resolvedFolderId,
      title: 'Untitled Note',
      markdown: '',
      paperStyle: 'dark',
      updatedAt: Date.now(),
    };
    const nextNotes = [created, ...cur.notes];
    if (explicitFolderId) {
      setExpandedFolders((p) => ({ ...p, [explicitFolderId]: true }));
      setActiveFolderId(explicitFolderId);
    }
    setActiveNoteId(created.id);
    patchCfg({
      notes: nextNotes,
      activeNoteId: created.id,
      ...(explicitFolderId ? { activeFolderId: explicitFolderId } : {}),
    });
    window.setTimeout(() => editor?.commands.focus(), 30);
  };

  const selectNote = (noteId: string) => {
    if (noteId === activeNote?.id) return;
    flushPendingSave();
    setActiveNoteId(noteId);
    patchCfg({ activeNoteId: noteId });
  };

  const deleteNote = (noteId: string) => {
    const cur = latestRef.current;
    if (cur.notes.length <= 1) return;
    if (pendingSaveRef.current?.noteId === noteId) {
      pendingSaveRef.current = null;
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
    } else {
      flushPendingSave();
    }
    const next = latestRef.current.notes.filter((n) => n.id !== noteId);
    const nextActive = activeNote?.id === noteId ? next[0]?.id || '' : activeNote?.id || '';
    setActiveNoteId(nextActive);
    patchCfg({ notes: next, activeNoteId: nextActive });
  };

  const applyLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    const raw = linkBar.url.trim();
    if (!raw || raw === 'https://') {
      editor.chain().focus().unsetLink().run();
    } else {
      const normalized = /^(https?:|mailto:|tel:)/i.test(raw) ? raw : `https://${raw}`;
      editor.chain().focus().extendMarkRange('link').setLink({ href: normalized }).run();
    }
    setLinkBar({ open: false, url: 'https://' });
  };

  const renderFolderTree = (parentId: string | null = null, depth = 0): React.ReactNode => {
    const children = folders.filter((f) => (f.parentId || null) === parentId);
    return children.map((fld) => {
      const hasKids = folders.some((f) => f.parentId === fld.id);
      const isExpanded = expandedFolders[fld.id] ?? true;
      const isSel = activeFolderId === fld.id;
      return (
        <div key={fld.id}>
          <div
            className={`ad-an-folder-row ${isSel ? 'active' : ''}`}
            style={{ paddingLeft: `${depth * 12 + 6}px` }}
          >
            {hasKids ? (
              <button
                type="button"
                className="ad-an-chevron"
                onClick={() => setExpandedFolders((p) => ({ ...p, [fld.id]: !isExpanded }))}
                title={isExpanded ? 'Collapse subfolder' : 'Expand subfolder'}
              >
                <ChevronRight
                  size={11}
                  style={{ transform: isExpanded ? 'rotate(90deg)' : 'none' }}
                />
              </button>
            ) : (
              <span style={{ width: 13 }} />
            )}
            <button
              type="button"
              className="ad-an-folder-btn"
              onClick={() => {
                setActiveFolderId(fld.id);
                patchCfg({ activeFolderId: fld.id });
              }}
              onDoubleClick={() =>
                setFolderDraft({ mode: 'rename-folder', targetId: fld.id, value: fld.name })
              }
              title={fld.name}
            >
              <Folder size={12} className="ad-an-folder-icon" />
              <span className="ad-truncate">{fld.name}</span>
            </button>
            <button
              type="button"
              className="ad-an-row-action"
              title="Add note in folder"
              aria-label={`Add note in ${fld.name}`}
              onClick={() => createNewNote(fld.id)}
            >
              <FilePlus2 size={11} />
            </button>
            <button
              type="button"
              className="ad-an-row-action"
              title="Rename folder"
              onClick={() =>
                setFolderDraft({ mode: 'rename-folder', targetId: fld.id, value: fld.name })
              }
            >
              <Pencil size={10} />
            </button>
            <button
              type="button"
              className="ad-an-row-action"
              title="Add subfolder"
              onClick={() =>
                setFolderDraft({ mode: 'new-subfolder', targetId: fld.id, value: '' })
              }
            >
              <FolderPlus size={11} />
            </button>
            {folders.length > 1 && (
              <button
                type="button"
                className="ad-an-row-action"
                title="Delete folder"
                onClick={() => {
                  const descendants = collectDescendantFolderIds(fld.id, folders);
                  const noteCount = notes.filter((n) => n.folderId && descendants.has(n.folderId)).length;
                  setConfirmDelete({
                    kind: 'folder',
                    id: fld.id,
                    title: fld.name,
                    detail:
                      noteCount > 0
                        ? `Notes inside (${noteCount}) will be moved to another folder.`
                        : undefined,
                  });
                }}
              >
                <Trash2 size={10} />
              </button>
            )}
          </div>
          {hasKids && isExpanded && renderFolderTree(fld.id, depth + 1)}
        </div>
      );
    });
  };

  const notesContent = (
    <div
      ref={widgetRef}
      className={`ad-widget-card ad-apple-notes-widget ${isFullscreen ? 'is-fullscreen' : ''}`}
      style={{
        backgroundColor: paper.bg,
        color: paper.text,
        borderColor: paper.border,
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onKeyDown={(e) => {
        // Keep typing inside Notes isolated from global SpaceCanvas shortcuts
        e.stopPropagation();
      }}
    >
      {/* Top Notes Chrome Bar (Dark mode) */}
      <div className="ad-an-topbar" style={{ borderColor: paper.border }}>
        <div className="ad-head-actions">
          <button
            type="button"
            className={`ad-an-icon-btn ${sidebarOpen ? 'active' : ''}`}
            onClick={() => {
              const next = !sidebarOpen;
              setSidebarOpen(next);
              patchCfg({ sidebarOpen: next });
            }}
            title="Toggle folders & notes list"
            aria-label="Toggle folders list"
          >
            <PanelLeft size={14} />
          </button>
          <button
            type="button"
            className="ad-an-icon-btn"
            onClick={() => {
              if (!sidebarOpen) setSidebarOpen(true);
              setFolderDraft({ mode: 'new-folder', targetId: null, value: '' });
            }}
            title="New folder"
            aria-label="New folder"
          >
            <FolderPlus size={14} />
          </button>
          <button
            type="button"
            className="ad-an-icon-btn"
            onClick={() => createNewNote()}
            title="New note"
            aria-label="New note"
          >
            <FilePlus2 size={14} />
          </button>
          <button
            type="button"
            className={`ad-an-icon-btn ${searchOpen ? 'active' : ''}`}
            onClick={() => setSearchOpen((v) => !v)}
            title="Search notes"
            aria-label="Search notes"
          >
            <Search size={13} />
          </button>
        </div>
        <div className="ad-an-topbar-right">
          <span className="ad-an-save-status" title="Notes auto-save">
            {saveState === 'saving' ? 'Saving…' : 'Saved'}
          </span>
          <span className="ad-an-brand-label">Notes</span>
          <button
            type="button"
            className={`ad-an-icon-btn ${isFullscreen ? 'active' : ''}`}
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen notes'}
            aria-label={isFullscreen ? 'Exit fullscreen notes' : 'Fullscreen notes'}
            aria-pressed={isFullscreen}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="ad-an-search-bar" style={{ borderColor: paper.border }}>
          <Search size={12} opacity={0.6} />
          <input
            type="text"
            placeholder="Search notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ color: paper.text }}
            autoFocus
          />
          {searchQuery && (
            <button
              type="button"
              className="ad-an-chevron"
              onClick={() => setSearchQuery('')}
              aria-label="Clear note search"
            >
              <X size={11} />
            </button>
          )}
        </div>
      )}

      <div className="ad-an-body">
        {sidebarOpen && (
          <aside className="ad-an-sidebar" style={{ borderColor: paper.border }}>
            <div className="ad-an-folders-section">
              <button
                type="button"
                className={`ad-an-folder-row ad-an-all-btn ${activeFolderId === 'all' ? 'active' : ''}`}
                onClick={() => {
                  setActiveFolderId('all');
                  patchCfg({ activeFolderId: 'all' });
                }}
              >
                <Folder size={12} className="ad-an-folder-icon" />
                <span>All Notes ({notes.length})</span>
              </button>
              {renderFolderTree(null, 0)}

              {folderDraft && (
                <form className="ad-an-folder-draft" onSubmit={commitFolderDraft}>
                  <input
                    type="text"
                    placeholder={
                      folderDraft.mode === 'new-subfolder'
                        ? 'Subfolder name...'
                        : folderDraft.mode === 'rename-folder'
                        ? 'Rename folder...'
                        : 'Folder name...'
                    }
                    value={folderDraft.value}
                    onChange={(e) => setFolderDraft({ ...folderDraft, value: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setFolderDraft(null);
                      }
                    }}
                    autoFocus
                  />
                  <button type="submit" className="ad-an-chevron" title="Save">
                    <Check size={12} />
                  </button>
                  <button
                    type="button"
                    className="ad-an-chevron"
                    onClick={() => setFolderDraft(null)}
                    title="Cancel"
                  >
                    <X size={12} />
                  </button>
                </form>
              )}
            </div>

            <div className="ad-an-notes-list" style={{ borderColor: paper.border }}>
              {visibleNotes.map((n) => (
                <div
                  key={n.id}
                  className={`ad-an-note-item ${activeNote?.id === n.id ? 'active' : ''}`}
                  onClick={() => selectNote(n.id)}
                >
                  <div className="ad-an-note-item-title">{n.title || 'Untitled Note'}</div>
                  <div className="ad-an-note-item-preview">
                    <span>
                      {new Date(n.updatedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span>
                      {n.markdown.replace(/[#*_`>-]/g, '').trim().slice(0, 28) || 'Empty note'}
                    </span>
                  </div>
                  {notes.length > 1 && (
                    <button
                      type="button"
                      className="ad-an-note-del"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDelete({
                          kind: 'note',
                          id: n.id,
                          title: n.title || 'Untitled Note',
                        });
                      }}
                      title="Delete note"
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>
              ))}
              {visibleNotes.length === 0 && (
                <div className="ad-an-empty-notes">No notes in this view</div>
              )}
            </div>
          </aside>
        )}

        {/* Right Editor Pane */}
        <div className="ad-an-editor-pane">
          <div className="ad-an-note-meta">
            <span style={{ color: paper.muted }}>
              {activeNote
                ? new Date(activeNote.updatedAt).toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : ''}
            </span>
          </div>

          <input
            type="text"
            className="ad-an-title-input"
            value={activeNote?.title || ''}
            onChange={(e) => {
              if (!activeNote) return;
              flushPendingSave();
              const nextNotes = latestRef.current.notes.map((n) =>
                n.id === activeNote.id
                  ? { ...n, title: e.target.value, updatedAt: Date.now() }
                  : n
              );
              patchCfg({ notes: nextNotes });
            }}
            placeholder="Note title..."
            style={{ color: paper.text }}
          />

          <div className="ad-note-format-btns ad-an-format-strip">
            <button
              type="button"
              className={editor?.isActive('bold') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleBold().run()}
              title="Bold"
            >
              <Bold size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('italic') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              title="Italic"
            >
              <Italic size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('underline') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
              title="Underline"
            >
              <UnderlineIcon size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('highlight') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleHighlight().run()}
              title="Highlight"
            >
              <Highlighter size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('strike') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleStrike().run()}
              title="Strikethrough"
            >
              <Strikethrough size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('heading', { level: 1 }) ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
              title="Heading 1"
            >
              <Heading1 size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('heading', { level: 2 }) ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
              title="Heading 2"
            >
              <Heading2 size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('taskList') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleTaskList().run()}
              title="Checklist"
            >
              <CheckSquare size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('bulletList') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              title="Bullet list"
            >
              <List size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('orderedList') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              title="Numbered list"
            >
              <ListOrdered size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('blockquote') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              title="Quote"
            >
              <Quote size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('codeBlock') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
              title="Code block"
            >
              <Code size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('table') ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
              }
              title="Insert Table"
            >
              <TableIcon size={12} />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().setHorizontalRule().run()}
              title="Divider"
            >
              <Minus size={12} />
            </button>
            <button
              type="button"
              className={editor?.isActive('link') || linkBar.open ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (linkBar.open ? setLinkBar({ open: false, url: 'https://' }) : openLinkBar())}
              title="Link"
            >
              <Link2 size={12} />
            </button>
          </div>

          {linkBar.open && (
            <form className="ad-an-inline-link-bar" onSubmit={applyLink}>
              <input
                type="text"
                placeholder="https://example.com"
                value={linkBar.url}
                onChange={(e) => setLinkBar({ ...linkBar, url: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setLinkBar({ open: false, url: 'https://' });
                    editor?.commands.focus();
                  }
                }}
                autoFocus
              />
              <button type="submit" className="ad-an-mini-pill active">
                Apply
              </button>
              {editor?.isActive('link') && (
                <button
                  type="button"
                  className="ad-an-mini-pill"
                  onClick={() => {
                    editor.chain().focus().unsetLink().run();
                    setLinkBar({ open: false, url: 'https://' });
                  }}
                  title="Remove link"
                >
                  <Unlink size={11} />
                </button>
              )}
              <button
                type="button"
                className="ad-an-mini-pill"
                onClick={() => {
                  setLinkBar({ open: false, url: 'https://' });
                  editor?.commands.focus();
                }}
              >
                <X size={11} />
              </button>
            </form>
          )}

          {editor?.isActive('table') && (
            <div className="ad-an-table-bar">
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().addRowAfter().run()}>
                +Row
              </button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().addColumnAfter().run()}>
                +Col
              </button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().deleteRow().run()}>
                -Row
              </button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().deleteColumn().run()}>
                -Col
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  setConfirmDelete({
                    kind: 'table',
                    title: 'this table',
                  })
                }
              >
                Del Table
              </button>
            </div>
          )}

          <div className="ad-note-editor-scroll">
            <EditorContent editor={editor} className="ad-tiptap-editor" />
          </div>
        </div>
      </div>

      {slashState.open && filteredCommands.length > 0 && (
        <div
          ref={slashMenuRef}
          className="ad-slash-menu"
          style={{ left: slashState.left, top: slashState.top, bottom: 'auto' }}
        >
          {filteredCommands.map((cmd, idx) => (
            <button
              key={cmd.id}
              type="button"
              className={`ad-slash-item ${idx === slashState.index ? 'selected' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault();
                executeSlash(cmd);
              }}
            >
              {cmd.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const deleteConfirmModal =
    confirmDelete &&
    createPortal(
      <div
        className="ad-bm-modal-overlay is-portal"
        onClick={() => setConfirmDelete(null)}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ad-notes-delete-title"
      >
        <div
          className="ad-bm-modal ad-bm-confirm-modal"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setConfirmDelete(null);
            }
          }}
        >
          <div className="ad-bm-modal-head">
            <div className="ad-bm-modal-title-wrap">
              <span className="ad-confirm-warn-icon ad-bm-warn-badge">
                <AlertTriangle size={16} />
              </span>
              <h4 id="ad-notes-delete-title">
                Delete {confirmDelete.kind === 'folder' ? 'Folder' : confirmDelete.kind === 'table' ? 'Table' : 'Note'}?
              </h4>
            </div>
            <button
              type="button"
              className="ad-bm-clear-btn"
              onClick={() => setConfirmDelete(null)}
              aria-label="Cancel deletion"
            >
              <X size={14} />
            </button>
          </div>
          <p className="ad-bm-confirm-msg">
            Are you sure you want to delete <strong>&ldquo;{confirmDelete.title}&rdquo;</strong>?{' '}
            {confirmDelete.detail || 'This action cannot be undone.'}
          </p>
          <div className="ad-bm-composer-actions">
            <button
              type="button"
              className="ad-btn-ghost ad-bm-cancel-btn"
              onClick={() => setConfirmDelete(null)}
              autoFocus
            >
              Cancel
            </button>
            <button
              type="button"
              className="ad-btn-danger ad-bm-submit-btn"
              onClick={() => {
                if (confirmDelete.kind === 'folder' && confirmDelete.id) {
                  deleteFolder(confirmDelete.id);
                } else if (confirmDelete.kind === 'note' && confirmDelete.id) {
                  deleteNote(confirmDelete.id);
                } else if (confirmDelete.kind === 'table') {
                  editor?.chain().focus().deleteTable().run();
                }
                setConfirmDelete(null);
              }}
            >
              Delete
            </button>
          </div>
        </div>
      </div>,
      document.body
    );

  if (isFullscreen) {
    return (
      <>
        <div
          className="ad-widget-card ad-apple-notes-widget ad-an-fullscreen-placeholder"
          style={{
            backgroundColor: paper.bg,
            color: paper.text,
            borderColor: paper.border,
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <span>Notes open in fullscreen</span>
          <button
            type="button"
            className="ad-an-mini-pill active"
            onClick={() => setIsFullscreen(false)}
          >
            <Minimize2 size={12} /> Exit Fullscreen
          </button>
        </div>
        {createPortal(
          <div
            className="ad-an-fullscreen-backdrop"
            onMouseDown={() => setIsFullscreen(false)}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <div
              className="ad-an-fullscreen-shell"
              onMouseDown={(e) => e.stopPropagation()}
            >
              {notesContent}
            </div>
          </div>,
          document.body
        )}
        {deleteConfirmModal}
      </>
    );
  }

  return (
    <>
      {notesContent}
      {deleteConfirmModal}
    </>
  );
};

/* ---------------- TEXT OBJECT ---------------- */
export const TextCanvasObject: React.FC<{ obj: CanvasObject; interactive: boolean }> = ({
  obj,
  interactive,
}) => {
  const { activeSpace, updateObject } = useAppState();
  const ts = obj.textStyle || {
    variant: 'plain',
    fontFamily: 'DM Sans',
    color: '#1f1d1b',
    fontSize: 22,
    align: 'left',
    content: 'Double-click or type here...',
  };

  return (
    <div
      className={`ad-text-object variant-${ts.variant}`}
      style={{
        fontFamily: `'${ts.fontFamily}', sans-serif`,
        color: ts.color,
        fontSize: ts.variant === 'heading' ? Math.max(24, ts.fontSize) : ts.fontSize,
        fontWeight: ts.variant === 'heading' ? 700 : 400,
        fontStyle: ts.variant === 'italic' || ts.variant === 'quote' ? 'italic' : 'normal',
        textAlign: ts.align,
      }}
    >
      <textarea
        className="ad-text-object-input"
        value={ts.content}
        readOnly={!interactive}
        onChange={(e) =>
          updateObject(activeSpace.id, obj.id, {
            textStyle: { ...ts, content: e.target.value },
          })
        }
        style={{
          fontFamily: 'inherit',
          color: 'inherit',
          fontSize: 'inherit',
          fontWeight: 'inherit',
          fontStyle: 'inherit',
          textAlign: 'inherit',
        }}
      />
    </div>
  );
};
