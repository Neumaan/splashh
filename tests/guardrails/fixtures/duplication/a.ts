export function describeRecord(record: {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  ownerId: string;
}): {
  key: string;
  label: string;
  created: string;
  updated: string;
  owner: string;
} {
  return {
    key: record.id,
    label: record.title,
    created: record.createdAt.toISOString(),
    updated: record.updatedAt.toISOString(),
    owner: record.ownerId,
  };
}
