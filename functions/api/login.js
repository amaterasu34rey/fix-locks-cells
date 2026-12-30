
import {
  verificarPassword,
  crearSesion,
  cookieSesion,
  cerrarSesion
} from "../../lib/auth.js";

import {
  clavesIntentos,
  reservarIntento,
  limpiarIntentos,
  limpiarIntentosAntiguos
} from "../../lib/intentos.js";

export async function onRequestPost(context) {

  const { request, env } = context;

  const json = (
    data,
    status = 200,
    cookie = null
  ) => {

    const headers = {
      "Cache-Control": "no-store"
    };

    if (cookie) {
      headers["Set-Cookie"] = cookie;
    }

    return Response.json(data, {
      status,
      headers
    });
  };

  try {

    if (
      request.headers.get("Origin") !==
      new URL(request.url).origin
    ) {
      return json({
        error: "Origen no autorizado"
      }, 403);
    }

    const datos = await request.json();

    const usuario = String(
      datos.usuario || ""
    ).trim().toLowerCase();

    const password = String(
      datos.password || ""
    );

    if (
      !/^[a-z0-9_.-]{3,40}$/.test(usuario) ||
      password.length < 12 ||
      password.length > 128
    ) {
      return json({
        error: "Usuario o contraseña incorrectos"
      }, 401);
    }

    const claves = await clavesIntentos(
      request,
      usuario
    );

    const permitido = await reservarIntento(
      env,
      claves
    );

    if (!permitido) {
      return json({
        error: "Demasiados intentos. Espera hasta 15 minutos."
      }, 429);
    }

    const empleado = await env.DB.prepare(`
      SELECT
        id,
        nombre,
        usuario,
        password_hash,
        password_salt,
        rol,
        activo
      FROM empleados
      WHERE usuario = ?
    `).bind(usuario).first();

    const valido = await verificarPassword(
      password,
      empleado?.password_hash || "0".repeat(64),
      empleado?.password_salt || "0".repeat(64)
    );

    if (
      !empleado ||
      empleado.activo !== 1 ||
      !valido
    ) {
      return json({
        error: "Usuario o contraseña incorrectos"
      }, 401);
    }

    await limpiarIntentos(env, claves);

    await cerrarSesion(request, env);

    const token = await crearSesion(
      env,
      empleado.id
    );

    await env.DB.prepare(`
      UPDATE empleados
      SET ultimo_acceso = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(empleado.id).run();

    context.waitUntil(
      limpiarIntentosAntiguos(env)
        .catch(error => console.error(error))
    );

    return json({
      success: true,
      usuario: {
        id: empleado.id,
        nombre: empleado.nombre,
        usuario: empleado.usuario,
        rol: empleado.rol
      }
    }, 200, cookieSesion(token));

  } catch (error) {

    console.error(error);

    return json({
      error: "Error al iniciar sesión"
    }, 500);

  }
}
