// Places the nodes of a diagram from their links alone: columns by order of
// the links (rows when it runs down), then the arrangement whose lines cross
// other nodes and each other least, measured on the lines as they are drawn.
import { connectorPath } from "./connectors.js";
import { updateConnectors } from "./scene.js";

const LINK_GAP = 120;
const NODE_GAP = 48;

/** Links that run against the others in a cycle: they do not set the order. */
function backLinks(ids, links) {
  const next = new Map(ids.map((id) => [id, []]));
  for (const link of links) next.get(link.from).push(link);
  const state = new Map(),
    back = new Set();
  const visit = (id) => {
    state.set(id, 1);
    for (const link of next.get(id))
      if (state.get(link.to) === 1) back.add(link);
      else if (!state.has(link.to)) visit(link.to);
    state.set(id, 2);
  };
  for (const id of ids) if (!state.has(id)) visit(id);
  return back;
}

function rankNodes(ids, links) {
  const rank = new Map(ids.map((id) => [id, 0]));
  for (let pass = 0, moved = true; moved && pass < ids.length; pass++) {
    moved = false;
    for (const { from, to } of links)
      if (rank.get(to) < rank.get(from) + 1) {
        rank.set(to, rank.get(from) + 1);
        moved = true;
      }
  }
  return rank;
}

const meets = (a, b, box) =>
  Math.min(a.x, b.x) < box.x + box.w + 6 &&
  Math.max(a.x, b.x) > box.x - 6 &&
  Math.min(a.y, b.y) < box.y + box.h + 6 &&
  Math.max(a.y, b.y) > box.y - 6;

/** How two axis-aligned pieces meet: "cross", "along" (one over the other) or null. */
function relation(a, b, c, d) {
  const flat = (p, q) => Math.abs(p.y - q.y) < 1,
    f = flat(a, b),
    g = flat(c, d);
  const overlap = (p, q, r, s) =>
    Math.min(Math.max(p, q), Math.max(r, s)) -
    Math.max(Math.min(p, q), Math.min(r, s));
  if (f === g) {
    const apart = f ? Math.abs(a.y - c.y) : Math.abs(a.x - c.x);
    const shared = f ? overlap(a.x, b.x, c.x, d.x) : overlap(a.y, b.y, c.y, d.y);
    return apart < 8 && shared > 8 ? "along" : null;
  }
  const [h1, h2, v1, v2] = f ? [a, b, c, d] : [c, d, a, b];
  return overlap(h1.x, h2.x, v1.x - 0.5, v1.x + 0.5) > 0.9 &&
    Math.min(h1.x, h2.x) + 1 < v1.x &&
    Math.max(h1.x, h2.x) - 1 > v1.x &&
    Math.min(v1.y, v2.y) + 1 < h1.y &&
    Math.max(v1.y, v2.y) - 1 > h1.y
    ? "cross"
    : null;
}

/** Lines through nodes and over each other in a drawn arrangement. */
export function lineFaults(nodes, arrows) {
  const pieces = arrows.map((arrow) => {
    const path = connectorPath(arrow);
    return path.slice(1).map((p, i) => [path[i], p]);
  });
  let through = 0,
    along = 0,
    crossings = 0;
  arrows.forEach((arrow, i) => {
    for (const node of nodes)
      if (node.id !== arrow.startId && node.id !== arrow.endId)
        if (pieces[i].some(([a, b]) => meets(a, b, node))) through++;
    for (let j = i + 1; j < arrows.length; j++) {
      const other = arrows[j];
      // Lines from or to the same node may run together before they part.
      const kin = arrow.startId === other.startId || arrow.endId === other.endId;
      let crossed = false,
        over = false;
      for (const [a, b] of pieces[i])
        for (const [c, d] of pieces[j]) {
          const how = relation(a, b, c, d);
          crossed ||= how === "cross";
          over ||= how === "along";
        }
      if (over && !kin) along++;
      if (crossed) crossings++;
    }
  });
  return { through, along, crossings };
}

/**
 * Set x and y of `nodes` ({ id, w, h }) from `links` ({ from, to }), starting at `origin`.
 * `arrows` are the board's connectors for the links, in the same order; they end up joined to the placed nodes.
 */
export function layoutDiagram(nodes, links, arrows, { down = false, x = 0, y = 0, gap = LINK_GAP, budget = 1200 } = {}) {
  const ids = nodes.map((n) => n.id),
    byId = new Map(nodes.map((n) => [n.id, n]));
  const [main, cross, long, wide] = down ? ["y", "x", "h", "w"] : ["x", "y", "w", "h"];
  const back = backLinks(ids, links),
    forward = links.filter((l) => !back.has(l) && l.from !== l.to);
  const before = new Map(ids.map((id) => [id, []])),
    after = new Map(ids.map((id) => [id, []]));
  for (const { from, to } of forward) {
    before.get(to).push(from);
    after.get(from).push(to);
  }
  const rank = rankNodes(ids, forward);
  // Positions across the direction, in half nodes.
  const step = (Math.max(...nodes.map((n) => n[wide])) + NODE_GAP) / 2;
  const slot = new Map();

  const place = () => {
    const length = [];
    for (const n of nodes) length[rank.get(n.id)] = Math.max(length[rank.get(n.id)] || 0, n[long]);
    const start = [];
    let at = 0;
    for (let r = 0; r < length.length; r++) {
      start[r] = at;
      if (length[r]) at += length[r] + gap;
    }
    for (const n of nodes) {
      n[main] = start[rank.get(n.id)] + (length[rank.get(n.id)] - n[long]) / 2;
      n[cross] = slot.get(n.id) * step - n[wide] / 2;
    }
    // A link back leaves by another side than the links onward, where there is room.
    arrows.forEach((arrow, i) => (arrow.routeAxis = back.has(links[i]) ? cross : main));
    updateConnectors([...nodes, ...arrows]);
  };
  const cost = () => {
    place();
    const { through, along, crossings } = lineFaults(nodes, arrows);
    let bends = 0,
      length = 0;
    for (const { from, to } of forward) {
      const d = Math.abs(slot.get(from) - slot.get(to));
      if (d) bends++;
      length += d + (rank.get(to) - rank.get(from)) * 0.2;
    }
    return through * 1000 + along * 300 + crossings * 60 + bends * 3 + length;
  };

  const tree = ids.every((id) => before.get(id).length <= 1) && !back.size;
  if (tree) {
    // Leaves side by side, each parent over the middle of its children.
    let next = 0;
    const visit = (id) => {
      const children = after.get(id);
      if (!children.length) {
        slot.set(id, next);
        next += 2;
        return;
      }
      children.forEach(visit);
      slot.set(id, (slot.get(children[0]) + slot.get(children.at(-1))) / 2);
    };
    for (const id of ids) if (!before.get(id).length) visit(id);
  } else {
    const ranks = [];
    for (const id of ids) (ranks[rank.get(id)] ||= []).push(id);
    const settle = (list) =>
      list.forEach((id, i) => slot.set(id, i * 2 - (list.length - 1)));
    ranks.forEach(settle);
    const mean = (near, id) => {
      const list = near.get(id).map((n) => slot.get(n));
      return list.length ? list.reduce((a, b) => a + b, 0) / list.length : slot.get(id);
    };
    for (let sweep = 0; sweep < 6; sweep++)
      for (const list of sweep % 2 ? [...ranks].reverse() : ranks) {
        const want = new Map(list.map((id) => [id, mean(sweep % 2 ? after : before, id)]));
        list.sort((a, b) => want.get(a) - want.get(b));
        settle(list);
      }
    // Then move or swap one node at a time while the drawing gets better.
    const free = (id) =>
      ids.every(
        (other) =>
          other === id ||
          rank.get(other) !== rank.get(id) ||
          Math.abs(slot.get(other) - slot.get(id)) >= 2,
      );
    const until = performance.now() + budget;
    let best = cost();
    for (let better = true; better && performance.now() < until; ) {
      better = false;
      const attempt = (change, undo, valid) => {
        change();
        const next = valid() ? cost() : Infinity;
        if (next < best - 1e-6) {
          best = next;
          return (better = true);
        }
        undo();
        return false;
      };
      for (const id of ids) {
        if (performance.now() > until) break;
        for (const by of [-1, 1, -2, 2, -3, 3, -4, 4, -6, 6]) {
          const old = slot.get(id);
          attempt(
            () => slot.set(id, old + by),
            () => slot.set(id, old),
            () => free(id),
          );
        }
        for (const other of ids) {
          if (other <= id || rank.get(other) !== rank.get(id)) continue;
          const a = slot.get(id),
            b = slot.get(other);
          attempt(
            () => (slot.set(id, b), slot.set(other, a)),
            () => (slot.set(id, a), slot.set(other, b)),
            () => true,
          );
        }
        // A node with room between its neighbors may wait a column or more.
        const from = rank.get(id),
          first = Math.max(-1, ...before.get(id).map((n) => rank.get(n))) + 1,
          last = after.get(id).length ? Math.min(...after.get(id).map((n) => rank.get(n))) - 1 : from;
        for (let r = first; r <= last; r++) {
          const old = rank.get(id);
          if (r !== old) attempt(() => rank.set(id, r), () => rank.set(id, old), () => free(id));
        }
      }
    }
  }
  place();
  const left = Math.min(...nodes.map((n) => n.x)),
    top = Math.min(...nodes.map((n) => n.y));
  for (const n of nodes) {
    n.x = Math.round(n.x - left + x);
    n.y = Math.round(n.y - top + y);
  }
  updateConnectors([...nodes, ...arrows]);
  const faults = lineFaults(nodes, arrows);
  // Square lines that share a lane cannot be told apart; curves can.
  if (faults.along)
    for (const arrow of arrows) if (arrow.lineType === "elbow") arrow.lineType = "curved";
  return faults;
}

/** One size for all nodes that holds the longest text at `fontSize`. */
export function diagramNodeSize(texts, fontSize) {
  const width = (line) =>
    [...line].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.56), 0) * fontSize;
  const lines = texts.map((text) => String(text).split("\n"));
  const w = Math.ceil(Math.min(320, Math.max(140, ...lines.flat().map((l) => width(l) + 40))));
  const count = Math.max(
    ...lines.map((ls) => ls.reduce((n, l) => n + Math.max(1, Math.ceil(width(l) / (w - 32))), 0)),
  );
  return { w, h: Math.ceil(Math.max(60, count * fontSize * 1.35 + 32)) };
}
