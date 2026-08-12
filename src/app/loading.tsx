import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <main className="space-y-4 p-4 md:p-6" aria-label="Loading page"><Skeleton className="h-10 w-64" /><div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-32" />)}</div><Skeleton className="h-72 w-full" /></main>;
}
