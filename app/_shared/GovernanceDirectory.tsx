import type { DirectoryGroups } from "./directory";
import { homeCopy } from "@/app/messages";

export function GovernanceDirectory({ groups }: { groups: DirectoryGroups }) {
  return (
    <nav aria-label={homeCopy.title} className="mt-8 divide-y divide-border border-y border-border">
      {groups.map(group => (
        <section key={group.title} className="grid gap-2 py-5 md:grid-cols-[12rem_1fr]">
          <h2 className="py-2 text-lg font-semibold">{group.title}</h2>
          <ul>
            {group.links.map(link => (
              <li key={link.app}>
                <a href={link.href} className="group flex min-h-11 items-center justify-between gap-4 rounded-lg p-2 hover:bg-surface-secondary focus-visible:ring-2">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="font-medium group-hover:underline">{link.label}</span>
                    <p className="text-sm text-text-secondary">{link.description}</p>
                  </div>
                  <span aria-hidden="true" className="text-lg text-text-secondary">→</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}
