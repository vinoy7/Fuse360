// PROTO MOCK: no /api routes in this prototype. Every call succeeds, which also
// makes the PIN screen accept any 4 digits.
const call = () => Promise.resolve({ success: true });
const group = new Proxy({}, { get: () => call });
export const api = new Proxy({}, { get: () => group });
