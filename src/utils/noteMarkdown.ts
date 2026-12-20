import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const CODE_KEYWORDS = new Set([
  'abstract', 'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'debugger', 'default', 'def', 'del', 'delete', 'do', 'elif', 'else', 'enum', 'except',
  'export', 'extends', 'false', 'False', 'finally', 'for', 'from', 'function', 'global',
  'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'is', 'lambda', 'let',
  'new', 'None', 'null', 'or', 'and', 'not', 'pass', 'private', 'protected', 'public',
  'raise', 'readonly', 'return', 'select', 'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE',
  'DELETE', 'JOIN', 'static', 'super', 'switch', 'this', 'throw', 'true', 'True', 'try',
  'type', 'typeof', 'undefined', 'var', 'void', 'while', 'with', 'yield',
]);

const CODE_BUILTINS = new Set([
  'Array', 'Boolean', 'Date', 'Error', 'JSON', 'Map', 'Math', 'Number', 'Object', 'Promise',
  'RegExp', 'Set', 'String', 'Symbol', 'console', 'document', 'window', 'fetch', 'print',
  'len', 'range', 'str', 'int', 'float', 'list', 'dict', 'bool', 'number', 'string', 'boolean',
]);

const TOKEN_REGEX =
  /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*)|(`(?:\\[\s\S]|[^`])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_$][A-Za-z0-9_$]*\b)(?=\s*\()|(\b[A-Za-z_$][A-Za-z0-9_$]*\b)|(<\/?[A-Za-z][A-Za-z0-9-]*\b[^>]*>)/g;

function buildCodeDecorations(doc: any): DecorationSet {
  const decorations: Decoration[] = [];

  doc.descendants((node: any, pos: number) => {
    if (node.type.name !== 'codeBlock') return;
    const text: string = node.textContent || '';
    if (!text) return false;
    const basePos = pos + 1;

    TOKEN_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = TOKEN_REGEX.exec(text)) !== null) {
      const start = basePos + match.index;
      const end = start + match[0].length;
      if (match[1]) {
        decorations.push(Decoration.inline(start, end, { class: 'ad-hl-comment' }));
      } else if (match[2]) {
        decorations.push(Decoration.inline(start, end, { class: 'ad-hl-string' }));
      } else if (match[3]) {
        decorations.push(Decoration.inline(start, end, { class: 'ad-hl-number' }));
      } else if (match[4]) {
        const cls = CODE_KEYWORDS.has(match[4]) ? 'ad-hl-keyword' : 'ad-hl-fn';
        decorations.push(Decoration.inline(start, end, { class: cls }));
      } else if (match[5]) {
        if (CODE_KEYWORDS.has(match[5])) {
          decorations.push(Decoration.inline(start, end, { class: 'ad-hl-keyword' }));
        } else if (CODE_BUILTINS.has(match[5])) {
          decorations.push(Decoration.inline(start, end, { class: 'ad-hl-type' }));
        }
      } else if (match[6]) {
        decorations.push(Decoration.inline(start, end, { class: 'ad-hl-tag' }));
      }
    }
    return false;
  });

  return DecorationSet.create(doc, decorations);
}

/**
 * Lightweight ProseMirror decoration plugin providing syntax highlighting for Note code blocks.
 */
export const CodeBlockSyntaxHighlight = Extension.create({
  name: 'codeBlockSyntaxHighlight',
  addProseMirrorPlugins() {
    const key = new PluginKey('codeBlockSyntaxHighlight');
    return [
      new Plugin({
        key,
        state: {
          init: (_config, state) => buildCodeDecorations(state.doc),
          apply: (tr, oldSet) => (tr.docChanged ? buildCodeDecorations(tr.doc) : oldSet),
        },
        props: {
          decorations: (state) => key.getState(state),
        },
      }),
    ];
  },
});

const LIST_LINE_RE = /^[ \t]*(?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/;

/**
 * Normalizes copied Markdown so list/checklist items stay tight (no extra blank lines between items)
 * and excessive blank lines outside fenced code blocks are collapsed.
 */
export function normalizeMarkdownForClipboard(raw: string): string {
  const normalized = raw.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const out: string[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^[ \t]*```/.test(line)) {
      inFence = !inFence;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }

    // Drop single blank lines separating consecutive list / task-list items
    if (line.trim() === '' && out.length > 0 && i + 1 < lines.length) {
      const prev = out[out.length - 1];
      let nextIdx = i + 1;
      while (nextIdx < lines.length && lines[nextIdx].trim() === '') nextIdx++;
      if (nextIdx < lines.length && LIST_LINE_RE.test(prev) && LIST_LINE_RE.test(lines[nextIdx])) {
        i = nextIdx - 1;
        continue;
      }
      if (out[out.length - 1].trim() === '') {
        continue;
      }
    }
    out.push(line);
  }

  return out.join('\n').trim();
}

/**
 * Unwraps redundant single <p> inside <li> tags when exporting clipboard HTML so external
 * Markdown/rich-text apps do not inject extra vertical gaps between list items.
 */
export function compactListHtmlForClipboard(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return html;
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('li').forEach((li) => {
      const children = Array.from(li.children);
      if (children.length === 1 && children[0].tagName === 'P') {
        const p = children[0];
        while (p.firstChild) li.insertBefore(p.firstChild, p);
        p.remove();
      }
    });
    return doc.body.innerHTML;
  } catch {
    return html;
  }
}

/** Heuristic check for plain-text clipboard content containing Markdown formatting. */
export function looksLikeMarkdown(text: string): boolean {
  const clean = text.replace(/\r\n?/g, '\n');
  if (/^[ \t]*```/m.test(clean)) return true;
  if (/^[ \t]{0,3}#{1,6}\s+\S/m.test(clean)) return true;
  if (/^[ \t]*(?:[-*+]\s+\[[ xX]\]|[-*+]\s+\S|\d+[.)]\s+\S)/m.test(clean)) return true;
  if (/^[ \t]*>\s+\S/m.test(clean)) return true;
  if (/^\|.+\|\s*\n\|[\s:|-]+\|/m.test(clean)) return true;
  if (/(\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\[[^\]]+\]\(https?:\/\/[^)]+\))/.test(clean)) {
    return true;
  }
  return false;
}
