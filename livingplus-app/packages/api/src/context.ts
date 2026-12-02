import type { Session } from "@livingplus-app/auth";
import type { Database } from "@livingplus-app/db";

export type Context = {
  session: Session | null;
  db: Database;
};
