// Reusable search box with optional filter dropdowns.
// filters: [{ label, value, onChange, options: [{ value, label }] }]
// inputRef: optional ref to the search input, for focusing it.
// onChange handlers receive the new value, not the event.
export default function SearchBar({ value, onChange, placeholder = "Search", label = placeholder, filters = [], inputRef }) {
  return (
    <div className="search-bar" role="search" aria-label={label}>
      <input
        ref={inputRef}
        type="search"
        placeholder={placeholder}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {filters.map((f) => (
        <label key={f.label} className={f.value ? "search-filter active" : "search-filter"}>
          <span>{f.label}</span>
          <select value={f.value} onChange={(e) => f.onChange(e.target.value)}>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
