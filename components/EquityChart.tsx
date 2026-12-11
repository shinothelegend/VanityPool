"use client";

import { useReducedMotion } from "framer-motion";
import { Area, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { EquityPoint } from "@/lib/engine/types";
import { day, dayTime, usd } from "@/lib/format";

export type DeathMark = { ts: number; label: string };

const AMBER = "#cf8a12";
const BLUE = "#4c8fd6";

function DeathDot({ cx, cy }: { cx?: number; cy?: number }) {
  if (cx === undefined || cy === undefined) return null;
  return (
    <g>
      <circle className="death-pulse" cx={cx} cy={cy} r={4} fill="#e5484d" />
      <circle cx={cx} cy={cy} r={4} fill="#e5484d" stroke="#101113" strokeWidth={2} />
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
      <div className="h-72 w-full md:h-96" role="img" aria-label="Equity over time">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 288 }}>
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <XAxis
              dataKey="ts"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(ts: number) => day(ts).replace(/, \d{4}$/, "")}
              tick={{ fill: "#a29e92", fontSize: 11 }}
              stroke="#26272c"
              minTickGap={32}
            />
            <YAxis
              domain={[
                (min: number) => Math.floor(Math.min(min, startEquity) * 0.99),
                (max: number) => Math.ceil(Math.max(max, startEquity) * 1.01),
              ]}
              tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : usd(v))}
              tick={{ fill: "#a29e92", fontSize: 11 }}
              stroke="transparent"
              width={58}
            />
            <ReferenceLine y={startEquity} stroke="#6f6c63" strokeDasharray="2 4" />
            <Tooltip
              cursor={{ stroke: "#6f6c63" }}
              contentStyle={{ background: "#17181b", border: "1px solid #26272c", borderRadius: 4, fontSize: 12 }}
              labelStyle={{ color: "#a29e92" }}
              itemStyle={{ color: "#ece8dc", fontFamily: "var(--font-mono)" }}
              labelFormatter={(ts) => `${dayTime(Number(ts))} UTC`}
              formatter={(value, name) => [usd(Number(value)), name === "full" ? "Every pool" : "Survivors only"]}
            />
            <Area
              dataKey="full"
              stroke={AMBER}
              strokeWidth={2}
              fill={AMBER}
              fillOpacity={0.08}
              baseValue={startEquity}
              isAnimationActive={!reduced}
              animationDuration={400}
              animationEasing="ease-out"
            />
            {survivors && (
              <Line
                dataKey="survivors"
                stroke={BLUE}
                strokeWidth={2}
                strokeDasharray="6 4"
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
