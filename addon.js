const { addonBuilder } = require('stremio-addon-sdk');
const api = require('./lib/api');
const config = require('./lib/config');
const tortuga = require('./lib/tortuga');
const { decryptPlayerData, extractStreams } = require('./lib/decrypt');

// Addon manifest
const manifest = {
    id: 'com.uaserials.stremio',
    version: '1.0.0',
    name: 'UASerials',
    description: 'Серіали та фільми українською мовою з uaserials.com',
    logo: 'https://uaserials.com/templates/uaserials2020/images/favicon.png',
    background: 'https://uaserials.com/templates/uaserials2020/images/bg.jpg',
    resources: ['catalog', 'meta', 'stream'],
    types: ['movie', 'series'],
    idPrefixes: ['uas:', 'tt'],
    catalogs: [
        {
            id: 'uaserials-series',
            type: 'series',
            name: 'UASerials: Серіали',
            extra: [
                { name: 'skip', isRequired: false },
                { name: 'search', isRequired: false }
            ]
        },
        {
            id: 'uaserials-films',
            type: 'movie',
            name: 'UASerials: Фільми',
            extra: [
                { name: 'skip', isRequired: false },
                { name: 'search', isRequired: false }
            ]
        },
        {
            id: 'uaserials-cartoons',
            type: 'series',
            name: 'UASerials: Мультсеріали',
            extra: [
                { name: 'skip', isRequired: false },
                { name: 'search', isRequired: false }
            ]
        },
        {
            id: 'uaserials-fcartoon',
            type: 'movie',
            name: 'UASerials: Мультфільми',
            extra: [
                { name: 'skip', isRequired: false },
                { name: 'search', isRequired: false }
            ]
        }
    ],
    behaviorHints: {
        configurable: false,
        configurationRequired: false
    }
};

const builder = new addonBuilder(manifest);

// Catalog handler
builder.defineCatalogHandler(async ({ type, id, extra }) => {
    console.log(`Catalog request: type=${type}, id=${id}, extra=`, extra);

    try {
        // Handle search
        if (extra && extra.search) {
            const results = await api.search(extra.search);
            const filteredResults = results.filter(item => item.type === type);

            return {
                metas: filteredResults.map(item => ({
                    id: item.id,
                    type: item.type,
                    name: item.name,
                    poster: item.poster,
                    posterShape: 'poster'
                }))
            };
        }

        // Determine category from catalog ID
        let category;
        if (id === 'uaserials-series') {
            category = 'series';
        } else if (id === 'uaserials-films') {
            category = 'films';
        } else if (id === 'uaserials-cartoons') {
            category = 'cartoons';
        } else if (id === 'uaserials-fcartoon') {
            category = 'fcartoon';
        } else {
            return { metas: [] };
        }

        // Calculate page from skip
        const skip = extra && extra.skip ? parseInt(extra.skip, 10) : 0;
        const page = Math.floor(skip / 18) + 1; // 18 items per page on uaserials

        const items = await api.getCatalog(category, page);

        return {
            metas: items.map(item => ({
                id: item.id,
                type: item.type,
                name: item.name,
                poster: item.poster,
                posterShape: 'poster',
                description: item.label || undefined
            }))
        };
    } catch (error) {
        console.error('Catalog handler error:', error);
        return { metas: [] };
    }
});

// Meta handler
builder.defineMetaHandler(async ({ type, id }) => {
    console.log(`Meta request: type=${type}, id=${id}`);

    try {
        let details = null;

        // Handle IMDB ID
        if (id.startsWith('tt')) {
            details = await api.getByImdbId(id);
        }
        // Handle UASerials ID
        else if (id.startsWith('uas:')) {
            const uasId = id.replace('uas:', '');
            details = await api.getContentDetails(uasId);
        }

        if (!details) {
            return { meta: null };
        }

        const meta = {
            id: details.id,
            type: details.type,
            name: details.name,
            poster: details.poster,
            posterShape: 'poster',
            background: details.background,
            description: details.description,
            releaseInfo: details.year ? String(details.year) : undefined,
            imdbRating: details.imdbRating ? String(details.imdbRating) : undefined,
            genres: details.genres,
            director: details.director,
            cast: details.cast,
            runtime: details.translation ? `Переклад: ${details.translation}` : undefined,
            links: []
        };

        // Add IMDB link if available
        if (details.imdbId) {
            meta.links.push({
                name: 'IMDB',
                category: 'imdb',
                url: `https://www.imdb.com/title/${details.imdbId}/`
            });
        }

        // For series, add videos (episodes) from player data
        if (details.type === 'series' && details.playerData && details.playerData.length > 0) {
            const videos = [];

            for (const playerTab of details.playerData) {
                const decrypted = decryptPlayerData(playerTab.data);
                if (!decrypted) continue;

                const dataArray = Array.isArray(decrypted) ? decrypted : [decrypted];

                for (const tab of dataArray) {
                    if (tab.seasons) {
                        // Has seasons structure
                        for (let sIdx = 0; sIdx < tab.seasons.length; sIdx++) {
                            const season = tab.seasons[sIdx];
                            const seasonNum = sIdx + 1;

                            if (season.episodes) {
                                for (let eIdx = 0; eIdx < season.episodes.length; eIdx++) {
                                    const episode = season.episodes[eIdx];
                                    const episodeNum = eIdx + 1;
                                    const videoId = `${details.id}:${seasonNum}:${episodeNum}`;

                                    // Check if already added
                                    if (!videos.find(v => v.id === videoId)) {
                                        videos.push({
                                            id: videoId,
                                            title: episode.title || `${episodeNum} серія`,
                                            season: seasonNum,
                                            episode: episodeNum,
                                            released: new Date(details.year || 2020, 0, 1).toISOString()
                                        });
                                    }
                                }
                            }
                        }
                    } else if (tab.episodes) {
                        // Episodes without seasons (single season)
                        for (let eIdx = 0; eIdx < tab.episodes.length; eIdx++) {
                            const episode = tab.episodes[eIdx];
                            const episodeNum = eIdx + 1;
                            const videoId = `${details.id}:1:${episodeNum}`;

                            if (!videos.find(v => v.id === videoId)) {
                                videos.push({
                                    id: videoId,
                                    title: episode.title || `${episodeNum} серія`,
                                    season: 1,
                                    episode: episodeNum,
                                    released: new Date(details.year || 2020, 0, 1).toISOString()
                                });
                            }
                        }
                    }
                }
            }

            // Sort videos by season and episode
            videos.sort((a, b) => {
                if (a.season !== b.season) return a.season - b.season;
                return a.episode - b.episode;
            });

            if (videos.length > 0) {
                meta.videos = videos;
            }
        }

        return { meta };
    } catch (error) {
        console.error('Meta handler error:', error);
        return { meta: null };
    }
});

// Stream handler
builder.defineStreamHandler(async ({ type, id }) => {
    console.log(`Stream request: type=${type}, id=${id}`);

    try {
        let uasId = null;
        let season = null;
        let episode = null;

        // Parse ID
        if (id.startsWith('uas:')) {
            // Format: uas:123 or uas:123:1:1 (id:season:episode)
            const parts = id.replace('uas:', '').split(':');
            uasId = parts[0];
            if (parts.length >= 3) {
                season = parseInt(parts[1], 10);
                episode = parseInt(parts[2], 10);
            }
        } else if (id.startsWith('tt')) {
            // IMDB ID - need to find UASerials content
            const content = await api.getByImdbId(id);
            if (content) {
                uasId = content.uasId;
            }
        }

        if (!uasId) {
            return { streams: [] };
        }

        // Get content details with player data
        const details = await api.getContentByUrl(`${config.BASE_URL}/${uasId}-.html`);

        if (!details || !details.playerData || details.playerData.length === 0) {
            // Try fetching by ID
            const detailsById = await api.getContentDetails(uasId);
            if (!detailsById || !detailsById.playerData) {
                return { streams: [] };
            }
            Object.assign(details || {}, detailsById);
        }

        // Decrypt player data and extract streams
        const allStreams = [];
        for (const playerTab of details.playerData) {
            const decrypted = decryptPlayerData(playerTab.data);
            if (decrypted) {
                const streams = extractStreams(Array.isArray(decrypted) ? decrypted : [decrypted]);
                allStreams.push(...streams);
            }
        }

        // Filter by season/episode if specified
        let filteredStreams = allStreams;
        if (season !== null && episode !== null) {
            filteredStreams = allStreams.filter(s =>
                s.season === season && s.episode === episode
            );
        }

        // Convert tortuga URLs to m3u8 streams
        const formattedStreams = [];
        for (const stream of filteredStreams) {
            if (stream.url && stream.url.includes('tortuga.tw')) {
                try {
                    const m3u8Info = await tortuga.extractStream(stream.url);
                    if (m3u8Info && m3u8Info.url) {
                        formattedStreams.push({
                            name: 'UASerials',
                            title: `${stream.name} (UA)`,
                            url: m3u8Info.url,
                            behaviorHints: {
                                notWebReady: false,
                                bingeGroup: `uaserials-${uasId}`
                            }
                        });
                    }
                } catch (e) {
                    console.error(`Error extracting stream from ${stream.url}:`, e.message);
                }
            }
        }

        return { streams: formattedStreams };
    } catch (error) {
        console.error('Stream handler error:', error);
        return { streams: [] };
    }
});

module.exports = builder.getInterface();
