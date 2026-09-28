import { Link, useSearchParams } from "react-router-dom"
import AlertMessage from "../components/AlertMessage"
import "../assets/css/pages/VerifyEmailPage.css"

function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const status = searchParams.get("status") || "invalid"
  const verified = status === "verified"

  return (
    <section>
      <div className="card border-0 shadow-sm mx-auto verify-email-card">
        <div className="card-body p-5 text-center">
          <h1>Email Verification</h1>

          {verified ? (
            <>
              <AlertMessage type="success">
                Your email address has been verified.
              </AlertMessage>
              <p className="text-secondary mt-3">
                You can now use all account features with confidence.
              </p>
              <Link to="/dashboard" className="btn btn-primary w-100 mt-3">
                Go to Dashboard
              </Link>
            </>
          ) : (
            <>
              <AlertMessage type="error">
                This verification link is invalid or has expired. Verification
                links can only be used once.
              </AlertMessage>
              <p className="text-secondary mt-3">
                If your account still needs verification, log in and request a
                fresh link from your dashboard.
              </p>
              <Link to="/dashboard" className="btn btn-primary w-100 mt-3">
                Go to Dashboard
              </Link>
            </>
          )}

          <p className="text-center mt-3 text-secondary verify-email-back">
            <Link to="/login">Back to Log In</Link>
          </p>
        </div>
      </div>
    </section>
  )
}

export default VerifyEmailPage
