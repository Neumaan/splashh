const database = {
  insert: (table: string) => table,
};

/** A line break between the receiver and the method must not evade the rule. */
export function wrapped() {
  return database
    .insert("anything");
}
