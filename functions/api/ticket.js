
import {
  verificarPermiso
} from "../../lib/permisos.js";

export async function onRequestGet(context) {

  const { request, env } = context;

  const json = (data, status = 200) =>
    Response.json(data, {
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
        "tickets.imprimir"
      );

    if (error) return error;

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
        empleado,
        empleado_id,
        estado
      FROM ventas
      WHERE folio = ?
    `).bind(folio).first();

    if (!venta) {
      return json({
        error: "Venta no encontrada"
      }, 404);
    }

    if (
      usuario.rol !== "admin" &&
      venta.empleado_id !== usuario.id
    ) {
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

    const {
      empleado_id,
      ...datosTicket
    } = venta;

    return json({
      success: true,
      venta: datosTicket,
      detalle: results
    });

  } catch (error) {

    console.error(error);

    return json({
      error: "Error al cargar el ticket"
    }, 500);

  }
}
