
const encoder = new TextEncoder();
const ITERACIONES = 100000;

function hex(bytes) {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

function desdeHex(texto) {
  return Uint8Array.from(
    texto.match(/.{2}/g),
    b => parseInt(b, 16)
  );
}

export function tokenAleatorio() {
  return hex(
    crypto.getRandomValues(new Uint8Array(32))
  );
}

export async function hashToken(token) {
  const resultado = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(token)
  );

  return hex(new Uint8Array(resultado));
}

async function derivarPassword(password, salt) {
  const clave = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const resultado = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: desdeHex(salt),
      iterations: ITERACIONES,
      hash: "SHA-256"
    },
    clave,
    256
  );

  return hex(new Uint8Array(resultado));
}

export async function crearPassword(password) {
  const salt = hex(
    crypto.getRandomValues(new Uint8Array(32))
  );

  const hash = await derivarPassword(
    password,
    salt
  );

  return { hash, salt };
}

export async function verificarPassword(
  password,
  hash,
  salt
) {
  const calculado = await derivarPassword(
    password,
    salt
  );

  if (calculado.length !== hash.length) {
    return false;
  }

  let diferencia = 0;

  for (let i = 0; i < hash.length; i++) {
    diferencia |=
      calculado.charCodeAt(i) ^
      hash.charCodeAt(i);
  }

  return diferencia === 0;
}

export async function crearSesion(env, empleadoId) {
  const token = tokenAleatorio();
  const hash = await hashToken(token);

  await env.DB.prepare(`
    INSERT INTO sesiones (
      empleado_id,
      token_hash,
      fecha_expiracion
    )
    VALUES (?, ?, datetime('now', '+12 hours'))
  `).bind(empleadoId, hash).run();

  return token;
}

export function cookieSesion(token) {
  return "flc_session=" + token +
    "; Path=/" +
    "; HttpOnly" +
    "; Secure" +
    "; SameSite=Strict" +
    "; Max-Age=43200";
}

export function borrarCookie() {
  return "flc_session=; Path=/;" +
    " HttpOnly; Secure;" +
    " SameSite=Strict; Max-Age=0";
}

export function obtenerToken(request) {
  const cookies =
    request.headers.get("Cookie") || "";

  const coincidencia = cookies.match(
    /(?:^|;\s*)flc_session=([a-f0-9]{64})(?:;|$)/
  );

  return coincidencia ? coincidencia[1] : null;
}

export async function obtenerUsuario(request, env) {
  const token = obtenerToken(request);

  if (!token) return null;

  const hash = await hashToken(token);

  return await env.DB.prepare(`
    SELECT
      e.id,
      e.nombre,
      e.usuario,
      e.rol
    FROM sesiones s
    JOIN empleados e
      ON e.id = s.empleado_id
    WHERE s.token_hash = ?
      AND s.fecha_expiracion > datetime('now')
      AND e.activo = 1
  `).bind(hash).first();
}

export async function cerrarSesion(request, env) {
  const token = obtenerToken(request);

  if (!token) return;

  const hash = await hashToken(token);

  await env.DB.prepare(`
    DELETE FROM sesiones
    WHERE token_hash = ?
  `).bind(hash).run();
}
