
import {
  cerrarSesion,
  borrarCookie
} from "../../lib/auth.js";

export async function onRequestPost(context) {

  const { request, env } = context;

  const headers = {
    "Cache-Control": "no-store"
  };

  try {

    if (
      request.headers.get("Origin") !==
      new URL(request.url).origin
    ) {
      return Response.json({
        error: "Origen no autorizado"
      }, {
        status: 403,
        headers
      });
    }

    await cerrarSesion(request, env);

    headers["Set-Cookie"] = borrarCookie();

    return Response.json({
      success: true,
      mensaje: "Sesion cerrada correctamente"
    }, {
      status: 200,
      headers
    });

  } catch (error) {

    console.error(error);

    return Response.json({
      error: "No se pudo cerrar la sesion"
    }, {
      status: 500,
      headers
    });

  }
}
