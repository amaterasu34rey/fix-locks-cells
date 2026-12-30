
import {
  obtenerUsuario
} from "../lib/auth.js";

export async function onRequest(context) {

  const { request, env, next } = context;

  const url = new URL(request.url);
  const path = url.pathname.toLowerCase();
  const metodo = request.method;

  const headers = {
    "Cache-Control": "no-store"
  };

  async function continuar() {

    const response = await next();
    const result = new Response(
      response.body,
      response
    );

    result.headers.set(
      "Cache-Control",
      "no-store"
    );

    return result;
  }

  function denegado() {

    return Response.json({
      error: "Acceso no autorizado"
    }, {
      status: 403,
      headers
    });

  }

  try {

    // TIENDA PUBLICA

    if (
      path === "/api/productos" &&
      metodo === "GET"
    ) {
      return next();
    }

    // AUTENTICACION INDIVIDUAL

    if (
      (path === "/api/login" &&
       metodo === "POST") ||

      (path === "/api/logout" &&
       metodo === "POST") ||

      (path === "/api/sesion" &&
       metodo === "GET")
    ) {
      return continuar();
    }

    // PAGINAS DE EMPLEADOS

    
const paginaEmpleado =
  path === "/empleado" ||
  path === "/empleado.html" ||
  path === "/empleado-inventario" ||
  path === "/empleado-inventario.html";

    // PAGINA DE TICKETS

    const paginaTicket =
      path === "/admin-ticket" ||
      path === "/admin-ticket.html";

    // API AUTORIZADAS PARA EMPLEADOS

    const apiEmpleado =

      (path === "/api/inventario" &&
       metodo === "GET") ||

      (path === "/api/ventas" &&
       ["GET", "POST"].includes(metodo)) ||

      (path === "/api/ticket" &&
       metodo === "GET");

    // ZONAS PRIVADAS

    const protegido =
      path.startsWith("/admin") ||
      path.startsWith("/empleado") ||
      path.startsWith("/api/") ||
      path === "/api";

    if (
      path === "/lib" ||
      path.startsWith("/lib/")
    ) {
      return denegado();
    }

    if (!protegido) {
      return next();
    }

    // VERIFICAR SESION INDIVIDUAL

    const usuario = await obtenerUsuario(
      request,
      env
    );

    if (usuario) {

      if (usuario.rol === "admin") {
        return continuar();
      }

      if (usuario.rol === "empleado") {

        if (
          paginaEmpleado ||
          paginaTicket ||
          apiEmpleado
        ) {
          return continuar();
        }

        return denegado();

      }

      return denegado();

    }

    // CONSERVAR ACCESO DEL ADMINISTRADOR

    if (!env.ADMIN_PASSWORD) {

      return new Response(
        "Seguridad pendiente de configurar",
        {
          status: 503,
          headers
        }
      );

    }

    const auth =
      request.headers.get("Authorization");

    const expected =
      "Basic " + btoa(
        "admin:" + env.ADMIN_PASSWORD
      );

    if (auth === expected) {
      return continuar();
    }

    // EMPLEADOS SIN SESION

    if (paginaEmpleado) {

      return new Response(null, {
        status: 302,
        headers: {
          ...headers,
          "Location": "/login.html"
        }
      });

    }

    if (apiEmpleado) {

      return Response.json({
        error: "Debes iniciar sesion"
      }, {
        status: 401,
        headers
      });

    }

    // ACCESO ADMINISTRATIVO RESTRINGIDO

    return new Response(
      "Acceso restringido",
      {
        status: 401,
        headers: {
          ...headers,
          "WWW-Authenticate":
            'Basic realm="FIX LOCKS CELLS"'
        }
      }
    );

  } catch (error) {

    console.error(error);

    return Response.json({
      error: "Error de seguridad del servidor"
    }, {
      status: 500,
      headers
    });

  }

}
