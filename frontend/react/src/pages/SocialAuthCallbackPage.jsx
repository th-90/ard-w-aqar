import { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { exchangeSocialCode } from "../services/socialAuthService";
import "../assets/css/components/SocialAuth.css";

/**
 * Where the provider sends the browser back to.
 *
 * It receives a short-lived single-use code, never a token, and trades it for
 * a real bearer token over XHR. Keeping the credential out of the URL is the
 * whole reason this page exists: a token in a query string ends up in browser
 * history, Referer headers, and any access log along the way.
 */
const FAILURE_MESSAGES = {
    account_exists:
        "An account already exists for this email. Sign in with your password, then link this provider from your profile.",
    provider_already_linked:
        "That sign-in method is already linked to another account.",
    last_sign_in_method:
        "You cannot remove your only sign-in method. Set a password first.",
    code_expired:
        "This sign-in link has expired. Please try again.",
    generic:
        "Sign-in could not be completed. Please try again.",
};

export default function SocialAuthCallbackPage({ onLogin }) {
    const navigate = useNavigate();
    const [error, setError] = useState("");
    const started = useRef(false);

    useEffect(() => {
        // The code is single-use server-side. React's StrictMode runs effects
        // twice in development, and two exchanges would mean the second one
        // fails on a code the first one already spent, showing the person a
        // bogus error for a sign-in that actually worked. Once is the intent.
        if (started.current) return;
        started.current = true;

        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        const reason = params.get("error");

        // Scrub the query from the address bar before anything else can fail,
        // so the code cannot be reloaded, bookmarked, or leaked onward.
        window.history.replaceState({}, document.title, window.location.pathname);

        if (reason) {
            setError(FAILURE_MESSAGES[reason] || FAILURE_MESSAGES.generic);
            return;
        }

        if (!code) {
            setError(FAILURE_MESSAGES.generic);
            return;
        }

        exchangeSocialCode(code)
            .then(() => {
                onLogin?.();
                navigate("/dashboard", { replace: true });
            })
            .catch(() => {
                setError(FAILURE_MESSAGES.generic);
            });
    }, [navigate, onLogin]);

    return (
        <section>
            <div className="card border-0 shadow-sm mx-auto login-card">
                <div className="card-body p-5 text-center">
                    {error ? (
                        <>
                            <h2 className="mb-3">Sign-in failed</h2>
                            <div className="alert alert-danger py-2">{error}</div>
                            <Link to="/login" className="btn btn-primary w-100">
                                Back to sign in
                            </Link>
                        </>
                    ) : (
                        <>
                            <h2 className="mb-3">Finishing sign-in</h2>
                            <p className="text-secondary mb-0">
                                One moment while we complete your sign-in.
                            </p>
                        </>
                    )}
                </div>
            </div>
        </section>
    );
}
