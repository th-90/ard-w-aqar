import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { getMe } from "../services/authService";
import { setPassword as setAccountPassword, isSignedIn } from "../services/socialAuthService";
import AlertMessage from "../components/AlertMessage";
import "../assets/css/pages/SetPasswordPage.css";

/**
 * A social-only account choosing its own password, so email/password login and
 * password reset work from then on.
 *
 * The server enforces the real strength rules; the checks here are only there
 * so people find out about a typo before a round trip. An account that already
 * has a password is turned away here too, because the endpoint will refuse it
 * and there is nothing useful to show.
 */
function SetPasswordPage() {
    const navigate = useNavigate();
    const [password, setPassword] = useState("");
    const [passwordConfirmation, setConfirmation] = useState("");
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [loading, setLoading] = useState(false);
    const [eligible, setEligible] = useState(null);
    const [reason, setReason] = useState("");

    // Synchronous check, so it decides during render rather than kicking off
    // an effect that would set state and re-render for no reason.
    const signedIn = isSignedIn();

    useEffect(() => {
        if (!signedIn) {
            setReason("Please sign in first.");
            setEligible(false);
            return;
        }

        getMe()
            .then(user => {
                // The flag is owner-only; anything other than a clear false
                // means we cannot prove this account needs a password.
                if (user?.has_password === false) {
                    setEligible(true);
                } else {
                    setReason("This account already has a password.");
                    setEligible(false);
                }
            })
            .catch(() => {
                setReason("Please sign in first.");
                setEligible(false);
            });
    }, [signedIn]);

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        setFieldErrors({});

        if (password !== passwordConfirmation) {
            setFieldErrors({ password_confirmation: "Passwords do not match." });
            return;
        }

        setLoading(true);
        try {
            await setAccountPassword({ password, passwordConfirmation });
            // The server revoked every token, including the one that got us
            // here, so continuing to act as this user would be a lie. The
            // stored session is gone; the next sign-in uses the new password.
            navigate("/login?password_set=1", { replace: true });
        } catch (err) {
            const data = err.response?.data;
            setFieldErrors(data?.errors || {});
            setError(data?.message || "Unable to set your password. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    if (eligible === false) {
        return (
            <section>
                <div className="card border-0 shadow-sm mx-auto set-password-card">
                    <div className="card-body p-5 text-center">
                        <h1>Nothing to do here</h1>
                        <p className="text-secondary">{reason}</p>
                        <Link to="/dashboard" className="btn btn-primary">
                            Go to dashboard
                        </Link>
                    </div>
                </div>
            </section>
        );
    }

    return (
        <section>
            <div className="card border-0 shadow-sm mx-auto set-password-card">
                <div className="card-body p-5">
                    <h1>Create a Password</h1>
                    <p className="text-secondary">
                        You signed in with a social provider. Adding a password lets you
                        sign in with your email as well.
                    </p>

                    <form onSubmit={handleSubmit}>
                        <div className="mb-3">
                            <label htmlFor="new-password" className="form-label">
                                New password
                            </label>
                            <input
                                id="new-password"
                                type="password"
                                className="form-control"
                                autoComplete="new-password"
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                required
                            />
                            {fieldErrors.password && (
                                <div className="text-danger small mt-1">
                                    {fieldErrors.password[0]}
                                </div>
                            )}
                        </div>

                        <div className="mb-4">
                            <label htmlFor="confirm-password" className="form-label">
                                Confirm password
                            </label>
                            <input
                                id="confirm-password"
                                type="password"
                                className="form-control"
                                autoComplete="new-password"
                                value={passwordConfirmation}
                                onChange={e => setConfirmation(e.target.value)}
                                required
                            />
                            {fieldErrors.password_confirmation && (
                                <div className="text-danger small mt-1">
                                    {fieldErrors.password_confirmation[0]}
                                </div>
                            )}
                        </div>

                        {error && <AlertMessage type="error" message={error} />}

                        <button
                            type="submit"
                            className="btn btn-primary w-100"
                            disabled={loading || eligible !== true}
                        >
                            {loading ? "Saving..." : "Save password"}
                        </button>
                    </form>

                    <p className="social-auth-note">
                        Setting a password signs you out everywhere, including this device.
                    </p>
                </div>
            </div>
        </section>
    );
}

export default SetPasswordPage;
