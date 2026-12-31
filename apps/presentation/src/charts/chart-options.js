// The chart options the assistant's commands take, turned into the library's
// ChartSpec: a few short options over the spec's own fields, in the deck's
// colors.
import { THEMES } from "../model.js";

const HUES = {
  studio: ["#C08A2E", "#5E8F9E", "#A8503C", "#8FA893", "#6B5B7B"],
  cobalt: ["#12A3A8", "#F0883E", "#8256D0", "#7C9CF0", "#506581"],
  clay: ["#3F7F86", "#D9A441", "#6F5A8C", "#D48B73", "#76594E"],
  midnight: ["#7FC4D6", "#F0B86E", "#E58E7A", "#B7A6E0", "#BCC8CA"],
};
const ROUND = ["pie", "doughnut"];
const LEGENDS = { bottom: "b", top: "t", left: "l", right: "r" };

export const CHART_ARGS = {
  kind: "column|bar|line|pie|doughnut|area|scatter|radar|bubble",
  categories: "string[]",
  series: "{name, values: (number|null)[], color?}[]",
  title: "string?",
  colors:
    "#RRGGBB[]? one per series; one per slice for pie and doughnut (default from the palette)",
  labels: "true|false|'percent' (pie, doughnut)? values shown on the chart",
  number_format: "Excel format for labels and value axis? e.g. '#,##0', '0%'",
  legend: "bottom|top|left|right|none?",
  stacked: "true|false|'percent'?",
  font_size: "points (default 12)",
};

const blend = (a, b, share) =>
  "#" +
  [1, 3, 5]
    .map((i) => {
      const [from, to] = [a, b].map((c) => parseInt(c.slice(i, i + 2), 16));
      return Math.round(from + (to - from) * share)
        .toString(16)
        .padStart(2, "0");
    })
    .join("");
const defined = (object) =>
  Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined));

/** The spec for `args`; `base` is the spec of the chart being changed. */
export function chartSpec(args, themeKey, base = null) {
  const t = THEMES[themeKey] || THEMES.studio;
  const {
    colors,
    labels,
    number_format: format,
    legend,
    stacked,
    font_size: size,
    ...native
  } = args;
  const spec = { ...base, ...defined(native) };
  if (!CHART_ARGS.kind.split("|").includes(spec.kind))
    throw new Error(`A chart needs kind: ${CHART_ARGS.kind}.`);
  if (
    !Array.isArray(spec.categories) ||
    !Array.isArray(spec.series) ||
    !spec.series.length
  )
    throw new Error(
      'A chart needs categories and series, e.g. categories: ["Jan", "Feb"], series: [{ name: "Users", values: [12, 18] }].',
    );
  for (const s of spec.series) {
    if (
      !Array.isArray(s?.values) ||
      (!["scatter", "bubble"].includes(spec.kind) &&
        s.values.length !== spec.categories.length)
    )
      throw new Error(
        `Series "${s?.name}" needs one value per category (${spec.categories.length}).`,
      );
    if (!s.values.every((v) => v === null || Number.isFinite(v)))
      throw new Error(
        `Series "${s.name}" takes plain numbers or null, not text such as "1,200"; use number_format for units.`,
      );
  }
  const round = ROUND.includes(spec.kind);
  // The dark palettes chart in light colors.
  const onFill = parseInt(t.bg.slice(1, 3), 16) < 128 ? t.bg : "#FFFFFF";
  const palette = colors ?? [t.accent, ...(HUES[themeKey] || HUES.studio)];
  if (!Array.isArray(palette) || !palette.length)
    throw new Error('colors takes a list such as ["#245CE0", "#F0883E"].');
  if (!base || colors || args.series)
    spec.series = spec.series.map((s, i) =>
      round
        ? {
            ...s,
            pointColors:
              s.pointColors ??
              spec.categories.map((_, k) => palette[k % palette.length]),
          }
        : colors
          ? { ...s, color: palette[i % palette.length] }
          : { color: palette[i % palette.length], ...s },
    );
  // Lines the library leaves hairline thin.
  spec.series = spec.series.map((s) =>
    (s.chartKind ?? spec.kind) === "line" && s.lineWidthEmu == null
      ? { ...s, lineWidthEmu: 28575 }
      : spec.kind === "scatter" && s.markerSizePt == null
        ? {
            ...s,
            markerSymbol: "circle",
            markerSizePt: 9,
            markerFill: s.color,
          }
        : s,
  );
  if (!base) {
    const text = { sizePt: size ?? 12, color: t.muted };
    Object.assign(
      spec,
      {
        textStyle: text,
        ...(spec.title
          ? {
              titleStyle: {
                sizePt: (size ?? 12) + 3,
                bold: true,
                color: t.ink,
              },
            }
          : {}),
        ...(round
          ? {}
          : {
              ...(["column", "bar"].includes(spec.kind)
                ? { gapWidthPct: 70 }
                : {}),
              valueAxisMajorGridlines: true,
              valueAxisMajorGridlineColor: blend(t.bg, t.muted, 0.25),
              valueAxisLineColor: null,
              categoryAxisLineColor: blend(t.bg, t.muted, 0.6),
              valueAxisMajorTickMark: "none",
              valueAxisMinorTickMark: "none",
              categoryAxisMajorTickMark: "none",
              categoryAxisMinorTickMark: "none",
            }),
      },
      defined(native),
      { series: spec.series },
    );
  } else if (size != null) {
    spec.textStyle = { ...spec.textStyle, sizePt: size };
  }
  if (stacked != null) {
    spec.grouping = !stacked
      ? "clustered"
      : stacked === "percent"
        ? "percentStacked"
        : "stacked";
    spec.overlapPct = stacked ? 100 : 0;
  }
  if (labels === false) spec.dataLabels = undefined;
  else if (labels != null) {
    const percent = labels === "percent";
    if (percent && !round)
      throw new Error("labels: 'percent' is for pie and doughnut charts.");
    spec.dataLabels = {
      showValue: !percent,
      showPercent: percent,
      showCategory: false,
      showSeriesName: false,
      ...(["column", "bar"].includes(spec.kind) &&
      !/stacked/i.test(spec.grouping || "") &&
      spec.series.every((s) => !["line", "area"].includes(s.chartKind))
        ? { position: "outEnd" }
        : {}),
      textStyle:
        round || /stacked/i.test(spec.grouping || "")
          ? { sizePt: size ?? 12, bold: true, color: onFill }
          : { sizePt: size ?? 12, color: t.ink },
    };
  }
  if (format != null) {
    if (!round) spec.valueAxis = { ...spec.valueAxis, numberFormat: format };
    if (spec.dataLabels && !spec.dataLabels.showPercent)
      spec.dataLabels = { ...spec.dataLabels, numberFormat: format };
  }
  if (legend != null && typeof legend !== "object") {
    if (legend !== "none" && !LEGENDS[legend])
      throw new Error("legend takes bottom, top, left, right or none.");
    spec.legend = legend === "none" ? undefined : { position: LEGENDS[legend] };
  } else if (legend != null) spec.legend = legend;
  else if (!base && (round || spec.series.length > 1))
    spec.legend = { position: "b" };
  return defined(spec);
}

/** Fields of `spec` the chart did not take, as paths such as "legend.size". */
export function ignoredFields(spec, stored, path = "") {
  const out = [];
  for (const [key, value] of Object.entries(spec)) {
    if (value == null || value === false || path + key === "language") continue;
    const kept = stored?.[key];
    if (kept === undefined) out.push(path + key);
    else if (Array.isArray(value)) {
      if (key === "series")
        value.forEach((s, i) =>
          out.push(...ignoredFields(s, kept[i], `series[${i}].`)),
        );
    } else if (typeof value === "object")
      out.push(...ignoredFields(value, kept, `${path}${key}.`));
  }
  return out;
}
