const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const DRIVE_FILE_NAME = "freelio-data.json";
const TOKEN_KEY = "freelio-google-drive-token";

type TokenResponse = { access_token?: string; expires_in?: number; error?: string };
type TokenClient = { requestAccessToken: (options?: { prompt?: string }) => void };

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
            error_callback?: (error: unknown) => void;
          }) => TokenClient;
          revoke: (token: string, callback?: () => void) => void;
        };
      };
    };
  }
}

let googleScript: Promise<void> | null = null;

function loadGoogleIdentity() {
  if (window.google?.accounts.oauth2) return Promise.resolve();
  if (googleScript) return googleScript;
  googleScript = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("No se pudo cargar Google Identity")), { once: true });
    if (!existing) {
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });
  return googleScript;
}

export function googleDriveConfigured() {
  return Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
}

export function hasDriveSession() {
  return Boolean(sessionStorage.getItem(TOKEN_KEY));
}

function token() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export async function authorizeGoogleDrive(prompt = "consent") {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("Falta configurar VITE_GOOGLE_CLIENT_ID");
  await loadGoogleIdentity();
  return new Promise<void>((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: response => {
        if (!response.access_token) return reject(new Error(response.error || "Google no concedió acceso a Drive"));
        sessionStorage.setItem(TOKEN_KEY, response.access_token);
        resolve();
      },
      error_callback: reject,
    });
    client.requestAccessToken({ prompt });
  });
}

async function driveFetch(url: string, init: RequestInit = {}) {
  const accessToken = token();
  if (!accessToken) throw new Error("DRIVE_AUTH_REQUIRED");
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, ...(init.headers || {}) },
  });
  if (response.status === 401) {
    sessionStorage.removeItem(TOKEN_KEY);
    throw new Error("DRIVE_AUTH_REQUIRED");
  }
  if (!response.ok) throw new Error(`Google Drive respondió con ${response.status}`);
  return response;
}

export async function findDriveDataFile() {
  const params = new URLSearchParams({
    spaces: "appDataFolder",
    q: `name = '${DRIVE_FILE_NAME}' and trashed = false`,
    fields: "files(id,name,modifiedTime)",
    pageSize: "1",
  });
  const response = await driveFetch(`https://www.googleapis.com/drive/v3/files?${params}`);
  const body = await response.json();
  return body.files?.[0] as { id: string; name: string; modifiedTime?: string } | undefined;
}

export async function downloadDriveData(fileId: string) {
  const response = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
  return response.json();
}

export async function uploadDriveData(data: unknown, existingFileId?: string, expectedModifiedTime?: string) {
  const content = JSON.stringify({ ...(data as object), syncedAt: new Date().toISOString() });
  if (existingFileId) {
    const metadataResponse=await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existingFileId)}?fields=id,modifiedTime`);
    const metadata=await metadataResponse.json() as {id:string;modifiedTime?:string};
    if(expectedModifiedTime&&metadata.modifiedTime&&metadata.modifiedTime!==expectedModifiedTime)throw new Error("DRIVE_CONFLICT");
    await driveFetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: content,
    });
    const refreshed=await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existingFileId)}?fields=id,modifiedTime`);
    return await refreshed.json() as {id:string;modifiedTime?:string};
  }

  const boundary = `freelio-${crypto.randomUUID()}`;
  const body = [
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: DRIVE_FILE_NAME, parents: ["appDataFolder"] })}`,
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}`,
    `--${boundary}--`,
  ].join("\r\n");
  const response = await driveFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime", {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  return await response.json() as {id:string;modifiedTime?:string};
}

export function disconnectGoogleDrive() {
  const accessToken = token();
  sessionStorage.removeItem(TOKEN_KEY);
  if (accessToken && window.google?.accounts.oauth2) window.google.accounts.oauth2.revoke(accessToken);
}
