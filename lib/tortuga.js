/**
 * Tortuga.tw player extractor
 * Extracts m3u8 stream URLs from tortuga.tw player pages
 */

const axios = require('axios');
const config = require('./config');

/**
 * Extract m3u8 URL from tortuga.tw player page
 *
 * @param {string} tortugaUrl - URL like https://tortuga.tw/vod/67628
 * @returns {Promise<Object|null>} - Stream info with m3u8 URL
 */
async function extractStream(tortugaUrl) {
    try {
        const response = await axios.get(tortugaUrl, {
            headers: {
                'User-Agent': config.HEADERS['User-Agent'],
                'Referer': config.BASE_URL + '/'
            },
            timeout: 15000
        });

        const html = response.data;

        // Find TortugaCore initialization with file parameter
        // Pattern: file: "BASE64_ENCODED_REVERSED_URL"
        const fileMatch = html.match(/file:\s*["']([^"']+)["']/);
        const posterMatch = html.match(/poster:\s*["']([^"']+)["']/);
        const subtitleMatch = html.match(/subtitle:\s*["']([^"']*?)["']/);

        if (!fileMatch) {
            console.error('Could not find file parameter in tortuga page');
            return null;
        }

        // Decode and reverse the URL
        const encodedUrl = fileMatch[1];
        const m3u8Url = decodeReversedBase64(encodedUrl);

        let posterUrl = null;
        if (posterMatch && posterMatch[1]) {
            posterUrl = decodeReversedBase64(posterMatch[1]);
        }

        let subtitleUrl = null;
        if (subtitleMatch && subtitleMatch[1]) {
            subtitleUrl = decodeReversedBase64(subtitleMatch[1]);
        }

        return {
            url: m3u8Url,
            poster: posterUrl,
            subtitle: subtitleUrl,
            source: 'tortuga.tw'
        };
    } catch (error) {
        console.error(`Error extracting from tortuga ${tortugaUrl}:`, error.message);
        return null;
    }
}

/**
 * Decode base64 and reverse the string to get actual URL
 *
 * @param {string} encoded - Base64 encoded reversed URL
 * @returns {string} - Decoded URL
 */
function decodeReversedBase64(encoded) {
    try {
        // Remove trailing = padding issues
        const cleaned = encoded.replace(/=+$/, '');
        // Add proper padding
        const padded = cleaned + '='.repeat((4 - (cleaned.length % 4)) % 4);

        // Decode base64
        const decoded = Buffer.from(padded, 'base64').toString('utf8');

        // Reverse the string
        const reversed = decoded.split('').reverse().join('');

        return reversed;
    } catch (error) {
        console.error('Error decoding base64:', error.message);
        return encoded;
    }
}

/**
 * Extract stream from tortuga URL with quality options
 *
 * @param {string} tortugaUrl - Tortuga player URL
 * @returns {Promise<Array>} - Array of stream objects for Stremio
 */
async function getStreams(tortugaUrl) {
    const streamInfo = await extractStream(tortugaUrl);

    if (!streamInfo || !streamInfo.url) {
        return [];
    }

    // Return stream in Stremio format
    return [{
        name: 'UASerials',
        title: 'HLS Stream (Ukrainian)',
        url: streamInfo.url,
        behaviorHints: {
            notWebReady: false,
            bingeGroup: 'uaserials'
        }
    }];
}

/**
 * Parse tortuga URL from iframe src
 *
 * @param {string} iframeSrc - iframe src attribute
 * @returns {string|null} - Cleaned tortuga URL
 */
function parseTortugaUrl(iframeSrc) {
    if (!iframeSrc) return null;

    // Handle both full URLs and relative paths
    if (iframeSrc.includes('tortuga.tw')) {
        return iframeSrc.split('?')[0]; // Remove query params
    }

    return null;
}

module.exports = {
    extractStream,
    getStreams,
    decodeReversedBase64,
    parseTortugaUrl
};
