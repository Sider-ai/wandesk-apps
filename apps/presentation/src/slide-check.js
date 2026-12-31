// What the assistant cannot see in the numbers alone: text that runs out of
// its box or is too small to read from a seat, objects off the slide, and
// content that covers other content.
import {
  P,
  displayShapeText,
  groupParents,
  hasTextBody,
  slideBounds,
  tableLayout,
  textExtent,
} from "./model.js";

const EMU = 914400;
const inches = (emu) => Math.round((emu / EMU) * 100) / 100;
const SLACK = 0.03 * EMU;
const READABLE = 14;

export function checkSlide(pres, slide, number) {
  const size = P.getSlideSize(pres) || { width: 12192000, height: 6858000 };
  const parents = groupParents(slide);
  const problems = [];
  const content = [];
  for (const shape of P.getSlideShapes(slide)) {
    const kind = P.getShapeKind(shape);
    const id = P.getShapeId(shape);
    const b = slideBounds(pres, shape, parents);
    if (!b || kind === "group" || P.isShapeHidden(shape)) continue;
    const text = hasTextBody(shape) ? displayShapeText(pres, shape).trim() : "";
    const about = {
      slide: number,
      id,
      ...(text ? { text: text.replace(/\s+/g, " ").slice(0, 40) } : {}),
    };
    let area = { ...b };
    if (P.isTableShape(shape)) {
      area.h = Math.max(b.h, tableLayout(pres, shape).height);
      if (area.h > b.h + SLACK)
        problems.push({
          ...about,
          problem: `The table's rows need ${inches(area.h)} in, not ${inches(b.h)}. Use a smaller size, fewer rows or more height.`,
        });
    } else if (text && !parents.has(id)) {
      const extent = textExtent(pres, shape);
      if (extent) {
        if (extent.over > SLACK)
          problems.push({
            ...about,
            problem: `The text needs a box ${inches(extent.needed)} in high, not ${inches(b.h)}. Make it higher or wider, the font smaller or the text shorter.`,
          });
        // The footer and the slide number may be small.
        if (extent.smallest < READABLE && b.y < size.height * 0.9)
          problems.push({
            ...about,
            problem: `The text is ${Math.round(extent.smallest * 10) / 10} pt, too small for a projected slide. Use at least ${READABLE} pt; shorten or drop text to make room.`,
          });
        area = { x: b.x, y: extent.y, w: b.w, h: extent.h };
      }
    }
    if (
      area.x < -SLACK ||
      area.y < -SLACK ||
      area.x + area.w > size.width + SLACK ||
      area.y + area.h > size.height + SLACK
    )
      problems.push({
        ...about,
        problem: `Runs off the slide: x ${inches(area.x)} to ${inches(area.x + area.w)}, y ${inches(area.y)} to ${inches(area.y + area.h)}.`,
      });
    if (
      text ||
      P.isTableShape(shape) ||
      P.isChartShape(shape) ||
      kind === "picture"
    )
      content.push({
        id,
        area,
        picture: kind === "picture",
        text: !!text,
        about,
      });
  }
  content.forEach((a, i) => {
    for (const b of content.slice(i + 1)) {
      // Text laid over a picture is a design, not a mistake.
      if ((a.picture && b.text) || (b.picture && a.text)) continue;
      const w =
        Math.min(a.area.x + a.area.w, b.area.x + b.area.w) -
        Math.max(a.area.x, b.area.x);
      const h =
        Math.min(a.area.y + a.area.h, b.area.y + b.area.h) -
        Math.max(a.area.y, b.area.y);
      if (w > SLACK && h > SLACK)
        problems.push({
          ...b.about,
          problem: `Overlaps id ${a.id} by ${inches(w)} × ${inches(h)} in.`,
        });
    }
  });
  return problems;
}
