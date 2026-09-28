function TotalBadge({ count, label }) {
  var displayLabel = label || "Total"
  return (
    <span className="badge text-bg-dark fs-6">{displayLabel}: {count}</span>
  )
}

export default TotalBadge