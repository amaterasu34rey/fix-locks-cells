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
