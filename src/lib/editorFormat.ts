export const editorFonts = [
  { label: "Source Serif", value: "var(--font-serif), Georgia, serif" },
  { label: "Fraunces", value: "var(--font-display), Georgia, serif" },
  { label: "Outfit", value: "var(--font-sans), sans-serif" },
  { label: "Libre Baskerville", value: "var(--font-baskerville), Georgia, serif" },
  { label: "Merriweather", value: "var(--font-merriweather), Georgia, serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Times New Roman", value: '"Times New Roman", Times, serif' },
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Courier New", value: '"Courier New", Courier, monospace' },
];

export const editorSizes = ["12", "14", "16", "18", "20", "24", "28", "32", "36", "48"];

export const editorColors = [
  { label: "Ink", value: "#1a1714" },
  { label: "Soft ink", value: "#3d3832" },
  { label: "Muted", value: "#5e564c" },
  { label: "Red", value: "#7f1d1d" },
  { label: "Green", value: "#176b43" },
  { label: "Navy", value: "#1e3a5f" },
  { label: "Blue", value: "#1d4e89" },
];

export const editorHighlights = [
  { label: "None", value: "transparent" },
  { label: "Yellow", value: "#f6e7a8" },
  { label: "Green", value: "#d7ead3" },
  { label: "Pink", value: "#f3d0d0" },
  { label: "Blue", value: "#d5e4f2" },
];

export function saveRange(root: HTMLElement) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.anchorNode || !root.contains(selection.anchorNode)) {
    return null;
  }
  return selection.getRangeAt(0).cloneRange();
}

export function restoreRange(range: Range | null) {
  if (!range) return;
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export function applyInlineStyle(root: HTMLElement, styles: Record<string, string>) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.anchorNode || !root.contains(selection.anchorNode)) return;
  const range = selection.getRangeAt(0);
  const span = document.createElement("span");
  for (const [key, value] of Object.entries(styles)) span.style.setProperty(key, value);
  if (range.collapsed) {
    span.append(document.createTextNode("\u200b"));
    range.insertNode(span);
    const caret = document.createRange();
    caret.setStart(span.firstChild as Text, 1);
    caret.collapse(true);
    selection.removeAllRanges();
    selection.addRange(caret);
    return;
  }
  try {
    range.surroundContents(span);
  } catch {
    const fragment = range.extractContents();
    span.append(fragment);
    range.insertNode(span);
  }
  selection.removeAllRanges();
  const next = document.createRange();
  next.selectNodeContents(span);
  selection.addRange(next);
}

export function currentBlock(root: HTMLElement) {
  const selection = window.getSelection();
  let current: Node | null = selection?.anchorNode ?? null;
  while (current && current !== root) {
    if (current instanceof HTMLElement && current.parentElement === root) return current;
    current = current.parentNode;
  }
  return null;
}

export function setBlockStyle(root: HTMLElement, styles: Record<string, string>) {
  const block = currentBlock(root);
  if (!block) return;
  for (const [key, value] of Object.entries(styles)) block.style.setProperty(key, value);
}

export function changeIndent(root: HTMLElement, direction: 1 | -1) {
  const selection = window.getSelection();
  const element = selection?.anchorNode instanceof HTMLElement ? selection.anchorNode : selection?.anchorNode?.parentElement;
  if (element?.closest("li")) {
    document.execCommand(direction > 0 ? "indent" : "outdent");
    return;
  }
  const block = currentBlock(root);
  if (!block) return;
  const current = Number.parseFloat(block.style.marginLeft || "0") || 0;
  const next = Math.max(0, Math.min(8, current + direction * 2));
  block.style.marginLeft = next ? `${next}rem` : "";
}

export function clearFormatting(root: HTMLElement) {
  document.execCommand("removeFormat");
  document.execCommand("unlink");
  const block = currentBlock(root);
  if (!block) return;
  block.removeAttribute("style");
  if (block.tagName !== "P" && block.tagName !== "UL" && block.tagName !== "OL") {
    document.execCommand("formatBlock", false, "p");
  }
}
