"use client";

export type Filter = "all" | "active" | "done";

const FILTERS: Filter[] = ["all", "active", "done"];

export default function FilterBar({
  value,
  onChange,
}: {
  value: Filter;
  onChange: (filter: Filter) => void;
}) {
  return (
    <div className="filter-bar" role="group" aria-label="Filter tasks">
      {FILTERS.map((f) => (
        <button
          key={f}
          type="button"
          className={f === value ? "filter-button active" : "filter-button"}
          aria-pressed={f === value}
          onClick={() => onChange(f)}
        >
          {f}
        </button>
      ))}
    </div>
  );
}
