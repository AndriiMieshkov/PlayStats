// A solved 6×6 board for the demo behind the start screen and the card on the home page. Real boards come from the server.
const ROWS = ['AABBBB', 'AAABCB', 'DAACCC', 'DDEECC', 'DFFEEE', 'FFFFEE'];

/** Flower bed of every cell, as numbers like the server sends them. */
export const DEMO_REGIONS = ROWS.map((row) => [...row].map((bed) => bed.charCodeAt(0) - 65));
/** The queen's column in each row. */
export const DEMO_QUEENS = [1, 3, 5, 0, 4, 2];
