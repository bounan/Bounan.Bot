const TENRAI_TIMEOUT_MS = 3000;

export const getTenraiAnimePoster = async (myAnimeListId: number): Promise<string | undefined> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TENRAI_TIMEOUT_MS);
  try {
    const response = await fetch(`https://api.tenrai.org/v1/anime/${myAnimeListId}`, { signal: controller.signal });
    if (!response.ok) return undefined;
    const anime = (await response.json()) as {
      data?: { images?: { jpg?: { large_image_url?: string; image_url?: string }; webp?: { image_url?: string } } };
    };
    return (
      anime.data?.images?.jpg?.large_image_url ||
      anime.data?.images?.jpg?.image_url ||
      anime.data?.images?.webp?.image_url ||
      undefined
    );
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
};
