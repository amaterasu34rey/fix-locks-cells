
export async function onRequestPost(context) {
  const { request, env } = context;

  const json = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "no-store" }
    });

  if (
    !env.ADMIN_PASSWORD ||
    request.headers.get("Authorization") !==
    "Basic " + btoa("admin:" + env.ADMIN_PASSWORD)
  ) {
    return new Response("Acceso restringido", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="FIX LOCKS CELLS"',
        "Cache-Control": "no-store"
      }
    });
  }

  if (
    request.headers.get("Origin") !==
    new URL(request.url).origin
  ) {
    return json({ error: "Origen no autorizado" }, 403);
  }

  if (!env.FOTOS) {
    return json({
      error: "Almacenamiento no conectado"
    }, 503);
  }

  try {
    const limite = 5 * 1024 * 1024;
    const longitud = Number(
      request.headers.get("Content-Length")
    );

    if (longitud > limite) {
      return json({
        error: "La fotografia supera los 5 MB"
      }, 413);
    }

    const lector = request.body?.getReader();

    if (!lector) {
      return json({ error: "Selecciona una fotografia" }, 400);
    }

    const partes = [];
    let total = 0;

    while (true) {
      const { done, value } = await lector.read();
      if (done) break;

      total += value.byteLength;

      if (total > limite) {
        await lector.cancel();
        return json({
          error: "La fotografia supera los 5 MB"
        }, 413);
      }

      partes.push(value);
    }

    const bytes = new Uint8Array(total);
    let posicion = 0;

    for (const parte of partes) {
      bytes.set(parte, posicion);
      posicion += parte.byteLength;
    }

    let extension;
    let tipo;

    if (
      bytes.length >= 4 &&
      bytes[0] === 255 &&
      bytes[1] === 216 &&
      bytes[2] === 255
    ) {
      extension = "jpg";
      tipo = "image/jpeg";
    } else if (
      bytes.length >= 8 &&
      [137,80,78,71,13,10,26,10]
        .every((v,i) => bytes[i] === v)
    ) {
      extension = "png";
      tipo = "image/png";
    } else if (
      bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0,4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8,12)) === "WEBP"
    ) {
      extension = "webp";
      tipo = "image/webp";
    } else {
      return json({
        error: "Solo se permiten imagenes JPG, PNG o WEBP"
      }, 400);
    }

    const nombre =
      crypto.randomUUID() + "." + extension;

    await env.FOTOS.put(nombre, bytes, {
      httpMetadata: {
        contentType: tipo
      }
    });

    const url =
      new URL("/fotos/" + nombre, request.url).href;

    return json({
      ok: true,
      url: url,
      nombre: nombre
    });

  } catch (error) {
    console.error(error);

    return json({
      error: "No se pudo subir la fotografia"
    }, 500);
  }
}
