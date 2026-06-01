import type { SampleCategory, SampleCategoryKey, SampleRow } from "./samplesPanelTypes";

interface SamplesCategoryFilterProps {
  selected: SampleCategoryKey;
  rows: SampleRow[];
  filtered: SampleRow[];
  categories: SampleCategory[];
  onSelect: (category: SampleCategoryKey) => void;
}

export function SamplesCategoryFilter({
  selected,
  rows,
  filtered,
  categories,
  onSelect,
}: SamplesCategoryFilterProps) {
  return (
    <div className="filter-bar">
      <span className="muted" style={{ fontSize: 11.5 }}>分类</span>
      <div className="chip-row">
        <button type="button" className={`chip ${selected === "all" ? "on" : ""}`} onClick={() => onSelect("all")}>
          全部<span className="n tnum">{rows.length}</span>
        </button>
        {categories.map((category) => (
          <button
            key={category.name}
            type="button"
            className={`chip ${selected === category.name ? "on" : ""}`}
            onClick={() => onSelect(category.name)}
          >
            {category.name}<span className="n tnum">{category.count}</span>
          </button>
        ))}
      </div>
      <span className="spacer" />
      <span className="muted" style={{ fontSize: 11.5 }}>
        {filtered.length} / {rows.length}
      </span>
    </div>
  );
}
