import { access, blockedChange } from "../plans";
import { usePlanNotice, useCreateGuard } from "../PlanUI";
import { Reports } from "../Reports";
import { Agenda } from "../Agenda";
import { Modal } from "../SharedUI";
import { Projects, Tasks } from "../WorkViews";
import { clockSnapshot, changeClock, toggleWorkday } from "../timeTracking";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import type { AppData, DriveControls, View } from "../types";
import {
  CalendarDays,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Pause,
  Play,
  Plus,
  Receipt,
  FolderKanban,
  Package,
  PieChart,
  Settings,
  Square,
  Target,
  TimerReset,
  UserRound,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import type { InvoiceStart, Shortcut } from "../workspace/navigation";
import { hms } from "../format";
import { usePlatform } from "../platform";
import { useDocuments } from "../services/useDocuments";
import { decodeBackup } from "../storage/repository";
import { ProfileModal } from "../features/Profile";
import { HoursEditor } from "../features/Hours";
import { Finance } from "../features/Finance";
import { Clients } from "../features/Clients";
import { Products } from "../features/Products";
import { SettingsPage } from "../features/Settings";
import { CloudIndicator, useActiveCloud } from "../features/CloudSync";
import { Taxes } from "../features/Taxes";
import { Dashboard } from "../features/Dashboard";
const NAV: { id: View; label: string; icon: typeof Clock3; group?: string }[] = [
  { id: "dashboard", label: "Resumen", icon: LayoutDashboard },
  { id: "hours", label: "Control de tiempo", icon: Clock3, group: "Trabajo" },
  { id: "tasks", label: "Tareas", icon: Target },
  { id: "calendar", label: "Agenda", icon: CalendarDays },
  { id: "projects", label: "Proyectos y presupuestos", icon: FolderKanban },
  { id: "clients", label: "Clientes", icon: Users, group: "Negocio" },
  { id: "products", label: "Productos y servicios", icon: Package },
  { id: "finance", label: "Facturación y gastos", icon: WalletCards, group: "Finanzas" },
  { id: "taxes", label: "Impuestos y tesorería", icon: CircleDollarSign },
  { id: "reports", label: "Informes", icon: PieChart },
  { id: "settings", label: "Ajustes", icon: Settings },
];

export function Shell({
  data: source,
  unsaved,
  setData,
  onExit,
  drive,
}: {
  data: AppData;
  unsaved: boolean;
  setData: (d: AppData, restore?: boolean) => Promise<boolean>;
  onExit: (stopSync?: () => void) => void;
  drive: DriveControls;
}) {
  const show = usePlanNotice();
  const cloud = useActiveCloud();
  const allow = useCreateGuard(source);
  const { notify, temporary } = usePlatform();
  const { printInvoice, downloadBackup } = useDocuments(source.preferences.currency);
  const [view, setView] = useState<View>("dashboard");
  const [mobile, setMobile] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [workAlert, setWorkAlert] = useState(false);
  const [stamp, tick] = useState(Date.now);
  const [message, setMessage] = useState("");
  const ticking = source.workday.running || source.bags.some((b) => b.running);
  const data = ticking ? clockSnapshot(source, Math.max(stamp, Date.now())) : source;
  const active = data.bags.find((b) => b.running) || data.bags.find((b) => b.paused);
  const exhausted = data.bags.find((b) => b.running && b.used >= b.total);
  const low = active?.running && active.total > 0 && active.used >= active.total * 0.8;
  const w = data.workday;
  const warn =
    w.running && !w.warningSent && w.targetSeconds - w.elapsed <= 1800 && w.elapsed < w.targetSeconds;
  useEffect(() => {
    if (!ticking) return;
    const refresh = () => tick(Date.now());
    const timer = setInterval(refresh, 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [ticking]);
  useEffect(() => {
    if (exhausted) {
      setData(changeClock(data, exhausted.id, "stop"));
      setMessage("Se ha agotado la bolsa " + exhausted.name + ". Sesión guardada.");
    } else if (warn) {
      setWorkAlert(true);
      setData({ ...data, workday: { ...w, warningSent: true } });
      notify("Quedan 30 minutos de jornada");
    }
  }, [exhausted?.id, warn, source]);
  useEffect(() => {
    if (low && active && !exhausted) setMessage("Queda un 20 % o menos en " + active.name + ".");
  }, [low, active?.id]);
  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(""), 6500);
    return () => clearTimeout(timeout);
  }, [message]);
  const [shortcut, setShortcut] = useState<Shortcut | null>(null);
  const [start, setStart] = useState<InvoiceStart>();
  const [bagClient, setBagClient] = useState("");
  const invoice = (value: InvoiceStart) => navigate("finance", "invoice", value);
  const [quick, setQuick] = useState(false);
  const [launch, setLaunch] = useState({ key: 0, kind: "" });
  const opener = useRef<HTMLElement | null>(null);
  const menu = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  function openMenu() {
    opener.current = document.activeElement as HTMLElement;
    setMobile(true);
  }
  function launchForm(next: View, kind: string, action: Shortcut | null = null) {
    setQuick(false);
    if (!navigate(next, action)) return;
    setLaunch((prev) => ({ key: prev.key + 1, kind }));
  }
  useLayoutEffect(() => {
    const media = matchMedia("(max-width:1000px)");
    const sync = () => {
      if (!media.matches) setMobile(false);
      menu.current!.inert = media.matches && !mobile;
      main.current!.inert = bottom.current!.inert = media.matches && mobile;
    };
    sync();
    media.addEventListener("change", sync);
    if (mobile) {
      menu.current?.querySelector<HTMLButtonElement>(".mobile-close")?.focus();
      document.body.classList.add("menu-open");
    } else if (opener.current) {
      opener.current.focus({ preventScroll: true });
      opener.current = null;
    }
    return () => {
      media.removeEventListener("change", sync);
      document.body.classList.remove("menu-open");
    };
  }, [mobile]);
  useEffect(() => {
    const active = NAV.find((n) => n.id === view);
    document.title = (active?.label || "Resumen") + " · Freelio";
    if (!document.querySelector("dialog[open]") && document.activeElement !== document.body)
      main.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [view]);
  function navigate(next: View, action: Shortcut | null = null, value?: InvoiceStart) {
    if (action === "invoice" && !access.billing) return show("billing");
    if (action === "client" && !allow("clients")) return;
    setLaunch((prev) => ({ ...prev, kind: "" }));
    setStart(value);
    setBagClient("");
    setShortcut(action);
    setView(next);
    setMobile(false);
    window.scrollTo(0, 0);
    return true;
  }
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) setMobile(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  return (
    <div className="workspace min-h-screen">
      <div className="grain" />
      <a className="skip-content" tabIndex={mobile ? -1 : 0} href="#content">
        Saltar al contenido
      </a>
      <aside id="main-menu" ref={menu} aria-label="Menú de Freelio" className={mobile ? "open" : ""}>
        <div className="side-brand">
          <img src="./brand/freelio-isotipo.png" alt="" />
          <b>FREELIO</b>
          <button className="mobile-close" aria-label="Cerrar menú" onClick={() => setMobile(false)}>
            <X size={18} />
          </button>
        </div>
        <button
          className="profile-chip"
          onClick={() => {
            setMobile(false);
            setProfileOpen(true);
          }}
        >
          {data.profile.avatar ? (
            <img src={data.profile.avatar} alt="Foto de perfil" />
          ) : (
            <div>{data.profile.name.charAt(0).toUpperCase()}</div>
          )}
          <span>
            <b>{data.profile.name}</b>
            <small>{data.profile.business} · editar</small>
          </span>
        </button>
        <nav aria-label="Principal">
          {NAV.map((n) => (
            <div key={n.id}>
              {n.group && <span>{n.group}</span>}
              <button
                aria-current={view === n.id ? "page" : undefined}
                className={view === n.id ? "active" : ""}
                onClick={() => navigate(n.id)}
              >
                <n.icon size={17} />
                {n.label}
                <ChevronRight size={14} />
              </button>
            </div>
          ))}
        </nav>
        <div className="side-foot">
            <CloudIndicator />
          <span className="save-state">
            <i className={!unsaved && (drive.state === "synced" || drive.state === "local") ? "saved" : ""} />
            {unsaved
              ? "Cambios sin guardar"
              : drive.state === "saving"
                ? "Sincronizando con Drive…"
                : drive.state === "synced"
                  ? access.sync
                    ? "Guardado en local y Drive"
                    : "Guardado local · Drive manual"
                  : drive.state === "offline"
                    ? "Guardado local · Drive sin conectar"
                    : drive.state === "conflict"
                      ? "Conflicto: Drive tiene cambios nuevos"
                      : drive.state === "error"
                        ? "Guardado local · error en Drive"
                          : temporary ? "Prueba temporal · Sin guardar" : "Cambios guardados en local"}
          </span>
          <button onClick={() => downloadBackup(data)}>
            <FileText size={15} /> Exportar copia
          </button>
          <label className="import-backup">
            <WalletCards size={15} /> Importar copia
            <input
              type="file"
              accept="application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const restored = decodeBackup(await file.text());
                  const reason = blockedChange(source, restored, access, true);
                  if (reason) return show(reason);
                  if (confirm("¿Sustituir los datos actuales por esta copia?" + (cloud ? " Se detendrá la sincronización con tu cuenta." : ""))) {
                    cloud?.stop();
                    if (
                      await setData(
                        {
                          ...restored,
                          preferences: {
                            ...restored.preferences,
                            syncMode: "local",
                            driveFileId: undefined,
                            driveModifiedTime: undefined,
                          },
                        },
                        true,
                      )
                    )
                      alert("Copia restaurada correctamente");
                  }
                } catch {
                  alert("El archivo no es una copia válida de Freelio");
                }
                e.target.value = "";
              }}
            />
          </label>
          <button onClick={() => onExit(cloud?.stop)}>
            <LogOut size={15} /> Eliminar datos locales
          </button>
        </div>
      </aside>
      {mobile && <div className="mobile-shade" onClick={() => setMobile(false)} />}
      <main id="content" tabIndex={-1} ref={main} className="workspace-main">
        <header>
          <button
            className="menu-btn"
            aria-label="Abrir menú"
            aria-controls="main-menu"
            aria-expanded={mobile}
            onClick={openMenu}
          >
            <Menu />
          </button>
          <div className="business-head">
            {data.profile.logo && <img src={data.profile.logo} alt="Logo de empresa" />}
            <span>
              <small>{data.profile.activity}</small>
              <b>{data.profile.business}</b>
            </span>
          </div>
          <div className="time-dock">
            {active && (
              <>
                <button
                  className="clock-link"
                  onClick={() => navigate("hours")}
                  title={active.name + " · " + active.client}
                >
                  <i className={active.running ? "live" : ""} />
                  <span>
                    {active.name} · {active.client}
                  </span>
                  <b>{active.running ? hms(active.used - (active.startedUsed ?? active.used)) : "Pausa"}</b>
                </button>
                <button
                  title={active.running ? "Pausar y guardar sesión" : "Reanudar contador"}
                  onClick={() => setData(changeClock(data, active.id, active.running ? "pause" : "start"))}
                >
                  {active.running ? <Pause /> : <Play />}
                </button>
                <button
                  title="Detener contador"
                  onClick={() => setData(changeClock(data, active.id, "stop"))}
                >
                  <Square />
                </button>
              </>
            )}
            {(!active || w.running || w.elapsed > 0) && (
              <button className="clock-link" title="Control de tiempo" onClick={() => navigate("hours")}>
                <Clock3 />
                {w.running || w.elapsed ? hms(w.elapsed) : "Tiempo"}
              </button>
            )}
            {!active && (w.running || w.elapsed > 0) && (
              <button
                title={w.running ? "Pausar jornada" : "Continuar jornada"}
                onClick={() => setData(toggleWorkday(data))}
              >
                {w.running ? <Pause /> : <Play />}
              </button>
            )}
          </div>
          <div className="today">
            <span>{new Date().toLocaleDateString("es-ES", { weekday: "long" })}</span>
            <b>{new Date().toLocaleDateString("es-ES", { day: "2-digit", month: "short" })}</b>
          </div>
        </header>
        {view === "dashboard" && (
          <Dashboard
            data={data}
            go={navigate}
            create={(action) => navigate(action === "client" ? "clients" : "finance", action)}
          />
        )}
        {view === "hours" && (
          <HoursEditor
            key={launch.key}
            createManual={launch.kind === "manual"}
            clientId={bagClient}
            createClient={() => navigate("clients", "client")}
            data={data}
            save={setData}
          />
        )}
        {view === "finance" && (
          <Finance
            key={launch.key}
            start={start}
            initial={shortcut === "client" ? null : shortcut}
            data={data}
            save={setData}
          />
        )}
        {view === "taxes" && <Taxes data={data} />}
        {view === "clients" && (
          <Clients
            key={launch.key}
            hours={(id) => {
              if (!allow("bags")) return;
              navigate("hours");
              setBagClient(id);
            }}
            invoice={invoice}
            create={shortcut === "client"}
            data={data}
            save={setData}
          />
        )}
        {view === "products" && <Products invoice={invoice} data={data} save={setData} />}
        {view === "projects" && (
          <Projects
            data={data}
            save={setData}
            invoice={(project) => invoice({ project })}
            print={(item) => printInvoice(item, data.profile)}
            showHours={() => navigate("hours")}
          />
        )}
        {view === "tasks" && (
          <Tasks key={launch.key} create={launch.kind === "task"} data={data} save={setData} />
        )}
        {view === "calendar" && (
          <Agenda
            key={launch.key}
            createEvent={launch.kind === "event"}
            data={data}
            save={setData}
            go={navigate}
          />
        )}
        {view === "reports" && <Reports data={data} go={navigate} />}
        {view === "settings" && <SettingsPage data={data} save={setData} drive={drive} />}
        {profileOpen && (
          <ProfileModal
            profile={data.profile}
            close={() => setProfileOpen(false)}
            save={(profile) => {
              setData({ ...data, profile });
              setProfileOpen(false);
            }}
          />
        )}
        {message && (
          <div className="time-toast" role="status">
            {message}
            <button aria-label="Cerrar aviso" onClick={() => setMessage("")}>
              <X />
            </button>
          </div>
        )}
        {workAlert && (
          <div className="workday-alert">
            <TimerReset />
            <div>
              <b>Tu jornada termina en 30 minutos</b>
              <span>Puedes continuar: el exceso quedará registrado como horas extra.</span>
            </div>
            <button aria-label="Cerrar aviso de jornada" onClick={() => setWorkAlert(false)}>
              <X />
            </button>
          </div>
        )}
      </main>
      <div role="navigation" ref={bottom} className="bottom-tabs" aria-label="Navegación rápida">
        <button
          aria-current={view === "dashboard" ? "page" : undefined}
          onClick={() => navigate("dashboard")}
        >
          <LayoutDashboard />
          Inicio
        </button>
        <button aria-current={view === "hours" ? "page" : undefined} onClick={() => navigate("hours")}>
          <Clock3 />
          Tiempo
        </button>
        <button
          className="open-quick"
          aria-label="Crear"
          aria-haspopup="dialog"
          onClick={() => setQuick(true)}
        >
          <Plus />
          Crear
        </button>
        <button aria-current={view === "tasks" ? "page" : undefined} onClick={() => navigate("tasks")}>
          <Target />
          Tareas
        </button>
        <button aria-expanded={mobile} aria-controls="main-menu" onClick={openMenu}>
          <Menu />
          Más
        </button>
      </div>
      {quick && (
        <Modal title="Crear" close={() => setQuick(false)}>
          <div className="quick-launch">
            <button onClick={() => launchForm("finance", "invoice", "invoice")}>
              <FileText />
              Factura
            </button>
            <button onClick={() => launchForm("finance", "expense", "expense")}>
              <Receipt />
              Gasto
            </button>
            <button onClick={() => launchForm("clients", "client", "client")}>
              <UserRound />
              Cliente
            </button>
            <button onClick={() => launchForm("tasks", "task")}>
              <Target />
              Tarea
            </button>
            <button onClick={() => launchForm("calendar", "event")}>
              <CalendarDays />
              Evento
            </button>
            <button onClick={() => launchForm("hours", "manual")}>
              <Clock3 />
              {data.bags.some((b) => !b.running && b.used < b.total)
                ? "Registro manual"
                : "Control de tiempo"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
