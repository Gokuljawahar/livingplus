import { createAuth } from "@livingplus-app/auth";
import { createDb } from "@livingplus-app/db";

import { ENV, desktopOrigins } from "./env.server";

export const db = createDb(ENV);
export const auth = createAuth(ENV, db, desktopOrigins);
