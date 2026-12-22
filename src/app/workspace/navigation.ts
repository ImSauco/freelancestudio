import type { Client, Project, Product } from "../types";
export type InvoiceStart = { project?: Project; client?: Client; product?: Product };
export type Shortcut = "invoice" | "expense" | "client";
