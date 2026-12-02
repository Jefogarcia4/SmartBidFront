/**
 * Base del API. Se configura con VITE_API_URL (`.env` en desarrollo,
 * `.env.production` en el build de Azure Static Web Apps).
 */
export const BASE_URL = (
  import.meta.env.VITE_API_URL ?? 'https://smartbidapi-grffgqhfcqekbfba.eastus-01.azurewebsites.net'
).replace(/\/$/, '');

const TOKEN_KEY = 'smartbid.auth';

/**
 * Guarda el header Authorization completo:
 *  - "Basic base64(email:password)" para login con contraseña
 *  - "Bearer <jwt>" para login con Office 365 (Microsoft Entra ID)
 */
export const tokenStore = {
  get: (): string | null => sessionStorage.getItem(TOKEN_KEY),
  set: (email: string, password: string) =>
    sessionStorage.setItem(TOKEN_KEY, `Basic ${btoa(`${email}:${password}`)}`),
  setBearer: (jwt: string) => sessionStorage.setItem(TOKEN_KEY, `Bearer ${jwt}`),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  const token = tokenStore.get();
  if (token) headers.set('Authorization', token);

  const res = await fetch(`${BASE_URL}${path}`, { ...init, headers });

  if (!res.ok) throw await errorDe(res);

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/**
 * Envío multipart (carga masiva del catálogo).
 *
 * No se fija Content-Type a propósito: lo pone el navegador con el `boundary` que generó, y
 * escribirlo a mano rompe el parseo del lado del servidor.
 */
async function requestForm<T>(path: string, form: FormData): Promise<T> {
  const headers = new Headers();
  const token = tokenStore.get();
  if (token) headers.set('Authorization', token);

  const res = await fetch(`${BASE_URL}${path}`, { method: 'POST', body: form, headers });

  if (!res.ok) throw await errorDe(res);
  return (await res.json()) as T;
}

/**
 * Error legible a partir de la respuesta. El API usa tres formas: `detail` (ProblemDetails de
 * las reglas de negocio, cuyo `title` es el genérico "Business Rule Violation"), `mensaje` (los
 * controladores de carga y descarga) y `message`. `detail` va primero: es el que dice qué pasó.
 */
async function errorDe(res: Response): Promise<ApiError> {
  let message = `Error ${res.status}`;
  try {
    const body = await res.json();
    message = body?.detail ?? body?.mensaje ?? body?.message ?? body?.title ?? message;
  } catch {
    /* respuesta sin cuerpo JSON */
  }
  return new ApiError(res.status, message);
}

/** Descarga binaria (ej. documentos Word) con el mismo esquema de autenticación. */
async function requestBlob(path: string): Promise<Blob> {
  const headers = new Headers();
  const token = tokenStore.get();
  if (token) headers.set('Authorization', token);
  const res = await fetch(`${BASE_URL}${path}`, { headers });
  if (!res.ok) throw new ApiError(res.status, `Error ${res.status} descargando el archivo`);
  return res.blob();
}

/**
 * POST que responde con server-sent events (el chat del SOW). Llama a `onEvent` con cada línea
 * `data:` ya parseada, a medida que llegan, y termina cuando el servidor cierra el stream.
 *
 * No se usa EventSource porque solo hace GET y no deja mandar el header Authorization.
 */
async function requestEventStream<T>(
  path: string,
  body: unknown,
  onEvent: (event: T) => void,
  signal?: AbortSignal,
): Promise<void> {
  const headers = new Headers({ 'Content-Type': 'application/json', Accept: 'text/event-stream' });
  const token = tokenStore.get();
  if (token) headers.set('Authorization', token);

  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers,
    signal,
  });
  if (!res.ok) throw await errorDe(res);
  if (!res.body) return;

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    // Un evento termina en línea en blanco; lo que quede después es el comienzo del siguiente.
    let end;
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      for (const line of chunk.split('\n')) {
        if (line.startsWith('data: ')) onEvent(JSON.parse(line.slice(6)) as T);
      }
    }
  }
}

export const http = {
  get: <T>(path: string) => request<T>(path),
  eventStream: requestEventStream,
  blob: (path: string) => requestBlob(path),
  form: <T>(path: string, form: FormData) => requestForm<T>(path, form),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body != null ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
