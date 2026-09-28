function FilterButtons({ currentFilter, onFilterChange, options }) {
  return (
    <div className="d-flex gap-2 flex-wrap">
      {options.map(function(option) {
        var isActive = currentFilter === option.value
        var btnClass = isActive ? "btn-primary" : "btn-outline-secondary"
        return (
          <button
            key={option.value}
            type="button"
            className={"btn btn-sm " + btnClass}
            onClick={function() { onFilterChange(option.value) }}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export default FilterButtons