
import {
  verificarPermiso
} from "../../lib/permisos.js";

export async function onRequestGet(context) {

  const { request, env } = context;

  const json = (datos, status = 200) =>
    Response.json(datos, {
      status,
      headers: {
        "Cache-Control": "no-store"
      }
    });

  try {

    const { usuario, error } =
      await verificarPermiso(
        request,
        env,
        "inventario.consultar"
      );

    if (error) return error;

    if (usuario.rol === "admin") {

      const { results } = await env.DB.prepare(`
        SELECT *
        FROM productos
        WHERE activo = 1
        ORDER BY nombre ASC
      `).all();

      return json(results);

    }

    const { results } = await env.DB.prepare(`
      SELECT
        id,
        sku,
        nombre,
        categoria,
        marca,
        modelo,
        calidad,
        descripcion,
        precio_centavos,
        cantidad,
        stock_minimo,
        cajon,
        estante,
        imagen,
        activo
      FROM productos
      WHERE activo = 1
      ORDER BY nombre ASC
    `).all();

    return json(results);

  } catch (error) {

    console.error(error);

    return json({
      error: "Error al consultar inventario"
    }, 500);

  }
}
