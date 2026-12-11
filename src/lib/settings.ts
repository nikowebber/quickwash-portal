import { cache } from "react";
import { db } from "./db";

// One read per request (layout and page share it). The row is only created the first time.
export const getSettings = cache(async () =>
  (await db.settings.findUnique({ where: { id: 1 } })) ?? db.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }));
