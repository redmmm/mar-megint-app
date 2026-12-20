import { QueryClient, useQuery } from '@tanstack/react-query';
import {
  CHANNELS,
  CONFIGURED_PLAYLISTS,
  CACHE_TTL_MS,
  ChannelTag,
  YouTubeVideo,
  YouTubePlaylist,
  fetchRSSVideos,
  fetchRSSPlaylistVideos,
  getCachedEntry,
  getInitialVideos,
} from '@/lib/youtube';

const REFRESH_INTERVAL = CACHE_TTL_MS; // 5 minutes cache freshness & background refresh

const fetchChannelVideos = async (channelTag: ChannelTag): Promise<YouTubeVideo[]> => {
  const channel = Object.values(CHANNELS).find(c => c.tag === channelTag);
  if (!channel) {
    console.warn(`Channel not found for tag: ${channelTag}`);
    return [];
  }

  try {
    const videos = await fetchRSSVideos(channel.id);
    if (videos && videos.length > 0) {
      return videos;
    }
    return getInitialVideos(channel.id);
  } catch (error) {
    console.error('Error fetching YouTube videos, using fallback:', error);
    return getInitialVideos(channel.id);
  }
};

export const useYouTubeVideos = (channelTag: ChannelTag) => {
  const channel = Object.values(CHANNELS).find(c => c.tag === channelTag);
  const cachedEntry = channel ? getCachedEntry(channel.id) : null;

  return useQuery<YouTubeVideo[]>({
    queryKey: ['youtube-videos', channelTag],
    queryFn: () => fetchChannelVideos(channelTag),
    initialData: cachedEntry?.videos,
    initialDataUpdatedAt: cachedEntry?.timestamp,
    staleTime: REFRESH_INTERVAL,
    refetchOnMount: true,
    refetchInterval: REFRESH_INTERVAL,
    refetchOnWindowFocus: false,
  });
};

/**
 * Prefetch both channels into React Query cache when the site opens.
 * Skips the network if localStorage cache is still fresh (< 5 min).
 */
export const prefetchYouTubeChannels = (queryClient: QueryClient): void => {
  Object.values(CHANNELS).forEach((channel) => {
    const cachedEntry = getCachedEntry(channel.id);
    const isFresh =
      cachedEntry !== null &&
      cachedEntry.timestamp > 0 &&
      Date.now() - cachedEntry.timestamp < REFRESH_INTERVAL;

    if (isFresh) {
      queryClient.setQueryData(['youtube-videos', channel.tag], cachedEntry.videos, {
        updatedAt: cachedEntry.timestamp,
      });
      return;
    }

    // Seed stale cache so opening a card renders immediately while refetching
    if (cachedEntry) {
      queryClient.setQueryData(['youtube-videos', channel.tag], cachedEntry.videos, {
        updatedAt: cachedEntry.timestamp,
      });
    }

    void queryClient.prefetchQuery({
      queryKey: ['youtube-videos', channel.tag],
      queryFn: () => fetchChannelVideos(channel.tag),
      staleTime: REFRESH_INTERVAL,
    });
  });
};

export const useYouTubePlaylists = (channelTag: ChannelTag) => {
  const playlistIds = CONFIGURED_PLAYLISTS[channelTag] || [];

  return useQuery<YouTubePlaylist[]>({
    queryKey: ['youtube-playlists', channelTag],
    queryFn: async () => {
      // If no playlists configured, return empty array
      if (playlistIds.length === 0) {
        return [];
      }

      try {
        // Fetch all configured playlists
        const playlistPromises = playlistIds.map(async (id) => {
          try {
            const videos = await fetchRSSPlaylistVideos(id);
            if (videos.length > 0) {
              return {
                id,
                title: videos[0].channelTitle || 'Playlist',
                description: '',
                thumbnail: videos[0].thumbnail,
                itemCount: videos.length,
              };
            }
            return null;
          } catch {
            return null;
          }
        });

        const results = await Promise.all(playlistPromises);
        const validPlaylists = results.filter((p): p is YouTubePlaylist => p !== null);

        return validPlaylists;
      } catch (error) {
        console.error('Error fetching YouTube playlists:', error);
        return [];
      }
    },
    staleTime: REFRESH_INTERVAL,
    refetchInterval: REFRESH_INTERVAL,
  });
};
