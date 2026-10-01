export const SHARE_IMAGE_HOSTS = new Set(['avatars.githubusercontent.com','raw.githubusercontent.com','apache.org']);

export function shareImageURL(raw) {
  let target;
  try { target = new URL(raw || ''); } catch { return null; }
  if (target.protocol !== 'https:' || target.username || target.password || target.port || !SHARE_IMAGE_HOSTS.has(target.hostname)) return null;
  return target;
}
