import { expectTypeOf } from "expect-type";
import { describe, expect, it } from "vitest";

import {
  embedBlockHandoff,
  embedBlockHandoffSchema,
  musicShareUrlSchema,
  parseProviderShareUrl,
  videoShareUrlSchema,
  type BlockPublish,
  type ProviderEmbed,
  type ProviderEmbedKind,
  type ProviderEmbedProviderId,
} from "../index";

/**
 * Table-driven provider URL fixtures (D236, T06.07). Parser acceptance is
 * independent of whether a provider actually permits playback in a given
 * environment; provider-restricted playback stays a separate concern.
 */

interface ValidFixture {
  readonly name: string;
  readonly kind: ProviderEmbedKind;
  readonly input: string;
  readonly provider: ProviderEmbedProviderId;
  readonly canonicalUrl: string;
  readonly embedUrl: string;
}

const YOUTUBE_ID = "dQw4w9WgXcQ";
const SPOTIFY_ID = "4cOdK2wGLETKBW3PvgPWqT";

const VALID_URLS: readonly ValidFixture[] = [
  {
    name: "YouTube watch link",
    kind: "video",
    input: `https://www.youtube.com/watch?v=${YOUTUBE_ID}`,
    provider: "youtube",
    canonicalUrl: `https://www.youtube.com/watch?v=${YOUTUBE_ID}`,
    embedUrl: `https://www.youtube.com/embed/${YOUTUBE_ID}`,
  },
  {
    name: "YouTube watch link strips playlist and tracking before deriving embed",
    kind: "video",
    input: `https://www.youtube.com/watch?v=${YOUTUBE_ID}&list=PL123&si=tracking&utm_source=share`,
    provider: "youtube",
    canonicalUrl: `https://www.youtube.com/watch?v=${YOUTUBE_ID}`,
    embedUrl: `https://www.youtube.com/embed/${YOUTUBE_ID}`,
  },
  {
    name: "YouTube mobile watch link canonicalizes host",
    kind: "video",
    input: `https://m.youtube.com/watch?v=${YOUTUBE_ID}`,
    provider: "youtube",
    canonicalUrl: `https://www.youtube.com/watch?v=${YOUTUBE_ID}`,
    embedUrl: `https://www.youtube.com/embed/${YOUTUBE_ID}`,
  },
  {
    name: "YouTube short link with tracking query",
    kind: "video",
    input: `https://youtu.be/${YOUTUBE_ID}?si=abc&utm_medium=clipboard`,
    provider: "youtube",
    canonicalUrl: `https://www.youtube.com/watch?v=${YOUTUBE_ID}`,
    embedUrl: `https://www.youtube.com/embed/${YOUTUBE_ID}`,
  },
  {
    name: "YouTube Shorts link",
    kind: "video",
    input: `https://www.youtube.com/shorts/${YOUTUBE_ID}?feature=share`,
    provider: "youtube",
    canonicalUrl: `https://www.youtube.com/watch?v=${YOUTUBE_ID}`,
    embedUrl: `https://www.youtube.com/embed/${YOUTUBE_ID}`,
  },
  {
    name: "Vimeo public video",
    kind: "video",
    input: "https://vimeo.com/76979871",
    provider: "vimeo",
    canonicalUrl: "https://vimeo.com/76979871",
    embedUrl: "https://player.vimeo.com/video/76979871",
  },
  {
    name: "Vimeo unlisted video keeps privacy hash from path",
    kind: "video",
    input: "https://vimeo.com/76979871/abc123?utm_source=share",
    provider: "vimeo",
    canonicalUrl: "https://vimeo.com/76979871?h=abc123",
    embedUrl: "https://player.vimeo.com/video/76979871?h=abc123",
  },
  {
    name: "Vimeo unlisted video keeps privacy hash from query",
    kind: "video",
    input: "https://www.vimeo.com/76979871?h=abc123&si=1",
    provider: "vimeo",
    canonicalUrl: "https://vimeo.com/76979871?h=abc123",
    embedUrl: "https://player.vimeo.com/video/76979871?h=abc123",
  },
  {
    name: "Vimeo unlisted video accepts matching path and query hashes",
    kind: "video",
    input: "https://vimeo.com/76979871/abc123?h=abc123",
    provider: "vimeo",
    canonicalUrl: "https://vimeo.com/76979871?h=abc123",
    embedUrl: "https://player.vimeo.com/video/76979871?h=abc123",
  },
  {
    name: "Spotify track",
    kind: "music",
    input: `https://open.spotify.com/track/${SPOTIFY_ID}`,
    provider: "spotify",
    canonicalUrl: `https://open.spotify.com/track/${SPOTIFY_ID}`,
    embedUrl: `https://open.spotify.com/embed/track/${SPOTIFY_ID}`,
  },
  {
    name: "Spotify localized album link strips locale and tracking",
    kind: "music",
    input: `https://open.spotify.com/intl-pt/album/${SPOTIFY_ID}?si=abc`,
    provider: "spotify",
    canonicalUrl: `https://open.spotify.com/album/${SPOTIFY_ID}`,
    embedUrl: `https://open.spotify.com/embed/album/${SPOTIFY_ID}`,
  },
  {
    name: "Spotify playlist",
    kind: "music",
    input: `https://open.spotify.com/playlist/${SPOTIFY_ID}?si=abc`,
    provider: "spotify",
    canonicalUrl: `https://open.spotify.com/playlist/${SPOTIFY_ID}`,
    embedUrl: `https://open.spotify.com/embed/playlist/${SPOTIFY_ID}`,
  },
  {
    name: "Spotify artist",
    kind: "music",
    input: `https://open.spotify.com/intl-en-US/artist/${SPOTIFY_ID}`,
    provider: "spotify",
    canonicalUrl: `https://open.spotify.com/artist/${SPOTIFY_ID}`,
    embedUrl: `https://open.spotify.com/embed/artist/${SPOTIFY_ID}`,
  },
  {
    name: "Apple Music album",
    kind: "music",
    input: "https://music.apple.com/us/album/some-album/1440857781?uo=4",
    provider: "apple-music",
    canonicalUrl: "https://music.apple.com/us/album/some-album/1440857781",
    embedUrl: "https://embed.music.apple.com/us/album/some-album/1440857781",
  },
  {
    name: "Apple Music album keeps track selector and strips other query",
    kind: "music",
    input:
      "https://music.apple.com/us/album/some-album/1440857781?i=1440857782&uo=4&utm_source=x",
    provider: "apple-music",
    canonicalUrl:
      "https://music.apple.com/us/album/some-album/1440857781?i=1440857782",
    embedUrl:
      "https://embed.music.apple.com/us/album/some-album/1440857781?i=1440857782",
  },
  {
    name: "Apple Music song drops unrelated track selector",
    kind: "music",
    input: "https://music.apple.com/gb/song/some-song/1440857783?i=999&uo=4",
    provider: "apple-music",
    canonicalUrl: "https://music.apple.com/gb/song/some-song/1440857783",
    embedUrl: "https://embed.music.apple.com/gb/song/some-song/1440857783",
  },
  {
    name: "Apple Music playlist",
    kind: "music",
    input: "https://music.apple.com/us/playlist/some-list/pl.u-abc123?i=1&uo=4",
    provider: "apple-music",
    canonicalUrl: "https://music.apple.com/us/playlist/some-list/pl.u-abc123",
    embedUrl: "https://embed.music.apple.com/us/playlist/some-list/pl.u-abc123",
  },
  {
    name: "SoundCloud track permalink strips tracking",
    kind: "music",
    input:
      "https://soundcloud.com/artist/track-name?si=abc&utm_source=clipboard",
    provider: "soundcloud",
    canonicalUrl: "https://soundcloud.com/artist/track-name",
    embedUrl:
      "https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fartist%2Ftrack-name",
  },
  {
    name: "SoundCloud playlist canonicalizes www host",
    kind: "music",
    input: "https://www.soundcloud.com/artist/sets/playlist-name?si=abc",
    provider: "soundcloud",
    canonicalUrl: "https://soundcloud.com/artist/sets/playlist-name",
    embedUrl:
      "https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fartist%2Fsets%2Fplaylist-name",
  },
];

interface InvalidFixture {
  readonly name: string;
  readonly kind: ProviderEmbedKind;
  readonly input: string;
}

const LONG_URL = `https://www.youtube.com/watch?v=${YOUTUBE_ID}&x=${"a".repeat(2048)}`;

const INVALID_URLS: readonly InvalidFixture[] = [
  { name: "empty value", kind: "video", input: "" },
  { name: "not a URL", kind: "video", input: "not a url" },
  {
    name: "raw iframe HTML",
    kind: "video",
    input: `<iframe src="https://www.youtube.com/embed/${YOUTUBE_ID}"></iframe>`,
  },
  {
    name: "non-HTTPS URL",
    kind: "video",
    input: `http://www.youtube.com/watch?v=${YOUTUBE_ID}`,
  },
  {
    name: "embedded credentials",
    kind: "video",
    input: `https://user:pass@www.youtube.com/watch?v=${YOUTUBE_ID}`,
  },
  {
    name: "explicit port",
    kind: "video",
    input: `https://www.youtube.com:443/watch?v=${YOUTUBE_ID}`,
  },
  {
    name: "URL fragment",
    kind: "video",
    input: `https://www.youtube.com/watch?v=${YOUTUBE_ID}#t=10`,
  },
  {
    name: "leading whitespace",
    kind: "video",
    input: ` https://www.youtube.com/watch?v=${YOUTUBE_ID}`,
  },
  {
    name: "trailing whitespace",
    kind: "video",
    input: `https://www.youtube.com/watch?v=${YOUTUBE_ID} `,
  },
  { name: "over maximum length", kind: "video", input: LONG_URL },
  {
    name: "unsupported host",
    kind: "video",
    input: `https://youtube.example/watch?v=${YOUTUBE_ID}`,
  },
  {
    name: "no-cookie embed host",
    kind: "video",
    input: `https://www.youtube-nocookie.com/embed/${YOUTUBE_ID}`,
  },
  {
    name: "already an embed URL",
    kind: "video",
    input: `https://www.youtube.com/embed/${YOUTUBE_ID}`,
  },
  {
    name: "YouTube short video ID",
    kind: "video",
    input: "https://www.youtube.com/watch?v=01980200",
  },
  {
    name: "YouTube long video ID",
    kind: "video",
    input: "https://www.youtube.com/watch?v=dQw4w9WgXcQ1",
  },
  {
    name: "YouTube watch without v",
    kind: "video",
    input: "https://www.youtube.com/watch?list=PL123",
  },
  {
    name: "YouTube duplicate v parameter",
    kind: "video",
    input: `https://www.youtube.com/watch?v=${YOUTUBE_ID}&v=${YOUTUBE_ID}`,
  },
  {
    name: "YouTube live path",
    kind: "video",
    input: `https://www.youtube.com/live/${YOUTUBE_ID}`,
  },
  {
    name: "YouTube playlist path",
    kind: "video",
    input: "https://www.youtube.com/playlist?list=PL123",
  },
  {
    name: "youtu.be with extra path",
    kind: "video",
    input: `https://youtu.be/${YOUTUBE_ID}/extra`,
  },
  {
    name: "Vimeo channel path",
    kind: "video",
    input: "https://vimeo.com/channels/staffpicks/76979871",
  },
  {
    name: "Vimeo non-numeric ID",
    kind: "video",
    input: "https://vimeo.com/not-a-number",
  },
  {
    name: "Vimeo hash with invalid characters",
    kind: "video",
    input: "https://vimeo.com/76979871/abc-def",
  },
  {
    name: "Vimeo duplicate h parameter",
    kind: "video",
    input: "https://vimeo.com/76979871?h=abc123&h=def456",
  },
  {
    name: "Vimeo mismatched path and query hashes",
    kind: "video",
    input: "https://vimeo.com/76979871/abc123?h=def456",
  },
  {
    name: "Spotify short ID",
    kind: "music",
    input: "https://open.spotify.com/track/01980200",
  },
  {
    name: "Spotify unsupported episode type",
    kind: "music",
    input: `https://open.spotify.com/episode/${SPOTIFY_ID}`,
  },
  {
    name: "Spotify already an embed URL",
    kind: "music",
    input: `https://open.spotify.com/embed/track/${SPOTIFY_ID}`,
  },
  {
    name: "Spotify legacy user playlist path",
    kind: "music",
    input: `https://open.spotify.com/user/asha/playlist/${SPOTIFY_ID}`,
  },
  {
    name: "Spotify non-HTTPS URL",
    kind: "music",
    input: `http://open.spotify.com/track/${SPOTIFY_ID}`,
  },
  {
    name: "Apple Music missing item ID",
    kind: "music",
    input: "https://music.apple.com/us/album/some-album",
  },
  {
    name: "Apple Music non-numeric album ID",
    kind: "music",
    input: "https://music.apple.com/us/album/some-album/notnumeric",
  },
  {
    name: "Apple Music album duplicate selector",
    kind: "music",
    input: "https://music.apple.com/us/album/some-album/1440857781?i=1&i=2",
  },
  {
    name: "Apple Music non-numeric selector",
    kind: "music",
    input: "https://music.apple.com/us/album/some-album/1440857781?i=track",
  },
  {
    name: "Apple Music playlist malformed ID",
    kind: "music",
    input: "https://music.apple.com/us/playlist/some-list/1440857781",
  },
  {
    name: "Apple Music extra path segment",
    kind: "music",
    input: "https://music.apple.com/us/album/some-album/1440857781/extra",
  },
  {
    name: "Apple Music legacy host",
    kind: "music",
    input: "https://itunes.apple.com/us/album/some-album/1440857781",
  },
  {
    name: "SoundCloud reserved first segment",
    kind: "music",
    input: "https://soundcloud.com/tracks/track-name",
  },
  {
    name: "SoundCloud profile path without a track",
    kind: "music",
    input: "https://soundcloud.com/artist",
  },
  {
    name: "SoundCloud reserved track segment",
    kind: "music",
    input: "https://soundcloud.com/artist/tracks",
  },
  {
    name: "SoundCloud non-set three-segment path",
    kind: "music",
    input: "https://soundcloud.com/artist/other/playlist-name",
  },
  {
    name: "SoundCloud extra playlist segment",
    kind: "music",
    input: "https://soundcloud.com/artist/sets/playlist-name/extra",
  },
  {
    name: "SoundCloud short share host",
    kind: "music",
    input: "https://on.soundcloud.com/abc123",
  },
  {
    name: "SoundCloud invalid segment characters",
    kind: "music",
    input: "https://soundcloud.com/artist/track%20name",
  },
  {
    name: "music URL supplied to video parser",
    kind: "video",
    input: "https://open.spotify.com/track/0198030012345678901234",
  },
  {
    name: "video URL supplied to music parser",
    kind: "music",
    input: `https://www.youtube.com/watch?v=${YOUTUBE_ID}`,
  },
];

describe("parseProviderShareUrl — accepted share URLs (D236)", () => {
  it.each(VALID_URLS)(
    "$name",
    ({ kind, input, provider, canonicalUrl, embedUrl }) => {
      const parsed = parseProviderShareUrl(input, kind);
      expect(parsed).toStrictEqual({
        kind,
        provider,
        canonicalUrl,
        embedUrl,
      });
    },
  );

  it("derives the same result without an expected kind", () => {
    for (const fixture of VALID_URLS) {
      expect(parseProviderShareUrl(fixture.input)).toStrictEqual(
        parseProviderShareUrl(fixture.input, fixture.kind),
      );
    }
  });

  it("derives official embed URLs on the configured embed origins only", () => {
    for (const fixture of VALID_URLS) {
      const parsed = parseProviderShareUrl(fixture.input, fixture.kind);
      expect(parsed).toBeDefined();
      if (parsed === undefined) {
        continue;
      }
      const embed = new URL(parsed.embedUrl);
      expect(embed.protocol).toBe("https:");
      expect(embed.origin).toBe(
        fixture.provider === "vimeo"
          ? "https://player.vimeo.com"
          : fixture.provider === "apple-music"
            ? "https://embed.music.apple.com"
            : fixture.provider === "soundcloud"
              ? "https://w.soundcloud.com"
              : fixture.provider === "spotify"
                ? "https://open.spotify.com"
                : "https://www.youtube.com",
      );
    }
  });

  it("accepts a URL at exactly the maximum destination length", () => {
    const base = `https://www.youtube.com/watch?v=${YOUTUBE_ID}&x=`;
    const atLimit = `${base}${"a".repeat(2048 - base.length)}`;
    expect(atLimit).toHaveLength(2048);
    expect(parseProviderShareUrl(atLimit, "video")?.provider).toBe("youtube");
    expect(parseProviderShareUrl(`${atLimit}a`, "video")).toBeUndefined();
  });

  it("rejects repeated unknown tracking parameters without breaking derivation", () => {
    expect(
      parseProviderShareUrl(
        `https://www.youtube.com/watch?v=${YOUTUBE_ID}&utm_source=a&utm_source=b`,
        "video",
      )?.embedUrl,
    ).toBe(`https://www.youtube.com/embed/${YOUTUBE_ID}`);
  });
});

describe("parseProviderShareUrl — rejected share URLs (D236)", () => {
  it.each(INVALID_URLS)("$name", ({ kind, input }) => {
    expect(parseProviderShareUrl(input, kind)).toBeUndefined();
  });

  it("rejects every unsupported value without an expected kind", () => {
    const mismatchedKinds = new Set([
      "music URL supplied to video parser",
      "video URL supplied to music parser",
    ]);
    for (const fixture of INVALID_URLS) {
      if (mismatchedKinds.has(fixture.name)) {
        continue;
      }
      expect(parseProviderShareUrl(fixture.input)).toBeUndefined();
    }
  });
});

describe("provider share URL schemas (D236)", () => {
  it.each(VALID_URLS.filter((fixture) => fixture.kind === "video"))(
    "accepts video fixture $name",
    ({ input }) => {
      expect(videoShareUrlSchema.safeParse(input).success).toBe(true);
    },
  );

  it.each(VALID_URLS.filter((fixture) => fixture.kind === "music"))(
    "accepts music fixture $name",
    ({ input }) => {
      expect(musicShareUrlSchema.safeParse(input).success).toBe(true);
    },
  );

  it.each(INVALID_URLS.filter((fixture) => fixture.kind === "video"))(
    "rejects invalid video fixture $name",
    ({ input }) => {
      const result = videoShareUrlSchema.safeParse(input);
      expect(result.success).toBe(false);
    },
  );

  it.each(INVALID_URLS.filter((fixture) => fixture.kind === "music"))(
    "rejects invalid music fixture $name",
    ({ input }) => {
      const result = musicShareUrlSchema.safeParse(input);
      expect(result.success).toBe(false);
    },
  );

  it("reports a field error message for an unsupported path", () => {
    const result = videoShareUrlSchema.safeParse(
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "url must be a supported YouTube or Vimeo share link",
      );
    }
    const musicResult = musicShareUrlSchema.safeParse(
      "https://open.spotify.com/episode/4cOdK2wGLETKBW3PvgPWqT",
    );
    expect(musicResult.success).toBe(false);
    if (!musicResult.success) {
      expect(musicResult.error.issues[0]?.message).toBe(
        "url must be a supported Spotify, Apple Music or SoundCloud share link",
      );
    }
  });

  it("enforces the destination length bound before parsing", () => {
    expect(videoShareUrlSchema.safeParse(LONG_URL).success).toBe(false);
  });
});

describe("typed provider embed surface", () => {
  it("pins the closed provider and kind unions", () => {
    expectTypeOf<ProviderEmbedKind>().toEqualTypeOf<"video" | "music">();
    expectTypeOf<ProviderEmbedProviderId>().toEqualTypeOf<
      "youtube" | "vimeo" | "spotify" | "apple-music" | "soundcloud"
    >();
    expectTypeOf<ProviderEmbed>().toMatchTypeOf<{
      readonly kind: ProviderEmbedKind;
      readonly provider: ProviderEmbedProviderId;
      readonly canonicalUrl: string;
      readonly embedUrl: string;
    }>();
  });
});

interface EmbedBlockOptions {
  readonly id?: string;
  readonly type?: "video" | "music";
  readonly url: string;
}

function embedBlock(options: EmbedBlockOptions): BlockPublish {
  return {
    id: options.id ?? "01980200-0000-7000-8000-000000000007",
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: options.type ?? "video",
    data: { url: options.url },
  };
}

type EmbedPublishBlock = Extract<BlockPublish, { type: "video" | "music" }>;

function embedPublishBlock(
  url: string,
  type: "video" | "music",
): EmbedPublishBlock {
  const block = embedBlock({ url, type });
  if (block.type !== "video" && block.type !== "music") {
    throw new Error("expected an embed block");
  }
  return block;
}

describe("embedBlockHandoff (D20, D224, D236, T06.07)", () => {
  it("derives the public host handoff without any provider request", () => {
    const handoff = embedBlockHandoff(
      embedPublishBlock(
        "https://youtu.be/dQw4w9WgXcQ?si=tracking&list=PL123",
        "video",
      ),
    );
    expect(handoff).toStrictEqual({
      kind: "video",
      blockId: "01980200-0000-7000-8000-000000000007",
      provider: "youtube",
      canonicalUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      embedUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
      frameOrigin: "https://www.youtube.com",
      activation: "visitor-action-and-consent",
      networkBeforeActivation: "none",
    });
    expect(embedBlockHandoffSchema.safeParse(handoff).success).toBe(true);
  });

  it("preserves the Apple track selector and scopes the frame origin", () => {
    const handoff = embedBlockHandoff(
      embedPublishBlock(
        "https://music.apple.com/us/album/some-album/1440857781?i=1440857782&uo=4",
        "music",
      ),
    );
    expect(handoff.provider).toBe("apple-music");
    expect(handoff.canonicalUrl).toBe(
      "https://music.apple.com/us/album/some-album/1440857781?i=1440857782",
    );
    expect(handoff.embedUrl).toBe(
      "https://embed.music.apple.com/us/album/some-album/1440857781?i=1440857782",
    );
    expect(handoff.frameOrigin).toBe("https://embed.music.apple.com");
    expect(handoff.activation).toBe("visitor-action-and-consent");
    expect(handoff.networkBeforeActivation).toBe("none");
  });

  it("throws a RangeError for an invalid share URL passed past the contract", () => {
    const invalid = embedPublishBlock(
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
      "video",
    );
    expect(() => embedBlockHandoff(invalid)).toThrow(RangeError);
  });

  it("rejects schema-invalid, mismatched, or expanded handoffs", () => {
    const valid = embedBlockHandoff(
      embedPublishBlock(
        `https://www.youtube.com/watch?v=${YOUTUBE_ID}`,
        "video",
      ),
    );
    expect(embedBlockHandoffSchema.safeParse(valid).success).toBe(true);

    const tampered = [
      { ...valid, blockId: "not-a-uuid" },
      { ...valid, kind: "music" as const },
      { ...valid, provider: "vimeo" as const },
      { ...valid, embedUrl: "https://www.youtube.com/embed/other" },
      { ...valid, frameOrigin: "https://player.vimeo.com" },
      {
        ...valid,
        canonicalUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
      },
      { ...valid, activation: "automatic" },
      { ...valid, networkBeforeActivation: "eager" },
      { ...valid, extra: true },
    ];
    for (const candidate of tampered) {
      expect(embedBlockHandoffSchema.safeParse(candidate).success).toBe(false);
    }
  });

  it("pins the handoff type surface", () => {
    expectTypeOf<ReturnType<typeof embedBlockHandoff>>().toMatchTypeOf<{
      readonly kind: ProviderEmbedKind;
      readonly blockId: string;
      readonly provider: ProviderEmbedProviderId;
      readonly canonicalUrl: string;
      readonly embedUrl: string;
      readonly frameOrigin: string;
      readonly activation: "visitor-action-and-consent";
      readonly networkBeforeActivation: "none";
    }>();
  });
});
