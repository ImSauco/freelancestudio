const { app, BrowserWindow, shell, ipcMain } = require("electron");
const path = require("node:path");

const { pathToFileURL } = require("node:url");
const { openWorkspace } = require("./database.cjs");
const devServerUrl = !app.isPackaged && process.env.VITE_DEV_SERVER_URL;
const entry = new URL(devServerUrl || pathToFileURL(path.join(__dirname, "..", "dist", "index.html"))).href;
let database;
let mainWindow;
function trusted(url) {
  return url.split("#")[0] === entry.split("#")[0];
}
let ledger;
const preproduction = process.env.FREELIO_AEAT_PRE === "1" && process.platform === "win32" && !devServerUrl;
const env = process.env;
const producer = preproduction ? {
  name:env.FREELIO_PRODUCER_NAME, nif:env.FREELIO_PRODUCER_NIF,
  systemId:env.FREELIO_SYSTEM_ID, installation:env.FREELIO_INSTALLATION, version:app.getVersion(),
} : undefined;
const schemas = path.join(__dirname, "schemas");
const fiscal = () => require("../dist/fiscal.cjs");
function records() {
  if (preproduction && (Object.values(producer).some(v=>!v?.trim()) ||
      !/^[A-F0-9]{40}$/i.test(env.FREELIO_PRE_CERT || "") ||
      !/^[A-Z0-9]{9}$/.test(env.FREELIO_PRE_ISSUER || ""))) throw Error("Falta configuración de preproducción.");
  const file = preproduction ? "fiscal-pre-aeat.sqlite" : "fiscal-pruebas.sqlite";
  ledger ??= fiscal().openLedger(path.join(app.getPath("userData"), file),schemas,undefined,producer);
  return ledger;
}
const actions = {
  environment: () => preproduction,
  submit: async issuer => {
    if (!preproduction || issuer !== env.FREELIO_PRE_ISSUER) throw Error("Emisor de pruebas no configurado.");
    await records().dispatch(issuer,async (soap,entry)=>{
      const {response} = await require("electron").dialog.showMessageBox(mainWindow,{
        type:"question",buttons:["Cancelar","Enviar a pruebas"],defaultId:0,cancelId:0,
        message:"¿Enviar este registro al entorno externo de pruebas de la AEAT?",
        detail:issuer+" · "+entry.invoice.number+" · "+entry.kind+"\nSe enviarán los datos fiscales del registro utilizando el certificado configurado.",
      });
      if (response !== 1) return null;
      return fiscal().postPreproduction(soap,entry,env.FREELIO_PRE_CERT,__dirname);
    });
    return records().list(issuer);
  },
  installed: () => require("./certificate.cjs").installed(),
  validate: xml => fiscal().validate(xml,schemas),
  list: issuer => records().list(issuer),
  append: (action,item,target) => records().append(action,item,target),
  simulate: async (issuer,status) => {
    if (preproduction) throw Error("Simulación desactivada en preproducción.");
    if (!["accepted","rejected","warning","retry"].includes(status)) throw Error("Resultado desconocido");
    await records().dispatch(issuer,async () => ({status,detail:"Simulación local"}));
    return records().list(issuer);
  },
};
for (const [action,run] of Object.entries(actions)) {
  ipcMain.handle("fiscal:"+action, (event,...args) => {
    const frame = event.senderFrame;
    if (!frame || event.sender !== mainWindow?.webContents || frame !== event.sender.mainFrame || !trusted(frame.url))
      throw Error("Invalid fiscal sender");
    return run(...args);
  });
}
app.on("will-quit", () => ledger?.close());
ipcMain.handle("certificate:inspect", (event, bytes) => {
  const frame = event.senderFrame;
  if (!frame || event.sender !== mainWindow?.webContents || frame !== event.sender.mainFrame || !trusted(frame.url))
    throw Error("Invalid certificate sender");
  return require("./certificate.cjs").inspectCertificate(bytes);
});
for (const action of ["read", "write", "migrate", "clear"]) {
  ipcMain.handle("workspace:" + action, (event, snapshot) => {
    const frame = event.senderFrame;
    if (!frame || event.sender !== mainWindow?.webContents || frame !== event.sender.mainFrame || !trusted(frame.url))
      throw Error("Invalid workspace sender");
    database ??= openWorkspace(path.join(app.getPath("userData"), "freelio.sqlite"));
    return database[action](snapshot);
  });
}
app.on("will-quit", () => database?.close());

function createWindow() {
  const window = new BrowserWindow({
    title: "Freelio",
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#6656c9",
    icon: path.join(__dirname, "..", "public", "brand", "freelio-isotipo.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow = window;
  // Distinguish our desktop shell from other Electron-based browsers even if preload fails.
  window.webContents.setUserAgent(window.webContents.getUserAgent() + " FreelioDesktop/1");
  window.once("ready-to-show", () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    const allowed = trusted(url);
    if (!allowed) event.preventDefault();
  });

  if (devServerUrl) {
    void window.loadURL(devServerUrl);
  } else {
    void window.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
