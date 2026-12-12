import { Input } from "@/components/ui/input";
import { ArrowLeft, ChartNoAxesColumn, Files, Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export const panelClass =
  "overflow-hidden rounded-2xl border border-border/80 bg-white/65 shadow-[0_2px_5px_#42281005] [.dark_&]:bg-white/[0.025]";

export const actionClass =
  "gap-2 rounded-lg bg-[#754426] text-white hover:bg-[#60351d] [.dark_&]:bg-[#e5b48c] [.dark_&]:text-[#30231b] [.dark_&]:hover:bg-[#f4cba8]";

export const quietClass =
  "gap-2 rounded-lg border-border bg-transparent hover:bg-muted hover:text-foreground";

export function AdminWorkspace({
  title,
  action,
  children,
}: {
  title: "Articles" | "Visits";
  action: ReactNode;
  children: ReactNode;
}) {
  const articles = title === "Articles";
  const Icon = articles ? ChartNoAxesColumn : Files;
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 pt-6 pb-16 sm:space-y-7 sm:px-8 sm:pt-9">
      <header className="space-y-3">
        <Link
          href="/admin"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft size={15} /> Admin
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">{title}</h1>
          <div className="flex items-center gap-2 sm:gap-5">
            <Link
              href={articles ? "/admin/visits" : "/admin/article"}
              className="text-muted-foreground hover:text-foreground flex h-10 items-center gap-2 px-1 text-sm font-medium"
            >
              <Icon size={17} />
              <span className="max-sm:sr-only">{articles ? "Visits" : "Articles"}</span>
            </Link>
            {action}
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}

export function AdminSearch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search size={16} className="text-muted-foreground absolute top-3 left-3.5" />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        className="border-border rounded-lg bg-transparent pl-10"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
