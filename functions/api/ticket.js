export async function onRequestGet(context) {
  const { request, env } = context;

  const json = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: {
        "Cache-Control": "no-store"
      }
    });

  if (
    !env.ADMIN_PASSWORD ||
    request.headers.get("Authorization") !==
    "Basic " + btoa("admin:" + env.ADMIN_PASSWORD)
  ) {
    return new Response("Acceso restringido", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="FIX LOCKS CELLS"',
        "Cache-Control": "no-store"
      }
    });
  }

  try {
    const url = new URL(request.url);
    const folio = url.searchParams.get("folio");

    if (!folio || folio.length > 100) {
      return json({
        error: "Folio invalido"
      }, 400);
    }

    const venta = await env.DB.prepare(`
      SELECT
        id,
        folio,
        fecha,
        subtotal_centavos,
        descuento_centavos,
        total_centavos,
        metodo_pago,
        recibido_centavos,
        cambio_centavos,
        estado
      FROM ventas
      WHERE folio = ?
    `).bind(folio).first();

    if (!venta) {
      return json({
        error: "Venta no encontrada"
      }, 404);
    }

    if (venta.estado !== "completada") {
      return json({
        error: "La venta no esta completada"
      }, 409);
    }

    const { results } = await env.DB.prepare(`
      SELECT
        sku,
        nombre,
        calidad,
        cantidad,
        precio_centavos,
        subtotal_centavos
      FROM detalle_ventas
      WHERE venta_id = ?
      ORDER BY id ASC
    `).bind(venta.id).all();

    if (!results.length) {
      return json({
        error: "Venta sin productos"
      }, 409);
    }

    return json({
      success: true,
      venta: venta,
      detalle: results
    });

  } catch (error) {
    console.error(error);

    return json({
      error: "Error al cargar el ticket"
    }, 500);
  }
}
