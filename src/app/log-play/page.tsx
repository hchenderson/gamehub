import { Button } from '@/components/ui/button';
import { Header } from '@/components/layout/header';

export default function LogPlayPage() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Log a Play" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <div className="flex items-center">
          <h1 className="text-lg font-semibold md:text-2xl">
            Log a Play Session
          </h1>
        </div>
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm">
          <div className="flex flex-col items-center gap-2 text-center">
            <h3 className="text-2xl font-bold tracking-tight">
              Ready to Play?
            </h3>
            <p className="text-sm text-muted-foreground">
              Click the button below to log your latest game session.
            </p>
            <Button className="mt-4">Record Session</Button>
          </div>
        </div>
      </main>
    </div>
  );
}
