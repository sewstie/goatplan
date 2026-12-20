"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/cx";

export function MainTabs() {
  const pathname = usePathname();
  const onDegree = pathname === "/degree" || pathname.startsWith("/degree/");
  const onYear = pathname === "/year";
  // No phone layout yet, so the tab starts at tablet width. Up to 820px the planner's top bar only fits "Year".
  const tabs = [
    {
      href: "/",
      label: "Planner",
      active: !onDegree && !onYear,
      shown: "flex",
    },
    {
      href: "/year",
      label: "Year plan",
      short: "Year",
      active: onYear,
      shown: "hidden tablet:flex",
    },
    { href: "/degree", label: "My degree", active: onDegree, shown: "flex" },
  ];

  return (
    <nav aria-label="Main" className="flex gap-5">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          aria-label={tab.short && tab.label}
          className={cx(
            tab.shown,
            "min-h-34 items-center justify-center rounded-row px-8 text-9 leading-13 whitespace-nowrap wide:px-12 transition-colors",
            tab.active
              ? "bg-accent-soft font-600 text-accent"
              : "font-510 text-ink-muted hover:bg-surface-selected hover:text-ink",
          )}
        >
          {tab.short ? (
            <>
              <span className="min-[51.25rem]:hidden">{tab.short}</span>
              <span className="hidden min-[51.25rem]:inline">{tab.label}</span>
            </>
          ) : (
            tab.label
          )}
        </Link>
      ))}
    </nav>
  );
}
