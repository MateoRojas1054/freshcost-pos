export interface PagesEnv {
  BACKEND_URL?: string;
}

export interface PagesContext {
  request: Request;
  env: PagesEnv;
}

const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'accept-language',
  'content-type',
  'cookie',
  'x-xsrf-token',
  'x-requested-with',
  'authorization',
] as const;

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

/**
 * Proxies `/api/*` and `/sanctum/*` requests from Cloudflare Pages to the Render Laravel API
 * under the same origin so Sanctum HttpOnly + XSRF cookies work on mobile and desktop browsers.
 */
export async function proxyToBackend(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const backendBase = env.BACKEND_URL?.trim().replace(/\/+$/, '');

  if (!backendBase) {
    return new Response(
      JSON.stringify({
        message: 'Falta configurar la variable de entorno BACKEND_URL en Cloudflare Pages.',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      },
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = `${backendBase}${incomingUrl.pathname}${incomingUrl.search}`;

  const outboundHeaders = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const val = request.headers.get(name);
    if (val !== null) {
      outboundHeaders.set(name, val);
    }
  }

  outboundHeaders.set('origin', incomingUrl.origin);
  outboundHeaders.set('referer', request.headers.get('referer') ?? `${incomingUrl.origin}/`);
  outboundHeaders.set('x-forwarded-proto', 'https');
  outboundHeaders.set('x-forwarded-host', incomingUrl.host);

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  const upstream = await fetch(targetUrl, {
    method,
    headers: outboundHeaders,
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
  });

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === 'set-cookie' || lower === 'content-encoding' || lower === 'content-length') {
      return;
    }
    responseHeaders.set(key, value);
  });

  const rawCookies =
    typeof (upstream.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
      ? (upstream.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
      : [];

  for (const cookie of rawCookies) {
    // Strip any upstream Domain= attribute so session/XSRF cookies bind same-origin to Pages host
    const normalized = cookie.replace(/;\s*domain=[^;]+/gi, '');
    responseHeaders.append('Set-Cookie', normalized);
  }

  if (NULL_BODY_STATUSES.has(upstream.status)) {
    return new Response(null, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}
