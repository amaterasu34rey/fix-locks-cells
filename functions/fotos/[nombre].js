
export async function onRequestGet(context) {
  const { env, params } = context;

  const nombre = String(params.nombre || "");

  if (
    !/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(nombre)
  ) {
    return new Response("Imagen no encontrada", {
      status: 404
    });
  }

  if (!env.FOTOS) {
    return new Response("Almacenamiento no disponible", {
      status: 503
    });
  }

  try {
    const foto = await env.FOTOS.get(nombre);

    if (!foto) {
      return new Response("Imagen no encontrada", {
        status: 404
      });
    }

    const tipos = {
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp"
    };

    const extension = nombre.split(".").pop();

    return new Response(foto.body, {
      headers: {
        "Content-Type": tipos[extension],
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        "ETag": foto.httpEtag
      }
    });

  } catch (error) {
    console.error(error);

    return new Response("Error al cargar imagen", {
      status: 500
    });
  }
}
