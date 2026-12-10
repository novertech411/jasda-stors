import { z } from "zod";

export const salesToken = z.string().regex(/^[0-9a-f]{48}$/);
export const salesPin = z.string().regex(/^\d{6}$/, "Enter exactly 6 digits.");
export const salesLinkId = z.string().uuid();
