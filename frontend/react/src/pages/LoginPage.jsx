import { useState, useEffect } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { login } from "../services/authService"
import SocialAuthButtons from "../components/SocialAuthButtons"
import "../assets/css/pages/LoginPage.css"

function LoginPage({ onLogin }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  // The server sends people here right after they set a password, and it
  // revoked their session on purpose, so there is nothing to resume.
  const [notice, setNotice] = useState("")
  useEffect(() => {
    if (searchParams.get("password_set") === "1") {
      setNotice("Your password is set. Sign in with your email and password.")
    }
  }, [searchParams])

  async function handleLogin(e) {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      await login({ email, password, device_name: "web" })

      onLogin()

      // SECURITY: Only allow relative paths to prevent open redirect attacks
      const params = new URLSearchParams(window.location.search)
      let redirect = params.get("redirect")

      // Reject external URLs (anything that isn't a same-origin relative path)
      if (redirect && !redirect.startsWith("/")) {
        redirect = null
      }

      navigate(redirect || "/dashboard", { replace: true })
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Login failed. Please check your email or password."
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section>
      <div className="card border-0 shadow-sm mx-auto login-card">
        <div className="card-body p-5">
          <h2>Welcome Back to</h2>
          <h1>Ard <span style={{ color: 'rgba(15, 23, 42, 1)' }}>W</span> Aqar</h1>
          <p className="text-secondary">Sign in to manage your listings and dashboard.</p>

          {notice && <div className="alert alert-success py-2">{notice}</div>}

          <form onSubmit={handleLogin}>
            <div className="mb-3">
              <label htmlFor="email" className="form-label">Email</label>
              <input
                id="email"
                type="email"
                className="form-control"
                placeholder="hello@awa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="mb-4">
              <div className="d-flex justify-content-between align-items-center">
                <label htmlFor="password" className="form-label">Password</label>
                <Link to="/forgot-password" className="forgot-password-link">
                  Forgot password?
                </Link>
              </div>
              <input
                id="password"
                type="password"
                className="form-control"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && <div className="alert alert-danger py-2">{error}</div>}

            <button type="submit" className="btn btn-primary w-100" disabled={loading}>
              {loading ? "Logging in..." : "Log In"}
            </button>
          </form>

          <SocialAuthButtons onError={setError} />

          <p className="text-center mt-3 text-secondary login-signup-link">
            Don't have an account? <a href="/signup">Sign Up</a>
          </p>
        </div>
      </div>
    </section>
  )
}

export default LoginPage