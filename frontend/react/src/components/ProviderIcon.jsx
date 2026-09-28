/**
 * Provider marks for the social sign-in buttons.
 *
 * Keyed by slug rather than hardcoded into a button, because the button list is
 * built from whatever the server offers. A provider with no mark here still
 * renders perfectly well — it just gets no icon, which is what we want for
 * anything we have not actually drawn rather than a wrong or invented logo.
 *
 * The Google mark is the official four-colour "G". Google's branding rules ask
 * that it not be recoloured, stretched, or placed on a background it does not
 * contrast with, so it is inline and full-colour rather than a themed glyph.
 */
const MARKS = {
    google: (
        <svg
            className="provider-mark"
            viewBox="0 0 48 48"
            width="18"
            height="18"
            aria-hidden="true"
            focusable="false"
        >
            <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
        </svg>
    ),
};

/**
 * @param {{ slug: string }} props
 */
export default function ProviderIcon({ slug }) {
    const mark = MARKS[slug];

    if (!mark) {
        return null;
    }

    // Decorative only: the button text already names the provider, so exposing
    // the mark to assistive tech would just repeat it.
    return mark;
}
