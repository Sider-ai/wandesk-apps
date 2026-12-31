import { TOOLS } from "./app-tools.js";
import {
  CHART_ARGS,
  chartSpec,
  ignoredFields,
} from "./charts/chart-options.js";
import { P, THEMES } from "./model.js";
import { checkSlide } from "./slide-check.js";

const toolIds = {
  get_presentation: "file.outline",
  find_text: "edit.find",
  select: "edit.select",
  set_text: "edit.set_text",
  set_table_cells: "edit.set_table_cells",
  delete_objects: "edit.delete_objects",
  replace_text: "edit.replace",
  read_slide: "slide.read",
  add_slide: "slide.add",
  duplicate_slide: "slide.duplicate",
  move_slide: "slide.move",
  delete_slides: "slide.delete",
  set_slide_properties: "slide.properties",
  set_notes: "slide.notes",
  add_text: "insert.text",
  add_shape: "insert.shape",
  add_line: "insert.line",
  add_table: "insert.table",
  format_text: "format.text",
  style_objects: "format.objects",
  apply_theme: "format.theme",
  set_bounds: "arrange.bounds",
  reorder_objects: "arrange.reorder",
};

// The commands' own names, in text written for the tools behind them.
const commandNames = (text) =>
  text.replace(/\b[a-z]+_[a-z_]+\b/g, (name) => toolIds[name] ?? name);

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const c of a) {
    let diagonal = row[0]++;
    for (let i = 1; i <= b.length; i++) {
      const previous = row[i];
      row[i] = Math.min(
        previous + 1,
        row[i - 1] + 1,
        diagonal + Number(c !== b[i - 1]),
      );
      diagonal = previous;
    }
  }
  return row[b.length];
}

const frame = {
  slide: "1-based integer (default current)",
  x: "inches (default 1)",
  y: "inches (default 1)",
  w: "positive inches (default 6)",
  h: "positive inches (default 4)",
  name: "string?",
};

// Chart fields that do not exist would otherwise vanish without a word.
function unused(spec, shape) {
  const ignored = ignoredFields(spec, P.getShapeChartSpec(shape));
  return ignored.length
    ? {
        ignored,
        hint: "These chart fields had no effect. Field names are in app_help topic media-charts.",
      }
    : {};
}

async function editChart(
  env,
  { slide = env.slideIndex() + 1, id, ...options },
) {
  const { result } = await env.edit((pres) => {
    const target = P.getSlides(pres)[slide - 1];
    const shape = target && P.findShapeById(target, Number(id));
    if (!shape || !P.isChartShape(shape))
      throw new Error(
        `Slide ${slide} has no chart with id ${id}. slide.read lists the ids.`,
      );
    const spec = chartSpec(options, env.theme(), P.getShapeChartSpec(shape));
    P.setChartSpec({ shape, spec }, spec);
    return { slide, ids: [Number(id)], ...unused(spec, shape) };
  });
  return { changed: true, ...result };
}

const OBJECTS = ["text", "shape", "line", "table", "chart", "image"];

// Whole slides in one call. A mistake anywhere takes back what the call
// added, so it can be corrected and sent again.
async function buildSlides(ctx, exec, { slides, theme, replace, minSize }) {
  const count = () => P.getSlides(ctx.pres()).length;
  if (!Array.isArray(slides) || !slides.length)
    throw new Error(
      'slide.build needs slides: [{ layout, title, notes, objects: [{ type: "text", ... }] }].',
    );
  const before = count();
  const ignored = [];
  if (theme) await exec("format.theme", { theme });
  const built = [];
  try {
    for (const [
      i,
      { objects = [], background, transition, ...page },
    ] of slides.entries()) {
      const where = `slides[${i}]`;
      const step = async (label, run) => {
        try {
          return await run();
        } catch (error) {
          throw new Error(`${label}: ${error.message}`);
        }
      };
      const number = before + i + 1;
      await step(where, () =>
        exec("slide.add", { layout: "blank", ...page, position: number }),
      );
      if (background || transition)
        await step(where, () =>
          exec("slide.properties", {
            slides: [number],
            background,
            transition,
          }),
        );
      if (!Array.isArray(objects))
        throw new Error(`${where}.objects must be a list.`);
      const ids = [];
      for (const [k, { type, ...args } = {}] of objects.entries())
        await step(`${where}.objects[${k}] (${type})`, async () => {
          if (!OBJECTS.includes(type))
            throw new Error(`type must be one of ${OBJECTS.join(", ")}.`);
          const made = await exec(`insert.${type}`, { ...args, slide: number });
          ids.push(...made.ids);
          if (made.ignored)
            ignored.push(
              `${where}.objects[${k}] ignored ${made.ignored.join(", ")}`,
            );
        });
      built.push({ slide: replace ? i + 1 : number, objectIds: ids });
    }
  } catch (error) {
    const added = Array.from(
      { length: count() - before },
      (_, i) => before + i + 1,
    );
    if (added.length) await exec("slide.delete", { slides: added });
    throw new Error(
      `${error.message} Nothing was added; correct it and send the call again.`,
    );
  }
  if (replace)
    await exec("slide.delete", {
      slides: Array.from({ length: before }, (_, i) => i + 1),
    });
  // The slides printed the numbers they had before the old ones went.
  if (replace && before)
    await ctx.edit((pres) => {
      for (const { slide } of built)
        for (const shape of P.getSlideShapes(P.getSlides(pres)[slide - 1]))
          if (P.getShapeName(shape) === "Slide number")
            P.setShapeText(shape, String(slide).padStart(2, "0"));
    });
  await exec("edit.select", { slide: built[0].slide });
  return {
    changed: true,
    slideCount: count(),
    built,
    problems: checkSlides(
      ctx.pres(),
      built.map((s) => s.slide),
      minSize,
    ),
    ...(ignored.length ? { ignored } : {}),
  };
}

function checkSlides(pres, numbers, minSize) {
  const all = P.getSlides(pres);
  return (numbers ?? all.map((_, i) => i + 1)).flatMap((n) => {
    if (!all[n - 1])
      throw new Error(`There is no slide ${n}; the deck has ${all.length}.`);
    return checkSlide(pres, all[n - 1], n, minSize);
  });
}

async function insertMedia(env, args, image) {
  const {
    slide = env.slideIndex() + 1,
    x = 1,
    y = 1,
    w = 6,
    h = 4,
    name,
  } = args;
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0)
    throw new Error("Use finite x, y and positive w, h in inches.");
  const pres = env.pres();
  const target = P.getSlides(pres)[slide - 1];
  if (!Number.isInteger(slide) || !target)
    throw new Error("Choose an existing slide (1-based).");
  const part = P.getSlidePartName(target);
  const bounds = {
    x: P.inches(x),
    y: P.inches(y),
    w: P.inches(w),
    h: P.inches(h),
    name,
  };
  const { path, fit = "contain" } = args;
  let spec;
  let bytes;
  if (image) {
    if (typeof path !== "string" || !path.startsWith("/"))
      throw new Error(
        'insert.image requires a cloud path such as "/Pictures/photo.png".',
      );
    if (!["contain", "fill"].includes(fit))
      throw new Error("Use fit 'contain' or 'fill'.");
    const file = await env.fs.read(path);
    bytes = new Uint8Array(file?.arrayBuffer ? await file.arrayBuffer() : file);
    if (!bytes.length) throw new Error("The image file is empty.");
  } else {
    const { slide, x, y, w, h, name, spec: native, ...options } = args;
    spec = chartSpec({ ...native, ...options }, env.theme());
  }
  const { applied, result } = await env.edit((current) => {
    // The user may have changed decks or reordered slides during the cloud read.
    if (current !== pres)
      throw new Error("The presentation changed. Retry insertion.");
    const slides = P.getSlides(current);
    const index = slides.findIndex((s) => P.getSlidePartName(s) === part);
    if (index < 0) throw new Error("The target slide was removed.");
    const shape = image
      ? P.addSlideImage(slides[index], bytes, { ...bounds, fit })
      : P.addSlideChart(slides[index], { ...bounds, spec });
    const id = P.getShapeId(shape);
    return {
      slide: index + 1,
      shapeId: id,
      ids: [id],
      ...(image ? {} : unused(spec, shape)),
    };
  });
  if (!applied)
    throw new Error(
      "The editor declined the insertion. Check editing permissions.",
    );
  return { changed: true, ...result };
}

export function createPresentationCommands(ctx) {
  const defs = [];
  function add(id, summary, args, run) {
    defs.push({ id, group: id.split(".")[0], summary, args, run });
  }
  add(
    "file.overview",
    "Inspect slides, selection, save state and undo/redo availability.",
    {},
    ctx.overview,
  );
  add(
    "file.save",
    "Save a cloud PPTX by path or name.",
    { path: "string?", name: "string?" },
    ({ path, name }) => ctx.saveToCloud(path || name),
  );
  add(
    "file.new",
    "Close the open presentation, saving its edits, and start a blank one.",
    { name: "string?", theme: Object.keys(THEMES).join("|") + "?" },
    async ({ name, theme = "studio" }) => {
      if (!THEMES[theme])
        throw new Error(
          `theme must be one of ${Object.keys(THEMES).join(", ")}.`,
        );
      await ctx.newDeck(name, theme);
      return ctx.overview();
    },
  );
  add(
    "file.check",
    "List text that overflows its box or is too small, objects off the slide and overlapping content.",
    { slides: "integer[]? (default every slide)", minSize: "points, default 14" },
    ({ slides, minSize }) => {
      const problems = checkSlides(ctx.pres(), slides, minSize);
      return { problems, clean: !problems.length };
    },
  );
  for (const action of ["undo", "redo"]) {
    add(
      "edit." + action,
      action === "undo" ? "Undo recent edits." : "Redo undone edits.",
      { steps: "positive integer (default 1)" },
      async ({ steps = 1 }) => {
        if (!Number.isInteger(steps) || steps < 1)
          throw new Error("steps must be a positive integer.");
        const count = await ctx[action](steps);
        return {
          [action === "undo" ? "undone" : "redone"]: count,
          ...ctx.historyState(),
        };
      },
    );
  }

  // Keep nested table, layout and object schemas in sync with app.tool.
  for (const {
    function: { name, description, parameters },
  } of TOOLS) {
    const schemas = JSON.parse(
      commandNames(JSON.stringify(parameters.properties)),
    );
    const args = Object.fromEntries(
      Object.entries(schemas).map(([key, schema]) => [
        key,
        { ...schema, required: parameters.required.includes(key) },
      ]),
    );
    add(toolIds[name], commandNames(description), args, async (input) => {
      const { ok, ...result } = await ctx.tool(name, input);
      if (!ok)
        throw new Error(commandNames(result.content).replace(/^Error: /, ""));
      return result;
    });
  }
  add(
    "slide.build",
    "Add whole slides with their objects in one call, then check them.",
    {
      slides:
        "{ ...slide.add fields, background?, transition?, objects?: { type: text|shape|line|table|chart|image, ...arguments of insert.<type> without slide }[] }[]",
      theme: Object.keys(THEMES).join("|") + "?",
      replace:
        "true deletes the slides that were there before (default false: append)",
      minSize: "smallest text the check accepts, in points (default 14)",
    },
    (args) => buildSlides(ctx, exec, args),
  );
  add(
    "insert.chart",
    "Insert an editable chart in inches as one undo step. Any other ChartSpec field may be added at the top level.",
    {
      ...frame,
      ...CHART_ARGS,
      spec: "A native ChartSpec, instead of the fields above.",
    },
    (args) => insertMedia(ctx, args, false),
  );
  add(
    "edit.chart",
    "Change a chart's data or look. Give only the fields to change.",
    {
      slide: frame.slide,
      id: "The chart's id, as slide.read lists it.",
      ...CHART_ARGS,
    },
    (args) => editChart(ctx, args),
  );
  add(
    "insert.image",
    "Insert a cloud image in inches as one undo step.",
    {
      ...frame,
      path: "required cloud file path",
      fit: "contain|fill? (default contain, keeping proportions)",
    },
    (args) => insertMedia(ctx, args, true),
  );

  function choice(id, summary, key, options, run) {
    add(id, summary, { [key]: options.join("|") }, (args) => {
      if (!options.includes(args[key]))
        throw new Error(
          id + " requires " + key + " from " + options.join(", "),
        );
      return run(args[key]);
    });
  }
  const arrange = async (action, value) => {
    const changed = await ctx.arrange(action, value);
    if (changed === undefined)
      throw new Error(
        "Select suitable objects with edit.select before arrange." +
          action +
          ".",
      );
    return { changed, ids: ctx.selectionIds() };
  };
  choice(
    "arrange.align",
    "Align selected objects.",
    "edge",
    ["left", "hcenter", "right", "top", "vcenter", "bottom"],
    (edge) => arrange("align", edge),
  );
  choice(
    "arrange.distribute",
    "Space selected objects evenly.",
    "axis",
    ["x", "y"],
    (axis) => arrange("distribute", axis),
  );
  choice(
    "arrange.flip",
    "Flip selected shapes or pictures.",
    "axis",
    ["horizontal", "vertical"],
    (axis) => arrange("flip", axis),
  );
  choice(
    "arrange.rotate",
    "Rotate selected objects 90 degrees.",
    "direction",
    ["left", "right"],
    (direction) => arrange("rotate", direction),
  );
  add("arrange.group", "Group selected objects.", {}, () => arrange("group"));
  add("arrange.ungroup", "Ungroup selected groups.", {}, () =>
    arrange("ungroup"),
  );
  add("arrange.regroup", "Regroup the last ungrouped objects.", {}, () =>
    arrange("regroup"),
  );
  choice(
    "arrange.reference",
    "Set the reference for alignment and distribution.",
    "relativeTo",
    ["slide", "selection"],
    (relativeTo) => {
      ctx.setAlignToSlide(relativeTo === "slide");
      return { relativeTo };
    },
  );
  choice(
    "view.color",
    "Set the color preview mode.",
    "mode",
    ["color", "grayscale", "blackwhite"],
    (mode) => {
      ctx.setColorMode(mode);
      return { mode };
    },
  );
  choice(
    "view.present",
    "Start a slide show.",
    "from",
    ["beginning", "current"],
    async (from) => {
      // Resolves when the show is up; it covers the editor until view.endShow.
      await ctx.present({ from });
      return { from };
    },
  );
  add("view.endShow", "Leave the running slide show.", {}, () => ({
    wasRunning: ctx.endShow(),
  }));
  const items = [
    "thumbnails",
    "notes",
    "formatPane",
    "selectionPane",
    "ruler",
    "gridlines",
    "guides",
  ];
  add(
    "view.show",
    "Show or hide thumbnails, notes, format or selection pane, ruler, gridlines or guides.",
    { item: items.join("|"), visible: "boolean" },
    ({ item, visible }) => {
      if (!items.includes(item) || typeof visible !== "boolean")
        throw new Error(
          "view.show requires an item from " +
            items.join(", ") +
            " and a boolean visible.",
        );
      return { item, visible: ctx.setVisible(item, visible) };
    },
  );
  choice(
    "view.mode",
    "Switch editor view.",
    "view",
    [
      "normal",
      "outline",
      "sorter",
      "notesPage",
      "reading",
      "slideMaster",
      "notesMaster",
      "handoutMaster",
    ],
    async (view) => {
      await ctx.setView(view);
      return { view };
    },
  );
  add(
    "view.zoom",
    "Fit to window, step in or out, or set zoom factor.",
    { zoom: "0.25..4|fit|in|out" },
    ({ zoom }) => {
      if (
        !["fit", "in", "out"].includes(zoom) &&
        !(Number.isFinite(zoom) && zoom >= 0.25 && zoom <= 4)
      )
        throw new Error(
          "view.zoom requires zoom from 0.25 to 4, 'fit', 'in' or 'out'.",
        );
      return ctx.zoom(zoom);
    },
  );

  const byId = new Map(defs.map((d) => [d.id, d]));
  const groups = [...new Set(defs.map((d) => d.group))];
  function commands(query) {
    const q = typeof query === "string" ? query.trim().toLowerCase() : "";
    if (!q)
      return {
        total: defs.length,
        groups: groups.map((group) => {
          const ids = defs.filter((d) => d.group === group).map((d) => d.id);
          return { group, count: ids.length, commands: ids };
        }),
        hint: 'Call app.commands("all"), app.commands("slide,insert") or app.commands("<keyword>") for schemas, then await app.exec(id, args).',
      };
    const wanted = q.split(",").map((s) => s.trim());
    const matches = defs.filter((d) => {
      if (q === "all" || q === "*") return true;
      if (wanted.length > 1 || groups.includes(q))
        return wanted.includes(d.group);
      return [d.id, d.group, d.summary, ...Object.keys(d.args)].some((s) =>
        s.toLowerCase().includes(q),
      );
    });
    return {
      query: q,
      count: matches.length,
      commands: matches.map(({ id, group, summary, args }) => ({
        id,
        group,
        summary,
        args: structuredClone(args),
      })),
    };
  }

  async function exec(id, args = {}) {
    const cmd = byId.get(id);
    if (!cmd) {
      const input = String(id).toLowerCase();
      const suggestions = defs
        .map((d) => ({ id: d.id, score: distance(input, d.id) }))
        .sort((a, b) => a.score - b.score)
        .slice(0, 3)
        .map((d) => d.id);
      throw new Error(
        `Unknown command "${id}". Did you mean ${suggestions.join(", ")}? Available groups: ${groups.join(", ")}. Search with app.commands("<keyword>").`,
      );
    }
    // Chart commands take any ChartSpec field and report the ones unused.
    const unknown = id.endsWith(".chart")
      ? []
      : Object.keys(args || {}).filter((key) => !(key in cmd.args));
    if (unknown.length)
      throw new Error(
        `${id} has no argument ${unknown.join(", ")}. It takes ${Object.keys(cmd.args).join(", ") || "none"}.`,
      );
    const result = await cmd.run(args || {});
    return { ok: true, id, ...result };
  }
  return { commands, exec, defs };
}
