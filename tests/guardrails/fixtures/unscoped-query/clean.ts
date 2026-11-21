export async function listPages(
  db: { select: (table: string) => { whereOwner: (id: string) => Promise<unknown[]> } },
  ownerId: string,
): Promise<unknown[]> {
  return db.select("fixture_pages").whereOwner(ownerId);
}
