/**
 * Home-page feeds. Live pages are tried first. UVS Games and X often
 * block server fetches, so the lists captured from those public pages
 * are the fallback. Add creator handles in src/data/creator-accounts.json
 * when those accounts should join the tournament pane.
 */

import creators from "@/data/creator-accounts.json";

export type FeedItem = {
  id: string;
  title: string;
  detail: string;
  href: string;
  source: string;
  /** First photo, or a video thumbnail, when the post has one. */
  imageUrl?: string;
};

const NEWS_PAGE = "https://uvsgames.com/all-news/";
const OFFICIAL_ACCOUNT = "UniVersusCCG";

const SNAPSHOT_NEWS: FeedItem[] = [
  {
    id: "fairy-tail-teaser",
    title: "FAIRY TAIL All Fired Up! Game Design Teaser",
    detail: "Oct 7, 2026 · UVS Games",
    href: "https://uvsgames.com/news/fairy-tail-all-fired-up-game-design-teaser/",
    source: "uvsgames.com",
  },
  {
    id: "errata-1006",
    title: "Ban and errata update 10/06/2026",
    detail: "Oct 6, 2026 · UVS Games",
    href: "https://uvsgames.com/news/ban-and-errata-update-10-06-2026/",
    source: "uvsgames.com",
  },
  {
    id: "fairy-tail-preview",
    title: "FAIRY TAIL All Fired Up! Content Creator Previews",
    detail: "Oct 6, 2026 · UVS Games",
    href: "https://uvsgames.com/news/fairy-tail-all-fired-up-content-creator-previews/",
    source: "uvsgames.com",
  },
  {
    id: "fairy-tail-november",
    title: "FAIRY TAIL Gets All Fired Up! in UniVersus This November",
    detail: "Sep 25, 2026 · UVS Games",
    href: "https://uvsgames.com/news/fairy-tail-gets-all-fired-up-in-universus-this-november/",
    source: "uvsgames.com",
  },
  {
    id: "sf6-gallery",
    title: "Street Fighter 6 Challenger Series #2 Card Reveal Gallery",
    detail: "Sep 10, 2026 · UVS Games",
    href: "https://uvsgames.com/news/street-fighter-6-challenger-series-2-card-reveal-gallery/",
    source: "uvsgames.com",
  },
  {
    id: "sf6-return",
    title: "Street Fighter 6 Returns to UniVersus with Two New Challenger Series Decks",
    detail: "Aug 20, 2026 · UVS Games",
    href: "https://uvsgames.com/news/street-fighter-6-returns-to-universus-with-two-new-challenger-series-decks/",
    source: "uvsgames.com",
  },
];

const SNAPSHOT_POSTS: FeedItem[] = [
  {
    id: "eu-qualifier",
    title: "That's a wrap on the EU Qualifier. Winner: Nathan James.",
    detail: "Oct 7, 2026 · @UniVersusCCG",
    href: "https://x.com/UniVersusCCG",
    source: "@UniVersusCCG",
  },
  {
    id: "ucs-2026",
    title: "Players meet in Novi to compete for UCS Champion 2026, with a Last Chance Qualifier on Day 0.",
    detail: "Oct 9, 2026 · @UniVersusCCG",
    href: "https://x.com/UniVersusCCG/status/2108579665770082662",
    source: "@UniVersusCCG",
    imageUrl: "https://pbs.twimg.com/media/HUMuB_AXoAA2ZiL.jpg?name=large",
  },
  {
    id: "kodansha",
    title: "Kodansha House NYC demos and Fairy Tail promos run through October 18.",
    detail: "@UniVersusCCG",
    href: "https://x.com/UniVersusCCG/status/2109723145615659485",
    source: "@UniVersusCCG",
    imageUrl: "https://pbs.twimg.com/media/HUc-AQEW4AAN9LX.jpg?name=large",
  },
  {
    id: "roadmap",
    title: "The 2027 UniVersus Roadmap is here.",
    detail: "Jul 29, 2026 · @UniVersusCCG",
    href: "https://x.com/UniVersusCCG/status/2082496802410967174",
    source: "@UniVersusCCG",
    imageUrl: "https://pbs.twimg.com/ext_tw_video_thumb/2082496678251118593/pu/img/ctAurM1ueQmWfXrK.jpg",
  },
];

function tournamentText(item: FeedItem): boolean {
  return /winner|champion|qualifier|tournament|top 8|top 4|results/i.test(
    `${item.title} ${item.detail}`,
  );
}

async function liveNews(): Promise<FeedItem[] | null> {
  try {
    const response = await fetch(NEWS_PAGE, {
      headers: { "User-Agent": "ProjectInfinity/1.0", Accept: "text/html" },
    });
    if (!response.ok) {
      return null;
    }
    const html = await response.text();
    const items: FeedItem[] = [];
    const pattern = /href="(https:\/\/uvsgames\.com\/news\/[^"]+)"[^>]*>([^<]{12,})</g;
    for (const match of html.matchAll(pattern)) {
      const title = match[2].replace(/\s+/g, " ").trim();
      if (items.some((item) => item.href === match[1]) || title.length < 12) {
        continue;
      }
      items.push({
        id: match[1],
        title,
        detail: "UVS Games",
        href: match[1],
        source: "uvsgames.com",
      });
      if (items.length >= 8) {
        break;
      }
    }
    return items.length > 0 ? items : null;
  } catch {
    return null;
  }
}

/** Photo or video thumbnail for an X status. The snapshot image is the fallback. */
async function postImage(item: FeedItem): Promise<string | undefined> {
  const status = item.href.match(/x\.com\/([^/]+)\/status\/(\d+)/);
  if (!status) {
    return item.imageUrl;
  }
  try {
    const response = await fetch(`https://api.fxtwitter.com/${status[1]}/status/${status[2]}`, {
      headers: { "User-Agent": "ProjectInfinity/1.0", Accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!response.ok) {
      return item.imageUrl;
    }
    const body = (await response.json()) as {
      tweet?: { media?: { photos?: { url?: string }[]; videos?: { thumbnail_url?: string }[] } };
    };
    const photo = body.tweet?.media?.photos?.[0]?.url?.replace("name=orig", "name=large");
    return photo || body.tweet?.media?.videos?.[0]?.thumbnail_url || item.imageUrl;
  } catch {
    return item.imageUrl;
  }
}

export async function loadFeeds(): Promise<{ news: FeedItem[]; tournaments: FeedItem[] }> {
  const articles = (await liveNews()) ?? SNAPSHOT_NEWS;
  const posts = SNAPSHOT_POSTS;
  const creatorNote =
    creators.handles.length === 0
      ? []
      : creators.handles.map((handle) => ({
          id: `creator-${handle}`,
          title: `@${handle} is on the tournament list.`,
          detail: "Their posts are not loaded from X yet. The handle is saved for that feed.",
          href: `https://x.com/${handle}`,
          source: `@${handle}`,
        }));
  const news = [
    ...articles,
    ...posts.filter((item) => !tournamentText(item)),
  ];
  const tournaments = await Promise.all(
    [...posts.filter(tournamentText), ...creatorNote].map(async (item) => ({
      ...item,
      imageUrl: await postImage(item),
    })),
  );
  return { news, tournaments };
}

export const officialAccount = OFFICIAL_ACCOUNT;
