import { Navigate } from "react-router-dom"
import { isLoggedIn } from "../services/authService"
import { useAuth } from "../contexts/AuthContext"

function RequireHost({ children }) {
  const { user } = useAuth()

  if (!isLoggedIn()) {
    return <Navigate to="/login" replace />
  }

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