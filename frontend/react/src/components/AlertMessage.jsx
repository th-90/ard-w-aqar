function AlertMessage({ message, type, className }) {
  if (!message) {
    return null
  }

  var alertClass = "alert "
  if (type === "error") {
    alertClass += "alert-danger"
  } else if (type === "success") {
    alertClass += "alert-success"
  } else if (type === "warning") {
    alertClass += "alert-warning"
  } else {
    alertClass += "alert-info"
  }

  if (className) {
    alertClass += " " + className
  }

  return (
    <div className={alertClass}>{message}</div>
  )
}

export default AlertMessage