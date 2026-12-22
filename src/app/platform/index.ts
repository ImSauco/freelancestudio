import { createContext, useContext } from "react";
import { browserPlatform } from "./browser";
import type { Platform } from "./contracts";

// Electron currently uses the same browser APIs as Vite.
export const PlatformContext = createContext<Platform>(browserPlatform);
export const usePlatform = () => useContext(PlatformContext);
