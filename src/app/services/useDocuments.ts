import { usePlatform } from "../platform";
import { serializeBackup } from "../dataModel";
import type { AppData, MoneyItem, Profile } from "../types";
import { today } from "../format";
import { invoiceHtml } from "./invoiceHtml";
export function useDocuments(currency: string) {
  const platform = usePlatform();
  return {
    printInvoice: (item: MoneyItem, profile: Profile) =>
      platform.printPreview(invoiceHtml(item, profile, false, currency)),
    downloadBackup: (data: AppData) =>
      platform.download("freelio-copia-" + today() + ".json", serializeBackup(data), "application/json"),
  };
}
