
import { hashToken } from "./auth.js";

const PERIODO = 900;

export async function clavesIntentos(request, usuario) {

  const ip =
    request.headers.get("CF-Connecting-IP") ||
    "desconocida";

  return [
    {
      clave: "usuario:" + await hashToken(usuario),
      limite: 5
    },
    {
      clave: "ip:" + await hashToken(ip),
      limite: 20
    }
  ];
}

export async function reservarIntento(env, claves) {

  const ahora = Math.floor(Date.now() / 1000);

  const resultados = await env.DB.batch(
    claves.map(({ clave, limite }) =>
      env.DB.prepare(`
        INSERT INTO intentos_login (
          clave,
          intentos,
          inicio_periodo,
          bloqueado_hasta
        )
        VALUES (?, 1, ?, 0)

        ON CONFLICT(clave) DO UPDATE SET

          intentos = CASE
            WHEN inicio_periodo <= ?
            THEN 1
            ELSE intentos + 1
          END,

          inicio_periodo = CASE
            WHEN inicio_periodo <= ?
            THEN ?
            ELSE inicio_periodo
          END,

          bloqueado_hasta = CASE
            WHEN inicio_periodo <= ?
            THEN 0
            WHEN intentos + 1 >= ?
            THEN ?
            ELSE 0
          END

        WHERE bloqueado_hasta <= ?

        RETURNING intentos
      `).bind(
        clave,
        ahora,
        ahora - PERIODO,
        ahora - PERIODO,
        ahora,
        ahora - PERIODO,
        limite,
        ahora + PERIODO,
        ahora
      )
    )
  );

  return resultados.every(
    resultado => resultado.results?.length === 1
  );
}

export async function limpiarIntentos(env, claves) {

  const cuenta = claves.find(
    item => item.clave.startsWith("usuario:")
  );

  if (!cuenta) return;

  await env.DB.prepare(`
    DELETE FROM intentos_login
    WHERE clave = ?
  `).bind(cuenta.clave).run();
}

export async function limpiarIntentosAntiguos(env) {

  const ahora = Math.floor(Date.now() / 1000);

  await env.DB.prepare(`
    DELETE FROM intentos_login
    WHERE inicio_periodo < ?
      AND bloqueado_hasta <= ?
  `).bind(
    ahora - 86400,
    ahora
  ).run();
}
