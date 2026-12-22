const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("freelioFiscal", {
  environment: () => ipcRenderer.invoke("fiscal:environment"),
  submit: issuer => ipcRenderer.invoke("fiscal:submit",issuer),
  list: issuer => ipcRenderer.invoke("fiscal:list",issuer),
  append: (action,item,target) => ipcRenderer.invoke("fiscal:append",action,item,target),
  validate: xml => ipcRenderer.invoke("fiscal:validate",xml),
  simulate: (issuer,result) => ipcRenderer.invoke("fiscal:simulate",issuer,result),
  installed: () => ipcRenderer.invoke("fiscal:installed"),
});
contextBridge.exposeInMainWorld("freelioCertificate", {
  inspect: bytes => ipcRenderer.invoke("certificate:inspect", bytes),
});
contextBridge.exposeInMainWorld("freelioStorage", {
  read: () => ipcRenderer.invoke("workspace:read"),
  migrate: snapshot => ipcRenderer.invoke("workspace:migrate", snapshot),
  write: snapshot => ipcRenderer.invoke("workspace:write", snapshot),
  clear: () => ipcRenderer.invoke("workspace:clear"),
});
