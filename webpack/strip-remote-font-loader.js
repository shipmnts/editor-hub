// Puck keeps a copy of its stylesheet in its JavaScript, injected only when the stylesheet was not loaded. That copy
// starts with an @import of the Inter font from rsms.me; the builder loads Puck's no-external stylesheet instead, and
// nothing it ships may reference another domain, so the import is removed from the copy too.
const REMOTE_IMPORT = /@import\s+(url\()?\\?["']https:\/\/rsms\.me\/inter\/inter\.css\\?["']\)?;?/g;

module.exports = function stripRemoteFont(source) {
  return source.replace(REMOTE_IMPORT, "");
};
