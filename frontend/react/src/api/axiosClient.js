import axios from 'axios';

const TOKEN_KEY = 'auth_token';

export function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
}

const axiosClient = axios.create({
    baseURL: import.meta.env.VITE_API_URL || '/api',
    headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
    },
});

axiosClient.interceptors.request.use(
    config => {
        const token = getToken();

        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        return config;
    },
    error => Promise.reject(error)
);

axiosClient.interceptors.response.use(
    response => response,
    error => {
        const status = error?.response?.status;
        const currentPath = window.location?.pathname + (window.location?.search || '');
        const publicAuthPaths = [
            '/login',
            '/signup',
            '/forgot-password',
            '/reset-password',
            '/verify-email',
            // Where the provider returns to. Unauthenticated by definition, and
            // a failed exchange must not be treated as an expired session.
            '/auth/social/callback',
        ];
        const isAuthRoute = publicAuthPaths.includes(window.location?.pathname);

        const isAuthError =
            status === 401 ||
            (status === 403 &&
                typeof error?.response?.data === 'object' &&
                error?.response?.data !== null &&
                /unauthenticated|invalid token|expired|session/i.test(
                    JSON.stringify(error.response.data)
                ));

        if (isAuthError && !isAuthRoute) {
            clearToken();
            localStorage.removeItem('auth_user');
            window.location.replace(`/login?redirect=${encodeURIComponent(currentPath)}`);
        }
        return Promise.reject(error);
    }
);

export default axiosClient;