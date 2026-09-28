import { Navigate } from "react-router-dom"
import { isLoggedIn, getUser } from "../services/authService"

function RequireHost({ children }) {
  if (!isLoggedIn()) {
    return <Navigate to="/login" replace />
  }

  const user = getUser()
  const roleSlug =
    typeof user.role === "object" && user.role !== null
      ? user.role.slug
      : user.role

  if (roleSlug !== "host") {
    return <Navigate to="/dashboard/profile" replace />
  }

  return children
}

export default RequireHost