export function ignore(): void {
  try {
    JSON.parse("{}");
  } catch (error) {}
}
