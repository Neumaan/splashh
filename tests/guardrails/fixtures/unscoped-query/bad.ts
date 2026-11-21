export async function listPages(db: {
  select: (table: string) => Promise<unknown[]>;
}): Promise<unknown[]> {
  // A query against the fixture table with no owner filter.
  return db.select("fixture_pages");
}
