/**
 * The few BUSY Bar HTTP API calls this app makes, straight over `fetch`. Bodies of draws come in as ready JSON text:
 * building text is cheaper on the bar than building objects and serializing them.
 */

const BASE = `http://${__BUSY_ADDR__}/api`;
const JSON_HEADERS = { "Content-Type": "application/json" };

async function call(method: string, path: string, body?: string): Promise<Response> {
  const response = await fetch(BASE + path, body === undefined ? { method } : { method, headers: JSON_HEADERS, body });
  if (!response.ok) throw new Error(`${method} ${path}: HTTP ${response.status} ${await response.text()}`);
  return response;
}

/** Draws the elements, given as comma-separated JSON objects. */
export async function displayDraw(app: string, elements: string): Promise<void> {
  await call("POST", "/display/draw", `{"application_name":"${app}","priority":50,"elements":[${elements}]}`);
}

/** Clears all of the app's elements. */
export async function displayClear(app: string): Promise<void> {
  await call("DELETE", "/display/draw", `{"application_name":"${app}"}`);
}

/** Plays a sound from the app's package; it replaces the one that is playing. */
export async function audioPlay(app: string, path: string): Promise<void> {
  await call("POST", "/audio/play", `{"application_name":"${app}","path":"${path}"}`);
}

/** The app's "sound" setting; on when it cannot be read. */
export async function soundSetting(app: string): Promise<boolean> {
  const response = await call("GET", `/apps/settings?app_id=${encodeURIComponent(app)}`);
  const document = (await response.json()) as { values?: { sound?: unknown } };
  return document.values?.sound !== false;
}
