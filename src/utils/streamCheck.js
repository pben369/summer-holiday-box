const CHECK_TIMEOUT_MS = 8000;
const CONCURRENCY = 6;

const pageIsHttps = () =>
    typeof window !== 'undefined' && window.location.protocol === 'https:';

const firstMediaLine = (text) =>
    text
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line && !line.startsWith('#')) || '';

const readPlaylist = async (url, signal) => {
    const response = await fetch(url, { signal });
    if (!response.ok) return '';
    return response.text();
};

// A live link only counts if the browser can read a real HLS playlist.
// Dead hosts, pages that block other websites, and empty playlists fail here.
export const isPlayableStream = async (url) => {
    if (!url || !/^https?:\/\//i.test(url)) return false;
    if (pageIsHttps() && url.startsWith('http:')) return false;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
    try {
        const master = await readPlaylist(url, controller.signal);
        if (!master.includes('#EXTM3U')) return false;
        if (master.includes('#EXTINF')) return true;

        const media = firstMediaLine(master);
        if (!media) return false;

        let variant;
        try {
            variant = new URL(media, url).toString();
        } catch {
            return false;
        }

        const nested = await readPlaylist(variant, controller.signal);
        return nested.includes('#EXTINF') || nested.includes('#EXT-X-STREAM-INF');
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
};

export const keepPlayableStreams = async (channels, onFound) => {
    const pending = channels.filter((channel) => channel?.url);
    const playable = [];
    let cursor = 0;

    const worker = async () => {
        while (cursor < pending.length) {
            const channel = pending[cursor];
            cursor += 1;
            if (await isPlayableStream(channel.url)) {
                playable.push(channel);
                if (onFound) onFound([...playable]);
            }
        }
    };

    const workers = Math.min(CONCURRENCY, pending.length);
    await Promise.all(Array.from({ length: workers }, () => worker()));
    return playable;
};

const LIVE_CACHE_KEY = 'shb_playable_live';

const asLiveChannel = (channel) => {
    if (!channel || typeof channel !== 'object') return null;
    const url = typeof channel.url === 'string' ? channel.url : '';
    const name = typeof channel.name === 'string' ? channel.name.trim() : '';
    if (!name || !/^https?:\/\//i.test(url)) return null;
    if (url.includes('youtube.com') || url.includes('youtu.be')) return null;
    if (pageIsHttps() && url.startsWith('http:')) return null;

    return {
        id: typeof channel.id === 'string' && channel.id ? channel.id : url,
        name,
        logo: typeof channel.logo === 'string' ? channel.logo : '',
        category: typeof channel.category === 'string' ? channel.category : 'Kids',
        url,
    };
};

// The last live channels that actually played. The next visit can show these
// immediately while a fresh check runs behind them.
export const readPlayableCache = () => {
    try {
        const raw = localStorage.getItem(LIVE_CACHE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed?.channels) ? parsed.channels : [];
        return list.map(asLiveChannel).filter(Boolean);
    } catch {
        return [];
    }
};

export const writePlayableCache = (channels) => {
    try {
        const list = (Array.isArray(channels) ? channels : []).map(asLiveChannel).filter(Boolean);
        localStorage.setItem(LIVE_CACHE_KEY, JSON.stringify({
            savedAt: Date.now(),
            channels: list,
        }));
    } catch {
        return;
    }
};
