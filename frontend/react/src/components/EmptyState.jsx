function EmptyState({ title = "No data found", message }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">🏠</div>
      <h3 className="h5">{title}</h3>
      <p className="text-secondary mb-0">{message}</p>
    </div>
  )
}

export default EmptyState