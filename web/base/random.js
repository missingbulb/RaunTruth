// The page's one source of chance (req/checks/fixed-chance): on the site the browser's own, in a page test the same
// every time.

/** @returns {number} a number from 0 up to, not including, 1 */
export const random = () => Math.random();

/** @returns {string} a fresh UUID */
export const randomId = () => crypto.randomUUID();
