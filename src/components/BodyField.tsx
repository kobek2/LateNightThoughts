"use client";

import { forwardRef, memo, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { wordCount } from "@/lib/format";
import {
  applyInlineStyle,
  changeIndent,
  clearFormatting,
  currentBlock,
  editorFonts,
  editorHighlights,
  editorSizes,
  restoreRange,
  saveRange,
  setBlockStyle,
} from "@/lib/editorFormat";
import { editorHtml, normalizeEditor, normalizeUrl, repairLists } from "@/lib/richText";

type SurfaceHandle = {
  element: HTMLDivElement | null;
  load: (html: string) => void;
};

type Handlers = {
  onInput: () => void;
  onCommand: (kind: string) => void;
};

export function BodyField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const surface = useRef<SurfaceHandle>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const savedRange = useRef<Range | null>(null);
  const onChangeRef = useRef(onChange);
  const handlers = useRef<Handlers>({ onInput: () => {}, onCommand: () => {} });
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [active, setActive] = useState({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    list: false,
    steps: false,
    quote: false,
  });
  onChangeRef.current = onChange;
  handlers.current = { onInput: publishHtml, onCommand: (kind) => apply(kind) };

  useLayoutEffect(() => {
    surface.current?.load(value);
  }, [value]);

  useEffect(() => {
    const onSelection = () => setActive(readActive(surface.current?.element ?? null));
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, []);

  useEffect(() => {
    if (linkUrl !== null) linkRef.current?.focus();
  }, [linkUrl]);

  function remember() {
    const root = surface.current?.element;
    if (root) savedRange.current = saveRange(root);
  }

  function focusSaved() {
    const root = surface.current?.element;
    if (!root) return null;
    root.focus();
    restoreRange(savedRange.current);
    document.execCommand("defaultParagraphSeparator", false, "p");
    return root;
  }

  function publishHtml() {
    const root = surface.current?.element;
    if (!root || !surface.current) return "";
    repairLists(root);
    const html = root.innerHTML;
    surface.current.load(html);
    onChangeRef.current(html);
    setActive(readActive(root));
    return html;
  }

  function apply(kind: string) {
    const root = focusSaved();
    if (!root) return;
    normalizeEditor(root);
    if (!root.innerHTML.trim()) root.innerHTML = "<p><br></p>";
    const block = currentBlock(root);
    if (kind === "bold") document.execCommand("bold");
    else if (kind === "italic") document.execCommand("italic");
    else if (kind === "underline") document.execCommand("underline");
    else if (kind === "strike") document.execCommand("strikeThrough");
    else if (kind === "undo") document.execCommand("undo");
    else if (kind === "redo") document.execCommand("redo");
    else if (kind === "left" || kind === "center" || kind === "right" || kind === "justify") {
      document.execCommand(
        kind === "left" ? "justifyLeft" : kind === "center" ? "justifyCenter" : kind === "right" ? "justifyRight" : "justifyFull",
      );
    } else if (kind === "list") document.execCommand("insertUnorderedList");
    else if (kind === "steps") document.execCommand("insertOrderedList");
    else if (kind === "quote") {
      document.execCommand("formatBlock", false, block?.closest("blockquote") ? "p" : "blockquote");
    } else if (kind === "clear") clearFormatting(root);
    else if (kind === "outdent") changeIndent(root, -1);
    else if (kind === "indent") changeIndent(root, 1);
    else if (kind === "link") {
      savedRange.current = saveRange(root);
      const anchor = anchorFromSelection(root);
      setLinkUrl(anchor?.getAttribute("href") ?? "https://");
      return;
    } else if (kind === "image") {
      savedRange.current = saveRange(root);
      fileRef.current?.click();
      return;
    }
    repairLists(root);
    publishHtml();
  }

  function applyStyle(tag: string) {
    const root = focusSaved();
    if (!root) return;
    if (tag === "blockquote") document.execCommand("formatBlock", false, "blockquote");
    else document.execCommand("formatBlock", false, tag);
    repairLists(root);
    publishHtml();
  }

  function applyFont(font: string) {
    const root = focusSaved();
    if (!root || !font) return;
    applyInlineStyle(root, { "font-family": font });
    publishHtml();
  }

  function applySize(size: string) {
    const root = focusSaved();
    if (!root || !size) return;
    applyInlineStyle(root, { "font-size": `${size}px` });
    publishHtml();
  }

  function applyColor(color: string) {
    const root = focusSaved();
    if (!root || !color) return;
    applyInlineStyle(root, { color });
    publishHtml();
  }

  function applyHighlight(color: string) {
    const root = focusSaved();
    if (!root || !color) return;
    applyInlineStyle(root, { "background-color": color });
    publishHtml();
  }

  function applySpacing(value: string) {
    const root = focusSaved();
    if (!root || !value) return;
    setBlockStyle(root, { "line-height": value });
    publishHtml();
  }

  function commitLink() {
    const root = surface.current?.element;
    if (!root || linkUrl === null) return;
    const url = normalizeUrl(linkUrl);
    root.focus();
    restoreRange(savedRange.current);
    const selection = window.getSelection();
    if (!url) document.execCommand("unlink");
    else if (selection?.isCollapsed) {
      const label = url.replace(/^https?:\/\//, "");
      document.execCommand("insertHTML", false, `<a href="${escapeAttr(url)}">${escapeText(label)}</a>`);
    } else document.execCommand("createLink", false, url);
    setLinkUrl(null);
    publishHtml();
  }

  async function uploadImage(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const data = new FormData();
      data.append("file", file);
      const response = await fetch("/api/uploads", { method: "POST", body: data });
      const result = (await response.json()) as { error?: string; url?: string; alt?: string };
      if (!response.ok || !result.url) {
        setUploadError(result.error || "The image could not be uploaded.");
        return;
      }
      const root = focusSaved();
      if (!root) return;
      const figure = document.createElement("figure");
      const image = document.createElement("img");
      image.src = result.url;
      image.alt = result.alt || "Article image";
      const caption = document.createElement("figcaption");
      caption.textContent = "Caption";
      figure.append(image, caption);
      const block = currentBlock(root);
      if (block) block.after(figure);
      else root.append(figure);
      publishHtml();
    } catch {
      setUploadError("The image could not be uploaded.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="field body-field">
      <div className="section-head">
        <span className="label">Body</span>
      </div>
      <div className="format-dock">
        <div className="format-bar" role="toolbar" aria-label="Body formatting">
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("undo")}>
            Undo
          </button>
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("redo")}>
            Redo
          </button>
          <select className="format-select" aria-label="Style" defaultValue="" onMouseDown={remember} onChange={(event) => { applyStyle(event.target.value); event.target.value = ""; }}>
            <option value="" disabled>Style</option>
            <option value="p">Normal</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
            <option value="blockquote">Quote</option>
          </select>
          <select className="format-select" aria-label="Font" defaultValue="" onMouseDown={remember} onChange={(event) => { applyFont(event.target.value); event.target.value = ""; }}>
            <option value="" disabled>Font</option>
            {editorFonts.map((font) => (
              <option key={font.label} value={font.value}>{font.label}</option>
            ))}
          </select>
          <select className="format-select format-size" aria-label="Size" defaultValue="" onMouseDown={remember} onChange={(event) => { applySize(event.target.value); event.target.value = ""; }}>
            <option value="" disabled>Size</option>
            {editorSizes.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
          <button type="button" className={`format-bold${active.bold ? " is-active" : ""}`} aria-pressed={active.bold} title="Bold (⌘B)" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("bold")}>B</button>
          <button type="button" className={`format-italic${active.italic ? " is-active" : ""}`} aria-pressed={active.italic} title="Italic (⌘I)" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("italic")}>I</button>
          <button type="button" className={`format-underline${active.underline ? " is-active" : ""}`} aria-pressed={active.underline} title="Underline (⌘U)" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("underline")}>U</button>
          <button type="button" className={`format-strike${active.strike ? " is-active" : ""}`} aria-pressed={active.strike} title="Strikethrough" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("strike")}>S</button>
          <label className="format-swatch" title="Text color">
            <span>A</span>
            <input type="color" aria-label="Text color" defaultValue="#1a1714" onMouseDown={remember} onChange={(event) => applyColor(event.target.value)} />
          </label>
          <select className="format-select" aria-label="Highlight" defaultValue="" onMouseDown={remember} onChange={(event) => { applyHighlight(event.target.value); event.target.value = ""; }}>
            <option value="" disabled>Highlight</option>
            {editorHighlights.map((item) => (
              <option key={item.label} value={item.value}>{item.label}</option>
            ))}
          </select>
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("left")}>Left</button>
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("center")}>Center</button>
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("right")}>Right</button>
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("justify")}>Justify</button>
          <button type="button" className={`format-tool${active.list ? " is-active" : ""}`} aria-pressed={active.list} onMouseDown={(event) => event.preventDefault()} onClick={() => apply("list")}>List</button>
          <button type="button" className={`format-tool${active.steps ? " is-active" : ""}`} aria-pressed={active.steps} onMouseDown={(event) => event.preventDefault()} onClick={() => apply("steps")}>Steps</button>
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("outdent")}>Outdent</button>
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("indent")}>Indent</button>
          <select className="format-select" aria-label="Line spacing" defaultValue="" onMouseDown={remember} onChange={(event) => { applySpacing(event.target.value); event.target.value = ""; }}>
            <option value="" disabled>Spacing</option>
            <option value="1">1.0</option>
            <option value="1.15">1.15</option>
            <option value="1.5">1.5</option>
            <option value="2">2.0</option>
          </select>
          <button type="button" className="format-tool" title="Link (⌘K)" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("link")}>Link</button>
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("image")} disabled={uploading}>
            {uploading ? "Uploading…" : "Image"}
          </button>
          <button type="button" className="format-tool" onMouseDown={(event) => event.preventDefault()} onClick={() => apply("clear")}>Clear</button>
          <input
            ref={fileRef}
            className="editor-fallback"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            aria-label="Upload an image"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadImage(file);
            }}
          />
        </div>
      </div>
      {linkUrl !== null && (
        <div className="link-bar">
          <label>
            <span>Link address</span>
            <input
              ref={linkRef}
              className="line-input"
              value={linkUrl}
              onChange={(event) => setLinkUrl(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitLink();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  setLinkUrl(null);
                  surface.current?.element?.focus();
                }
              }}
              placeholder="https://"
              aria-label="Link address"
            />
          </label>
          <button type="button" className="button secondary" onClick={commitLink}>
            Add link
          </button>
        </div>
      )}
      {uploadError && <p className="form-error">{uploadError}</p>}
      <div className="editor-frame">
        {!value.trim() && <span className="editor-placeholder">Write the argument.</span>}
        <WritingSurface ref={surface} initial={value} handlers={handlers} />
        <textarea className="editor-fallback" value={value} required tabIndex={-1} aria-hidden="true" onChange={() => undefined} />
      </div>
      <p className="word-count">
        {wordCount(value)} {wordCount(value) === 1 ? "word" : "words"}
      </p>
    </div>
  );
}

const WritingSurface = memo(
  forwardRef<SurfaceHandle, { initial: string; handlers: RefObject<Handlers> }>(function WritingSurface({ initial, handlers }, forwarded) {
    const ref = useRef<HTMLDivElement>(null);
    const emitted = useRef(initial);

    useLayoutEffect(() => {
      if (ref.current) ref.current.innerHTML = editorHtml(emitted.current);
    }, []);

    useImperativeHandle(forwarded, () => ({
      get element() {
        return ref.current;
      },
      load(html: string) {
        if (html === emitted.current) return;
        emitted.current = html;
        const root = ref.current;
        if (!root || root.contains(document.activeElement)) return;
        root.innerHTML = editorHtml(html);
      },
    }));

    return (
      <div
        ref={ref}
        className="editor-surface prose"
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label="Body"
        suppressContentEditableWarning
        onFocus={() => document.execCommand("defaultParagraphSeparator", false, "p")}
        onInput={() => {
          if (ref.current) {
            normalizeEditor(ref.current);
            repairLists(ref.current);
          }
          handlers.current.onInput();
        }}
        onKeyDown={(event) => {
          const command = event.metaKey || event.ctrlKey;
          if (event.key === "Tab") {
            event.preventDefault();
            const root = event.currentTarget;
            changeIndent(root, event.shiftKey ? -1 : 1);
            handlers.current.onInput();
            return;
          }
          if (!command) return;
          const key = event.key.toLowerCase();
          if (key === "b" || key === "i" || key === "u" || key === "k") {
            event.preventDefault();
            handlers.current.onCommand(key === "b" ? "bold" : key === "i" ? "italic" : key === "u" ? "underline" : "link");
          } else if (key === "z") {
            event.preventDefault();
            handlers.current.onCommand(event.shiftKey ? "redo" : "undo");
          } else if (key === "enter") {
            event.preventDefault();
            event.currentTarget.closest("form")?.requestSubmit();
          }
        }}
        onPaste={(event) => {
          const image = [...event.clipboardData.files].find((file) => file.type.startsWith("image/"));
          if (image) {
            event.preventDefault();
            const input = event.currentTarget.closest(".body-field")?.querySelector<HTMLInputElement>('input[type="file"]');
            if (input) {
              const transfer = new DataTransfer();
              transfer.items.add(image);
              input.files = transfer.files;
              input.dispatchEvent(new Event("change", { bubbles: true }));
            }
            return;
          }
          event.preventDefault();
          const html = event.clipboardData.getData("text/html");
          const text = event.clipboardData.getData("text/plain");
          document.execCommand("insertHTML", false, html || editorHtml(text) || escapeText(text));
          handlers.current.onInput();
        }}
      />
    );
  }),
  () => true,
);

function readActive(root: HTMLElement | null) {
  if (!root) return { bold: false, italic: false, underline: false, strike: false, list: false, steps: false, quote: false };
  const selection = window.getSelection();
  if (!selection?.anchorNode || !root.contains(selection.anchorNode)) {
    return { bold: false, italic: false, underline: false, strike: false, list: false, steps: false, quote: false };
  }
  const element = selection.anchorNode instanceof HTMLElement ? selection.anchorNode : selection.anchorNode.parentElement;
  return {
    bold: document.queryCommandState("bold"),
    italic: document.queryCommandState("italic"),
    underline: document.queryCommandState("underline"),
    strike: document.queryCommandState("strikeThrough"),
    list: Boolean(element?.closest("ul")),
    steps: Boolean(element?.closest("ol")),
    quote: Boolean(element?.closest("blockquote")),
  };
}

function anchorFromSelection(root: HTMLElement) {
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  if (!node || !root.contains(node)) return null;
  const element = node instanceof HTMLElement ? node : node.parentElement;
  return element?.closest("a") ?? null;
}

function escapeText(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(text: string) {
  return escapeText(text).replace(/"/g, "&quot;");
}
