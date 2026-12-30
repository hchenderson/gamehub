import Link from "next/link";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EditPlayLink({ id, label }: { id: string; label: string }) {
  return <Button asChild variant="ghost" size="icon"><Link href={`/plays/${id}`} aria-label={`Correct this play: ${label}`}><Pencil aria-hidden className="h-4 w-4" /></Link></Button>;
}
