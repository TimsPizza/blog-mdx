"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type Category } from "@/lib/api";
import { RotateCcw, Search } from "lucide-react";
import { useEffect, useState } from "react";

interface SearchFilterProps {
  categories: Category[];
  category: string;
  search: string;
  sort: string;
  onCategoryChange: (category: string) => void;
  onReset: () => void;
  onSearch: (search: string) => void;
  onSortChange: (sort: string) => void;
}

export function SearchFilter({
  categories,
  category,
  search,
  sort,
  onCategoryChange,
  onReset,
  onSearch,
  onSortChange,
}: SearchFilterProps) {
  const [searchQuery, setSearchQuery] = useState(search);

  useEffect(() => {
    setSearchQuery(search);
  }, [search]);

  return (
    <form
      className="grid grid-cols-[1fr_1fr_auto] gap-2 md:grid-cols-[1fr_10rem_11rem_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(searchQuery);
      }}
    >
      <div className="relative col-span-full md:col-span-1">
        <Input
          type="search"
          aria-label="Search articles"
          placeholder="Search articles…"
          className="rounded-lg pr-10"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <button
          type="submit"
          aria-label="Search posts"
          className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 grid w-10 cursor-pointer place-items-center"
        >
          <Search size={17} />
        </button>
      </div>
      <select
        aria-label="Sort by"
        className="border-input bg-background h-10 min-w-0 rounded-lg border px-2 text-sm"
        value={sort}
        onChange={(event) => onSortChange(event.target.value)}
      >
        <option value="date">Newest first</option>
        <option value="date-asc">Oldest first</option>
        <option value="views">Most viewed</option>
        <option value="views-asc">Least viewed</option>
      </select>
      <select
        aria-label="Category"
        className="border-input bg-background h-10 min-w-0 rounded-lg border px-2 text-sm"
        value={category}
        onChange={(event) => onCategoryChange(event.target.value)}
      >
        <option value="">All categories</option>
        {categories.map((cat) => (
          <option key={cat.id} value={cat.id}>
            {cat.name}
          </option>
        ))}
      </select>
      <Button
        type="button"
        variant="outline"
        size="icon"
        title="Reset filters"
        aria-label="Reset filters"
        onClick={() => {
          setSearchQuery("");
          onReset();
        }}
      >
        <RotateCcw size={16} />
      </Button>
    </form>
  );
}
