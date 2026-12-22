import { createContext, useContext, useState, type ReactNode } from "react";
import { Modal } from "./SharedUI";
import { licenseStatus, simulated } from "./plans";
import { licenseKey, publicKey, verifyPro } from "./license";
import { access, labels, limits, resources, titles, type Feature } from "./plans";
import type { AppData } from "./types";
import "./plans.css";

const PlanContext = createContext<(feature: Feature) => void>(() => {});
export const usePlanNotice = () => useContext(PlanContext);
export function useCreateGuard(data: AppData) {
  const show = usePlanNotice();
  return (key: keyof typeof limits) => {
    if (access.plan !== "free" || data[key].length < limits[key]) return true;
    show(key);
    return false;
  };
}
export function PlanProvider({ children }: { children: ReactNode }) {
  const [feature, show] = useState<Feature>();
  const title =
    feature === "billing"
      ? "Facturación bloqueada"
      : feature === "drive"
        ? "Google Drive con Pro"
        : !feature || feature === "plans"
          ? "Planes de Freelio"
          : labels[feature] + " · Límite Free";
  return (
    <PlanContext.Provider value={show}>
      {children}
      {feature && (
        <Modal title={title} close={() => show(undefined)}>
          <div className="plan-info">
            {feature === "billing" ? (
              <p>
                Para facturar necesitas Pro, una suscripción activa, una cuenta y un certificado digital
                válido. Puedes seguir registrando gastos y consultar el historial.
              </p>
            ) : feature === "drive" ? (
              <p>Con Free puedes descargar e importar copias locales.</p>
            ) : feature !== "plans" ? (
              <p>
                El máximo de {labels[feature].toLowerCase()} en Free es {limits[feature]}. Puedes consultar y
                editar los registros existentes.
              </p>
            ) : null}
            <b>Free · Gratis</b>
            <p>3 clientes, 1 bolsa de trabajo y 3 productos o servicios. Copias locales.</p>
            <b>Pro · Pago único</b>
            <p>Sin límites de registros y con copias manuales en Google Drive.</p>
            <b>Pro + Suscripción</b>
            <p>Incluye Pro y sincronización entre dispositivos o copias automáticas en Drive. La facturación con certificado aún no está disponible.</p>
            <small>
              Plan actual · {titles[access.plan]}. {publicKey && access.plan === "free" && "Puedes cargar tu licencia Pro en Ajustes."}
            </small>
            <button className="primary-art" onClick={() => show(undefined)}>
              Entendido
            </button>
          </div>
        </Modal>
      )}
    </PlanContext.Provider>
  );
}
// El plan de la sesión permanece estable hasta que vuelva a abrirse el espacio.
let pendingLicenseMessage = "";
function Activation() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (simulated) return <small>Simulación de desarrollo</small>;
  if (pendingLicenseMessage) return <small role="status">{pendingLicenseMessage}</small>;
  function remove() {
      if (!confirm("¿Quitar la licencia de este perfil? Al volver a abrir Freelio se aplicará Free. Tus datos se conservarán. Guarda el archivo original para reactivar Pro.")) return;
      try {
        localStorage.removeItem(licenseKey);
        pendingLicenseMessage = "Licencia retirada. Vuelve a abrir Freelio para usar Free.";
        setMessage(pendingLicenseMessage);
      } catch {
        setMessage("No se pudo retirar la licencia de este perfil.");
      }
    }
  const removeButton = <button type="button" className="settings-backup" disabled={busy} onClick={remove}>Quitar licencia de este perfil</button>;
  if (typeof licenseStatus === "object") {
    const license = licenseStatus;
    return (
      <>
          <section className="license-details">
            <strong>Licencia Pro verificada en este perfil.</strong>
            <small>Licencia · {license.id}</small>
            {license.accountId && <small>Referencia de cuenta · {license.accountId}</small>}
          </section>
        {removeButton}
        <small role="status">{message}</small>
      </>
    );
  }
  if (licenseStatus === "unavailable") return <small>No se pudo leer el almacenamiento de licencias.</small>;
  if (!publicKey) return <>
    <small>Activación de Pro sin configurar en esta versión.</small>
    {licenseStatus === "invalid" && removeButton}
    <small role="status">{message}</small>
  </>;

  async function activate(file: File) {
    setBusy(true);
    try {
      const token = file.size <= 4096 ? (await file.text()).trim() : "";
      if (!(await verifyPro(token))) {
        setMessage("No se pudo verificar la licencia. Comprueba el archivo de Freelio.");
        return;
      }
      localStorage.setItem(licenseKey, token);
      pendingLicenseMessage = "Licencia guardada. Vuelve a abrir Freelio para usar Pro.";
      setMessage(pendingLicenseMessage);
    } catch {
      setMessage("No se pudo leer o guardar la licencia en este perfil.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {licenseStatus === "invalid" && <>
        <small>No se pudo verificar la licencia guardada. Puedes sustituirla o quitarla.</small>
        {removeButton}
      </>}
      <label>Activar Pro con un archivo .freelio
        <input type="file" accept=".freelio" disabled={busy} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void activate(file);
        }} />
      </label>
      <small role="status">{busy ? "Verificando licencia…" : message}</small>
    </>
  );
}

export function PlanSummary({ data }: { data: AppData }) {
  const show = usePlanNotice();
  return (
    <section className="panel plan-summary">
      <h3>Tu plan · {titles[access.plan]}</h3>
      {resources.map((key) => (
        <div key={key}>
          {labels[key]}
          <strong>
            {data[key].length} / {access.plan === "free" ? limits[key] : "∞"}
          </strong>
        </div>
      ))}
      <Activation />
      <button className="settings-backup" onClick={() => show("plans")}>
        Comparar planes
      </button>
    </section>
  );
}
