import axiosClient, { saveToken, getToken } from "../api/axiosClient";

/**
 * Which providers to offer.
 *
 * The server is the only source of truth for the feature flag, so the client
 * never hardcodes Google/Apple. An empty list means social sign-in is off and
 * the UI must render nothing at all.
 */
export async function getSocialProviders() {
    const response = await axiosClient.get("/auth/social/providers");
    return Array.isArray(response.data?.data) ? response.data.data : [];
}

/**
 * Hand the browser to the provider.
 *
 * A full-page navigation rather than fetch(), because the response is a 302 to
 * the provider and the whole point is to leave the app. The start URL is
 * derived from the same baseURL the rest of the app uses, so this keeps
 * working behind the dev proxy and against a real host without a second env var.
 */
export function startSocialSignIn(slug) {
    const base = String(axiosClient.defaults.baseURL || "").replace(/\/+$/, "");
    const url = `${base}/auth/social/${encodeURIComponent(slug)}/start?client=web`;

    // eslint-disable-next-line no-undef
    window.location.assign(url);
}

/**
 * Redeem the one-time code the callback left for us.
 *
 * The callback hands over a code, never a token, precisely so the credential
 * never rides in a URL. This is the only place a real bearer token is minted
 * for a social sign-in, and it happens in an XHR so it stays out of history,
 * Referer headers, and server access logs.
 */
export async function exchangeSocialCode(code) {
    const response = await axiosClient.post("/auth/social/exchange", {
        code,
        device_name: "web",
    });

    const token = response.data?.access_token ?? response.data?.token;

    if (!token) {
        throw new Error("No access token returned from social sign-in.");
    }

    saveToken(token);

    const userData = response.data.data || response.data.user || response.data;
    localStorage.setItem("auth_user", JSON.stringify(userData));

    return response.data;
}

/**
 * A social-only account choosing its own password, so email/password login and
 * password reset work from then on. Sends the current token, which the server
 * revokes on success, so the caller must re-authenticate afterwards.
 */
export async function setPassword({ password, passwordConfirmation }) {
    const response = await axiosClient.post("/auth/password/set", {
        password,
        password_confirmation: passwordConfirmation,
    });
    return response.data;
}

/**
 * Begin attaching a provider to the account that is already signed in.
 *
 * Same full-page navigation as sign-in, plus link=1. The callback links the
 * provider to the account named inside the encrypted state and hands back a
 * normal exchange code, so this flow also refreshes the session on the way
 * through.
 */
export function startSocialLink(slug) {
    const base = String(axiosClient.defaults.baseURL || "").replace(/\/+$/, "");
    const url = `${base}/auth/social/${encodeURIComponent(slug)}/start?client=web&link=1`;

    window.location.assign(url);
}

/**
 * Detach a provider. The server refuses when this would leave a passwordless
 * account with no way in, so a failure here is a real answer, not a glitch.
 */
export async function unlinkProvider(slug) {
    const response = await axiosClient.delete(
        `/auth/social/${encodeURIComponent(slug)}/link`
    );
    return response.data;
}

export function isSignedIn() {
    return Boolean(getToken());
}
