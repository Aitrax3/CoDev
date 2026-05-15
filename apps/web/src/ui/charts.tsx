import React from "react";

const CHART_COLORS = {
  line: "var(--accent2)",
  bar: "var(--accent)",
  grid: "var(--chartGrid)",
  axis: "var(--chartAxis)",
  text: "var(--muted)",
  textStrong: "var(--text)"
};

export function Sparkline(props: { points: number[]; width?: number; height?: number }) {
  const width = props.width ?? 260;
  const height = props.height ?? 32;
  const points = props.points.length ? props.points : [0];
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = Math.max(1, max - min);
  const padY = 4;
  const step = points.length > 1 ? width / (points.length - 1) : width;
  const scaleY = height - padY * 2;
  const d = points
    .map((v, i) => {
      const x = i * step;
      const y = height - padY - ((v - min) / range) * scaleY;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const lastX = (points.length - 1) * step;
  const lastY = height - padY - ((points[points.length - 1]! - min) / range) * scaleY;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "block", maxWidth: "100%" }}>
      <line x1={0} y1={height - padY} x2={width} y2={height - padY} stroke={CHART_COLORS.grid} strokeWidth={1} />
      <path d={d} fill="none" stroke={CHART_COLORS.line} strokeWidth={1.6} />
      <circle cx={lastX} cy={lastY} r={2.4} fill={CHART_COLORS.line} />
    </svg>
  );
}

export function BarChart(props: { items: Array<{ label: string; value: number }>; width?: number; height?: number; maxLabelLen?: number }) {
  const width = props.width ?? 520;
  const height = props.height ?? 180;
  const maxLabelLen = props.maxLabelLen ?? 14;
  const paddingX = 8;
  const chartTop = 12;
  const chartBottom = 26;
  const barGap = 8;
  const items = props.items;
  const max = Math.max(1, ...items.map((i) => i.value));
  const chartHeight = Math.max(1, height - chartTop - chartBottom);
  const barW = items.length ? (width - paddingX * 2 - barGap * (items.length - 1)) / items.length : 0;
  const tickCount = 3;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "block", maxWidth: "100%" }}>
      {Array.from({ length: tickCount }).map((_, i) => {
        const y = chartTop + (chartHeight * i) / (tickCount - 1);
        return <line key={`grid-${i}`} x1={paddingX} y1={y} x2={width - paddingX} y2={y} stroke={CHART_COLORS.grid} strokeWidth={1} />;
      })}
      {items.map((it, idx) => {
        const h = (chartHeight * it.value) / max;
        const x = paddingX + idx * (barW + barGap);
        const y = chartTop + (chartHeight - h);
        return (
          <g key={it.label}>
            <rect x={x} y={y} width={barW} height={h} rx="4" fill={CHART_COLORS.bar} opacity={0.9} />
            <title>
              {it.label}: {it.value}
            </title>
            <text x={x + barW / 2} y={height - 8} textAnchor="middle" fontSize="10" fill={CHART_COLORS.text}>
              {shortLabel(it.label, maxLabelLen)}
            </text>
          </g>
        );
      })}
      <line x1={paddingX} y1={chartTop + chartHeight} x2={width - paddingX} y2={chartTop + chartHeight} stroke={CHART_COLORS.axis} strokeWidth={1} />
    </svg>
  );
}

export function PieChart(props: { items: Array<{ label: string; value: number }>; size?: number; innerRadius?: number; colors?: string[] }) {
  const size = props.size ?? 180;
  const radius = size / 2;
  const innerRadius = props.innerRadius ?? radius * 0.55;
  const items = props.items.filter((i) => i.value > 0);
  const total = items.reduce((sum, i) => sum + i.value, 0) || 1;
  const defaultPalette = [
    "var(--accent)",
    "var(--accent2)",
    "rgba(124,92,255,0.5)",
    "rgba(45,226,230,0.5)",
    "rgba(255,255,255,0.3)",
    "rgba(255,255,255,0.18)"
  ];
  const palette = props.colors?.length ? props.colors : defaultPalette;
  let startAngle = -Math.PI / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: "block" }}>
      {items.map((item, idx) => {
        const angle = (item.value / total) * Math.PI * 2;
        const endAngle = startAngle + angle;
        const path = arcPath(radius, radius, radius, innerRadius, startAngle, endAngle);
        const fill = palette[idx % palette.length];
        startAngle = endAngle;
        return (
          <g key={item.label}>
            <path d={path} fill={fill} />
            <title>
              {item.label}: {item.value}
            </title>
          </g>
        );
      })}
    </svg>
  );
}

export function Heatmap(props: { labels: string[]; matrix: number[][]; size?: number }) {
  const size = props.size ?? 18;
  const pad = 2;
  const n = props.labels.length;
  const labelLeft = 118;
  const labelTop = 36;
  const legendHeight = 10;
  const legendGap = 10;
  const legendWidth = 100;
  const w = labelLeft + n * (size + pad) + 20;
  const h = labelTop + n * (size + pad) + legendHeight + legendGap + 6;
  const gradientId = `heatmap-${n}-${size}`;
  const legendY = labelTop + n * (size + pad) + legendGap;
  const from = readCssRgbTriplet("--heatFrom", [24, 26, 34]);
  const to: [number, number, number] = [124, 92, 255];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block", maxWidth: "100%" }}>
      <defs>
        <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor={mixColor(from, to, 0)} />
          <stop offset="100%" stopColor={mixColor(from, to, 1)} />
        </linearGradient>
      </defs>
      {props.labels.map((lab, i) => (
        <text key={lab} x={labelLeft - 8} y={labelTop + i * (size + pad) + size * 0.75} fontSize="11" fill={CHART_COLORS.text} textAnchor="end">
          {lab}
        </text>
      ))}
      {props.labels.map((lab, j) => (
        <text
          key={lab}
          x={labelLeft + j * (size + pad)}
          y={22}
          fontSize="11"
          fill={CHART_COLORS.text}
          transform={`rotate(-45 ${labelLeft + j * (size + pad)} 22)`}
        >
          {lab}
        </text>
      ))}
      {props.matrix.map((row, i) =>
        row.map((v, j) => {
          const x = labelLeft + j * (size + pad);
          const y = labelTop + i * (size + pad);
          const fill = mixColor(from, to, clamp01(v));
          return (
            <g key={`${i}-${j}`}>
              <rect x={x} y={y} width={size} height={size} rx="4" fill={fill} stroke="var(--border)" />
              <title>
                {props.labels[i]} vs {props.labels[j]}: {v.toFixed(3)}
              </title>
            </g>
          );
        })
      )}
      <g>
        <rect x={labelLeft} y={legendY} width={legendWidth} height={legendHeight} rx={4} fill={`url(#${gradientId})`} />
        <text x={labelLeft} y={legendY + legendHeight + 12} fontSize="10" fill={CHART_COLORS.text} textAnchor="start">
          0
        </text>
        <text
          x={labelLeft + legendWidth}
          y={legendY + legendHeight + 12}
          fontSize="10"
          fill={CHART_COLORS.text}
          textAnchor="end"
        >
          1
        </text>
      </g>
    </svg>
  );
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function arcPath(cx: number, cy: number, outerR: number, innerR: number, start: number, end: number) {
  const largeArc = end - start > Math.PI ? 1 : 0;
  const startOuter = polarPoint(cx, cy, outerR, start);
  const endOuter = polarPoint(cx, cy, outerR, end);
  const startInner = polarPoint(cx, cy, innerR, end);
  const endInner = polarPoint(cx, cy, innerR, start);
  return [
    `M ${startOuter.x} ${startOuter.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${endOuter.x} ${endOuter.y}`,
    `L ${startInner.x} ${startInner.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${endInner.x} ${endInner.y}`,
    "Z"
  ].join(" ");
}

function polarPoint(cx: number, cy: number, r: number, angle: number) {
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle)
  };
}

function shortLabel(label: string, maxLen: number) {
  if (label.length <= maxLen) return label;
  return `${label.slice(0, Math.max(0, maxLen - 1))}…`;
}

function mixColor(from: [number, number, number], to: [number, number, number], t: number) {
  const tt = clamp01(t);
  const r = Math.round(from[0] + (to[0] - from[0]) * tt);
  const g = Math.round(from[1] + (to[1] - from[1]) * tt);
  const b = Math.round(from[2] + (to[2] - from[2]) * tt);
  return `rgb(${r},${g},${b})`;
}

function readCssRgbTriplet(varName: string, fallback: [number, number, number]): [number, number, number] {
  if (typeof window === "undefined" || typeof document === "undefined") return fallback;
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    if (!raw) return fallback;
    const parts = raw
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    if (parts.length >= 3) return [parts[0]!, parts[1]!, parts[2]!];
    return fallback;
  } catch {
    return fallback;
  }
}
