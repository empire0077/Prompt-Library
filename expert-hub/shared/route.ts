/** Search results live at #search/<words>, so they survive a refresh and can be sent as a link. */
const SEARCH = 'search/';

/** The words of a results page, or null when the page is not one. */
export const queryIn = (page: string) => (page.startsWith(SEARCH) ? page.slice(SEARCH.length) : null);
export const searchPage = (query: string) => SEARCH + query;
/** The page as it is written after the # in an address. */
export const toHash = (page: string) => `#${page.split('/').map(encodeURIComponent).join('/')}`;
export const fromHash = (hash: string) => { try { return decodeURIComponent(hash.replace(/^#/, '')); } catch { return ''; } };
/** The item an address opens, or null. */
export const itemIn = (page: string) => (/^item-\d+$/.test(page) ? Number(page.slice(5)) : null);
