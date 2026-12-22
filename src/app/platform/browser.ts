import type { Platform } from "./contracts";
import { browserStorage } from "../storage/browserStorage";

export const browserPlatform: Platform = {
  storage: browserStorage(),
  download(filename, contents, mime) {
    const url = URL.createObjectURL(new Blob([contents], { type: mime }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  printPreview(html) {
    const w = window.open("", "_blank", "width=850,height=900");
    if (!w) {
      alert("Permite ventanas emergentes para imprimir o guardar el PDF.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  },
  requestNotifications() {
    if ("Notification" in window && Notification.permission === "default")
      void Notification.requestPermission();
  },
  notify(message) {
    if ("Notification" in window && Notification.permission === "granted") new Notification(message);
  },
  readAttachment(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(Error("No se pudo leer el archivo."));
      reader.readAsDataURL(file);
    });
  },
  async compressImage(file) {
    if (!file.type.startsWith("image/")) throw Error("Formato de imagen no válido");
    const img = new Image(),
      url = URL.createObjectURL(file);
    try {
      img.src = url;
      await img.decode();
      const scale = Math.min(1, 480 / Math.max(img.width, img.height)),
        canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("No se pudo procesar la imagen");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/webp", 0.82);
    } finally {
      URL.revokeObjectURL(url);
    }
  },
};
