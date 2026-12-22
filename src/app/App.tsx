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
        {platform.temporary && <div role="status" style={{padding:10,background:"#fff0bc",color:"#342957",textAlign:"center"}}>
          Prueba temporal · Los cambios se perderán al recargar o cerrar la pestaña.
        </div>}
        <WorkspaceRoot repository={repository} />
      </PlanProvider>
    </PlatformContext.Provider>
  );
}
