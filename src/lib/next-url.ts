/** Only a path inside this site, so a login link can never send someone elsewhere. */
export const safeNext = (v?: string) => (v && /^\/(?![/\\])[^\s\\]*$/.test(v) ? v : undefined);
