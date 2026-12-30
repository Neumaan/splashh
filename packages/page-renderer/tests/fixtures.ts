import type {
  BlockPublish,
  PageDocumentV1Draft,
  PageDocumentV1Publish,
  SocialNetwork,
} from "@saas/api-contract";
import type { MediaPresentation, RendererLabels } from "../index";

/**
 * Shared render fixtures (T06.04): one publish-complete document with all
 * eight M1 block types, one safe draft, host labels and a media seam.
 */

export const PUBLISHED_BLOCKS: BlockPublish[] = [
  {
    id: "01980200-0000-7000-8000-000000000001",
    placement: { alignment: "center" },
    visibility: { hidden: false, pinned: true },
    type: "link",
    data: {
      title: "Latest album",
      destination: "https://asha.example/album",
      highlight: false,
      openInNewTab: false,
    },
  },
  {
    id: "01980200-0000-7000-8000-000000000002",
    placement: { alignment: "left" },
    visibility: { hidden: false, pinned: false },
    type: "header",
    data: { text: "Selected work" },
  },
  {
    id: "01980200-0000-7000-8000-000000000003",
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: "text",
    data: {
      nodes: [
        {
          type: "paragraph",
          children: [
            { type: "text", value: "I record " },
            {
              type: "link",
              destination: "https://asha.example/field-notes",
              label: "field notes",
            },
            { type: "text", value: " across seasons.", italic: true },
          ],
        },
        {
          type: "list",
          ordered: true,
          items: [
            {
              children: [
                { type: "text", value: "Rural soundscapes", bold: true },
              ],
            },
            {
              children: [{ type: "text", value: "City ambiences" }],
              sublist: {
                type: "list",
                ordered: false,
                items: [
                  {
                    children: [{ type: "text", value: "Rush hour" }],
                    sublist: {
                      type: "list",
                      ordered: true,
                      items: [
                        {
                          children: [
                            { type: "text", value: "Third rail", bold: true },
                          ],
                        },
                      ],
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    },
  },
  {
    id: "01980200-0000-7000-8000-000000000004",
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: "divider",
    data: {},
  },
  {
    id: "01980200-0000-7000-8000-000000000005",
    placement: { alignment: "right" },
    visibility: { hidden: false, pinned: false },
    type: "image",
    data: {
      assetId: "01980200-0000-7000-8000-0000000000ff",
      role: "meaningful",
      alt: "A lapel microphone clipped to a canvas jacket",
      caption: "Studio, 2027",
      crop: {
        ratio: "4:5",
        focalPoint: { x: 0.5, y: 0.25 },
      },
      destination: "https://asha.example/lapel",
    },
  },
  {
    id: "01980200-0000-7000-8000-000000000006",
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: "social-icons",
    data: {
      items: [
        { network: "instagram", url: "https://instagram.com/asha" },
        { network: "youtube", url: "https://youtube.com/@asha" },
        { network: "tiktok", url: "https://tiktok.com/@asha" },
        { network: "linkedin", url: "https://linkedin.com/in/asha" },
        { network: "x", url: "https://x.com/asha" },
        { network: "facebook", url: "https://facebook.com/asha" },
        { network: "threads", url: "https://threads.net/@asha" },
        { network: "github", url: "https://github.com/asha" },
        { network: "spotify", url: "https://open.spotify.com/artist/asha" },
        { network: "website", url: "https://asha.example" },
        { network: "email", url: "mailto:hello@asha.example" },
        { network: "phone", url: "tel:+12345678901" },
      ],
    },
  },
  {
    id: "01980200-0000-7000-8000-000000000007",
    placement: {},
    visibility: {
      hidden: false,
      pinned: false,
      startsAt: "2027-01-01T00:00:00Z",
      endsAt: "2027-02-01T00:00:00Z",
    },
    type: "video",
    data: { url: "https://www.youtube.com/watch?v=01980200abc" },
  },
  {
    id: "01980200-0000-7000-8000-000000000008",
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: "music",
    data: { url: "https://open.spotify.com/track/0198020012345678901234" },
  },
];

export const PUBLISHED_DOCUMENT: PageDocumentV1Publish = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown", bio: "Sound designer." },
  blocks: PUBLISHED_BLOCKS,
};

export const SAFE_DRAFT_DOCUMENT: PageDocumentV1Draft = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown" },
  blocks: [
    {
      id: "01980100-0000-7000-8000-000000000001",
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "link",
      data: {},
    },
    {
      id: "01980100-0000-7000-8000-000000000002",
      placement: { alignment: "left" },
      visibility: { hidden: false, pinned: true },
      type: "text",
      data: {
        nodes: [
          {
            type: "paragraph",
            children: [{ type: "text", value: "Validated draft text." }],
          },
        ],
      },
    },
  ],
};

const NETWORK_LABELS: Record<SocialNetwork, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  x: "X",
  facebook: "Facebook",
  threads: "Threads",
  github: "GitHub",
  spotify: "Spotify",
  website: "Website",
  email: "Email",
  phone: "Phone",
};

export const RENDERER_LABELS: RendererLabels = {
  socialNetworks: NETWORK_LABELS,
  video: "Video placeholder",
  music: "Music placeholder",
  embedTitles: {
    youtube: "YouTube video",
    vimeo: "Vimeo video",
    spotify: "Spotify track",
    "apple-music": "Apple Music track",
    soundcloud: "SoundCloud track",
  },
  opensInNewTab: "Opens in a new tab",
  selectProfile: "Select public profile",
  carouselGroup: "Work links",
  carouselPrevious: "Previous",
  carouselNext: "Next",
  carouselPosition: "Item {position} of {count}",
};

const THUMBNAIL_ASSET_ID = "01980200-0000-7000-8000-0000000000aa";
const AVATAR_ASSET_ID = "01980200-0000-7000-8000-0000000000ab";

export const MEDIA_PRESENTATION: MediaPresentation = {
  imageSource(assetId: string) {
    if (assetId === AVATAR_ASSET_ID) {
      return {
        src: "https://media.example/avatar-384.webp",
        srcSet:
          "https://media.example/avatar-96.webp 96w, https://media.example/avatar-192.webp 192w, https://media.example/avatar-384.webp 384w",
        sizes: "96px",
        width: 384,
        height: 384,
      };
    }
    if (assetId === THUMBNAIL_ASSET_ID) {
      return {
        src: "https://media.example/thumb-96.webp",
        srcSet:
          "https://media.example/thumb-96.webp 96w, https://media.example/thumb-192.webp 192w",
        sizes: "32px",
        width: 96,
        height: 96,
      };
    }
    if (assetId !== "01980200-0000-7000-8000-0000000000ff") {
      return undefined;
    }
    return {
      src: "https://media.example/lapel-960.webp",
      srcSet:
        "https://media.example/lapel-320.webp 320w, https://media.example/lapel-960.webp 960w",
      sizes: "(max-width: 480px) 320px, 960px",
      width: 960,
      height: 640,
    };
  },
};

export const THUMBNAIL_ASSET = THUMBNAIL_ASSET_ID;
export const AVATAR_ASSET = AVATAR_ASSET_ID;

export const RENDER_NOW: Date = new Date("2027-01-15T12:00:00Z");
