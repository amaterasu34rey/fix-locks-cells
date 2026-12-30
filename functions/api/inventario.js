
export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.ADMIN_PASSWORD ||
      request.headers.get("Authorization") !==
      "Basic " + btoa("admin:" + env.ADMIN_PASSWORD)) {
    return new Response("Acceso restringido", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="FIX LOCKS CELLS"',
        "Cache-Control": "no-store"
      }
    });
  }

  try {
    const { results } = await env.DB.prepare(`
      SELECT *
      FROM productos
      WHERE activo = 1
      ORDER BY nombre ASC
    `).all();

    return Response.json(results, {
      headers: {
        "Cache-Control": "no-store"
      }
    });

  } catch (error) {
    console.error(error);

    return Response.json(
      { error: "Error al cargar inventario" },
      { status: 500 }
    );
  }
}
