const axios = require('axios');
const config = require('./config');
const parser = require('./parser');
const { decryptPlayerData, extractStreams } = require('./decrypt');

// Simple in-memory cache
const cache = new Map();

/**
 * Get cached data or fetch new
 */
function getCached(key, ttl) {
    const cached = cache.get(key);
    if (cached && Date.now() - cached.timestamp < ttl * 1000) {
        return cached.data;
    }
    return null;
}

function setCache(key, data) {
    cache.set(key, { data, timestamp: Date.now() });
}

/**
 * Make HTTP request to uaserials.com
 */
async function fetchPage(url) {
    try {
        const fullUrl = url.startsWith('http') ? url : `${config.BASE_URL}${url}`;
        const response = await axios.get(fullUrl, {
            headers: config.HEADERS,
            timeout: 15000
        });
        return response.data;
    } catch (error) {
        console.error(`Error fetching ${url}:`, error.message);
        throw error;
    }
}

/**
 * Get catalog items for a category
 *
 * @param {string} category - Category key (series, films, cartoons, fcartoon)
 * @param {number} page - Page number (1-based)
 * @returns {Promise<Array>} - Array of catalog items
 */
async function getCatalog(category, page = 1) {
    const categoryConfig = config.CATEGORIES[category];
    if (!categoryConfig) {
        throw new Error(`Unknown category: ${category}`);
    }

    const cacheKey = `catalog:${category}:${page}`;
    const cached = getCached(cacheKey, config.CACHE_TTL.catalog);
    if (cached) return cached;

    const url = page > 1
        ? `${categoryConfig.path}page/${page}/`
        : categoryConfig.path;

    const html = await fetchPage(url);
    const items = parser.parseCatalog(html, category);

    // Set correct type for each item
    items.forEach(item => {
        item.type = categoryConfig.type;
    });

    setCache(cacheKey, items);
    return items;
}

/**
 * Get content details by ID
 *
 * @param {string} id - Content ID (without uas: prefix)
 * @returns {Promise<Object>} - Content metadata
 */
async function getContentDetails(id) {
    const cacheKey = `meta:${id}`;
    const cached = getCached(cacheKey, config.CACHE_TTL.meta);
    if (cached) return cached;

    try {
        // Try direct URL pattern first: /{id}-.html redirects to full URL
        try {
            const directUrl = `${config.BASE_URL}/${id}-.html`;
            const response = await axios.get(directUrl, {
                headers: config.HEADERS,
                timeout: 15000,
                maxRedirects: 5
            });

            if (response.data) {
                const details = parser.parseContentPage(response.data);
                if (details) {
                    setCache(cacheKey, details);
                    return details;
                }
            }
        } catch (directError) {
            // Direct URL failed, try search
            console.log(`Direct URL failed for ${id}, trying search...`);
        }

        // Use POST search as fallback
        const searchResponse = await axios.post(
            `${config.BASE_URL}/`,
            `do=search&subaction=search&story=${id}`,
            {
                headers: {
                    ...config.HEADERS,
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Origin': config.BASE_URL,
                    'Referer': `${config.BASE_URL}/`
                },
                timeout: 15000
            }
        );

        const searchResults = parser.parseSearchResults(searchResponse.data);

        // Find the item with matching ID
        const item = searchResults.find(r => r.uasId === id);

        if (item && item.href) {
            const detailHtml = await fetchPage(item.href);
            const details = parser.parseContentPage(detailHtml);

            if (details) {
                setCache(cacheKey, details);
                return details;
            }
        }

        return null;
    } catch (error) {
        console.error(`Error getting content details for ${id}:`, error.message);
        return null;
    }
}

/**
 * Get content details by URL
 *
 * @param {string} url - Full URL to content page
 * @returns {Promise<Object>} - Content metadata
 */
async function getContentByUrl(url) {
    const idMatch = url.match(/\/(\d+)-/);
    if (!idMatch) return null;

    const id = idMatch[1];
    const cacheKey = `meta:${id}`;
    const cached = getCached(cacheKey, config.CACHE_TTL.meta);
    if (cached) return cached;

    try {
        const html = await fetchPage(url);
        const details = parser.parseContentPage(html);

        if (details) {
            setCache(cacheKey, details);
            return details;
        }

        return null;
    } catch (error) {
        console.error(`Error getting content by URL ${url}:`, error.message);
        return null;
    }
}

/**
 * Get streams for content
 *
 * @param {string} id - Content ID (without uas: prefix)
 * @param {number} season - Season number (optional, for series)
 * @param {number} episode - Episode number (optional, for series)
 * @returns {Promise<Array>} - Array of stream objects
 */
async function getStreams(id, season = null, episode = null) {
    const cacheKey = `streams:${id}:${season}:${episode}`;
    const cached = getCached(cacheKey, config.CACHE_TTL.streams);
    if (cached) return cached;

    try {
        // Get content details first (which includes player data)
        const details = await getContentDetails(id);

        if (!details || !details.playerData) {
            return [];
        }

        const allStreams = [];

        // Decrypt each player tab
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

        // Convert to Stremio stream format
        const stremioStreams = filteredStreams.map(stream => ({
            name: stream.name,
            title: stream.episodeTitle || stream.name,
            url: stream.url,
            behaviorHints: {
                notWebReady: true
            }
        }));

        setCache(cacheKey, stremioStreams);
        return stremioStreams;
    } catch (error) {
        console.error(`Error getting streams for ${id}:`, error.message);
        return [];
    }
}

/**
 * Search for content
 *
 * @param {string} query - Search query
 * @returns {Promise<Array>} - Array of search results
 */
async function search(query) {
    if (!query || query.length < 2) {
        return [];
    }

    const cacheKey = `search:${query}`;
    const cached = getCached(cacheKey, 300); // 5 min cache for search
    if (cached) return cached;

    try {
        // UASerials uses POST for search with specific headers
        const response = await axios.post(
            `${config.BASE_URL}/`,
            `do=search&subaction=search&story=${encodeURIComponent(query)}`,
            {
                headers: {
                    ...config.HEADERS,
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Origin': config.BASE_URL,
                    'Referer': `${config.BASE_URL}/`
                },
                timeout: 15000
            }
        );

        const results = parser.parseSearchResults(response.data);
        setCache(cacheKey, results);
        return results;
    } catch (error) {
        console.error(`Search error for "${query}":`, error.message);
        return [];
    }
}

/**
 * Get content by IMDB ID
 *
 * @param {string} imdbId - IMDB ID (e.g., tt1234567)
 * @returns {Promise<Object|null>} - Content details or null
 */
async function getByImdbId(imdbId) {
    if (!imdbId || !imdbId.startsWith('tt')) {
        return null;
    }

    const cacheKey = `imdb:${imdbId}`;
    const cached = getCached(cacheKey, config.CACHE_TTL.meta);
    if (cached) return cached;

    try {
        // Search by IMDB ID
        const results = await search(imdbId);

        for (const result of results) {
            const details = await getContentByUrl(result.href);
            if (details && details.imdbId === imdbId) {
                setCache(cacheKey, details);
                return details;
            }
        }

        return null;
    } catch (error) {
        console.error(`Error getting content by IMDB ${imdbId}:`, error.message);
        return null;
    }
}

module.exports = {
    getCatalog,
    getContentDetails,
    getContentByUrl,
    getStreams,
    search,
    getByImdbId,
    fetchPage
};
