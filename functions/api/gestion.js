
export async function onRequest(context) {
  const { request, env } = context;

  const headers = {
    "Cache-Control": "no-store"
  };

  const json = (data, status = 200) =>
    Response.json(data, { status, headers });

  if (!env.ADMIN_PASSWORD ||
      request.headers.get("Authorization") !==
      "Basic " + btoa("admin:" + env.ADMIN_PASSWORD)) {
    return new Response("Acceso restringido", {
      status: 401,
      headers: {
        ...headers,
        "WWW-Authenticate": 'Basic realm="FIX LOCKS CELLS"'
      }
    });
  }

  if (!["PUT", "DELETE"].includes(request.method)) {
    return json({ error: "Metodo no permitido" }, 405);
  }

  if (request.headers.get("Origin") !==
      new URL(request.url).origin) {
    return json({ error: "Origen no autorizado" }, 403);
  }

  if (!request.headers.get("Content-Type")
      ?.includes("application/json")) {
    return json({ error: "Formato no permitido" }, 415);
  }

  try {
    const p = await request.json();
    const id = Number(p.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return json({ error: "ID invalido" }, 400);
    }

    if (request.method === "DELETE") {
      const result = await env.DB.prepare(`
        UPDATE productos
        SET activo = 0
        WHERE id = ? AND activo = 1
      `).bind(id).run();

      if (!result.meta.changes) {
        return json({ error: "Producto no encontrado" }, 404);
      }

      return json({
        ok: true,
        mensaje: "Producto eliminado del catalogo"
      });
    }

    const sku = String(p.sku ?? "").trim();
    const nombre = String(p.nombre ?? "").trim();
    const categoria = String(p.categoria ?? "").trim();
    const precio = Number(p.precio);
    const costo = Number(p.costo ?? 0);
    const cantidad = Number(p.cantidad);
    const minimo = Number(p.stock_minimo ?? 1);

    if (!sku || !nombre || !categoria ||
        p.precio == null || p.precio === "" ||
        p.cantidad == null || p.cantidad === "") {
      return json({ error: "Completa los campos obligatorios" }, 400);
    }

    if (!Number.isFinite(precio) || precio < 0 ||
        !Number.isFinite(costo) || costo < 0 ||
        !Number.isSafeInteger(Math.round(precio * 100)) ||
        !Number.isSafeInteger(Math.round(costo * 100)) ||
        !Number.isSafeInteger(cantidad) || cantidad < 0 ||
        !Number.isSafeInteger(minimo) || minimo < 0) {
      return json({ error: "Precios o cantidades invalidos" }, 400);
    }

    const duplicado = await env.DB.prepare(`
      SELECT id FROM productos
      WHERE sku = ? AND id != ?
    `).bind(sku, id).first();

    if (duplicado) {
      return json({ error: "El SKU ya existe" }, 409);
    }

    const imagen = String(p.imagen ?? "").trim();

    if (imagen) {
      try {
        if (new URL(imagen).protocol !== "https:") {
          throw new Error();
        }
      } catch {
        return json({ error: "URL de fotografia invalida" }, 400);
      }
    }

    const result = await env.DB.prepare(`
      UPDATE productos SET
        sku = ?,
        nombre = ?,
        categoria = ?,
        marca = ?,
        modelo = ?,
        calidad = ?,
        costo_centavos = ?,
        precio_centavos = ?,
        cantidad = ?,
        stock_minimo = ?,
        cajon = ?,
        estante = ?,
        imagen = ?,
        descripcion = ?
      WHERE id = ? AND activo = 1
    `).bind(
      sku,
      nombre,
      categoria,
      String(p.marca ?? ""),
      String(p.modelo ?? ""),
      String(p.calidad ?? ""),
      Math.round(costo * 100),
      Math.round(precio * 100),
      cantidad,
      minimo,
      String(p.cajon ?? ""),
      String(p.estante ?? ""),
      imagen,
      String(p.descripcion ?? ""),
      id
    ).run();

    if (!result.meta.changes) {
      return json({ error: "Producto no encontrado" }, 404);
    }

    return json({
      ok: true,
      mensaje: "Producto actualizado correctamente"
    });

  } catch (error) {
    console.error(error);

    return json({
      error: "Error al gestionar el producto"
    }, 500);
  }
}
