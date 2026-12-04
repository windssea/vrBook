import { CanvasTexture, SRGBColorSpace } from "three";
import type { ReadingPage } from "./book";

export type PageAction = "previous" | "next" | "exit";

const size = 1440;
const margin = 132;
const controlTop = 1224;
const controlHeight = 100;
const controlWidth = 250;
const controls = [
  { action: "previous", label: "上一页", left: margin },
  { action: "next", label: "下一页", left: 412 },
  { action: "exit", label: "退出 VR", left: size - margin - controlWidth },
] as const;

const serif = '"Noto Serif CJK SC", "Songti SC", SimSun, serif';
const sans = '"Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
const closingPunctuation = "，。！？：；、）》」』】…";

function wrapParagraph(context: CanvasRenderingContext2D, paragraph: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const character of paragraph) {
    if (line && context.measureText(line + character).width > width && !closingPunctuation.includes(character)) {
      lines.push(line);
      line = "";
    }
    line += character;
  }
  if (line) lines.push(line);
  return lines;
}

function isEnabled(action: PageAction, page: ReadingPage) {
  if (action === "previous") return page.number > 1;
  if (action === "next") return page.number < page.total;
  return true;
}

export function createPageSurface(bookTitle: string) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const drawingContext = canvas.getContext("2d", { alpha: false });
  if (!drawingContext) throw new Error("A 2D canvas is required for the VR reading surface");

  const context = drawingContext;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;

  function draw(page: ReadingPage, hover?: PageAction) {
    context.fillStyle = "#f0f3f7";
    context.fillRect(0, 0, size, size);

    context.fillStyle = "#435873";
    context.font = `500 41px ${sans}`;
    context.textAlign = "left";
    context.fillText(bookTitle, margin, 148);
    context.textAlign = "right";
    context.fillText(`${page.number} / ${page.total}`, size - margin, 148);
    context.fillStyle = "#cbd4e2";
    context.fillRect(margin, 188, size - 2 * margin, 2);

    context.textAlign = "left";
    context.fillStyle = "#182841";
    context.font = `700 100px ${serif}`;
    context.fillText(page.title, margin, 370, size - 2 * margin);
    context.font = `54px ${serif}`;

    let y = 535;
    for (const paragraph of page.paragraphs) {
      for (const line of wrapParagraph(context, paragraph, size - 2 * margin - 30)) {
        context.fillText(line, margin, y);
        y += 84;
      }
      y += 32;
    }

    context.font = `500 43px ${sans}`;
    context.textAlign = "center";
    for (const { action, label, left } of controls) {
      const enabled = isEnabled(action, page);
      context.fillStyle = hover === action && enabled ? "#f5bd79" : "#e0e7f0";
      context.fillRect(left, controlTop, controlWidth, controlHeight);
      context.fillStyle = enabled ? "#182841" : "#66788f";
      context.fillText(label, left + controlWidth / 2, controlTop + 64);
    }
    texture.needsUpdate = true;
  }

  function findAction(u: number, v: number, page: ReadingPage) {
    const x = u * size;
    const y = (1 - v) * size;
    if (y < controlTop || y > controlTop + controlHeight) return;
    return controls.find(({ action, left }) => (
      x >= left && x <= left + controlWidth && isEnabled(action, page)
    ))?.action;
  }

  return { texture, draw, findAction };
}
