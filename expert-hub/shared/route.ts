/** Search results live at #search/<words>, so they survive a refresh and can be sent as a link. */
const SEARCH = 'search/';

/** The words of a results page, or null when the page is not one. */
export const queryIn = (page: string) => (page.startsWith(SEARCH) ? page.slice(SEARCH.length) : null);
export const searchPage = (query: string) => SEARCH + query;
/** The page as it is written after the # in an address. */
export const toHash = (page: string) => `#${page.split('/').map(encodeURIComponent).join('/')}`;
export const fromHash = (hash: string) => { try { return decodeURIComponent(hash.replace(/^#/, '')); } catch { return ''; } };
/** Where sign-in returns to. Only the part after the # is taken from the request, so it cannot lead to another site. */
export const returnPath = (hash: unknown): string =>
  (typeof hash === 'string' && hash.length <= 2000 && /^#[\w%.~!'()*\/-]+$/.test(hash) ? `/${hash}` : '/');
/** The item an address opens, or null. */
export const itemIn = (page: string) => (/^item-\d+$/.test(page) ? Number(page.slice(5)) : null);
