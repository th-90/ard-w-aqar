import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    getSocialProviders,
    startSocialLink,
    unlinkProvider,
} from "../services/socialAuthService";
import AlertMessage from "./AlertMessage";
import ProviderIcon from "./ProviderIcon";
import "../assets/css/components/SocialAuth.css";

/**
 * Which providers this person has connected, and the controls to change that.
 *
 * Renders nothing when the server offers no providers, for the same reason the
 * sign-in buttons do: the flag lives on the server and there is no second copy
 * of it here to fall out of sync.
 *
 * A provider the account already uses shows Disconnect, and one it does not
 * shows Connect. The account's own `linked_providers` comes from the profile
 * resource, which only ever fills it in for the account holder.
 */
export default function ConnectedAccounts({ user, onUserChange }) {
    const [offered, setOffered] = useState([]);
    const [linked, setLinked] = useState(
        Array.isArray(user?.linked_providers) ? user.linked_providers : []
    );
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    useEffect(() => {
        let cancelled = false;

        getSocialProviders()
            .then(list => {
                if (!cancelled) setOffered(list);
            })
            .catch(() => {
                if (!cancelled) setOffered([]);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    // The profile resource is the source of truth; re-read it if the account
    // object is replaced underneath us (e.g. after a profile save).
    useEffect(() => {
        setLinked(Array.isArray(user?.linked_providers) ? user.linked_providers : []);
    }, [user]);

    const handleDisconnect = useCallback(
        async slug => {
            setError("");
            setNotice("");
            setBusy(slug);

            try {
                await unlinkProvider(slug);
                setLinked(current => current.filter(p => p !== slug));

                // Keep the cached account honest, so other parts of the app do
                // not keep offering to disconnect something already gone.
                const next = Array.isArray(user?.linked_providers)
                    ? user.linked_providers.filter(p => p !== slug)
                    : [];
                localStorage.setItem(
                    "auth_user",
                    JSON.stringify({ ...user, linked_providers: next })
                );
                onUserChange?.({ ...user, linked_providers: next });

                setNotice(`Disconnected ${labelFor(slug, offered)}.`);
            } catch (err) {
                setError(
                    err.response?.data?.message ||
                        "Could not disconnect that provider. It may be your only way to sign in."
                );
            } finally {
                setBusy(null);
            }
        },
        [offered, onUserChange, user]
    );

    if (offered.length === 0) {
        return null;
    }

    return (
        <div className="card border-0 shadow-sm dashboard-card">
            <div className="card-body p-4">
                <h5 className="mb-3">Connected Accounts</h5>
                <p className="text-muted">
                    Sign in faster with a provider you have connected. Connecting one
                    never signs you out of your current session.
                </p>

                {error && <AlertMessage type="error" message={error} />}
                {notice && <AlertMessage type="success" message={notice} />}

                <div className="d-flex flex-column gap-2 mt-3">
                    {offered.map(provider => {
                        const isLinked = linked.includes(provider.slug);

                        return (
                            <div
                                key={provider.slug}
                                className="d-flex justify-content-between align-items-center border rounded px-3 py-2"
                            >
                                <span className="d-inline-flex align-items-center gap-2">
                                    <ProviderIcon slug={provider.slug} />
                                    {provider.name}
                                    {isLinked && (
                                        <small className="text-muted ms-2">Connected</small>
                                    )}
                                </span>

                                {isLinked ? (
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-danger"
                                        disabled={busy !== null}
                                        onClick={() => handleDisconnect(provider.slug)}
                                    >
                                        {busy === provider.slug
                                            ? "Disconnecting..."
                                            : "Disconnect"}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-primary"
                                        disabled={busy !== null}
                                        // A full-page navigation: the provider
                                        // sends the browser back to our
                                        // callback, which redeems the code and
                                        // signs the session in again.
                                        onClick={() => startSocialLink(provider.slug)}
                                    >
                                        Connect
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

function labelFor(slug, offered) {
    return offered.find(p => p.slug === slug)?.name || slug;
}

/**
 * Shown to an account that signed up through a provider and has no password of
 * its own. Without this the set-password endpoint would be unreachable, since
 * nothing else in the app would ever point at it.
 */
export function SetPasswordPrompt({ user }) {
    if (user?.has_password !== false) {
        return null;
    }

    return (
        <div className="card border-0 shadow-sm dashboard-card">
            <div className="card-body p-4">
                <h5 className="mb-3">Add a Password</h5>
                <p className="text-muted mb-3">
                    You signed in with a connected account. Setting a password also lets
                    you sign in with your email address.
                </p>
                <Link to="/set-password" className="btn btn-primary">
                    Create a password
                </Link>
            </div>
        </div>
    );
}
