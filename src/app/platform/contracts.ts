import type { WorkspaceStorage } from "../storage/repository";
export interface Platform {
  temporary?: boolean;
  storage: WorkspaceStorage;
  download: (filename: string, contents: string, mime: string) => void;
  printPreview: (html: string) => void;
  requestNotifications: () => void;
  notify: (message: string) => void;
  compressImage: (file: File) => Promise<string>;
  readAttachment: (file: File) => Promise<string>;
}
