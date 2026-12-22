import { createRoot } from "react-dom/client";
import App from "./app/App.tsx";
import { browserPlatform } from "./app/platform/browser";
import { desktopStorage } from "./app/storage/desktopStorage";
import "./styles/index.css";
import { initializePlan } from "./app/plans";

const desktop = !!window.freelioStorage || navigator.userAgent.includes("FreelioDesktop/") ||
  (location.protocol === "file:" && navigator.userAgent.includes("Electron/"));
const temporary = !desktop && new URLSearchParams(location.search).get("prueba") === "temporal";
const platform = desktop
  ? { ...browserPlatform, storage: desktopStorage(window.freelioStorage) }
  : temporary ? {
      ...browserPlatform, temporary: true,
      // The active workspace lives in React until this tab reloads.
      storage: { read: async () => null, write: async () => {}, clear: async () => {} },
    } : browserPlatform;

(temporary ? Promise.resolve() : initializePlan()).then(() => {
  createRoot(document.getElementById("root")!).render(<App platform={platform} />);
});
