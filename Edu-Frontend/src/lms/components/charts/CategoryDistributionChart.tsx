import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { CategoryDistributionPoint } from "@/utils/circulationStats";
import { CATEGORY_CHART_COLORS } from "@/constants/categories";
import type { BookCategory } from "@/types";

export function CategoryDistributionChart({
  data,
}: {
  data: CategoryDistributionPoint[];
}) {
  const total = data.reduce((sum, d) => sum + d.count, 0);

  return (
    <>
      {/* The graphic is decorative for assistive tech; the same numbers are listed as text. */}
      <ul className="sr-only">
        {data.map((d) => (
          <li key={d.category}>
            {d.category}: {d.count}
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="relative">
        {/* Centered in the donut hole — bottom offset matches the fixed Legend height below
            so this lines up with the pie's actual visual center, not the full chart box. */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center justify-center"
          style={{ bottom: 28 }}
        >
          <p className="text-2xl font-bold text-ink">{total}</p>
          <p className="text-xs font-medium text-secondary-500">Titles</p>
        </div>
        <ResponsiveContainer width="100%" height={280}>
          <PieChart accessibilityLayer={false}>
            <Pie
              rootTabIndex={-1}
              data={data}
              dataKey="count"
              nameKey="category"
              innerRadius={60}
              outerRadius={95}
              paddingAngle={2}
              isAnimationActive={false}
            >
              {data.map((entry) => (
                <Cell
                  key={entry.category}
                  fill={CATEGORY_CHART_COLORS[entry.category as BookCategory]}
                />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                borderRadius: 8,
                border: "1px solid #e2e8f0",
                fontSize: 13,
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} height={28} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
