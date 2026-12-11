"use client";

import { useReducedMotion } from "framer-motion";
import { Area, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { EquityPoint } from "@/lib/engine/types";
import { day, dayTime, usd } from "@/lib/format";

export type DeathMark = { ts: number; label: string };

const AMBER = "var(--chart-amber)";
const BLUE = "var(--chart-survive)";

function DeathDot({ cx, cy }: { cx?: number; cy?: number }) {
  if (cx === undefined || cy === undefined) return null;
  return (
    <g>
      <circle className="death-pulse" cx={cx} cy={cy} r={4} fill="var(--c-death)" />
      <circle cx={cx} cy={cy} r={5} fill="var(--c-death)" stroke="var(--c-panel)" strokeWidth={2.5} />
    </g>
  );
}

export function EquityChart({
  full,
  survivors,
  startEquity,
  deaths = [],
}: {
  full: EquityPoint[];
  /** Pass only when the visitor asked to see the survivors-only view. */
  survivors?: EquityPoint[];
  startEquity: number;
  deaths?: DeathMark[];
}) {
  const reduced = useReducedMotion();
  const other = new Map(survivors?.map((p) => [p.ts, p.equity]));
  // The survivor run can cover fewer hours: hold its last value across the gaps.
  const data = full.reduce<{ ts: number; full: number; survivors?: number }[]>((rows, p) => {
    const held = rows.at(-1)?.survivors ?? startEquity;
    rows.push({ ts: p.ts, full: p.equity, survivors: survivors ? (other.get(p.ts) ?? held) : undefined });
    return rows;
  }, []);
  const equityAt = new Map(full.map((p) => [p.ts, p.equity]));

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <li className="flex items-center gap-2">
          <span className="h-0.5 w-5" style={{ background: AMBER }} /> Every sampled pool
        </li>
        {survivors && (
          <li className="flex items-center gap-2">
            <span className="w-5 border-t-2 border-dashed" style={{ borderColor: BLUE }} /> Survivors only
          </li>
        )}
        {deaths.length > 0 && (
          <li className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-death" /> Closed a trade in a pool that died
          </li>
        )}
      </ul>
      <div className="h-80 w-full md:h-[28rem]" role="img" aria-label="Equity over time">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 288 }}>
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="eqfill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--chart-amber)" stopOpacity="0.32" />
                <stop offset="1" stopColor="var(--chart-amber)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="ts"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(ts: number) => day(ts).replace(/, \d{4}$/, "")}
              tick={{ fill: "var(--c-muted)", fontSize: 14 }}
              stroke="var(--c-line)"
              minTickGap={32}
            />
            <YAxis
              domain={[
                (min: number) => Math.floor(Math.min(min, startEquity) * 0.99),
                (max: number) => Math.ceil(Math.max(max, startEquity) * 1.01),
              ]}
              tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : usd(v))}
              tick={{ fill: "var(--c-muted)", fontSize: 14 }}
              stroke="transparent"
              width={64}
            />
            <ReferenceLine y={startEquity} stroke="var(--c-faint)" strokeDasharray="3 6" />
            <Tooltip
              cursor={{ stroke: "var(--c-faint)" }}
              contentStyle={{ background: "var(--c-raise)", border: "1px solid var(--c-line)", borderRadius: 14, fontSize: 15, padding: "10px 14px" }}
              labelStyle={{ color: "var(--c-muted)" }}
              itemStyle={{ color: "var(--c-paper)", fontFamily: "var(--font-mono)" }}
              labelFormatter={(ts) => `${dayTime(Number(ts))} UTC`}
              formatter={(value, name) => [usd(Number(value)), name === "full" ? "Every pool" : "Survivors only"]}
            />
            <Area
              dataKey="full"
              stroke={AMBER}
              strokeWidth={3}
              fill="url(#eqfill)"
              baseValue={startEquity}
              isAnimationActive={!reduced}
              animationDuration={400}
              animationEasing="ease-out"
            />
            {survivors && (
              <Line
                dataKey="survivors"
                stroke={BLUE}
                strokeWidth={3}
                strokeDasharray="7 5"
                dot={false}
                isAnimationActive={!reduced}
                animationDuration={400}
                animationEasing="ease-out"
              />
            )}
            {deaths.map((d) => (
              <ReferenceDot
                key={`${d.ts}-${d.label}`}
                x={d.ts}
                y={equityAt.get(d.ts) ?? startEquity}
                shape={(props) => <DeathDot cx={props.cx} cy={props.cy} />}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
