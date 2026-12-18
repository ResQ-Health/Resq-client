import type { NavigateFunction } from 'react-router-dom';

function getWebsiteUrl(path: string) {
    const websiteUrl = import.meta.env.VITE_RESQ_WEBSITE_URL?.trim()
        || (import.meta.env.MODE === 'development' ? 'http://localhost:5173' : '');

    if (!websiteUrl) return null;

    try {
        const url = new URL(path, new URL(websiteUrl).origin);
        if (url.origin === window.location.origin) return null;
        if (url.protocol === 'https:') return url.href;
        if (import.meta.env.DEV && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)) {
            return url.href;
        }
    } catch {
        return null;
    }

    return null;
}

export function getWebsiteSignInUrl() {
    return getWebsiteUrl('/sign-in/');
}

export function getWebsiteHomeUrl() {
    return getWebsiteUrl('/') ?? 'https://resq-website-dusky.vercel.app/';
}

export function redirectToSignIn(navigate: NavigateFunction) {
    const websiteSignInUrl = getWebsiteSignInUrl();
    if (websiteSignInUrl) {
        window.location.replace(websiteSignInUrl);
        return;
    }

    navigate('/login', { replace: true });
}
