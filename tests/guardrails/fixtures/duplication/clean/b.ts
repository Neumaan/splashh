export function describePage(page: { slug: string; title: string }): string {
  return `${page.slug}:${page.title}`;
}
