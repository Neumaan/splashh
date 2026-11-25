import { db } from "@saas/db";

export async function unscoped() {
  return db.select().from("anything");
}
