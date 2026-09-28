import { Link } from "react-router-dom"

function NotFoundPage() {
  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center bg-body-tertiary">
      <div className="text-center">
        <div className="display-1 fw-bold text-primary">404</div>
        <h1>Page Not Found</h1>
        <p className="text-secondary">The requested page does not exist.</p>
        <Link to="/" className="btn btn-primary">Back Home</Link>
        <hr className="my-5" />
      </div>
    </div>
  )
}

export default NotFoundPage