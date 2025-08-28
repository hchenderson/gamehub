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

const chartData = [
  { month: "January", plays: 186 },
  { month: "February", plays: 305 },
  { month: "March", plays: 237 },
  { month: "April", plays: 173 },
  { month: "May", plays: 209 },
  { month: "June", plays: 214 },
]

const chartConfig = {
  plays: {
    label: "Plays",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig

export function PlaysOverTimeChart() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Plays Over Time</CardTitle>
        <CardDescription>January - June 2024</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="min-h-[200px] w-full">
          <BarChart accessibilityLayer data={chartData}>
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
