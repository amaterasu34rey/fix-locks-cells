
import {
  verificarPermiso,
  origenAutorizado
} from "../../lib/permisos.js";

function ventaVisible(venta, usuario) {

  if (usuario.rol === "admin") {
    return venta;
  }

  const {
    costo_centavos,
    ganancia_centavos,
    ...datosPermitidos
  } = venta;

  return datosPermitidos;
}

function ventaAutorizada(venta, usuario) {

  return usuario.rol === "admin" ||
    venta.empleado_id === usuario.id;
}

export async function onRequest(context) {

  const { request, env } = context;

  const headers = {
    "Cache-Control": "no-store"
  };

  const json = (data, status = 200) =>
    Response.json(data, { status, headers });

  try {

    if (!["GET", "POST"].includes(request.method)) {
      return json({
        error: "Metodo no permitido"
      }, 405);
    }

    const permiso = request.method === "GET"
      ? "ventas.propias"
      : "ventas.registrar";

    const { usuario, error } =
      await verificarPermiso(
        request,
        env,
        permiso
      );

    if (error) return error;

    const esAdmin = usuario.rol === "admin";

    if (request.method === "GET") {

      if (esAdmin) {

        const { results } = await env.DB.prepare(`
          SELECT * FROM ventas
          ORDER BY id DESC
          LIMIT 100
        `).all();

        return json(results);
      }

      const { results } = await env.DB.prepare(`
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
          estado,
          notas
        FROM ventas
        WHERE empleado_id = ?
        ORDER BY id DESC
        LIMIT 100
      `).bind(usuario.id).all();

      return json(results);
    }

    if (!origenAutorizado(request)) {
      return json({
        error: "Origen no autorizado"
      }, 403);
    }

    if (!request.headers.get("Content-Type")
      ?.includes("application/json")) {

      return json({
        error: "Formato no permitido"
      }, 415);
    }

    const datos = await request.json();

    if (
      !Array.isArray(datos.productos) ||
      datos.productos.length === 0 ||
      datos.productos.length > 50
    ) {
      return json({
        error: "Carrito invalido"
      }, 400);
    }

    const metodo = datos.metodo_pago;

    if (
      !["efectivo", "tarjeta", "transferencia"]
        .includes(metodo)
    ) {
      return json({
        error: "Metodo de pago invalido"
      }, 400);
    }

    const folio = String(datos.folio || "");

    if (!/^FLC-[a-f0-9-]{36}$/.test(folio)) {
      return json({
        error: "Folio invalido"
      }, 400);
    }

    const existente = await env.DB.prepare(`
      SELECT * FROM ventas WHERE folio = ?
    `).bind(folio).first();

    if (existente) {

      if (!ventaAutorizada(existente, usuario)) {
        return json({
          error: "Folio no disponible"
        }, 409);
      }

      return json({
        success: true,
        venta: ventaVisible(existente, usuario),
        repetida: true
      });
    }

    const cantidades = new Map();

    for (const item of datos.productos) {

      const id = Number(item.id);
      const cantidad = Number(item.cantidad);

      if (
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        !Number.isSafeInteger(cantidad) ||
        cantidad <= 0 ||
        cantidad > 100000
      ) {
        return json({
          error: "Producto o cantidad invalida"
        }, 400);
      }

      const acumulada =
        (cantidades.get(id) || 0) + cantidad;

      if (acumulada > 100000) {
        return json({
          error: "Cantidad excedida"
        }, 400);
      }

      cantidades.set(id, acumulada);
    }

    let subtotal = 0;
    let costo = 0;

    const articulos = [];

    for (const [id, cantidad] of cantidades) {

      const p = await env.DB.prepare(`
        SELECT * FROM productos
        WHERE id = ? AND activo = 1
      `).bind(id).first();

      if (!p || p.cantidad < cantidad) {
        return json({
          error: "Inventario insuficiente o producto inactivo"
        }, 409);
      }

      if (
        !Number.isSafeInteger(p.precio_centavos) ||
        !Number.isSafeInteger(p.costo_centavos) ||
        p.precio_centavos < 0 ||
        p.costo_centavos < 0
      ) {
        return json({
          error: "Producto con importe invalido"
        }, 409);
      }

      subtotal += p.precio_centavos * cantidad;
      costo += p.costo_centavos * cantidad;

      articulos.push({
        ...p,
        vendido: cantidad
      });
    }

    if (
      !Number.isSafeInteger(subtotal) ||
      !Number.isSafeInteger(costo)
    ) {
      return json({
        error: "Importe invalido"
      }, 400);
    }

    const descuento =
      Number(datos.descuento_centavos ?? 0);

    if (
      !Number.isSafeInteger(descuento) ||
      descuento < 0 ||
      descuento > subtotal
    ) {
      return json({
        error: "Descuento invalido"
      }, 400);
    }

    if (!esAdmin && descuento !== 0) {
      return json({
        error: "No tienes permiso para aplicar descuentos"
      }, 403);
    }

    const total = subtotal - descuento;
    const ganancia = total - costo;

    const recibido = metodo === "efectivo"
      ? Number(datos.recibido_centavos)
      : total;

    if (
      !Number.isSafeInteger(recibido) ||
      recibido < total
    ) {
      return json({
        error: "Pago insuficiente"
      }, 400);
    }

    const cambio = recibido - total;

    const operaciones = [

      env.DB.prepare(`
        INSERT INTO ventas (
          folio,
          subtotal_centavos,
          descuento_centavos,
          total_centavos,
          costo_centavos,
          ganancia_centavos,
          metodo_pago,
          recibido_centavos,
          cambio_centavos,
          empleado,
          empleado_id,
          notas
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?
        )
      `).bind(
        folio,
        subtotal,
        descuento,
        total,
        costo,
        ganancia,
        metodo,
        recibido,
        cambio,
        usuario.usuario,
        usuario.id,
        String(datos.notas || "").slice(0, 1000)
      )

    ];

    for (const p of articulos) {

      operaciones.push(

        env.DB.prepare(`
          INSERT INTO detalle_ventas (
            venta_id,
            producto_id,
            sku,
            nombre,
            calidad,
            cantidad,
            precio_centavos,
            costo_centavos,
            subtotal_centavos
          ) VALUES (
            (SELECT id FROM ventas WHERE folio = ?),
            ?, ?, ?, ?, ?, ?, ?, ?
          )
        `).bind(
          folio,
          p.id,
          p.sku,
          p.nombre,
          p.calidad || "",
          p.vendido,
          p.precio_centavos,
          p.costo_centavos,
          p.precio_centavos * p.vendido
        )

      );
    }

    try {

      await env.DB.batch(operaciones);

    } catch (error) {

      const repetida = await env.DB.prepare(`
        SELECT * FROM ventas WHERE folio = ?
      `).bind(folio).first();

      if (repetida) {

        if (!ventaAutorizada(repetida, usuario)) {
          return json({
            error: "Folio no disponible"
          }, 409);
        }

        return json({
          success: true,
          venta: ventaVisible(repetida, usuario),
          repetida: true
        });
      }

      if (
        String(error).includes("Inventario insuficiente")
      ) {
        return json({
          error: "Inventario insuficiente"
        }, 409);
      }

      throw error;
    }

    const venta = await env.DB.prepare(`
      SELECT * FROM ventas WHERE folio = ?
    `).bind(folio).first();

    return json({
      success: true,
      venta: ventaVisible(venta, usuario)
    }, 201);

  } catch (error) {

    console.error(error);

    return json({
      error: "No se pudo procesar la operacion"
    }, 500);

  }
}
