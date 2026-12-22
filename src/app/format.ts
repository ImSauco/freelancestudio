export const moneyFormatter =
  (defaultCurrency: string) =>
  (n: number, currency = defaultCurrency) =>
    new Intl.NumberFormat("es-ES", { style: "currency", currency: currency || defaultCurrency }).format(n);
export const hms = (n: number) =>
  [Math.floor(n / 3600), Math.floor((n % 3600) / 60), n % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
export const editableNumber = (n: number) => (n === 0 ? "" : n);
export const today = () => new Date().toISOString().slice(0, 10);
