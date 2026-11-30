import { GALLERY_BUCKET, SUPABASE } from "../data/config.js";

// Download through Storage authorization on every refresh. No reusable public or signed URL.
export function createGalleryImageLoader(client) {
  let urls = new Map();
  let generation = 0;
  function clear() {
    generation++;
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls = new Map();
  }
  return {
    clear,
    url: (path) => urls.get(path) || "",
    async load(paths) {
      clear();
      const request = generation;
      const unique = [...new Set(paths.filter(Boolean))];
      // Bound concurrent downloads on slower mobile connections.
      let index = 0;
      await Promise.all(Array.from({ length: Math.min(6, unique.length) }, async () => {
        while (index < unique.length) {
          const path = unique[index++];
          try {
            const { data, error } = await client.storage.from(GALLERY_BUCKET).download(path);
            if (!error && data && request === generation) urls.set(path, URL.createObjectURL(data));
          } catch { /* Keep the text card usable when an image is unavailable. */ }
        }
      }));
      return request === generation;
    },
  };
}

export function galleryPath(url) {
  try {
    const parsed = new URL(url);
    const base = new URL(SUPABASE.url);
    const prefix = `/storage/v1/object/public/${GALLERY_BUCKET}/`;
    return parsed.origin === base.origin && parsed.pathname.startsWith(prefix)
      ? decodeURIComponent(parsed.pathname.slice(prefix.length)) : null;
  } catch { return null; }
}
