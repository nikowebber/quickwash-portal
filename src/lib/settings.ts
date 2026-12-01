import { db } from "./db";

export const getSettings = () => db.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
