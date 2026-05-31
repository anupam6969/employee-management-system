const apiBase = () =>
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

/** Public profile image served by GET /api/profile/image/:userId */
export function getProfileImageUrl(user) {
  if (!user?.profileImage || !user?._id) {
    return null;
  }

  return `${apiBase().replace(/\/$/, "")}/profile/image/${user._id}`;
}

/** Static files under /uploads (not under /api) */
export function getUploadsUrl(relativePath) {
  if (!relativePath) return null;
  const origin =
    import.meta.env.VITE_SOCKET_URL ||
    apiBase().replace(/\/api\/?$/, "");
  const normalized = String(relativePath).replace(/\\/g, "/").replace(/^\//, "");
  return `${origin.replace(/\/$/, "")}/${normalized}`;
}
