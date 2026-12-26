import { describe, expect, it } from "vitest";

import { parseLinkMetadata } from "../../src/links/parse";

const BASE = new URL("https://example.com/articles/one");

describe("parseLinkMetadata", () => {
  it("prefers the Open Graph title over the document title", () => {
    const parsed = parseLinkMetadata(
      [
        "<html>",
        "<head>",
        '<meta property="og:title" content="  OG   title  ">',
        "<title>Document title</title>",
        "</head>",
        "</html>",
      ].join(""),
      BASE,
      300,
    );
    expect(parsed.title).toBe("OG title");
  });

  it("falls back to the sanitized document title when OG title is absent", () => {
    const parsed = parseLinkMetadata(
      "<html><head><title>\n  Hello\u0000   world\t</title></head></html>",
      BASE,
      300,
    );
    expect(parsed.title).toBe("Hello world");
  });

  it("falls back to the document title when OG title normalizes to empty", () => {
    const parsed = parseLinkMetadata(
      '<meta property="og:title" content="\u0000 "><title>Fallback</title>',
      BASE,
      300,
    );
    expect(parsed.title).toBe("Fallback");
  });

  it("truncates titles to the configured maximum", () => {
    const parsed = parseLinkMetadata(
      `<html><head><title>${"a".repeat(20)}</title></head></html>`,
      BASE,
      8,
    );
    expect(parsed.title).toBe("aaaaaaaa");
  });

  it("returns no title when neither source has text", () => {
    expect(
      parseLinkMetadata(
        '<html><head><meta property="og:title" content="  "></head></html>',
        BASE,
        300,
      ).title,
    ).toBeNull();
  });

  it("resolves a relative Open Graph image against the final response URL", () => {
    const parsed = parseLinkMetadata(
      [
        '<meta property="og:image" content="/images/cover.png">',
        '<link rel="icon" href="/favicon.ico">',
      ].join(""),
      BASE,
      300,
    );
    expect(parsed.imageUrl).toBe("https://example.com/images/cover.png");
  });

  it("resolves a favicon when no Open Graph image exists", () => {
    const parsed = parseLinkMetadata(
      '<link rel="apple-touch-icon" href="//cdn.example.com/icon.png">',
      BASE,
      300,
    );
    expect(parsed.imageUrl).toBe("https://cdn.example.com/icon.png");
  });

  it("accepts alternate Open Graph image meta forms and ignores markup", () => {
    const parsed = parseLinkMetadata(
      [
        '<meta name="og:image" content="https://cdn.example.com/a.png">',
        "<script>alert(1)</script>",
        "<style>body { color: red; }</style>",
      ].join(""),
      BASE,
      300,
    );
    expect(parsed).toStrictEqual({
      title: null,
      imageUrl: "https://cdn.example.com/a.png",
    });
  });

  it("falls back to the favicon when the Open Graph image is not usable", () => {
    const parsed = parseLinkMetadata(
      [
        '<meta property="og:image" content="javascript:alert(1)">',
        '<link rel="icon" href="/favicon.ico">',
      ].join(""),
      BASE,
      300,
    );
    expect(parsed.imageUrl).toBe("https://example.com/favicon.ico");
  });

  it("drops non-http(s) and malformed image URLs", () => {
    expect(
      parseLinkMetadata(
        '<meta property="og:image" content="javascript:alert(1)">',
        BASE,
        300,
      ).imageUrl,
    ).toBeNull();
    expect(
      parseLinkMetadata(
        '<meta property="og:image" content="http://[invalid">',
        BASE,
        300,
      ).imageUrl,
    ).toBeNull();
  });
});
