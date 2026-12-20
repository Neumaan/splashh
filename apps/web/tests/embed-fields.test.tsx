// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test - Video and Music block fields (T06.07, D236):
 *
 * 1. Every accepted D236 provider share URL stores its trimmed value and
 *    clears pending input; unsupported hosts, paths and raw iframe HTML stay
 *    visible in the local pending buffer with a field error and emit no data.
 * 2. Video and Music fields reject each other's provider URLs.
 * 3. An empty value is a required-field error and stages pending input.
 * 4. Read-only mode disables the control and emits no updates.
 */
import { limits } from "@saas/config/limits";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import {
  MusicFields,
  VideoFields,
  type EmbedData,
  type EmbedFieldsProps,
} from "../src/editor/embed-fields";
import {
  mergePendingInput,
  type PendingInputEntry,
} from "../src/editor/working-copy";
import { WebI18nProvider } from "../src/lib/i18n";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const BLOCK_ID = "11111111-1111-4111-8111-111111111111";
const REQUIRED_MESSAGE = "This field is required.";
const VIDEO_INVALID_MESSAGE = "Enter a supported YouTube or Vimeo share link.";
const MUSIC_INVALID_MESSAGE =
  "Enter a supported Spotify, Apple Music or SoundCloud share link.";
const YOUTUBE_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const VIMEO_URL = "https://vimeo.com/76979871/abc123";
const SPOTIFY_URL = "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT";
const APPLE_URL =
  "https://music.apple.com/us/album/some-album/1440857781?i=1440857782";
const SOUNDCLOUD_URL = "https://soundcloud.com/artist/track-name";

type FieldComponent = (props: Omit<EmbedFieldsProps, "kind">) => ReactElement;

const ACCEPTED: readonly {
  readonly kind: "video" | "music";
  readonly label: string;
  readonly placeholder: string;
  readonly hintIncludes: string;
  readonly url: string;
  readonly Component: FieldComponent;
}[] = [
  {
    kind: "video",
    label: "Video link",
    placeholder: "A YouTube or Vimeo share link",
    hintIncludes: "YouTube watch, Shorts and youtu.be links",
    url: YOUTUBE_URL,
    Component: VideoFields,
  },
  {
    kind: "video",
    label: "Video link",
    placeholder: "A YouTube or Vimeo share link",
    hintIncludes: "Vimeo video links",
    url: VIMEO_URL,
    Component: VideoFields,
  },
  {
    kind: "music",
    label: "Music link",
    placeholder: "A Spotify, Apple Music or SoundCloud share link",
    hintIncludes: "Spotify tracks, albums, playlists and artists",
    url: SPOTIFY_URL,
    Component: MusicFields,
  },
  {
    kind: "music",
    label: "Music link",
    placeholder: "A Spotify, Apple Music or SoundCloud share link",
    hintIncludes: "Apple Music songs, albums and playlists",
    url: APPLE_URL,
    Component: MusicFields,
  },
  {
    kind: "music",
    label: "Music link",
    placeholder: "A Spotify, Apple Music or SoundCloud share link",
    hintIncludes: "public SoundCloud tracks and playlists",
    url: SOUNDCLOUD_URL,
    Component: MusicFields,
  },
];

interface HarnessProps {
  readonly Component?: FieldComponent;
  readonly kind?: "video" | "music";
  readonly initialData?: EmbedData;
  readonly initialPending?: readonly PendingInputEntry[];
  readonly readOnly?: boolean;
  readonly onUpdateData?: EmbedFieldsProps["onUpdateData"];
  readonly onStagePending?: EmbedFieldsProps["onStagePending"];
  readonly onClearPending?: EmbedFieldsProps["onClearPending"];
}

function Harness({
  Component,
  kind = "video",
  initialData,
  initialPending,
  readOnly = false,
  onUpdateData,
  onStagePending,
  onClearPending,
}: HarnessProps): ReactElement {
  const Field = Component ?? (kind === "video" ? VideoFields : MusicFields);
  const [data, setData] = useState<EmbedData>(initialData ?? {});
  const [pending, setPending] = useState<readonly PendingInputEntry[]>(
    initialPending ?? [],
  );
  const handleUpdate: EmbedFieldsProps["onUpdateData"] = (
    blockId,
    target,
    nextData,
  ) => {
    onUpdateData?.(blockId, target, nextData);
    setData(nextData);
  };
  const handleStage: EmbedFieldsProps["onStagePending"] = (entry) => {
    onStagePending?.(entry);
    setPending((previous) => mergePendingInput(previous, entry));
  };
  const handleClear: EmbedFieldsProps["onClearPending"] = (blockId, field) => {
    onClearPending?.(blockId, field);
    setPending((previous) =>
      field === undefined
        ? previous.filter((entry) => entry.blockId !== blockId)
        : previous.filter(
            (entry) => entry.blockId !== blockId || entry.field !== field,
          ),
    );
  };
  return (
    <WebI18nProvider>
      <Field
        block={{ id: BLOCK_ID, data }}
        pending={pending}
        readOnly={readOnly}
        onUpdateData={handleUpdate}
        onStagePending={handleStage}
        onClearPending={handleClear}
      />
    </WebI18nProvider>
  );
}

function renderFields(props: HarnessProps = {}) {
  const user = userEvent.setup();
  render(<Harness {...props} />);
  return { user };
}

describe("VideoFields and MusicFields", () => {
  it.each(ACCEPTED)(
    "$kind field accepts $url and stores the trimmed value",
    ({ kind, label, placeholder, hintIncludes, url, Component }) => {
      const onUpdateData = vi.fn();
      const onClearPending = vi.fn();
      renderFields({
        Component,
        kind,
        initialData: { url: "https://example.com/old" },
        onUpdateData,
        onClearPending,
      });
      const input = screen.getByLabelText(label);
      expect(input).toHaveAttribute("placeholder", placeholder);
      expect(input).toHaveAttribute(
        "maxlength",
        String(limits.content.destinationChars),
      );
      expect(
        screen.getByText(new RegExp(hintIncludes, "u")),
      ).toBeInTheDocument();
      fireEvent.change(input, { target: { value: `  ${url}  ` } });
      expect(screen.queryByRole("alert")).toBeNull();
      expect(input).toHaveValue(url);
      const lastCall = onUpdateData.mock.calls.at(-1);
      expect(lastCall?.[0]).toBe(BLOCK_ID);
      expect(lastCall?.[1]).toBe(`${BLOCK_ID}:url`);
      expect(lastCall?.[2]).toStrictEqual({ url });
      expect(onClearPending).toHaveBeenCalledWith(BLOCK_ID, "url");
    },
  );

  it("accepts a typed valid link after partial input and clears the field error", async () => {
    const onUpdateData = vi.fn();
    const { user } = renderFields({
      Component: VideoFields,
      kind: "video",
      initialData: { url: "https://example.com/old" },
      onUpdateData,
    });
    const input = screen.getByLabelText("Video link");
    await user.clear(input);
    expect(screen.getByRole("alert")).toHaveTextContent(REQUIRED_MESSAGE);
    fireEvent.change(input, {
      target: { value: "https://www.youtube.com/watch?v=short" },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(VIDEO_INVALID_MESSAGE);
    fireEvent.change(input, { target: { value: YOUTUBE_URL } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(input).toHaveValue(YOUTUBE_URL);
    expect(onUpdateData.mock.calls.at(-1)?.[2]).toStrictEqual({
      url: YOUTUBE_URL,
    });
  });

  it.each([
    { kind: "video", raw: "https://www.youtube.com/embed/dQw4w9WgXcQ" },
    { kind: "video", raw: "https://www.youtube.com/playlist?list=PL123" },
    { kind: "video", raw: "http://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    { kind: "video", raw: `<iframe src="${YOUTUBE_URL}"></iframe>` },
    { kind: "video", raw: SPOTIFY_URL },
    { kind: "music", raw: SPOTIFY_URL.replace("track", "episode") },
    { kind: "music", raw: "https://soundcloud.com/artist" },
    { kind: "music", raw: `${APPLE_URL.replace(/\?.*/u, "")}?i=track` },
    { kind: "music", raw: YOUTUBE_URL },
  ] as const)(
    "$kind field rejects unsupported URL $raw and stages pending input",
    ({ kind, raw }) => {
      const onUpdateData = vi.fn();
      const onStagePending = vi.fn();
      renderFields({
        Component: kind === "video" ? VideoFields : MusicFields,
        kind,
        initialData: { url: kind === "video" ? YOUTUBE_URL : SPOTIFY_URL },
        onUpdateData,
        onStagePending,
      });
      const input = screen.getByLabelText(
        kind === "video" ? "Video link" : "Music link",
      );
      fireEvent.change(input, { target: { value: raw } });
      expect(screen.getByRole("alert")).toHaveTextContent(
        kind === "video" ? VIDEO_INVALID_MESSAGE : MUSIC_INVALID_MESSAGE,
      );
      expect(input).toHaveValue(raw);
      expect(onStagePending).toHaveBeenLastCalledWith({
        blockId: BLOCK_ID,
        field: "url",
        value: raw,
      });
      expect(onUpdateData).not.toHaveBeenCalled();
    },
  );

  it("keeps partial invalid input in the pending buffer until a supported link is entered", async () => {
    const onUpdateData = vi.fn();
    const { user } = renderFields({
      kind: "video",
      initialData: { url: YOUTUBE_URL },
      onUpdateData,
    });
    const input = screen.getByLabelText("Video link");
    await user.clear(input);
    expect(screen.getByRole("alert")).toHaveTextContent(REQUIRED_MESSAGE);
    await user.type(input, "https://www.youtube.com/watch?v=short");
    expect(input).toHaveValue("https://www.youtube.com/watch?v=short");
    expect(screen.getByRole("alert")).toHaveTextContent(VIDEO_INVALID_MESSAGE);
    expect(onUpdateData).not.toHaveBeenCalled();
    await user.clear(input);
    await user.type(input, YOUTUBE_URL);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onUpdateData.mock.calls.at(-1)?.[2]).toStrictEqual({
      url: YOUTUBE_URL,
    });
  });

  it("requires a URL and stages empty input", async () => {
    const onStagePending = vi.fn();
    const onUpdateData = vi.fn();
    const { user } = renderFields({
      kind: "music",
      initialData: { url: SPOTIFY_URL },
      onStagePending,
      onUpdateData,
    });
    await user.clear(screen.getByLabelText("Music link"));
    expect(screen.getByRole("alert")).toHaveTextContent(REQUIRED_MESSAGE);
    expect(onStagePending).toHaveBeenLastCalledWith({
      blockId: BLOCK_ID,
      field: "url",
      value: "",
    });
    expect(onUpdateData).not.toHaveBeenCalled();
  });

  it("disables the control in read-only mode and emits no updates", async () => {
    const onUpdateData = vi.fn();
    const onStagePending = vi.fn();
    const onClearPending = vi.fn();
    const { user } = renderFields({
      kind: "video",
      initialData: { url: YOUTUBE_URL },
      readOnly: true,
      onUpdateData,
      onStagePending,
      onClearPending,
    });
    const input = screen.getByLabelText("Video link");
    expect(input).toBeDisabled();
    expect(input).toHaveValue(YOUTUBE_URL);
    await user.type(input, "x");
    expect(input).toHaveValue(YOUTUBE_URL);
    expect(onUpdateData).not.toHaveBeenCalled();
    expect(onStagePending).not.toHaveBeenCalled();
    expect(onClearPending).not.toHaveBeenCalled();
  });
});
