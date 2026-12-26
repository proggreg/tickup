import { getRequestHost, setHeader } from 'h3';
import { previewLoginRedirect } from '../utils/previewLogin';

export default defineEventHandler((event) => {
    const config = useRuntimeConfig(event);
    const location = previewLoginRedirect({
        vercelEnv: config.public.VERCEL_ENV,
        secret: config.private.previewLogin.secret,
        method: event.method,
        path: event.path,
        host: getRequestHost(event),
        now: Date.now(),
    });
    if (!location) return;

    setHeader(event, 'Cache-Control', 'no-store');
    return sendRedirect(event, location);
});
