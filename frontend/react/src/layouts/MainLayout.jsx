import { Outlet } from "react-router-dom"
import Navbar from "../components/Navbar"
import Footer from "../components/Footer"

function MainLayout({ isAuthenticated, onLogout }) {
  return (
    <div className="min-vh-100 bg-body-tertiary">
      <Navbar isAuthenticated={isAuthenticated} onLogout={onLogout} />

      <main className="container py-5">
        <Outlet />
      </main>

      <Footer />
    </div>
  )
}

export default MainLayout