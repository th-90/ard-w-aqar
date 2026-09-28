function ResourceTable({
  resources,
  canUpdate,
  canDelete,
  deletingResourceId,
  onEdit,
  onDelete,
  startIndex = 0
}) {
  function getTypeBadgeClass(type) {
    // Handle both uppercase and lowercase
    const normalizedType = type ? type.toLowerCase() : "";

    if (normalizedType === "apartment") return "bg-primary"
    if (normalizedType === "building") return "bg-warning text-dark"
    if (normalizedType === "land") return "bg-success"
    return "bg-secondary"
  }

  function getTypeLabel(property) {
    if (property.listing_type === "rent") {
      return property.rental_type === "business" ? "Business Rental" : "Personal Rental";
    }

    const type = property.type || "Apartment";
    return type.charAt(0).toUpperCase() + type.slice(1);
  }

  function getSpecDisplay(property) {
    var parts = []
    if (property.listing_type === "rent") {
      if (property.rental_duration) {
        parts.push({ label: property.rental_duration === "short_term" ? "Short" : "Long", value: "Term" })
      }
      if (property.bedrooms) parts.push({ label: "Beds", value: property.bedrooms })
      if (property.bathrooms) parts.push({ label: "Baths", value: property.bathrooms })
      if (property.area) parts.push({ label: "m²", value: property.area })
      if (property.roommates) parts.push({ label: "Roommates", value: property.roommates })
    } else if (property.type === "Building") {
      if (property.floors) parts.push({ label: "Floors", value: property.floors })
      if (property.apartments) parts.push({ label: "Apts", value: property.apartments })
      if (property.area) parts.push({ label: "m²", value: property.area })
    } else if (property.type === "Apartment") {
      if (property.bedrooms) parts.push({ label: "Beds", value: property.bedrooms })
      if (property.bathrooms) parts.push({ label: "Baths", value: property.bathrooms })
      if (property.area) parts.push({ label: "m²", value: property.area })
    } else if (property.type === "Land") {
      if (property.area) parts.push({ label: "m²", value: property.area })
    }

    return parts
  }

  function formatPrice(resource) {
    const base = Number(resource.price || 0).toLocaleString() + " JOD";
    if (resource.listing_type === "rent") {
      return base + (resource.rental_type === "business" ? " / day" : " / night");
    }
    return base;
  }

  return (
    <div className="table-responsive">
      <table className="table table-hover align-middle">
        <thead>
          <tr>
            <th>No.</th>
            <th>Name</th>
            <th>Type</th>
            <th>Location</th>
            <th>Price</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {resources.map((resource, index) => (
            <tr key={resource._key || `${resource._type || 'item'}-${resource.id}`}>
              <td><code>{startIndex + index + 1}</code></td>
              <td><strong>{resource.name}</strong></td>
              <td>
                <span className={"badge " + getTypeBadgeClass(resource.type)}>
                  {getTypeLabel(resource)}
                </span>
              </td>
              <td>{resource.location || "N/A"}</td>
              <td>{formatPrice(resource)}</td>
              <td>
                <div className="d-flex gap-2">
                  {canUpdate && (
                    <button className="btn btn-outline-primary btn-sm" onClick={() => onEdit(resource)}>
                      Edit
                    </button>
                  )}
                  {canDelete && (
                    <button
                      className="btn btn-outline-danger btn-sm"
                      disabled={deletingResourceId === resource.id}
                      onClick={() => onDelete(resource)}
                    >
                      {deletingResourceId === resource.id ? "Deleting..." : "Delete"}
                    </button>
                  )}
                  {!canUpdate && !canDelete && (
                    <span className="text-muted">Read Only</span>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ResourceTable;