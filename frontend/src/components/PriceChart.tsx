import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import type { Candle } from "../types.js";

export function PriceChart({ candles, up }: { candles: Candle[]; up: boolean }) {
  const color = up ? "#2ecf7f" : "#ff5a6a";
  const data = candles.map((c) => ({ date: c.date, close: c.close }));
  return (
    <div style={{ width: "100%", height: 220 }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#1f2937" strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="date" tick={{ fill: "#4a5568", fontSize: 10, fontFamily: "IBM Plex Mono" }}
            tickLine={false} axisLine={{ stroke: "#1f2937" }} minTickGap={48} />
          <YAxis domain={["auto", "auto"]} tick={{ fill: "#4a5568", fontSize: 10, fontFamily: "IBM Plex Mono" }}
            tickLine={false} axisLine={false} width={56} tickFormatter={(v) => `$${v}`} />
          <Tooltip
            contentStyle={{ background: "#161d29", border: "1px solid #2b3647", borderRadius: 4, fontFamily: "IBM Plex Mono", fontSize: 12 }}
            labelStyle={{ color: "#7c8798" }} itemStyle={{ color }} formatter={(v: number) => [`$${v}`, "Close"]} />
          <Area type="monotone" dataKey="close" stroke={color} strokeWidth={1.6} fill="url(#g)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
