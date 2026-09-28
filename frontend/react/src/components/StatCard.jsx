function StatCard({ title, value, description }) {
  return (
    <div className="card border-0 shadow-sm h-100">
      <div className="card-body p-4">
        <p className="text-secondary mb-2">{title}</p>
        <h2 className="display-6 fw-bold mb-2">{value}</h2>
        <small className="text-secondary">{description}</small>
      </div>
    </div>
  )
}

export default StatCard