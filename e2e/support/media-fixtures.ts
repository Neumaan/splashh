// Generated media fixture bytes for Playwright image-media flows (T06.11, D238).
// Real small JPEG/PNG/WebP/AVIF files (still, GPS-tagged, animated and malformed)
// are kept as base64 so the root e2e package needs no image codec.

const stillPngBase64 =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAfUlEQVRoge2SAQkAURSDFsKwF9YwF2M8/sAAOhY+T5O6AQuwviK7kHdJ3YAFWF+RXci7pG7AAqyvyC7kXVI3YAHWV2QX8i6pG7AA6yuyC3mX1A1YgPUV2YW8S+oGLMD6iuxC3iV1AxZgfUV2Ie+SugELsL4iu5B3Sd2AxwN+qKPg8ZRZUbsAAAAASUVORK5CYII=";

const stillWebpBase64 =
  "UklGRlAAAABXRUJQVlA4IEQAAADQAwCdASpAADAAPm02mEkkIyKhIqgAgA2JZwB2APwAACo0xjh8GYAA/uuOX//6TZ5BnyDPz9///n5nduL9rQrXUIAAAA==";

const stillAvifBase64 =
  "AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAAA+gABAAAAAAAAACUAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABhdjAxAAAAAA5waXRtAAAAAAABAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAEAAAAAwAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAtbWRhdBIACgk4FX+9pAQ0GkAyFhlCYwTAADQAAJfK4Kr4gMAWySrkmrw=";

const gpsJpegBase64 =
  "/9j/4QDmRXhpZgAASUkqAAgAAAAJAAIABwAAAAAAAAAAAAQABwAAAAAAAAAAABIBAwABAAAAAQAAABoBBQABAAAAegAAABsBBQABAAAAggAAACgBAwABAAAAAgAAADsBAgAFAAAAigAAABMCAwABAAAAAQAAAGmHBAABAAAAkAAAAAAAAAA4YwAA6AMAADhjAADoAwAAQXNoYQAABgAAkAcABAAAADAyMTABkQcABAAAAAECAwAAoAcABAAAADAxMDABoAMAAQAAAP//AAACoAQAAQAAAHgAAAADoAQAAQAAAFAAAAAAAAAA/9sAQwAGBAUGBQQGBgUGBwcGCAoQCgoJCQoUDg8MEBcUGBgXFBYWGh0lHxobIxwWFiAsICMmJykqKRkfLTAtKDAlKCko/9sAQwEHBwcKCAoTCgoTKBoWGigoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgo/8AAEQgAUAB4AwEiAAIRAQMRAf/EABUAAQEAAAAAAAAAAAAAAAAAAAAH/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/EABYBAQEBAAAAAAAAAAAAAAAAAAAGB//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJ0A0JMgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/Z";

const animatedWebpBase64 =
  "UklGRtIAAABXRUJQVlA4WAoAAAACAAAAHwAAFwAAQU5JTQYAAAD/////AQBBTk1GTAAAAAAAAAAAAB8AABcAAGQAAAJWUDggNAAAABADAJ0BKiAAGAA+bTKWR6QioiEoCACADYlnAMwcFqlqAAD++mio8bzTR6S6XGmlKGwAAABBTk1GUgAAAAAAAAAAAB8AABcAAGQAAABWUDggOgAAALQCAJ0BKiAAGAA+bTSWR4KAgAAA2JZQB2AACArZgAD+8MQL/9ahGHM5v//tof/rQ//Wh/0zfbUgAAA=";

const animatedAvifBase64 =
  "AAAAHGZ0eXBhdmlzAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAAA+gABAAAAAAAAACUAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABhdjAxAAAAAA5waXRtAAAAAAABAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAEAAAAAwAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAtbWRhdBIACgk4FX+9pAQ0GkAyFhlCYwTAADQAAJfK4Kr4gMAWySrkmrw=";

const animatedPngBase64 =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAACGFjVEwAAAACAAAAAAAAAAlwSFlzAAAD6AAAA+gBtXtSawAAAH1JREFUaIHtkgEJAFEUgxbCsBfWMBdjPP7AADoWPk+TugELsL4iu5B3Sd2ABVhfkV3Iu6RuwAKsr8gu5F1SN2AB1ldkF/IuqRuwAOsrsgt5l9QNWID1FdmFvEvqBizA+orsQt4ldQMWYH1FdiHvkroBC7C+IruQd0ndgMcDfqij4PGUWVG7AAAAAElFTkSuQmCC";

const malformedBase64 = "/9j/AAEC";

// A real 512-byte static WOFF2 (the same fontTools-built file the API
// sanitizer tests use), plus bytes that are not WOFF2 at all.
const fontWoff2Base64 =
  "d09GMgABAAAAAAIAAAoAAAAABIgAAAG3AAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAABmAANAqBeIEdATYCJAMkCxQABCAFgmUHNBtnA2Aeg+NuKa0eeQxtwaAMpo946H+/dmfe20VUm3fxuolE5FCChkSlems0Uif/n8a97/53AhOo5gTw7mNw3TJYihTa0vpWApS3/AcGmDjX+SpxO08czadYBTjwgUb7zAPr29LoQV7wSeh1bsD4SWwWVSwmk36ckmx0hK5CIYB1dDQK4ESqKJoASI1nAMCyOlEwHkYoaZaB+ksD1404aVgA6AGjQA/mgCMAKgijCjVduanjQX0ADg/GFbYxmIbt3uT4a/O/9/cB2GtLdo7qfmK0319nnYkRC3/4d5A+v/PyuIbnYBH3+n0Odne8Ugl2ZqufytsAgeD+Dp46nMg/C1Hf4HHjbhu3eW3lTRlFguCc/s58JZaILwEA6Ilb8ng1H39mUkacUeEkArnPGzdc8WIHQo8iQAIAoN8bIBD6ESB16RegGCeAQC0SWvps7beNcaGKyoYwLT4Q0qBbodg2a1cVWiadzrZtOi8sz3trhHzBbb+MlZmLFbAvxonT5lg3HLLeDQXL5nrWEIRC0ciadXkj2AZLlvUp4rvKRlatmViySMHJxrHdoZ51AEVDeyyt09LRMzAyMQM=";

const notAFontBase64 = "bm90LXdvZmYyAAAAAAAAAAAAAAAA";

export interface MediaFixture {
  readonly filename: string;
  readonly contentType: string;
  readonly base64: string;
  readonly kind: "still" | "gps" | "animated" | "malformed" | "font";
}

export const MEDIA_FIXTURES = {
  stillPng: {
    filename: "still.png",
    contentType: "image/png",
    base64: stillPngBase64,
    kind: "still",
  },
  stillWebp: {
    filename: "still.webp",
    contentType: "image/webp",
    base64: stillWebpBase64,
    kind: "still",
  },
  stillAvif: {
    filename: "still.avif",
    contentType: "image/avif",
    base64: stillAvifBase64,
    kind: "still",
  },
  gpsJpeg: {
    filename: "gps-photo.jpg",
    contentType: "image/jpeg",
    base64: gpsJpegBase64,
    kind: "gps",
  },
  animatedPng: {
    filename: "animated.png",
    contentType: "image/png",
    base64: animatedPngBase64,
    kind: "animated",
  },
  animatedWebp: {
    filename: "animated.webp",
    contentType: "image/webp",
    base64: animatedWebpBase64,
    kind: "animated",
  },
  animatedAvif: {
    filename: "animated.avif",
    contentType: "image/avif",
    base64: animatedAvifBase64,
    kind: "animated",
  },
  malformed: {
    filename: "malformed.jpg",
    contentType: "image/jpeg",
    base64: malformedBase64,
    kind: "malformed",
  },
  fontWoff2: {
    filename: "grotesk-book.woff2",
    contentType: "font/woff2",
    base64: fontWoff2Base64,
    kind: "font",
  },
  notAFont: {
    filename: "decoy.woff2",
    contentType: "font/woff2",
    base64: notAFontBase64,
    kind: "font",
  },
} as const satisfies Record<string, MediaFixture>;

export type MediaFixtureName = keyof typeof MEDIA_FIXTURES;
