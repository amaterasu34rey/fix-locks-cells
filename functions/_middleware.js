export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const path = url.pathname.toLowerCase();

  const publico =
    path === "/api/productos" &&
    request.method === "GET";

  const protegido =
    path.startsWith("/admin") ||
    (path.startsWith("/api/") && !publico);

  if (!protegido) {
    return next();
  }

  if (!env.ADMIN_PASSWORD) {
    return new Response(
      "Seguridad pendiente de configurar",
      { status: 503 }
    );
  }

  const auth = request.headers.get("Authorization");
  const expected = "Basic " + btoa(
    "admin:" + env.ADMIN_PASSWORD
  );

  if (auth !== expected) {
    return new Response("Acceso restringido", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="FIX LOCKS CELLS"',
        "Cache-Control": "no-store"
      }
    });
  }

  const response = await next();
  const result = new Response(response.body, response);
  result.headers.set("Cache-Control", "no-store");
  return result;
}
