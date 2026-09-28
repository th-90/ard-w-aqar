import { useEffect, useState } from "react";
import { getSocialProviders, startSocialSignIn } from "../services/socialAuthService";
import ProviderIcon from "./ProviderIcon";
import "../assets/css/components/SocialAuth.css";

/**
 * One button per provider the server is currently willing to offer.
 *
 * Renders nothing at all when the list is empty, so turning the feature flag
 * off makes the buttons disappear on their own with no client-side flag to keep
 * in sync and no dead buttons left behind.
 *
 * Buttons are type="button" on purpose: this sits inside the login form, and a
 * default submit here would post the empty password form instead of starting
 * the provider flow.
 */
export default function SocialAuthButtons({ onError }) {
    const [providers, setProviders] = useState([]);
    const [pending, setPending] = useState(null);

    useEffect(() => {
        let cancelled = false;

        getSocialProviders()
            .then(list => {
                if (!cancelled) setProviders(list);
            })
            .catch(() => {
                // A failure here means we cannot prove what is offered, so
                // offering nothing is the safe outcome. Never fail the login
                // form over a decorative extra.
                if (!cancelled) setProviders([]);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    if (providers.length === 0) {
        return null;
    }

    function handleClick(slug) {
        setPending(slug);
        try {
            startSocialSignIn(slug);
        } catch {
            setPending(null);
            onError?.("Could not start sign-in. Please try again.");
        }
    }

    return (
        <>
            <div className="social-auth-divider">
                <span>or</span>
            </div>

            <div className="social-auth-buttons">
                {providers.map(provider => (
                    <button
                        key={provider.slug}
                        type="button"
                        className="btn btn-social w-100"
                        onClick={() => handleClick(provider.slug)}
                        disabled={pending !== null}
                    >
                        <ProviderIcon slug={provider.slug} />
                        <span>
                            {pending === provider.slug
                                ? `Redirecting to ${provider.name}...`
                                : `Continue with ${provider.name}`}
                        </span>
                    </button>
                ))}
            </div>
        </>
    );
}
