
export async function onRequestGet(context) {
  try {
    const { results } = await context.env.DB.prepare(`
      SELECT
        id,
        sku,
        nombre,
        categoria,
        marca,
        modelo,
        calidad,
        descripcion,
        precio_centavos / 100.0 AS precio,
        cantidad > 0 AS disponible,
        imagen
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
      { error: "Error al consultar productos" },
      { status: 500 }
    );
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.ADMIN_PASSWORD ||
      request.headers.get("Authorization") !==
      "Basic " + btoa("admin:" + env.ADMIN_PASSWORD)) {
    return Response.json(
      { error: "Acceso restringido" },
      { status: 401 }
    );
  }

  if (request.headers.get("Origin") !==
      new URL(request.url).origin) {
    return Response.json(
      { error: "Origen no autorizado" },
      { status: 403 }
    );
  }

  if (request.headers.get("Content-Type")
      ?.split(";")[0].trim() !== "application/json") {
    return Response.json(
      { error: "Formato no permitido" },
      { status: 415 }
    );
  }

  try {
    const p = await request.json();

    const texto = v =>
      typeof v === "string" ? v.trim() : "";

    const sku = texto(p.sku);
    const nombre = texto(p.nombre);
    const categoria = texto(p.categoria);

    if (!sku || !nombre || !categoria) {
      return Response.json(
        { error: "Completa los campos obligatorios" },
        { status: 400 }
      );
    }

    const costo = Math.round(Number(p.costo ?? 0) * 100);
    const precio = Math.round(Number(p.precio ?? 0) * 100);
    const cantidad = Number(p.cantidad ?? 0);
    const minimo = Number(p.stock_minimo ?? 1);

    if (![costo, precio, cantidad, minimo].every(
      n => Number.isSafeInteger(n) && n >= 0
    )) {
      return Response.json(
        { error: "Precios o cantidades inválidos" },
        { status: 400 }
      );
    }

    const resultado = await env.DB.prepare(`
      INSERT INTO productos (
        sku, nombre, categoria, marca,
        modelo, calidad, descripcion,
        costo_centavos, precio_centavos,
        cantidad, stock_minimo,
        cajon, estante, imagen, activo
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1
      )
      ON CONFLICT(sku) DO NOTHING
    `).bind(
      sku,
      nombre,
      categoria,
      texto(p.marca),
      texto(p.modelo),
      texto(p.calidad),
      texto(p.descripcion),
      costo,
      precio,
      cantidad,
      minimo,
      texto(p.cajon),
      texto(p.estante),
      texto(p.imagen)
    ).run();

    if (resultado.meta.changes === 0) {
      return Response.json(
        { error: "Este código SKU ya existe" },
        { status: 409 }
      );
    }

    return Response.json({
      success: true,
      mensaje: "Producto guardado correctamente"
    }, { status: 201 });

  } catch (error) {
    console.error(error);

    return Response.json(
      { error: "No se pudo guardar el producto" },
      { status: 500 }
    );
  }
}
