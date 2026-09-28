export interface FilterChipOption {
  value: string
  label: string
}

export interface FilterChipsProps {
  options: FilterChipOption[]
  value: string
  onChange: (value: string) => void
}

const STYLES = `
.awa-fc-row.filter-chips-row {
  flex-wrap: nowrap;
  justify-content: flex-start;
  overflow-x: auto;
  padding: 2px 2px 14px;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.awa-fc-row.filter-chips-row::-webkit-scrollbar {
  display: none;
}
.awa-fc.filter-btn {
  flex: 0 0 auto;
  min-height: 34px;
  padding: 6px 16px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--awa-border);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
  color: var(--awa-text-muted);
  font-size: 13px;
  font-weight: 500;
  text-transform: none;
  letter-spacing: 0;
  white-space: nowrap;
  transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease,
    box-shadow 0.18s ease, transform 0.12s ease;
}
.awa-fc.filter-btn:hover {
  border-color: var(--awa-brand);
  color: var(--awa-brand);
}
.awa-fc.filter-btn:active {
  transform: scale(0.96);
}
.awa-fc.filter-btn--active {
  border-color: var(--awa-brand);
  background: var(--awa-filter-active-bg);
  color: var(--awa-brand);
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.12);
}
`

const FilterChips = ({ options, value, onChange }: FilterChipsProps) => (
  <>
    <style>{STYLES}</style>
    <div className="filter-chips-row awa-fc-row">
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            className={
              active ? 'filter-btn filter-btn--active awa-fc' : 'filter-btn awa-fc'
            }
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  </>
)

export default FilterChips