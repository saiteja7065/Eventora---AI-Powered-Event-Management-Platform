'use client';

/**
 * Small SVG charts for the analytics pages.
 * - One series per chart, in the chart color (a deeper marigold that passes 3:1 on white).
 * - Hover or keyboard (arrow keys) shows a tooltip; every chart also has a table view.
 */

import { KeyboardEvent, ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';

export const CHART_COLOR = '#C27A10';
const CHART_COLOR_ACTIVE = '#9A600B';
const CHART_WASH = 'rgba(194, 122, 16, 0.10)';
export const CHART_TRACK = '#F7E3C2'; // lighter step of the same hue (meter tracks)
const GRID = '#E2E4EA';
const AXIS_TEXT = '#646A80';

export interface Datum {
    key: string;
    /** Short axis label, e.g. "3 Nov" */
    label: string;
    /** Full label for the tooltip and table, e.g. "Mon 3 Nov" */
    fullLabel: string;
    value: number;
    /** Extra tooltip rows, e.g. [["Cancelled", "2"]] */
    details?: [string, string][];
}

/* ─── helpers ─────────────────────────────────────────────────────────────── */

function useWidth<T extends HTMLElement>() {
    const ref = useRef<T>(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        setWidth(el.clientWidth);
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    return [ref, width] as const;
}

/** Clean integer ticks from 0 (steps of 1, 2 or 5 × 10ⁿ). */
function niceTicks(max: number, target = 4): number[] {
    if (max <= 0) return [0, 1];
    const raw = max / target;
    const pow = 10 ** Math.floor(Math.log10(raw));
    const step = Math.max(1, [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow);
    const top = Math.ceil(max / step) * step;
    const ticks: number[] = [];
    for (let v = 0; v <= top; v += step) ticks.push(v);
    return ticks;
}

export const formatCount = (n: number) => n.toLocaleString('en-IN');

/** Indices to label along the x-axis: always the last, then evenly back from it. */
function labelIndices(count: number, plotWidth: number, minGap = 64): Set<number> {
    const maxLabels = Math.max(2, Math.floor(plotWidth / minGap));
    const step = Math.max(1, Math.ceil(count / maxLabels));
    const set = new Set<number>();
    for (let i = count - 1; i >= 0; i -= step) set.add(i);
    return set;
}

/** Column with a 4px rounded data-end and a square base. */
function columnPath(x: number, top: number, width: number, base: number) {
    const h = base - top;
    const r = Math.min(4, width / 2, h);
    return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${base}Z`;
}

function useArrowKeys(count: number, active: number | null, setActive: (i: number | null) => void) {
    return (e: KeyboardEvent) => {
        if (count === 0) return;
        const current = active ?? count - 1;
        if (e.key === 'ArrowLeft') setActive(Math.max(0, current - 1));
        else if (e.key === 'ArrowRight') setActive(Math.min(count - 1, current + 1));
        else if (e.key === 'Home') setActive(0);
        else if (e.key === 'End') setActive(count - 1);
        else if (e.key === 'Escape') setActive(null);
        else return;
        e.preventDefault();
    };
}

/* ─── tooltip ─────────────────────────────────────────────────────────────── */

function Tooltip({ x, containerWidth, datum, valueLabel, formatValue }: {
    x: number;
    containerWidth: number;
    datum: Datum;
    valueLabel: string;
    formatValue: (n: number) => string;
}) {
    // Centered over the point; pinned to the left/right edge near the ends so it stays inside
    const shift = x < 90 ? '0' : x > containerWidth - 90 ? '-100%' : '-50%';
    const left = x < 90 ? 0 : x > containerWidth - 90 ? containerWidth : x;

    return (
        <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-white px-3 py-2 shadow-[0_4px_16px_rgba(28,32,51,0.12)] text-sm whitespace-nowrap"
            style={{ left, transform: `translateX(${shift})` }}
        >
            <p className="text-slate">{datum.fullLabel}</p>
            <p className="flex items-center gap-2">
                <span aria-hidden className="inline-block w-3 h-[2px] rounded" style={{ background: CHART_COLOR }} />
                <strong className="text-ink text-base">{formatValue(datum.value)}</strong>
                <span className="text-slate">{valueLabel}</span>
            </p>
            {datum.details?.map(([label, value]) => (
                <p key={label} className="text-slate"><span className="text-ink font-semibold tabular">{value}</span> {label}</p>
            ))}
        </div>
    );
}

/* ─── column chart ────────────────────────────────────────────────────────── */

export function ColumnChart({ data, height = 200, valueLabel, ariaLabel, formatValue = formatCount }: {
    data: Datum[];
    height?: number;
    /** What the value counts, e.g. "registrations" */
    valueLabel: string;
    ariaLabel: string;
    formatValue?: (n: number) => string;
}) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [active, setActive] = useState<number | null>(null);
    const onKeyDown = useArrowKeys(data.length, active, setActive);

    const m = { top: 24, right: 8, bottom: 28, left: 36 };
    const plotW = Math.max(0, width - m.left - m.right);
    const plotH = height - m.top - m.bottom;
    const ticks = niceTicks(Math.max(0, ...data.map((d) => d.value)));
    const max = ticks[ticks.length - 1];
    const base = m.top + plotH;
    const y = (v: number) => base - (v / max) * plotH;
    const band = data.length ? plotW / data.length : 0;
    const barW = Math.min(24, Math.max(1, band - 2)); // ≥2px surface gap between neighbours
    const xOf = (i: number) => m.left + i * band + (band - barW) / 2;
    const labels = labelIndices(data.length, plotW);
    // Label one column directly: the highest (latest wins ties)
    let peak = -1;
    data.forEach((d, i) => { if (d.value > 0 && (peak < 0 || d.value >= data[peak].value)) peak = i; });

    return (
        <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
            {width > 0 && (
                <svg
                    width={width}
                    height={height}
                    role="img"
                    aria-label={ariaLabel}
                    tabIndex={0}
                    onKeyDown={onKeyDown}
                    onFocus={() => setActive((a) => a ?? data.length - 1)}
                    onBlur={() => setActive(null)}
                    className="block outline-none focus-visible:ring-2 focus-visible:ring-marigold rounded"
                >
                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} shapeRendering="crispEdges" />
                            <text x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={12} fill={AXIS_TEXT} className="tabular">{formatValue(t)}</text>
                        </g>
                    ))}
                    {data.map((d, i) => {
                        const top = y(d.value);
                        return (
                            <g key={d.key}>
                                {d.value > 0 && (
                                    <path d={columnPath(xOf(i), top, barW, base)} fill={active === i ? CHART_COLOR_ACTIVE : CHART_COLOR} />
                                )}
                                {i === peak && (
                                    <text x={xOf(i) + barW / 2} y={top - 6} textAnchor="middle" fontSize={12} fontWeight={600} fill="#1C2033" className="tabular">
                                        {formatValue(d.value)}
                                    </text>
                                )}
                                {labels.has(i) && (() => {
                                    // Keep edge labels inside the chart: the last ends at the right edge
                                    const center = m.left + i * band + band / 2;
                                    const isLast = i === data.length - 1 && data.length > 1;
                                    const isFirst = i === 0 && data.length > 1;
                                    return (
                                        <text
                                            x={isLast ? width - m.right : isFirst ? m.left : center}
                                            y={height - 8}
                                            textAnchor={isLast ? 'end' : isFirst ? 'start' : 'middle'}
                                            fontSize={12}
                                            fill={AXIS_TEXT}
                                        >
                                            {d.label}
                                        </text>
                                    );
                                })()}
                                {/* Hit area: the whole band, taller than the mark */}
                                <rect x={m.left + i * band} y={m.top} width={band} height={plotH} fill="transparent" onPointerEnter={() => setActive(i)} />
                            </g>
                        );
                    })}
                </svg>
            )}
            {active !== null && data[active] && (
                <Tooltip
                    x={m.left + active * band + band / 2}
                    containerWidth={width}
                    datum={data[active]}
                    valueLabel={valueLabel}
                    formatValue={formatValue}
                />
            )}
        </div>
    );
}

/* ─── line chart (running total) ──────────────────────────────────────────── */

export function LineChart({ data, height = 240, valueLabel, ariaLabel, reference, formatValue = formatCount }: {
    data: Datum[];
    height?: number;
    valueLabel: string;
    ariaLabel: string;
    /** A horizontal reference line, e.g. capacity */
    reference?: { value: number; label: string };
    formatValue?: (n: number) => string;
}) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [active, setActive] = useState<number | null>(null);
    const onKeyDown = useArrowKeys(data.length, active, setActive);

    const last = data[data.length - 1];
    const endLabel = last ? formatValue(last.value) : '';
    const m = { top: 24, right: Math.max(24, endLabel.length * 8 + 16), bottom: 28, left: 36 };
    const plotW = Math.max(0, width - m.left - m.right);
    const plotH = height - m.top - m.bottom;
    const ticks = niceTicks(Math.max(0, reference?.value ?? 0, ...data.map((d) => d.value)));
    const max = ticks[ticks.length - 1];
    const base = m.top + plotH;
    const y = (v: number) => base - (v / max) * plotH;
    const x = (i: number) => (data.length <= 1 ? m.left + plotW / 2 : m.left + (i / (data.length - 1)) * plotW);
    const labels = labelIndices(data.length, plotW, 72);

    const line = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(d.value)}`).join('');
    const area = data.length ? `${line}L${x(data.length - 1)},${base}L${x(0)},${base}Z` : '';

    const nearest = (clientX: number, rect: DOMRect) => {
        if (data.length <= 1) return 0;
        const ratio = (clientX - rect.left - m.left) / plotW;
        return Math.min(data.length - 1, Math.max(0, Math.round(ratio * (data.length - 1))));
    };

    return (
        <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
            {width > 0 && (
                <svg
                    width={width}
                    height={height}
                    role="img"
                    aria-label={ariaLabel}
                    tabIndex={0}
                    onKeyDown={onKeyDown}
                    onFocus={() => setActive((a) => a ?? data.length - 1)}
                    onBlur={() => setActive(null)}
                    onPointerMove={(e) => setActive(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
                    className="block outline-none focus-visible:ring-2 focus-visible:ring-marigold rounded"
                >
                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} shapeRendering="crispEdges" />
                            <text x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={12} fill={AXIS_TEXT} className="tabular">{formatValue(t)}</text>
                        </g>
                    ))}
                    {reference && (
                        <g>
                            <line x1={m.left} x2={width - m.right} y1={y(reference.value)} y2={y(reference.value)} stroke="#646A80" strokeWidth={1} shapeRendering="crispEdges" />
                            <text x={m.left + 4} y={y(reference.value) - 6} fontSize={12} fill="#4A5066">{reference.label}</text>
                        </g>
                    )}
                    {data.length > 1 && <path d={area} fill={CHART_WASH} />}
                    {data.length > 1 && <path d={line} fill="none" stroke={CHART_COLOR} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
                    {data.map((d, i) => labels.has(i) && (
                        <text key={d.key} x={x(i)} y={height - 8} textAnchor={i === data.length - 1 && data.length > 1 ? 'end' : 'middle'} fontSize={12} fill={AXIS_TEXT}>{d.label}</text>
                    ))}
                    {active !== null && data[active] && (
                        <line x1={x(active)} x2={x(active)} y1={m.top} y2={base} stroke="#646A80" strokeWidth={1} shapeRendering="crispEdges" />
                    )}
                    {last && (
                        <g>
                            <circle cx={x(data.length - 1)} cy={y(last.value)} r={6} fill="#fff" />
                            <circle cx={x(data.length - 1)} cy={y(last.value)} r={4} fill={CHART_COLOR} />
                            <text x={x(data.length - 1) + 10} y={y(last.value)} dy="0.32em" fontSize={13} fontWeight={600} fill="#1C2033" className="tabular">{endLabel}</text>
                        </g>
                    )}
                    {active !== null && active !== data.length - 1 && data[active] && (
                        <g>
                            <circle cx={x(active)} cy={y(data[active].value)} r={6} fill="#fff" />
                            <circle cx={x(active)} cy={y(data[active].value)} r={4} fill={CHART_COLOR} />
                        </g>
                    )}
                </svg>
            )}
            {active !== null && data[active] && (
                <Tooltip x={x(active)} containerWidth={width} datum={data[active]} valueLabel={valueLabel} formatValue={formatValue} />
            )}
        </div>
    );
}

/* ─── meter list & ranked bars (HTML) ─────────────────────────────────────── */

export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
    const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
    return (
        <div role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label} className="h-2 rounded-full overflow-hidden" style={{ background: CHART_TRACK }}>
            {pct > 0 && <div className="h-full rounded-full" style={{ width: `${pct}%`, background: CHART_COLOR }} />}
        </div>
    );
}

export function RankedBars({ rows, valueLabel }: { rows: { key: string; label: string; value: number }[]; valueLabel: string }) {
    const max = Math.max(1, ...rows.map((r) => r.value));
    return (
        <ul className="space-y-3">
            {rows.map((row) => (
                <li key={row.key} className="grid grid-cols-[minmax(96px,160px)_1fr] items-center gap-3">
                    <span className="text-sm text-ink truncate" title={row.label}>{row.label}</span>
                    <span className="flex items-center gap-2" aria-label={`${row.label}: ${formatCount(row.value)} ${valueLabel}`}>
                        <span className="h-4 rounded-r-[4px]" style={{ width: `${(row.value / max) * 85}%`, minWidth: row.value > 0 ? 2 : 0, background: CHART_COLOR }} />
                        <span className="text-sm font-semibold tabular text-ink">{formatCount(row.value)}</span>
                    </span>
                </li>
            ))}
        </ul>
    );
}

/* ─── chart card with a table view ────────────────────────────────────────── */

export function ChartCard({ title, subtitle, table, children, className = '' }: {
    title: string;
    subtitle?: ReactNode;
    /** Column headers and rows for the table view */
    table?: { columns: string[]; rows: (string | number)[][] };
    children: ReactNode;
    className?: string;
}) {
    const [showTable, setShowTable] = useState(false);
    const headingId = useId();
    return (
        <section aria-labelledby={headingId} className={`rounded-xl border border-line bg-white p-5 sm:p-6 ${className}`}>
            <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                    <h3 id={headingId} className="text-lg font-bold">{title}</h3>
                    {subtitle && <p className="text-sm text-slate mt-0.5">{subtitle}</p>}
                </div>
                {table && (
                    <button
                        type="button"
                        aria-pressed={showTable}
                        onClick={() => setShowTable((s) => !s)}
                        className="shrink-0 h-9 px-3 rounded-lg border border-line text-sm font-semibold hover:bg-mist"
                    >
                        {showTable ? 'Show chart' : 'Show table'}
                    </button>
                )}
            </div>
            {showTable && table ? (
                <div className="max-h-[320px] overflow-auto rounded-lg border border-line">
                    <table className="w-full text-sm text-left">
                        <thead className="sticky top-0 bg-mist">
                            <tr>{table.columns.map((c) => <th key={c} scope="col" className="px-3 py-2 font-medium text-slate">{c}</th>)}</tr>
                        </thead>
                        <tbody>
                            {table.rows.map((row, i) => (
                                <tr key={i} className="border-t border-line">
                                    {row.map((cell, j) => <td key={j} className={`px-3 py-2 ${typeof cell === 'number' ? 'tabular' : ''}`}>{typeof cell === 'number' ? formatCount(cell) : cell}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                children
            )}
        </section>
    );
}

/* ─── stat tile ───────────────────────────────────────────────────────────── */

export function StatTile({ label, value, note, delta }: {
    label: string;
    value: string;
    note?: ReactNode;
    /** Change vs the previous period; `upIsGood` decides the color */
    delta?: { current: number; previous: number; upIsGood: boolean; period: string };
}) {
    let deltaNode: ReactNode = null;
    if (delta) {
        const diff = delta.current - delta.previous;
        if (diff === 0) {
            deltaNode = <span className="text-slate">No change vs {delta.period}</span>;
        } else {
            const good = diff > 0 === delta.upIsGood;
            const pct = delta.previous > 0 ? ` (${diff > 0 ? '+' : '−'}${Math.round((Math.abs(diff) / delta.previous) * 100)}%)` : '';
            deltaNode = (
                <span className={good ? 'text-leaf' : 'text-danger'}>
                    <span aria-hidden>{diff > 0 ? '▲' : '▼'} </span>
                    {diff > 0 ? '+' : '−'}{formatCount(Math.abs(diff))}{pct}
                    <span className="text-slate"> vs {delta.period}</span>
                </span>
            );
        }
    }
    return (
        <div className="rounded-xl border border-line bg-white px-5 py-4">
            <dt className="text-sm text-slate">{label}</dt>
            <dd className="mt-1 text-[30px] leading-tight font-bold text-ink">{value}</dd>
            {(deltaNode || note) && <dd className="mt-1 text-sm">{deltaNode ?? <span className="text-slate">{note}</span>}</dd>}
        </div>
    );
}

/* ─── date labels ─────────────────────────────────────────────────────────── */

/** Day keys (YYYY-MM-DD) are calendar days already, so format them in UTC to avoid shifting. */
export function dayLabel(key: string, style: 'short' | 'full' = 'short') {
    const date = new Date(`${key}T00:00:00Z`);
    return date.toLocaleDateString('en-GB', style === 'short'
        ? { day: 'numeric', month: 'short', timeZone: 'UTC' }
        : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
