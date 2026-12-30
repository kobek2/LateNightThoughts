import sanitizeHtml from "sanitize-html";
import { editorHtml } from "./richText";

const allowedTags = [
  "p",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "sub",
  "sup",
  "a",
  "ul",
  "ol",
  "li",
  "blockquote",
  "img",
  "span",
  "div",
  "hr",
  "figure",
  "figcaption",
];

export function articleBodyToHtml(body: string) {
  const html = editorHtml(body);
  if (!html) return "";
  return sanitizeArticleHtml(html);
}

export function sanitizeArticleHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags,
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      "*": ["style", "class"],
    },
    allowedStyles: {
      "*": {
        color: [/^#(0x)?[0-9a-f]+$/i, /^rgb\(/i, /^[a-z]+$/i],
        "background-color": [/^#(0x)?[0-9a-f]+$/i, /^rgb\(/i, /^[a-z]+$/i, /^transparent$/i],
        "font-family": [/^[\w\s,"'()\-]+$/i],
        "font-size": [/^\d+(\.\d+)?(px|rem|em|%)$/],
        "font-weight": [/^(normal|bold|[1-9]00)$/],
        "font-style": [/^(normal|italic)$/],
        "text-decoration": [/^(none|underline|line-through|underline line-through)$/],
        "text-align": [/^(left|center|right|justify)$/],
        "line-height": [/^\d+(\.\d+)?$/],
        "margin-left": [/^\d+(\.\d+)?(px|rem|em)$/],
        "padding-left": [/^\d+(\.\d+)?(px|rem|em)$/],
        "text-indent": [/^\d+(\.\d+)?(px|rem|em)$/],
      },
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { rel: "noreferrer" }),
    },
    exclusiveFilter(frame) {
      if (frame.tag === "img") {
        const src = frame.attribs.src || "";
        return !isSafeImageSrc(src);
      }
      return false;
    },
  }).trim();
}

export function isSafeImageSrc(src: string) {
  return (
    src.startsWith("/api/media/") ||
    src.startsWith("/uploads/") ||
    /^https:\/\//i.test(src)
  );
}
