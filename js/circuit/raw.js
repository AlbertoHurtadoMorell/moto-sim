// Turns the text of a shape-*.js file back into the numbers it was made from.
export function bytes(text) { const s = atob(text), n = s.length, b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = s.charCodeAt(i); return b.buffer; }
