import { formatMinutes, chartLines, type Share } from "@/lib/study-loop/analysis";
import type { ShareCard } from "./card";
import { siteLink, siteName } from "./site";

/** Tall enough to fill a phone, short enough that chats show it whole. */
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

/** The light theme's colours (styles/tokens.css): the picture looks the same whoever makes it. */
const INK = "#10223d";
const MUTED = "#4a5d78";
const PRIMARY = "#1e5fd4";
const SKY = "#7fb2f0";
const TINT = "#dbe9fb";
const BORDER = "#d6e2f0";
const WHITE = "#ffffff";

const LEFT = 60;
const RIGHT = CARD_WIDTH - 60;
const INNER = 116;
const SUBJECTS = 3;

/** Buddy as he is drawn on the page, as a picture: his styles are copied onto each part, without the movement. */
async function pictureOf(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const still = svg.cloneNode(true) as SVGSVGElement;
  still.classList.remove("bd-anim");
  svg.parentElement!.append(still);
  const PROPS = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "opacity", "display", "visibility", "transform", "transform-origin", "transform-box"];
  for (const el of still.querySelectorAll<SVGElement>("*")) {
    const style = getComputedStyle(el);
    const copy = PROPS.map((p) => `${p}:${style.getPropertyValue(p)}`).join(";");
    el.setAttribute("style", copy);
  }
  still.remove();
  still.removeAttribute("class");
  still.removeAttribute("style");
  still.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  // A little more than his own square, so a raised hand isn't cut off.
  still.setAttribute("viewBox", "-14 -14 148 148");
  still.setAttribute("width", "480");
  still.setAttribute("height", "480");
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(still))}`;
  await image.decode();
  return image;
}

/** Draws the card to share. `buddy` is a Buddy on the page to copy. */
export async function drawCard(card: ShareCard, { subjects, buddy }: { subjects: boolean; buddy: SVGSVGElement | null }): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const c = canvas.getContext("2d")!;
  const family = getComputedStyle(document.body).fontFamily;
  const font = (weight: number, size: number) => `${weight} ${size}px ${family}`;
  await Promise.all([600, 700, 800].map((w) => document.fonts.load(font(w, 40)).catch(() => [])));

  const text = (words: string, x: number, y: number, weight: number, size: number, color: string, align: CanvasTextAlign = "left") => {
    c.font = font(weight, size);
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(words, x, y);
  };
  const box = (x: number, y: number, w: number, h: number, r: number | number[], color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  /** Cut to fit, with an ellipsis. */
  const fit = (words: string, width: number, weight: number, size: number) => {
    c.font = font(weight, size);
    if (c.measureText(words).width <= width) return words;
    let cut = words;
    while (cut && c.measureText(`${cut}\u2026`).width > width) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}\u2026`;
  };

  const sky = c.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  sky.addColorStop(0, "#e4eefc");
  sky.addColorStop(1, "#c9dcf7");
  c.fillStyle = sky;
  c.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  c.save();
  c.shadowColor = "rgba(16, 34, 61, .12)";
  c.shadowBlur = 48;
  c.shadowOffsetY = 16;
  box(LEFT, 60, RIGHT - LEFT, 1040, 48, WHITE);
  c.restore();

  text(card.title, INNER, 156, 800, 52, INK);
  text(card.when, INNER, 208, 600, 32, MUTED);

  const rows = subjects ? card.subjects.slice(0, SUBJECTS) : [];
  const chips = card.facts;
  // The chips and the subjects sit at the bottom of the white card; the chart takes what is left above.
  let bottom = 1100 - 56;
  if (rows.length) {
    const top = bottom - rows.length * 76 + 12;
    subjectRows(rows, top);
    bottom = top - 56;
  }
  if (chips.length) {
    bottom = chipRows(chips, bottom) - 48;
  }
  if (card.bars.length) {
    text(formatMinutes(card.minutes), INNER - 6, 352, 800, 124, INK);
    c.font = font(800, 124);
    text("of focus", INNER + c.measureText(formatMinutes(card.minutes)).width + 20, 352, 700, 40, MUTED);
    chart(420, bottom);
  } else ring(248, bottom);

  // Buddy, and where to find him.
  if (buddy) c.drawImage(await pictureOf(buddy), 66, 1106, 236, 236);
  const link = siteLink();
  text("Come study with us!", 332, 1210, 800, 46, INK);
  text(fit(siteName(link), RIGHT - 332, 700, 34), 332, 1262, 700, 34, PRIMARY);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no picture"))), "image/png"));

  /** Rows of facts, filled from the bottom up. Returns the top of the first. */
  function chipRows(facts: string[], end: number): number {
    const HEIGHT = 64;
    c.font = font(700, 30);
    const lines: { fact: string; width: number }[][] = [[]];
    let used = 0;
    for (const fact of facts) {
      const width = c.measureText(fact).width + 56;
      if (used && used + width > RIGHT - INNER - 56) {
        lines.push([]);
        used = 0;
      }
      lines.at(-1)!.push({ fact, width });
      used += width + 16;
    }
    const top = end - lines.length * (HEIGHT + 16) + 16;
    lines.forEach((line, i) => {
      let x = INNER;
      for (const { fact, width } of line) {
        const y = top + i * (HEIGHT + 16);
        box(x, y, width, HEIGHT, HEIGHT / 2, TINT);
        text(fact, x + 28, y + 43, 700, 30, INK);
        x += width + 16;
      }
    });
    return top;
  }

  function subjectRows(shares: Share[], top: number) {
    const most = Math.max(...shares.map((s) => s.minutes));
    const end = RIGHT - 56;
    shares.forEach((s, i) => {
      const y = top + i * 76;
      const time = formatMinutes(s.minutes);
      text(time, end, y + 24, 800, 30, INK, "right");
      const room = end - INNER - c.measureText(time).width - 32;
      text(fit(s.name, room, 700, 30), INNER, y + 24, 700, 30, INK);
      box(INNER, y + 40, end - INNER, 12, 6, TINT);
      box(INNER, y + 40, Math.max(12, ((end - INNER) * s.minutes) / most), 12, 6, PRIMARY);
    });
  }

  function chart(top: number, end: number) {
    const base = end - 48;
    const height = base - top;
    const highest = chartLines(Math.max(...card.bars.map((b) => b.minutes), 1)).at(-1)!;
    const width = (RIGHT - 56 - INNER) / card.bars.length;
    const bar = Math.min(88, width * 0.66);
    c.fillStyle = BORDER;
    c.fillRect(INNER, base, RIGHT - 56 - INNER, 3);
    card.bars.forEach((b, i) => {
      const x = INNER + i * width + width / 2;
      const h = (b.minutes / highest) * height;
      if (b.minutes) box(x - bar / 2, base - Math.max(8, h), bar, Math.max(8, h), [Math.min(16, bar / 3), Math.min(16, bar / 3), 0, 0], b.met === false ? SKY : PRIMARY);
      if (b.label) text(b.label, x, base + 44, 600, 28, MUTED, "center");
    });
  }

  function ring(top: number, end: number) {
    const x = CARD_WIDTH / 2;
    const y = (top + end) / 2;
    const r = Math.min(270, (end - top) / 2 - 20);
    c.lineWidth = 40;
    c.lineCap = "round";
    c.strokeStyle = TINT;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.stroke();
    // Without a goal the ring is whole: it is the frame of the number.
    c.strokeStyle = PRIMARY;
    c.beginPath();
    c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (card.goal ?? 1));
    c.stroke();
    const total = formatMinutes(card.minutes);
    let size = 110;
    c.font = font(800, size);
    while (c.measureText(total).width > (r - 50) * 2 && size > 40) c.font = font(800, --size);
    text(total, x, y + size * 0.22, 800, size, INK, "center");
    text("of focus", x, y + size * 0.22 + 56, 700, 38, MUTED, "center");
  }
}
