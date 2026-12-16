import { afterEach, describe, expect, it, vi } from 'vitest';
import { redirectToSignIn } from '../logoutRedirect';

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe('redirectToSignIn', () => {
    it('uses the local website in development by default', () => {
        vi.stubEnv('MODE', 'development');
        vi.stubEnv('DEV', true);
        vi.stubEnv('VITE_RESQ_WEBSITE_URL', '');
        const replace = vi.fn();
        vi.stubGlobal('window', { location: { origin: 'http://localhost:5174', replace } });

        redirectToSignIn(vi.fn());

        expect(replace).toHaveBeenCalledWith('http://localhost:5173/sign-in/');
    });

    it('replaces the current page with the new website sign-in', () => {
        vi.stubEnv('VITE_RESQ_WEBSITE_URL', 'https://website.example.com');
        const replace = vi.fn();
        vi.stubGlobal('window', { location: { origin: 'https://client.example.com', replace } });
        const navigate = vi.fn();

        redirectToSignIn(navigate);

        expect(replace).toHaveBeenCalledWith('https://website.example.com/sign-in/');
        expect(navigate).not.toHaveBeenCalled();
    });

    it.each(['', 'not a URL', 'https://client.example.com'])(
        'uses the existing sign-in when the website URL is unusable (%s)',
        (websiteUrl) => {
            vi.stubEnv('VITE_RESQ_WEBSITE_URL', websiteUrl);
            const replace = vi.fn();
            vi.stubGlobal('window', { location: { origin: 'https://client.example.com', replace } });
            const navigate = vi.fn();

            redirectToSignIn(navigate);

            expect(navigate).toHaveBeenCalledWith('/login', { replace: true });
            expect(replace).not.toHaveBeenCalled();
        },
    );
});
