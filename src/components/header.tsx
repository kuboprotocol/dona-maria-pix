import Link from "next/link";
import { ModeBadges, type Modes } from "@/components/mode-badges";

export function Header({ modes, right }: { modes: Modes; right?: React.ReactNode }) {
  return (
    <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link href="/" className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-lg font-black shadow-neon">
          M
        </span>
        <span className="leading-tight">
          <span className="block text-sm font-bold">Dona Maria Pix</span>
          <span className="block text-[11px] text-muted-foreground">por Vertal</span>
        </span>
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <ModeBadges modes={modes} />
        {right}
      </div>
    </header>
  );
}
