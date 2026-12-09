"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/button";
import { usePathname } from "next/navigation";

type DashboardNavigationItem = {
  href: string;
  label: string;
};

export function DashboardNavigation({
  ariaLabel,
  items,
  toggleLabel,
}: {
  ariaLabel: string;
  items: DashboardNavigationItem[];
  toggleLabel: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const activeHref = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .toSorted((left, right) => right.href.length - left.href.length)[0]?.href;

  return (
    <nav aria-label={ariaLabel}>
      <Button type="button" variant="secondary" className="dashboard-nav-toggle" aria-expanded={open} aria-controls="dashboard-nav-links" onClick={() => setOpen(!open)}>
        <span>{items.find((item) => item.href === activeHref)?.label ?? items[0]?.label}</span>
        <span aria-hidden="true">{open ? "−" : "+"}</span><span className="sr-only">{toggleLabel}</span>
      </Button>
      <div id="dashboard-nav-links" className="dashboard-nav-links" data-open={open}>
        {items.map((item) => (
          <Link
            key={item.href}
            className="dashboard-rail-link"
            href={item.href}
            onClick={() => setOpen(false)}
            aria-current={item.href === activeHref ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
