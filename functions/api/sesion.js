
import {
  obtenerUsuario
} from "../../lib/auth.js";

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

    const usuario = await obtenerUsuario(
      request,
      env
    );

    if (!usuario) {
      return json({
        success: false,
        error: "Sesion no valida o expirada"
      }, 401);
    }

    return json({
      success: true,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        usuario: usuario.usuario,
        rol: usuario.rol
      }
    });

  } catch (error) {

    console.error(error);

    return json({
      success: false,
      error: "No se pudo verificar la sesion"
    }, 500);

  }
}
