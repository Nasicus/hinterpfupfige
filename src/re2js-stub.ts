// Firestore bundles re2js (~146 KB minified) only for like/regex functions in pipeline queries, which this app doesn't use
export const RE2JS = {
  compile(): never { throw new Error('re2js is stubbed out, see vite.config.ts'); },
};
