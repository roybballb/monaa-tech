/**
 * Cloudflare Pages Edge Proxy: /v1/*
 * Forwards checkout session and claim polling requests to encrypted MONAA_BILLING_URL
 * while injecting authoritative CF-IPCountry for geo-routed INR/USD pricing.
 */
export async function onRequest(context) {
  const { request, env, params } = context;

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "https://monaa.tech",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      },
    });
  }

  const upstream = (env && env.MONAA_BILLING_URL ? String(env.MONAA_BILLING_URL) : "").replace(/\/+$/, "");
  if (!upstream) {
    return new Response(
      JSON.stringify({ error: "billing_upstream_unconfigured" }),
      { status: 503, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } }
    );
  }

  const parts = Array.isArray(params && params.path) ? params.path : params && params.path ? [params.path] : [];
  const url = new URL(request.url);
  const targetUrl = `${upstream}/v1/${parts.join("/")}${url.search}`;

  const headers = new Headers();
  for (const name of ["accept", "authorization", "content-type"]) {
    const val = request.headers.get(name);
    if (val) headers.set(name, val);
  }
  const cfCountry = request.headers.get("cf-ipcountry");
  if (cfCountry) headers.set("CF-IPCountry", cfCountry);
  if (env.MONAA_BILLING_PROXY_SECRET) {
    headers.set("X-Monaa-Proxy-Secret", env.MONAA_BILLING_PROXY_SECRET);
  }

  const resp = await fetch(targetUrl, {
    method: request.method,
    headers,
    body: request.method !== "GET" && request.method !== "HEAD" ? await request.arrayBuffer() : undefined,
  });

  const outHeaders = new Headers(resp.headers);
  outHeaders.set("Cache-Control", "no-store, no-cache, must-revalidate");
  return new Response(resp.body, {
    status: resp.status,
    statusText: resp.statusText,
    headers: outHeaders,
  });
}
