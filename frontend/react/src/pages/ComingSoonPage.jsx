import { Link } from "react-router-dom"
import "../assets/css/pages/ComingSoonPage.css"

function ComingSoonPage() {
  return (
    <section className="coming-soon-page">
      <div className="coming-soon-overlay"></div>

      <div className="coming-soon-content">
        <span className="coming-soon-badge">Coming Soon</span>

        <h1 className="coming-soon-title">
          Rentals <em>Are Coming</em>
        </h1>

        <p className="coming-soon-subtitle">
          We're building a dedicated rental section where you can find the perfect home or list your property for rent.
        </p>

        <div className="coming-soon-divider"></div>

        <Link to="/" className="coming-soon-back-link">
          ← Back to Home
        </Link>
      </div>
    </section>
  )
}

export default ComingSoonPage