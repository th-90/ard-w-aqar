import { useState, useEffect } from "react"
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom"
import axios from "axios"
import { FaBars, FaTimes } from "react-icons/fa"
import EmailVerificationBanner from "../components/EmailVerificationBanner"
import { useAuth } from "../contexts/AuthContext"

function DashboardLayout({ onLogout }) {
  const [showPropertiesDropdown, setShowPropertiesDropdown] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  // Close the mobile sidebar whenever the route changes.
  useEffect(() => {
    setSidebarOpen(false)
  }, [pathname])

  // Current user (from auth context — updates instantly on role change)
  const { user, setUser } = useAuth()
  const role = user.role || "user"
  const roleSlug = typeof role === "object" && role !== null ? role.slug : role
  const isHost = roleSlug === "host"
  const canAccessAdmin = ["support", "admin", "super_admin"].includes(roleSlug)

  // Impersonation state
  const adminToken = sessionStorage.getItem("admin_token")
  const isImpersonating = Boolean(adminToken)

  // Password modal state (for Return to Admin)
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const [password, setPassword] = useState("")
  const [passwordError, setPasswordError] = useState("")
  const [passwordLoading, setPasswordLoading] = useState(false)

  function getLinkClass({ isActive }) {
    return isActive ? "dashboard-link active-dashboard-link" : "dashboard-link"
  }

  // =========================================
  // Return to Admin flow
  // =========================================

  function handleReturnToAdminClick() {
    setShowPasswordModal(true)
    setPassword("")
    setPasswordError("")
  }

  async function handleVerifyPassword() {
    if (!password) {
      setPasswordError("Please enter your password.")
      return
    }

    setPasswordLoading(true)
    setPasswordError("")

    try {
      const adminUser = JSON.parse(
        sessionStorage.getItem("admin_user") || "{}"
      )
      const adminEmail = adminUser.email

      const response = await axios.post(
        "http://127.0.0.1:8000/api/auth/login",
        {
          email: adminEmail,
          password: password,
          device_name: "admin_return",
        }
      )

      const data = response.data

      if (!["admin", "support", "super_admin"].includes(data.data.role)) {
        setPasswordError("You are not authorized as an admin.")
        return
      }

      localStorage.setItem("auth_token", data.access_token)
      localStorage.setItem("auth_user", JSON.stringify(data.data))
      setUser(data.data)

      sessionStorage.removeItem("admin_token")
      sessionStorage.removeItem("admin_user")

      setShowPasswordModal(false)
      navigate("/dashboard/admin")
    } catch (err) {
      console.error("Login error:", err.response?.data)
      setPasswordError(
        err.response?.data?.message || "Invalid password. Please try again."
      )
    } finally {
      setPasswordLoading(false)
    }
  }

  return (
    <div className="dashboard-layout">
      {/* Mobile sidebar opener */}
      <button
        className="dashboard-sidebar-toggle d-lg-none"
        onClick={() => setSidebarOpen((open) => !open)}
        aria-label="Toggle dashboard menu"
        aria-expanded={sidebarOpen}
      >
        {sidebarOpen ? (
          <FaTimes aria-hidden="true" />
        ) : (
          <FaBars aria-hidden="true" />
        )}
      </button>

      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="dashboard-backdrop d-lg-none"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`dashboard-sidebar${sidebarOpen ? " dashboard-sidebar-open" : ""}`}
        style={{
          width: "260px",
          backgroundColor: "#212529",
          padding: "30px 20px",
          minHeight: "100vh",
          height: "100vh",
          overflowY: "auto",
          color: "white",
        }}
      >
        <div>
          <h2 className="h4 mb-1">
            Ard <span style={{ color: "#0d6efd" }}>W</span> Aqar
          </h2>
          <p className="small" style={{ color: "#adb5bd" }}>
            Dashboard
          </p>
        </div>

        <nav
          className="d-flex flex-column gap-2 mt-4"
          onClick={(event) => {
            // Close the mobile sidebar when navigating, but keep the
            // Properties submenu toggle working.
            if (event.target.closest("a") || event.target.closest("button")) {
              if (!event.target.closest("[data-toggle-submenu]")) {
                setSidebarOpen(false)
              }
            }
          }}
        >
          <NavLink to="/dashboard" end className={getLinkClass}>
            Overview
          </NavLink>

          {/* Admin Panel OR Return to Admin */}
          {isImpersonating ? (
            <button
              onClick={handleReturnToAdminClick}
              className="dashboard-link"
              style={{
                background: "rgba(255, 193, 7, 0.15)",
                border: "1px solid #ffc107",
                width: "100%",
                textAlign: "left",
                cursor: "pointer",
                padding: "12px 14px",
                borderRadius: "10px",
                color: "#ffc107",
                transition: "background-color 0.2s ease, color 0.2s ease",
                fontWeight: "600",
              }}
            >
              ← Return to Admin
            </button>
          ) : (
            canAccessAdmin && (
              <NavLink to="/dashboard/admin" className={getLinkClass}>
                Admin Panel
              </NavLink>
            )
          )}

          {isHost && (
            <NavLink to="/dashboard/add-property" className={getLinkClass}>
              + Add Property
            </NavLink>
          )}

          {isHost && (
            <div>
              <button
                className="dashboard-link"
                data-toggle-submenu
                onClick={() => setShowPropertiesDropdown(!showPropertiesDropdown)}
                style={{
                  background: "none",
                  border: "none",
                  width: "100%",
                  textAlign: "left",
                  cursor: "pointer",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  color: showPropertiesDropdown ? "white" : "#ced4da",
                  transition: "background-color 0.2s ease, color 0.2s ease",
                }}
              >
                My Properties
                <span style={{ fontSize: "12px" }}>
                  {showPropertiesDropdown ? "▲" : "▼"}
                </span>
              </button>

              {showPropertiesDropdown && (
                <ul
                  className="list-unstyled ms-3 mt-1"
                  style={{ borderLeft: "1px solid #555", paddingLeft: "10px" }}
                >
                  <li>
                    <NavLink to="/dashboard/sale" className={getLinkClass}>
                      For Sale
                    </NavLink>
                  </li>
                  <li>
                    <NavLink to="/dashboard/rent-personal" className={getLinkClass}>
                      For Rent Personal
                    </NavLink>
                  </li>
                  <li>
                    <NavLink to="/dashboard/rent-business" className={getLinkClass}>
                      For Rent Business
                    </NavLink>
                  </li>
                </ul>
              )}
            </div>
          )}

          {isHost && (
            <NavLink to="/dashboard/host-bookings" className={getLinkClass}>
              Host Bookings
            </NavLink>
          )}

          {!isHost && (
            <NavLink
              to="/dashboard/profile"
              className="dashboard-link"
              style={{
                opacity: 0.8,
                color: "#ced4da",
                fontStyle: "italic",
              }}
            >
              Become a Host
            </NavLink>
          )}

          <hr />

          <NavLink to="/dashboard/favourites" className={getLinkClass}>
            My Favourites
          </NavLink>

          <NavLink to="/dashboard/bookings" className={getLinkClass}>
            My Bookings
          </NavLink>

          <NavLink to="/dashboard/messages" className={getLinkClass}>
            Messages
          </NavLink>


        </nav>

        <hr />

        <NavLink
          to="/"
          className="dashboard-link"
          style={{
            display: "block",
            padding: "12px 14px",
            borderRadius: "10px",
            color: "#ced4da",
            textDecoration: "none",
            transition: "background-color 0.2s ease, color 0.2s ease",
          }}
        >
          Back to Website
        </NavLink>

        <NavLink
          to="/dashboard/profile"
          className={getLinkClass}
          style={{
            display: "block",
            padding: "12px 14px",
            borderRadius: "10px",
            color: "#ced4da",
            textDecoration: "none",
            transition: "background-color 0.2s ease, color 0.2s ease",
            marginTop: "8px",
          }}
        >
          Profile Settings
        </NavLink>


        <button
          onClick={onLogout}
          className="dashboard-link"
          style={{
            display: "block",
            width: "100%",
            padding: "12px 14px",
            borderRadius: "10px",
            color: "#dc3545",
            textDecoration: "none",
            transition: "background-color 0.2s ease, color 0.2s ease",
            background: "none",
            border: "none",
            textAlign: "left",
            cursor: "pointer",
            marginTop: "8px",
          }}
        >
          Sign Out
        </button>
      </aside>

      <main
        className="dashboard-content"
        style={{
          flex: 1,
          padding: "40px",
          overflowX: "hidden",
        }}
      >
        <EmailVerificationBanner user={user} />
        <Outlet />
      </main>

      {/* ======================== Password Modal ======================== */}
      {showPasswordModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: "white",
              borderRadius: "12px",
              padding: "24px",
              width: "400px",
              maxWidth: "90%",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
            }}
          >
            <h3 style={{ marginBottom: "16px", color: "#212529" }}>
              Return to Admin
            </h3>
            <p style={{ color: "#6c757d", marginBottom: "20px" }}>
              Enter your admin password to return to your original session.
            </p>

            <div className="mb-3">
              <label
                htmlFor="return-admin-password"
                className="form-label"
                style={{ fontWeight: "600" }}
              >
                Password
              </label>
              <input
                type="password"
                className="form-control"
                id="return-admin-password"
                placeholder="Enter your admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
            </div>

            {passwordError && (
              <div
                className="alert alert-danger py-2"
                style={{ fontSize: "14px" }}
              >
                {passwordError}
              </div>
            )}

            <div className="d-flex gap-2 justify-content-end">
              <button
                onClick={() => setShowPasswordModal(false)}
                className="btn btn-secondary"
                disabled={passwordLoading}
              >
                Cancel
              </button>
              <button
                onClick={handleVerifyPassword}
                className="btn btn-primary"
                disabled={passwordLoading}
              >
                {passwordLoading ? "Verifying..." : "Verify & Return"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default DashboardLayout