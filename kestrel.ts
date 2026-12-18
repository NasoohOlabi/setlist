import { z } from "zod";

const origin = "https://kestrel-667f9182.up.railway.app";
export const responsesUrl = origin + "/v1/responses";
const grant = z.object({
  access_token: z.string().regex(/^[A-Za-z0-9._-]+$/),
  token_type: z.literal("Bearer"),
});

let session: string | undefined;
let persist: (value: string) => void = () => {};

export function configureSession(read: () => string | null, write: typeof persist) {
  persist = write;
  session = read() || undefined;
}

const listeners = new Set<() => void>();
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function accessToken() {
  return session;
}
function setSession(token?: string) {
  persist(token ?? "");
  session = token;
  listeners.forEach((fn) => fn());
}
export async function signOut(request = fetch) {
  const token = session;
  if (!token) return;
  const response = await request(origin + "/oauth/revoke", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
  });
  if (response.status !== 204 && response.status !== 401)
    throw new Error("Revocation failed");
  if (session === token) setSession();
}
export function rejectSession(token: string) {
  if (session === token) setSession();
  return "Sign in to Kestrel again in Settings.";
}

export async function authorize(
  dev: boolean,
  state: string,
  verifier: string,
  challenge: string,
  open: (url: string, redirect: string) => Promise<string | undefined>,
  request = fetch,
) {
  const client = dev
    ? {
        client_id: "setlist-dev",
        redirect_uri: "app.setlist.dev:/oauth2redirect",
      }
    : { client_id: "setlist", redirect_uri: "app.setlist:/oauth2redirect" };
  const query = new URLSearchParams({
    ...client,
    state,
    response_type: "code",
    code_challenge_method: "S256",
    code_challenge: challenge,
  });
  const callback = await open(
    origin + "/oauth/authorize?" + query,
    client.redirect_uri,
  );
  if (!callback) return;
  const prefix = client.redirect_uri + "?";
  const params = new URLSearchParams(callback.slice(prefix.length));
  const code = params.get("code");
  if (
    !callback.startsWith(prefix) ||
    callback.includes("#") ||
    params.has("error") ||
    params.getAll("state").length !== 1 ||
    params.get("state") !== state ||
    params.getAll("code").length !== 1 ||
    !code ||
    !/^[\w-]{43}$/.test(code)
  )
    throw new Error("Invalid callback");

  const response = await request(origin + "/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      ...client,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
    }).toString(),
  });
  if (!response.ok) throw new Error("Sign-in failed");
  const result = grant.parse(await response.json());
  setSession(result.access_token);
}
