import { NavLink, useLocation } from "react-router-dom"
import UserDropdown from "./UserDropdown"
import { useEffect, useRef, useState } from "react"

function Navbar({ isAuthenticated = false, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()

  const navRef = useRef(null)

  // Close the menu on page navigation.
  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  // Close the menu when clicking anywhere outside the navbar.
  useEffect(() => {
    const handleOutside = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener("click", handleOutside)
    return () => document.removeEventListener("click", handleOutside)
  }, [])

  return (
    <nav className="navbar navbar-expand-lg sticky-top" ref={navRef}
      style={{
        backgroundColor: 'rgba(248, 250, 252, 0.92)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid rgba(218, 224, 233, 1)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
      }}>
      <div className="container">
        <NavLink to="/" className="navbar-brand fw-bold" style={{
          fontFamily: 'monospace',
          fontSize: '24px',
          color: 'rgba(37, 99, 235, 1)',
          textTransform: 'uppercase',
          textDecoration: 'none'
        }}>
          Ard <span style={{ color: 'rgba(15, 23, 42, 1)' }}>W</span> Aqar
        </NavLink>

        <button
          className="navbar-toggler"
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-controls="mainNavbar"
          aria-expanded={menuOpen}
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon"></span>
        </button>

        <div
          className={`collapse navbar-collapse${menuOpen ? " show" : ""}`}
          id="mainNavbar"
          onClick={(event) => {
            if (event.target.closest('[data-bs-toggle="dropdown"]')) return
            setMenuOpen(false)
          }}
        >
          <ul className="navbar-nav mx-auto align-items-lg-center gap-lg-2">
            <li className="nav-item">
              <NavLink
                to="/"
                className={({ isActive }) =>
                  isActive ? "nav-link active" : "nav-link"
                }
                style={{
                  fontSize: '14px',
                  textTransform: 'uppercase',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s'
                }}
              >
                Home
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink
                to="/about"
                className={({ isActive }) =>
                  isActive ? "nav-link active" : "nav-link"
                }
                style={{
                  fontSize: '14px',
                  textTransform: 'uppercase',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s'
                }}
              >
                About Us
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink
                to="/#how-it-works"
                className={({ isActive }) =>
                  isActive ? "nav-link active" : "nav-link"
                }
                style={{
                  fontSize: '14px',
                  textTransform: 'uppercase',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s'
                }}
              >
                How It Works
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink
                to="/#listings"
                className={({ isActive }) =>
                  isActive ? "nav-link active" : "nav-link"
                }
                style={{
                  fontSize: '14px',
                  textTransform: 'uppercase',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s'
                }}
              >
                Listed Properties
              </NavLink>
            </li>
            <li className="nav-item dropdown">
              <a
                className="nav-link dropdown-toggle"
                href="#"
                role="button"
                data-bs-toggle="dropdown"
                aria-expanded="false"
                style={{
                  fontSize: '14px',
                  textTransform: 'uppercase',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s'
                }}
              >
                Properties
              </a>
              <ul className="dropdown-menu" style={{
                backgroundColor: 'rgba(248, 250, 252, 1)',
                border: '1px solid rgba(218, 224, 233, 1)',
                borderRadius: '8px',
                padding: '8px 0',
                boxShadow: '0 4px 16px rgba(0, 0, 0, 0.06)'
              }}>
                <li>
                  <NavLink
                    to="/listings"
                    className="dropdown-item"
                    style={{
                      color: 'rgba(15, 23, 42, 1)',
                      fontSize: '14px',
                      padding: '8px 24px',
                      transition: 'background 0.2s, color 0.2s'
                    }}
                  >
                    For Sale
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/rent-personal"
                    className="dropdown-item"
                    style={{
                      color: 'rgba(15, 23, 42, 1)',
                      fontSize: '14px',
                      padding: '8px 24px',
                      transition: 'background 0.2s, color 0.2s'
                    }}
                  >
                    For Rent (Personal)
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/rent-business"
                    className="dropdown-item"
                    style={{
                      color: 'rgba(15, 23, 42, 1)',
                      fontSize: '14px',
                      padding: '8px 24px',
                      transition: 'background 0.2s, color 0.2s'
                    }}
                  >
                    For Rent (Business)
                  </NavLink>
                </li>
                <li><hr className="dropdown-divider" style={{ borderColor: 'rgba(218, 224, 233, 1)' }} /></li>
                <li>
                  <NavLink
                    to="/#listings"
                    className="dropdown-item"
                    style={{
                      color: 'rgba(15, 23, 42, 1)',
                      fontSize: '14px',
                      padding: '8px 24px',
                      transition: 'background 0.2s, color 0.2s'
                    }}
                  >
                    Featured Property
                  </NavLink>
                </li>
              </ul>
            </li>
            <li className="nav-item">
              <NavLink
                to="/contact"
                className={({ isActive }) =>
                  isActive ? "nav-link active" : "nav-link"
                }
                style={{
                  fontSize: '14px',
                  textTransform: 'uppercase',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s'
                }}
              >
                Contact Us
              </NavLink>
            </li>
          </ul>
          <ul className="navbar-nav align-items-lg-center gap-2">
            {isAuthenticated ? (
              <>
                {/* Desktop-only: profile dropdown */}
                <li className="nav-item d-none d-lg-block">
                  <UserDropdown onLogout={onLogout} />
                </li>

                {/* Mobile-only: separator line */}
                <li className="nav-item d-lg-none" style={{ marginTop: "8px", marginBottom: "8px" }}>
                  <hr style={{ margin: 0, borderColor: "rgba(37, 99, 235, 1)" }} />
                </li>

                {/* Mobile-only: profile links inside hamburger menu */}
                {/* Get user data from localStorage for dynamic link */}
                {(() => {
                  const user = JSON.parse(localStorage.getItem("auth_user") || "{}");
                  if (!user.has_listings) return null;
                  return (
                    <li className="nav-item d-lg-none">
                      <NavLink
                        to={`/users/${user.id}`}
                        className="nav-link"
                        style={{
                          fontSize: '14px',
                          textTransform: 'uppercase',
                          color: 'rgba(100, 116, 139, 1)',
                          transition: 'color 0.2s'
                        }}
                      >
                        Go to Profile
                      </NavLink>
                    </li>
                  );
                })()}
                <li className="nav-item d-lg-none">
                  <NavLink
                    to="/dashboard"
                    className="nav-link"
                    style={{
                      fontSize: '14px',
                      textTransform: 'uppercase',
                      color: 'rgba(100, 116, 139, 1)',
                      transition: 'color 0.2s'
                    }}
                  >
                    Dashboard
                  </NavLink>
                </li>
                <li className="nav-item d-lg-none">
                  <button
                    onClick={onLogout}
                    className="nav-link"
                    style={{
                      fontSize: '14px',
                      textTransform: 'uppercase',
                      color: 'rgba(220, 53, 69, 1)',
                      transition: 'color 0.2s',
                      background: 'none',
                      border: 'none',
                      padding: '8px 0',
                      textAlign: 'left',
                      width: '100%',
                      cursor: 'pointer'
                    }}
                  >
                    Sign Out
                  </button>
                </li>
              </>
            ) : (
              <>
                <li className="nav-item">
                  <NavLink
                    to="/login"
                    className="btn btn-outline-primary"
                    style={{
                      padding: '10px 20px',
                      border: '1px solid var(--brand-primary)',
                      borderRadius: '4px',
                      fontSize: '14px',
                      color: 'var(--brand-primary)',
                      textTransform: 'uppercase',
                      transition: 'background 0.2s, color 0.2s',
                      background: 'transparent',
                      textDecoration: 'none'
                    }}
                  >
                    Log In
                  </NavLink>
                </li>
                <li className="nav-item">
                  <NavLink
                    to="/signup"
                    className={({ isActive }) =>
                      isActive ? "btn btn-primary text-white" : "btn btn-outline-primary"
                    }
                    style={{
                      padding: '10px 20px',
                      border: '1px solid var(--brand-primary)',
                      borderRadius: '4px',
                      fontSize: '14px',
                      color: 'var(--brand-primary)',
                      textTransform: 'uppercase',
                      transition: 'background 0.2s, color 0.2s',
                      background: 'transparent',
                      textDecoration: 'none'
                    }}
                  >
                    Sign Up
                  </NavLink>
                </li>
              </>
            )}
          </ul>
        </div>
      </div>
    </nav>
  )
}

export default Navbar