import { useState } from "react"
import { Link } from "react-router-dom"
import { requestPasswordReset } from "../services/authService"
import AlertMessage from "../components/AlertMessage"
import "../assets/css/pages/ForgotPasswordPage.css"

function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      await requestPasswordReset(email)
      setSent(true)
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to send the reset link. Please try again."
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section>
      <div className="card border-0 shadow-sm mx-auto forgot-password-card">
        <div className="card-body p-5">
          <h1>Reset Your Password</h1>
          <p className="text-secondary">
            Enter the email address linked to your account and we will send you a
            link to choose a new password.
          </p>

          {sent ? (
            <AlertMessage type="success">
              If an account matches that email, a password reset link has been
              sent. Please check your inbox and spam folder.
            </AlertMessage>
          ) : (
            <form onSubmit={handleSubmit}>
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

              {error && <div className="alert alert-danger py-2">{error}</div>}

              <button type="submit" className="btn btn-primary w-100" disabled={loading}>
                {loading ? "Sending..." : "Send Reset Link"}
              </button>
            </form>
          )}

          <p className="text-center mt-3 text-secondary forgot-password-back">
            <Link to="/login">Back to Log In</Link>
          </p>
        </div>
      </div>
    </section>
  )
}

export default ForgotPasswordPage
