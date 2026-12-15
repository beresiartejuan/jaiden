import { EditorState, Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap, placeholder, drawSelection } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, redoDepth, undoDepth } from "@codemirror/commands";
import {
  StreamLanguage,
  HighlightStyle,
  syntaxHighlighting,
  bracketMatching,
} from "@codemirror/language";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { markdown } from "@codemirror/lang-markdown";
import { tags, tagHighlighter, highlightCode } from "@lezer/highlight";

const KEYWORDS = new Set(["plot", "plot3d", "nintegrate"]);
const CONSTS = new Set(["pi", "e", "inf"]);

const mathLang = StreamLanguage.define<Record<string, never>>({
  name: "jaiden-math",
  startState: () => ({}),
  token(stream) {
    if (stream.eatSpace()) return null;
    const before = stream.string.slice(0, stream.pos);
    if (/^\s*$/.test(before) && stream.match(/^[A-Za-z_]\w*(?=\s*(?:\([^()]*\))?\s*=(?!=))/)) return "def";
    if (stream.peek() === "#") {
      stream.skipToEnd();
      return "cmt";
    }
    if (stream.match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/)) return "num";
    if (stream.match(/^[A-Za-z_]\w*/)) {
      const w = stream.current();
      if (KEYWORDS.has(w)) return "kw";
      if (CONSTS.has(w)) return "const";
      if (stream.peek() === "(") return "fn";
      return "var";
    }
    if (stream.match(/^[-+*/^=<>!,:;%]+/)) return "op";
    stream.next();
    return "punct";
  },
  tokenTable: {
    num: tags.number,
    fn: tags.function(tags.variableName),
    kw: tags.keyword,
    def: tags.definition(tags.variableName),
    op: tags.operator,
    cmt: tags.comment,
    const: tags.atom,
    punct: tags.punctuation,
    var: tags.variableName,
  },
});

const highlight = HighlightStyle.define([
  { tag: tags.number, color: "var(--syn-num)" },
  { tag: tags.function(tags.variableName), color: "var(--syn-fn)" },
  { tag: tags.keyword, color: "var(--syn-kw)", fontWeight: "600" },
  { tag: tags.definition(tags.variableName), color: "var(--syn-def)", fontWeight: "600" },
  { tag: tags.operator, color: "var(--syn-op)" },
  { tag: tags.punctuation, color: "var(--syn-op)" },
  { tag: tags.atom, color: "var(--syn-const)" },
  { tag: tags.comment, color: "var(--syn-cmt)", fontStyle: "italic" },
  { tag: tags.heading, color: "var(--syn-head)", fontWeight: "700" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.link, color: "var(--syn-fn)" },
  { tag: tags.url, color: "var(--syn-fn)" },
  { tag: tags.monospace, color: "var(--syn-def)" },
  { tag: tags.quote, color: "var(--muted)" },
  { tag: tags.processingInstruction, color: "var(--muted)" },
  { tag: tags.contentSeparator, color: "var(--muted)" },
]);

const theme = EditorView.theme({
  "&": { backgroundColor: "transparent", color: "var(--fg)", fontSize: "13.5px" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.65", overflow: "auto" },
  ".cm-content": { padding: "10px 0", caretColor: "var(--accent)" },
  ".cm-line": { padding: "0 14px" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--accent)", borderLeftWidth: "2px" },
  ".cm-selectionBackground": { background: "var(--selection) !important" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": { background: "var(--selection) !important" },
  ".cm-placeholder": { color: "var(--muted)", opacity: "0.7" },
  "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--accent-soft)", outline: "1px solid var(--accent)", color: "inherit" },
  ".cm-tooltip": {
    background: "var(--surface-2)",
    border: "1px solid var(--border-strong)",
    borderRadius: "10px",
    boxShadow: "var(--shadow-lg)",
    overflow: "hidden",
    fontFamily: "var(--font-mono)",
    fontSize: "12.5px",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": { fontFamily: "var(--font-mono)", maxHeight: "240px", padding: "4px" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "3px 8px", borderRadius: "6px", color: "var(--fg-2)" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": { background: "var(--accent-soft)", color: "var(--fg)" },
  ".cm-completionDetail": { color: "var(--muted)", marginLeft: "8px", fontStyle: "normal" },
  ".cm-completionMatchedText": { color: "var(--accent)", textDecoration: "none", fontWeight: "700" },
  ".cm-completionIcon": { opacity: "0.6" },
});

export interface Completion {
  label: string;
  type: "function" | "variable" | "constant" | "keyword";
  detail?: string;
}

export interface EditorHandlers {
  shiftEnter?: () => boolean | void;
  ctrlEnter?: () => boolean | void;
  altEnter?: () => boolean | void;
  escape?: () => boolean | void;
  /** Single-line editors only. */
  enter?: () => boolean | void;
  change?: (value: string) => void;
  focus?: () => void;
  blur?: () => void;
}

export function buildExtensions(opts: {
  lang: "math" | "markdown";
  placeholder?: string;
  completions?: () => Completion[];
  handlers: () => EditorHandlers;
  /** One line only (plot cell fields): line breaks are refused; Enter calls `handlers.enter`. */
  singleLine?: boolean;
  /** Accessible name of the editable area. */
  label?: string;
}): Extension[] {
  const call = (k: keyof EditorHandlers) => () => {
    const f = opts.handlers()[k] as (() => boolean | void) | undefined;
    if (!f) return false;
    f();
    return true;
  };
  const exts: Extension[] = [
    Prec.highest(
      keymap.of([
        { key: "Shift-Enter", run: call("shiftEnter"), preventDefault: true },
        { key: "Mod-Enter", run: call("ctrlEnter"), preventDefault: true },
        { key: "Alt-Enter", run: call("altEnter"), preventDefault: true },
        { key: "Escape", run: call("escape") },
      ]),
    ),
    history(),
    drawSelection(),
    bracketMatching(),
    syntaxHighlighting(highlight),
    theme,
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap]),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) opts.handlers().change?.(u.state.doc.toString());
    }),
    EditorView.domEventHandlers({
      focus: () => void opts.handlers().focus?.(),
      blur: () => void opts.handlers().blur?.(),
    }),
  ];
  if (opts.placeholder) exts.push(placeholder(opts.placeholder));
  if (opts.label) exts.push(EditorView.contentAttributes.of({ "aria-label": opts.label }));
  if (opts.singleLine) {
    // Before the default keymap (same precedence, earlier wins); an open completion list still takes Enter.
    exts.unshift(keymap.of([{ key: "Enter", run: call("enter") }]));
    exts.push(EditorState.transactionFilter.of((tr) => (tr.docChanged && tr.newDoc.lines > 1 ? [] : tr)));
  }
  if (opts.lang === "math") {
    exts.push(mathLang, closeBrackets());
    const getC = opts.completions;
    if (getC) {
      exts.push(
        autocompletion({
          icons: false,
          override: [
            (ctx: CompletionContext): CompletionResult | null => {
              const w = ctx.matchBefore(/[A-Za-z_]\w*/);
              if (!w) return null;
              return {
                from: w.from,
                options: getC().map((c) => ({ label: c.label, type: c.type, detail: c.detail })),
                validFor: /^\w*$/,
              };
            },
          ],
        }),
      );
    }
  } else {
    exts.push(markdown(), EditorView.lineWrapping, closeBrackets());
  }
  return exts;
}

export { EditorState, EditorView };

const staticHighlighter = tagHighlighter([
  { tag: tags.number, class: "tk-num" },
  { tag: tags.function(tags.variableName), class: "tk-fn" },
  { tag: tags.keyword, class: "tk-kw" },
  { tag: tags.definition(tags.variableName), class: "tk-def" },
  { tag: tags.operator, class: "tk-op" },
  { tag: tags.punctuation, class: "tk-op" },
  { tag: tags.atom, class: "tk-const" },
  { tag: tags.comment, class: "tk-cmt" },
]);

const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Syntax-highlighted HTML (no CodeMirror view) of math source: a cheap stand-in until the cell is edited. */
export function staticMathHtml(src: string): string {
  const tree = mathLang.parser.parse(src);
  let out = "";
  highlightCode(
    src,
    tree,
    staticHighlighter,
    (text, cls) => {
      out += cls ? `<span class="${cls}">${escHtml(text)}</span>` : escHtml(text);
    },
    () => {
      out += "\n";
    },
  );
  return out;
}

/** Undo / redo depth of the cell editor containing `target`, or null if it is not inside one. */
export function editorHistoryDepths(target: EventTarget | null): { undo: number; redo: number } | null {
  if (!(target instanceof Element)) return null;
  const dom = target.closest<HTMLElement>(".cm-editor");
  const view = dom ? EditorView.findFromDOM(dom) : null;
  return view ? { undo: undoDepth(view.state), redo: redoDepth(view.state) } : null;
}
