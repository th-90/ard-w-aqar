import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { resetPassword } from "../services/authService"
import AlertMessage from "../components/AlertMessage"
import "../assets/css/pages/ResetPasswordPage.css"

function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const [password, setPassword] = useState("")
  const [passwordConfirmation, setPasswordConfirmation] = useState("")
  const [error, setError] = useState("")
  const [fieldErrors, setFieldErrors] = useState({})
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)

  // The backend validates the signed link and forwards these values here.
  // `status=ready` means the token and email are present; `invalid` means the
  // link was already used, expired, or tampered with.
  const token = searchParams.get("token") || ""
  const email = searchParams.get("email") || ""
  const linkStatus = searchParams.get("status") || "invalid"
  const linkUsable = linkStatus === "ready" && token !== "" && email !== ""

  async function handleSubmit(e) {
    e.preventDefault()
    setError("")
    setFieldErrors({})
    setLoading(true)

    if (password !== passwordConfirmation) {
      setFieldErrors({ password_confirmation: "Passwords do not match." })
      setLoading(false)
      return
    }

    try {
      await resetPassword({
        token,
        email,
        password,
        passwordConfirmation,
      })
      setDone(true)
    } catch (err) {
      const data = err.response?.data
      setFieldErrors(data?.errors || {})
      setError(
        data?.message || "Unable to reset the password. Please request a new link."
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section>
      <div className="card border-0 shadow-sm mx-auto reset-password-card">
        <div className="card-body p-5">
          <h1>Choose a New Password</h1>

          {done ? (
            <>
              <AlertMessage type="success">
                Your password has been reset. For your security, all other
                devices have been signed out. Please log in again.
              </AlertMessage>
              <Link to="/login" className="btn btn-primary w-100 mt-3">
                Go to Log In
              </Link>
            </>
          ) : !linkUsable ? (
            <>
              <AlertMessage type="error">
                This password reset link is invalid or has expired. Reset links
                can only be used once and expire shortly after they are issued.
              </AlertMessage>
              <Link to="/forgot-password" className="btn btn-primary w-100 mt-3">
                Request a New Link
              </Link>
            </>
          ) : (
            <>
              <p className="text-secondary">
                Choose a new password for <strong>{email}</strong>.
              </p>

              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label htmlFor="password" className="form-label">New Password</label>
                  <input
                    id="password"
                    type="password"
                    className="form-control"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <small className="text-secondary">
                    Must include upper and lower case letters, a number, and a symbol.
                  </small>
                  {fieldErrors.password && (
                    <div className="text-danger small mt-1">{fieldErrors.password[0]}</div>
                  )}
                </div>

                <div className="mb-3">
                  <label htmlFor="password_confirmation" className="form-label">
                    Confirm New Password
                  </label>
                  <input
                    id="password_confirmation"
                    type="password"
                    className="form-control"
                    placeholder="Re-enter your new password"
                    value={passwordConfirmation}
                    onChange={(e) => setPasswordConfirmation(e.target.value)}
                    required
                  />
                  {fieldErrors.password_confirmation && (
                    <div className="text-danger small mt-1">
                      {fieldErrors.password_confirmation[0]}
                    </div>
                  )}
                </div>

                {error && <div className="alert alert-danger py-2">{error}</div>}

                <button type="submit" className="btn btn-primary w-100" disabled={loading}>
                  {loading ? "Updating..." : "Update Password"}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

export default ResetPasswordPage
