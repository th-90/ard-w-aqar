import { FaSearch } from "react-icons/fa"

function SearchInput(props) {
  return (
    <div className="input-group flex-grow-1">
      <span className="input-group-text">
        <FaSearch />
      </span>
      <input
        type="text"
        className="form-control"
        placeholder={props.placeholder || "Search by name, location, or type..."}
        value={props.value}
        onChange={(e) => props.onSearch(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            props.onSearchSubmit && props.onSearchSubmit();
          }
        }}
      />
      <button 
        className="btn btn-primary" 
        onClick={props.onSearchSubmit}
        style={{
          borderTopLeftRadius: '0',
          borderBottomLeftRadius: '0'
        }}
      >
        Search
      </button>
    </div>
  )
}

export default SearchInput