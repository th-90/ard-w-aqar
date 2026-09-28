function PageHeader({ badge, title, description, total }) {
  return (
    <div className="page-header d-flex flex-column flex-md-row justify-content-md-between align-items-md-center gap-3 mb-4">
      <div>
        <span className="badge text-bg-primary mb-2">{badge}</span>
        <h1 className="mb-1">{title}</h1>
        <p className="text-secondary mb-0">{description}</p>
      </div>
      {total !== undefined && (
        <span className="badge text-bg-dark fs-6">Total: {total}</span>
      )}
    </div>
  )
}

export default PageHeader