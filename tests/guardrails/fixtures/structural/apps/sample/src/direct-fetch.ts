export async function load(): Promise<Response> {
  return fetch("https://example.com/data");
}
