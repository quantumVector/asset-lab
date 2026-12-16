import { z } from "zod";

export const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
export const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const version = z.string().regex(/^v(?!000$)\d{3}$/);
