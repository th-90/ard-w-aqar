import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
// https://vite.dev/config/
export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const apiUrl = env.VITE_API_URL?.trim() || '/api';
    const isSameOriginPath = apiUrl.startsWith('/') && !apiUrl.startsWith('//');
    const apiProtocol = isSameOriginPath ? '' : new URL(apiUrl).protocol;
    const isDevelopment = mode === 'development' || mode === 'android-debug';
    const isAndroidProduction = mode === 'android-production';
    if (!isSameOriginPath && !['http:', 'https:'].includes(apiProtocol)) {
        throw new Error('VITE_API_URL must be a same-origin path or an HTTP(S) URL.');
    }
    if (apiProtocol === 'http:' && !isDevelopment) {
        throw new Error('Production builds cannot use an HTTP VITE_API_URL.');
    }
    if (isAndroidProduction && apiProtocol !== 'https:') {
        throw new Error('Android production builds require an absolute HTTPS VITE_API_URL.');
    }
    return {
        plugins: [react()],
        server: {
            host: true,
            port: 8100,
            // Local-backend proxy: LAN devices reach the app via 8100 only; the
            // backend (8000) stays on this machine.
            proxy: {
                '/api': {
                    target: 'http://127.0.0.1:8000',
                    changeOrigin: true,
                },
                '/storage': {
                    target: 'http://127.0.0.1:8000',
                    changeOrigin: true,
                },
            },
        },
    };
});
