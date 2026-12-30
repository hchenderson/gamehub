export default function Loading() {
  return <main role="status" aria-label="Loading page" className="animate-pulse space-y-10 px-4 py-6 md:px-8 md:py-9"><div className="h-11 w-64 max-w-full rounded-md bg-muted" /><div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">{Array.from({ length: 6 }, (_, index) => <div key={index} className="aspect-square rounded-[5px] bg-muted" />)}</div><div className="h-64 rounded-xl bg-muted" /></main>;
}
