"use client"

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartConfig,
} from "@/components/ui/chart"
import { format } from "date-fns";

const chartConfig = {
  plays: {
    label: "Plays",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig

interface PlaysOverTimeChartProps {
    data: { month: string; plays: number }[];
}

export function PlaysOverTimeChart({ data }: PlaysOverTimeChartProps) {
  const currentYear = new Date().getFullYear();
  const firstMonth = data.length > 0 ? data[0].month : '';
  const lastMonth = data.length > 0 ? data[data.length-1].month : '';

  return (
    <Card>
      <CardHeader>
        <CardTitle>Plays Over Time</CardTitle>
        <CardDescription>
            {firstMonth} - {lastMonth} {currentYear}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="min-h-[200px] w-full">
          <BarChart accessibilityLayer data={data}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="month"
              tickLine={false}
              tickMargin={10}
              axisLine={false}
              tickFormatter={(value) => value.slice(0, 3)}
            />
            <YAxis />
            <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
            <Bar dataKey="plays" fill="var(--color-plays)" radius={4} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
