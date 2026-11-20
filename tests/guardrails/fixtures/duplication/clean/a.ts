export function describeOwner(owner: { id: string; name: string }): string {
  return `${owner.id}:${owner.name}`;
}
