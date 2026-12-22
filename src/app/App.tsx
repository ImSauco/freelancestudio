import { PlanProvider } from "./PlanUI";
import { useMemo } from "react";
import { PlatformContext } from "./platform";
import { browserPlatform } from "./platform/browser";
import type { Platform } from "./platform/contracts";
import { createRepository } from "./storage/repository";
import { WorkspaceRoot } from "./workspace/WorkspaceRoot";

export default function App({ platform = browserPlatform }: { platform?: Platform }) {
  const repository = useMemo(() => createRepository(platform.storage), [platform.storage]);
  return (
    <PlatformContext.Provider value={platform}>
      <PlanProvider>
        <WorkspaceRoot repository={repository} />
      </PlanProvider>
    </PlatformContext.Provider>
  );
}
