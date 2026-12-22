import { createRoot } from "react-dom/client";
import App from "./app/App.tsx";
import { browserPlatform } from "./app/platform/browser";
import { desktopStorage } from "./app/storage/desktopStorage";
import "./styles/index.css";
import { initializePlan } from "./app/plans";

const platform = window.freelioStorage || navigator.userAgent.includes("Electron/")
  ? { ...browserPlatform, storage: desktopStorage(window.freelioStorage) }
  : browserPlatform;

initializePlan().then(() => {
  createRoot(document.getElementById("root")!).render(<App platform={platform} />);
});
