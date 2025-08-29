
import { SidebarTrigger } from "@/components/ui/sidebar";

interface HeaderProps {
    title: string;
}

export function Header({ title }: HeaderProps) {
    return (
        <header className="flex h-16 items-center gap-4 border-b bg-card px-4 md:px-6 sticky top-0 z-30">
            <div className="flex items-center gap-2">
                <SidebarTrigger />
                <h1 className="font-headline text-2xl font-semibold text-primary">{title}</h1>
            </div>
            <div className="flex w-full items-center gap-4 md:ml-auto md:gap-2 lg:gap-4">
                <div className="ml-auto flex-1 sm:flex-initial">
                    {/* Search and User menu could go here in the future */}
                </div>
            </div>
        </header>
    );
}
