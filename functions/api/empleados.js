
import {
  crearPassword,
  obtenerUsuario
} from "../../lib/auth.js";

export async function onRequest(context) {
  const { request, env } = context;

  const json = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: {
        "Cache-Control": "no-store"
      }
    });

  try {
    const usuario = await obtenerUsuario(request, env);

    const adminActual =
      env.ADMIN_PASSWORD &&
      request.headers.get("Authorization") ===
      "Basic " + btoa("admin:" + env.ADMIN_PASSWORD);

    if (!adminActual && usuario?.rol !== "admin") {
      return json({
        error: "Acceso exclusivo del administrador"
      }, 403);
    }

    if (request.method === "GET") {
      const { results } = await env.DB.prepare(`
        SELECT
          id,
          nombre,
          usuario,
          rol,
          activo,
          fecha_creacion,
          ultimo_acceso
        FROM empleados
        ORDER BY nombre ASC
      `).all();

      return json(results);
    }

    if (!["POST", "PUT"].includes(request.method)) {
      return json({
        error: "Metodo no permitido"
      }, 405);
    }

    if (
      request.headers.get("Origin") !==
      new URL(request.url).origin
    ) {
      return json({
        error: "Origen no autorizado"
      }, 403);
    }

    const datos = await request.json();

    if (request.method === "POST") {
      const nombre = String(
        datos.nombre || ""
      ).trim();

      const usuarioNuevo = String(
        datos.usuario || ""
      ).trim().toLowerCase();

      const password = String(
        datos.password || ""
      );

      if (
        nombre.length < 2 ||
        nombre.length > 100 ||
        !/^[a-z0-9_.-]{3,40}$/.test(usuarioNuevo) ||
        usuarioNuevo === "admin" ||
        password.length < 12 ||
        password.length > 128
      ) {
        return json({
          error: "Revisa el nombre, usuario y contraseña"
        }, 400);
      }

      const existe = await env.DB.prepare(`
        SELECT id FROM empleados
        WHERE usuario = ?
      `).bind(usuarioNuevo).first();

      if (existe) {
        return json({
          error: "El usuario ya existe"
        }, 409);
      }

      const { hash, salt } =
        await crearPassword(password);

      await env.DB.prepare(`
        INSERT INTO empleados (
          nombre,
          usuario,
          password_hash,
          password_salt,
          rol,
          activo
        )
        VALUES (?, ?, ?, ?, 'empleado', 1)
      `).bind(
        nombre,
        usuarioNuevo,
        hash,
        salt
      ).run();

      return json({
        success: true,
        mensaje: "Empleado registrado"
      }, 201);
    }

    if (request.method === "PUT") {
      const id = Number(datos.id);

      if (!Number.isSafeInteger(id) || id < 1) {
        return json({
          error: "Empleado invalido"
        }, 400);
      }

      const empleado = await env.DB.prepare(`
        SELECT id, rol FROM empleados
        WHERE id = ?
      `).bind(id).first();

      if (!empleado || empleado.rol !== "empleado") {
        return json({
          error: "Empleado no disponible"
        }, 404);
      }

      if (datos.accion === "estado") {
        if (![0, 1].includes(datos.activo)) {
          return json({
            error: "Estado invalido"
          }, 400);
        }

        await env.DB.batch([
          env.DB.prepare(`
            UPDATE empleados
            SET activo = ?
            WHERE id = ?
          `).bind(datos.activo, id),

          env.DB.prepare(`
            DELETE FROM sesiones
            WHERE empleado_id = ?
          `).bind(id)
        ]);

        return json({
          success: true,
          mensaje: "Estado actualizado"
        });
      }

      if (datos.accion === "password") {
        const password = String(
          datos.password || ""
        );

        if (
          password.length < 12 ||
          password.length > 128
        ) {
          return json({
            error: "Contraseña de 12 a 128 caracteres"
          }, 400);
        }

        const { hash, salt } =
          await crearPassword(password);

        await env.DB.batch([
          env.DB.prepare(`
            UPDATE empleados
            SET password_hash = ?,
                password_salt = ?
            WHERE id = ?
          `).bind(hash, salt, id),

          env.DB.prepare(`
            DELETE FROM sesiones
            WHERE empleado_id = ?
          `).bind(id)
        ]);

        return json({
          success: true,
          mensaje: "Contraseña actualizada"
        });
      }

      return json({
        error: "Accion no reconocida"
      }, 400);
    }

  } catch (error) {
    console.error(error);

    return json({
      error: "Error al administrar empleados"
    }, 500);
  }
}
