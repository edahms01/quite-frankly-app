// Set the Charge on Jam: Bandcamp's own embedded player, large layout (art, play/pause, "buy" and "share" footer), track list off.
// The player stays in the card. Buy, share, title and "bc" taps open in the in-app browser, never inside the small card.
// Pure (no React) so node --test can cover it.
export const BANDCAMP_ALBUM_ID = '1087783863';
export const BANDCAMP_ALBUM_URL = 'https://setthecharge.bandcamp.com/album/sky-goes-on';
export const BANDCAMP_EMBED_PREFIX = 'https://bandcamp.com/EmbeddedPlayer/';
export const BANDCAMP_EMBED_URL = `${BANDCAMP_EMBED_PREFIX}album=${BANDCAMP_ALBUM_ID}/size=large/bgcol=1E1B1F/linkcol=C9974A/tracklist=false/transparent=true/`;
// The large layout is a square of art as wide as the player, with title, buy / share, track and progress bar under it (Bandcamp's size is +120).
const BANDCAMP_INFO_HEIGHT = 120;
export function bandcampEmbedHeight(width) {
  return Math.round(width) + BANDCAMP_INFO_HEIGHT;
}

/** 'stay' = the player itself (and blank frames); 'browser' = any other https Bandcamp page; 'block' = everything else. */
export function bandcampNavigation(url) {
  if (typeof url !== 'string') return 'block';
  if (url.startsWith(BANDCAMP_EMBED_PREFIX) || url === 'about:blank') return 'stay';
  return /^https:\/\/([a-z0-9-]+\.)?bandcamp\.com([/?#]|$)/i.test(url) ? 'browser' : 'block';
}
