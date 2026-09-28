import { Navigate } from "react-router-dom"
import { isLoggedIn } from "../services/authService"

function ProtectedRoute({ isAuthenticated, children }) {
  const isAuth = isAuthenticated || isLoggedIn()
  
  if (!isAuth) {
    return <Navigate to="/login" replace />
  }
  return children
}

export default ProtectedRoute