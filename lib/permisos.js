
import { obtenerUsuario } from "./auth.js";

const permisosEmpleado = new Set([
  "inventario.consultar",
  "ventas.registrar",
  "ventas.propias",
  "tickets.imprimir",
  "reparaciones.registrar"
]);

export async function identificarUsuario(request, env) {

  const usuario = await obtenerUsuario(
    request,
    env
  );

  if (usuario) {
    return usuario;
  }

  const autorizacion =
    request.headers.get("Authorization");

  if (
    env.ADMIN_PASSWORD &&
    autorizacion ===
    "Basic " + btoa("admin:" + env.ADMIN_PASSWORD)
  ) {
    return {
      id: null,
      nombre: "Administrador",
      usuario: "admin",
      rol: "admin"
    };
  }

  return null;
}

export function tienePermiso(usuario, permiso) {

  if (!usuario) {
    return false;
  }

  if (usuario.rol === "admin") {
    return true;
  }

  if (usuario.rol === "empleado") {
    return permisosEmpleado.has(permiso);
  }

  return false;
}

export function accesoDenegado() {

  return Response.json({
    error: "No tienes permiso para realizar esta operacion"
  }, {
    status: 403,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

export function sesionRequerida() {

  return Response.json({
    error: "Debes iniciar sesion"
  }, {
    status: 401,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

export async function verificarPermiso(
  request,
  env,
  permiso
) {

  const usuario = await identificarUsuario(
    request,
    env
  );

  if (!usuario) {
    return {
      usuario: null,
      error: sesionRequerida()
    };
  }

  if (!tienePermiso(usuario, permiso)) {
    return {
      usuario: null,
      error: accesoDenegado()
    };
  }

  return {
    usuario,
    error: null
  };
}

export function origenAutorizado(request) {

  return request.headers.get("Origin") ===
    new URL(request.url).origin;
}
