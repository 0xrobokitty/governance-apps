import Link from "next/link";
import type { DirectoryGroups } from "@/app/_shared/directory";
import { cn } from "@/lib/cn";

export function DirectoryLinks({ groups, onSelect, currentLabel, detail = false }: {
  groups: DirectoryGroups;
  onSelect?: () => void;
  currentLabel?: string;
  detail?: boolean;
}) {
  return groups.map(group => (
    <div key={group.title}>
      {!detail && <p className="px-3 pb-1 pt-3 text-sm font-medium text-text-secondary">{group.title}</p>}
      {group.links.map(link => (
        <Link
          key={link.app}
          href={link.href}
          onClick={onSelect}
          prefetch={false}
          aria-current={link.current ? "location" : undefined}
          className={cn("flex min-h-[44px] flex-col justify-center rounded-lg px-3 py-2 hover:bg-surface-secondary motion-reduce:transition-none focus-visible:ring-2",
            link.current && "bg-surface-secondary text-yearn-blue dark:text-blue-300")}
        >
          <span className="font-medium whitespace-normal [overflow-wrap:anywhere]">
            {link.current && currentLabel ? currentLabel : link.label}
          </span>
          {detail && <span className="text-sm text-text-secondary">{link.description}</span>}
        </Link>
      ))}
    </div>
  ));
}
