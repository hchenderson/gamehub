import Image from "next/image"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const recentPlays = [
  { game: "Wingspan", winner: "Alice", date: "2 days ago", image: "https://picsum.photos/id/101/200/150", hint: "bird nature" },
  { game: "Scythe", winner: "You", date: "3 days ago", image: "https://picsum.photos/id/102/200/150", hint: "war machine" },
  { game: "Terraforming Mars", winner: "Bob", date: "5 days ago", image: "https://picsum.photos/id/103/200/150", hint: "space planet" },
  { game: "Cascadia", winner: "Charlie", date: "1 week ago", image: "https://picsum.photos/id/104/200/150", hint: "nature landscape" },
]

export function RecentPlays() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Play History</CardTitle>
        <CardDescription>A log of your most recent game sessions.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {recentPlays.map((play) => (
            <div key={play.game} className="flex items-center gap-4 rounded-lg border p-3 hover:bg-muted/50 transition-colors">
              <Image
                alt={`${play.game} cover`}
                className="aspect-[4/3] rounded-md object-cover"
                height="75"
                src={play.image}
                width="100"
                data-ai-hint={play.hint}
              />
              <div className="grid gap-1 flex-1">
                <p className="font-semibold">{play.game}</p>
                <p className="text-sm text-muted-foreground">
                  Winner: <span className="font-medium text-foreground">{play.winner}</span>
                </p>
              </div>
              <div className="text-sm text-muted-foreground ml-auto whitespace-nowrap">{play.date}</div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
