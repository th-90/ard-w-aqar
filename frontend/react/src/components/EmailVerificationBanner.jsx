import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { requestEmailVerificationLink, refreshCurrentUser } from "../services/authService"
import "../assets/css/EmailVerificationBanner.css"

const DISMISS_KEY = "email_verification_banner_dismissed_for"

function EmailVerificationBanner({ user }) {
  const email = user?.email || ""

  // `null` means "not known yet". The layout reads auth_user outside React
  // state, so a refresh here would not re-render the parent — the banner
  // therefore tracks its own copy of the verification flag.
  const [verified, setVerified] = useState(
    typeof user?.email_verified === "boolean" ? user.email_verified : null
  )
  const [dismissedFor, setDismissedFor] = useState(() =>
    sessionStorage.getItem(DISMISS_KEY) || ""
  )
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState("")

  const syncVerificationState = useCallback(async () => {
    try {
      const fresh = await refreshCurrentUser()
      const isVerified = Boolean(fresh?.email_verified)
      setVerified(isVerified)

      if (isVerified) {
        sessionStorage.setItem(DISMISS_KEY, fresh?.email || email)
        setDismissedFor(fresh?.email || email)
      }

      return isVerified
    } catch (err) {
      setError(err.response?.data?.message || "Unable to refresh your profile.")
      return verified
    }
  }, [email, verified])

  useEffect(() => {
    if (!email || verified !== null) {
      return
    }

    // Cached sessions from before verification existed carry no flag at all.
    syncVerificationState()
  }, [email, verified, syncVerificationState])

  function handleDismiss() {
    sessionStorage.setItem(DISMISS_KEY, email)
    setDismissedFor(email)
  }

  async function handleResend() {
    setError("")
    setSending(true)

    try {
      await requestEmailVerificationLink()
      setSent(true)
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to send the verification link. Please try again."
      )
    } finally {
      setSending(false)
    }
  }

  if (!email || verified !== false || dismissedFor === email) {
    return null
  }

  return (
    <div className="email-verification-banner" role="status">
      <div className="email-verification-banner-text">
        {sent ? (
          <span>
            Verification link sent to <strong>{email}</strong>. Open it to
            confirm your address.
          </span>
        ) : (
          <span>
            Please verify your email address (<strong>{email}</strong>) to keep
            your account secure.
          </span>
        )}
      </div>

      <div className="email-verification-banner-actions">
        {sent ? (
          <button
            type="button"
            className="btn btn-sm btn-link"
            onClick={() => {
              setSent(false)
              syncVerificationState()
            }}
          >
            I have verified it
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={handleResend}
            disabled={sending}
          >
            {sending ? "Sending..." : "Resend Link"}
          </button>
        )}

        <Link className="email-verification-banner-link" to="/dashboard/profile">
          Profile
        </Link>

        <button
          type="button"
          className="btn btn-sm btn-link email-verification-banner-dismiss"
          onClick={handleDismiss}
          aria-label="Dismiss email verification notice"
        >
          Dismiss
        </button>
      </div>

      {error && <div className="email-verification-banner-error">{error}</div>}
    </div>
  )
}

export default EmailVerificationBanner
