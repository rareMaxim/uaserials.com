const CryptoJS = require('crypto-js');
const config = require('./config');

/**
 * Decrypt player data using AES with PBKDF2 key derivation
 * Algorithm and password extracted from obfuscated player.min.js
 *
 * The password is hardcoded in the site's JS as '297796CCB81D25512'
 * (constructed as _0x5433d5(0x51,0x5a,0x1a) + '12')
 *
 * @param {Object|string} encryptedData - Object with ciphertext, iv, and salt (or JSON string)
 * @returns {Object|null} - Decrypted player data or null on error
 */
function decryptPlayerData(encryptedData) {
    try {
        // Parse if string
        if (typeof encryptedData === 'string') {
            encryptedData = JSON.parse(encryptedData);
        }

        if (!encryptedData || !encryptedData.ciphertext || !encryptedData.iv || !encryptedData.salt) {
            console.error('Invalid encrypted data structure');
            return null;
        }

        const password = config.PLAYER_PASSWORD;

        // Parse salt from hex
        const salt = CryptoJS.enc.Hex.parse(encryptedData.salt);

        // Derive key using PBKDF2 with SHA512
        const key = CryptoJS.PBKDF2(password, salt, {
            hasher: CryptoJS.algo.SHA512,
            keySize: 8,      // 256 bits (8 * 32 = 256)
            iterations: 999
        });

        // Parse IV from hex
        const iv = CryptoJS.enc.Hex.parse(encryptedData.iv);

        // Decrypt using AES
        const decrypted = CryptoJS.AES.decrypt(encryptedData.ciphertext, key, {
            iv: iv
        });

        // Convert to UTF8 string and parse JSON
        const decryptedStr = decrypted.toString(CryptoJS.enc.Utf8);

        if (!decryptedStr) {
            console.error('Decryption resulted in empty string');
            return null;
        }

        return JSON.parse(decryptedStr);
    } catch (error) {
        console.error('Decryption error:', error.message);
        return null;
    }
}

/**
 * Extract video streams from decrypted player data
 *
 * @param {Object} playerData - Decrypted player data
 * @returns {Array} - Array of stream objects
 */
function extractStreams(playerData) {
    const streams = [];

    if (!playerData || !Array.isArray(playerData)) {
        return streams;
    }

    // Player data can have different structures:
    // 1. Direct URL: { url: "...", tabName: "..." }
    // 2. Seasons/Episodes: { seasons: [...], tabName: "..." }
    // 3. Episodes only: { episodes: [...], tabName: "..." }

    for (const tab of playerData) {
        const tabName = tab.tabName || 'Unknown';

        if (tab.url) {
            // Direct URL (usually for movies)
            streams.push({
                name: tabName,
                url: tab.url,
                type: 'movie'
            });
        } else if (tab.seasons) {
            // Series with seasons
            for (let sIdx = 0; sIdx < tab.seasons.length; sIdx++) {
                const season = tab.seasons[sIdx];
                const seasonNum = sIdx + 1;
                const seasonTitle = season.title || `Сезон ${seasonNum}`;

                if (season.episodes) {
                    for (let eIdx = 0; eIdx < season.episodes.length; eIdx++) {
                        const episode = season.episodes[eIdx];
                        const episodeNum = eIdx + 1;
                        const episodeTitle = episode.title || `Серія ${episodeNum}`;

                        if (episode.sounds) {
                            // Multiple audio tracks
                            for (const sound of episode.sounds) {
                                if (sound.url) {
                                    streams.push({
                                        name: `${tabName} - ${sound.title || 'Озвучка'}`,
                                        url: sound.url,
                                        season: seasonNum,
                                        episode: episodeNum,
                                        seasonTitle,
                                        episodeTitle,
                                        type: 'series'
                                    });
                                }
                            }
                        } else if (episode.url) {
                            streams.push({
                                name: tabName,
                                url: episode.url,
                                season: seasonNum,
                                episode: episodeNum,
                                seasonTitle,
                                episodeTitle,
                                type: 'series'
                            });
                        }
                    }
                }
            }
        } else if (tab.episodes) {
            // Episodes without seasons (mini-series or single season)
            for (let eIdx = 0; eIdx < tab.episodes.length; eIdx++) {
                const episode = tab.episodes[eIdx];
                const episodeNum = eIdx + 1;
                const episodeTitle = episode.title || `Серія ${episodeNum}`;

                if (episode.sounds) {
                    for (const sound of episode.sounds) {
                        if (sound.url) {
                            streams.push({
                                name: `${tabName} - ${sound.title || 'Озвучка'}`,
                                url: sound.url,
                                season: 1,
                                episode: episodeNum,
                                episodeTitle,
                                type: 'series'
                            });
                        }
                    }
                } else if (episode.url) {
                    streams.push({
                        name: tabName,
                        url: episode.url,
                        season: 1,
                        episode: episodeNum,
                        episodeTitle,
                        type: 'series'
                    });
                }
            }
        }
    }

    return streams;
}

module.exports = {
    decryptPlayerData,
    extractStreams
};
