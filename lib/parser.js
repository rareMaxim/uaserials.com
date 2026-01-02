const cheerio = require('cheerio');
const config = require('./config');

/**
 * Parse catalog page HTML and extract content items
 *
 * @param {string} html - HTML content of catalog page
 * @param {string} category - Category key (series, films, etc.)
 * @returns {Array} - Array of content items
 */
function parseCatalog(html, category) {
    const $ = cheerio.load(html);
    const items = [];
    const categoryConfig = config.CATEGORIES[category];
    const contentType = categoryConfig ? categoryConfig.type : 'movie';

    $('.short-item').each((index, element) => {
        try {
            const $item = $(element);
            const $link = $item.find('a.short-img');
            const href = $link.attr('href') || '';

            // Extract ID from URL: /1693-sam-udoma-1990.html -> 1693
            const idMatch = href.match(/\/(\d+)-/);
            if (!idMatch) return;

            const id = idMatch[1];
            const uasId = `uas:${id}`;

            // Get poster
            const $img = $link.find('img');
            const poster = $img.attr('data-src') || $img.attr('src') || '';
            const fullPoster = poster.startsWith('http') ? poster : `${config.BASE_URL}${poster}`;

            // Get titles
            const titleUa = $item.find('.th-title').text().trim();
            const titleOriginal = $item.find('.th-title-oname').text().trim();

            // Get label (e.g., "7 серій з 8")
            const label = $item.find('.short-label span').text().trim();

            items.push({
                id: uasId,
                uasId: id,
                type: contentType,
                name: titleUa || titleOriginal,
                originalName: titleOriginal,
                poster: fullPoster,
                href: href,
                label: label
            });
        } catch (e) {
            console.error('Error parsing catalog item:', e.message);
        }
    });

    return items;
}

/**
 * Parse content detail page HTML
 *
 * @param {string} html - HTML content of detail page
 * @returns {Object} - Content metadata
 */
function parseContentPage(html) {
    const $ = cheerio.load(html);

    try {
        // Get ID from canonical URL or og:url
        const canonicalUrl = $('link[rel="canonical"]').attr('href') ||
                            $('meta[property="og:url"]').attr('content') || '';
        const idMatch = canonicalUrl.match(/\/(\d+)-/);
        const id = idMatch ? idMatch[1] : null;

        // Titles
        const titleUa = $('.oname_ua').text().trim() || $('h1.short-title').text().trim();
        const titleOriginal = $('.oname').text().trim();

        // Poster
        const posterPath = $('meta[property="og:image"]').attr('content') ||
                          $('.fimg img').attr('src') || '';
        const poster = posterPath.startsWith('http') ? posterPath : `${config.BASE_URL}${posterPath}`;

        // Background (same as poster for now)
        const background = poster;

        // IMDB
        const imdbLink = $('a.short-rate-imdb').attr('href') || '';
        const imdbMatch = imdbLink.match(/title\/(tt\d+)/);
        const imdbId = imdbMatch ? imdbMatch[1] : null;
        const imdbRating = $('a.short-rate-imdb span').text().trim();

        // Description
        const description = $('.ftext.full-text').first().text().trim();

        // Year
        const yearText = $('.short-list li').filter((i, el) => $(el).find('span').text().includes('Рік')).find('a').first().text().trim();
        const year = yearText ? parseInt(yearText, 10) : null;

        // Genres
        const genres = [];
        const genreLinks = $('.short-list li').filter((i, el) => $(el).find('span').text().includes('Жанр')).find('a');
        genreLinks.each((i, el) => {
            const genre = $(el).text().trim();
            if (genre && genre !== 'Серіал' && genre !== 'Фільм') {
                genres.push(genre);
            }
        });

        // Country
        const countries = [];
        const countryLinks = $('.short-list li').filter((i, el) => $(el).find('span').text().includes('Країна')).find('a');
        countryLinks.each((i, el) => {
            countries.push($(el).text().trim());
        });

        // Director
        const directorText = $('.short-list li').filter((i, el) => $(el).find('span').text().includes('Режисер')).text().replace('Режисер:', '').trim();
        const directors = directorText ? directorText.split(',').map(d => d.trim()) : [];

        // Cast
        const castText = $('.short-list li').filter((i, el) => $(el).find('span').text().includes('Актори')).text().replace('Актори:', '').trim();
        const cast = castText ? castText.split(',').map(c => c.trim()).slice(0, 10) : [];

        // Translation/Dubbing info
        const translationText = $('.short-list li').filter((i, el) => $(el).find('span').text().includes('Переклад')).find('.atype').text().trim();

        // Age rating
        const ageRating = $('.short-agerating span').first().text().trim();

        // Determine type from URL or content
        let type = 'movie';
        if (canonicalUrl.includes('/series/') || $('.short-list a[href*="/series/"]').length > 0) {
            type = 'series';
        } else if (canonicalUrl.includes('/cartoons/')) {
            type = 'series';
        }

        // Get player data
        const playerData = parsePlayerData($);

        return {
            id: id ? `uas:${id}` : null,
            uasId: id,
            type,
            name: titleUa || titleOriginal,
            originalName: titleOriginal,
            description,
            poster,
            background,
            year,
            imdbId,
            imdbRating: imdbRating ? parseFloat(imdbRating) : null,
            genres,
            country: countries.join(', '),
            director: directors,
            cast,
            translation: translationText,
            ageRating,
            playerData
        };
    } catch (e) {
        console.error('Error parsing content page:', e.message);
        return null;
    }
}

/**
 * Extract encrypted player data from page
 *
 * @param {CheerioAPI} $ - Cheerio instance
 * @returns {Object|null} - Encrypted player data
 */
function parsePlayerData($) {
    try {
        const playerControl = $('player-control');
        if (!playerControl.length) {
            return null;
        }

        // Get all data-tag attributes
        const playerDataList = [];
        const password = playerControl.attr('data-default') || config.PLAYER_PASSWORD;

        // Check for data-tag1, data-tag2, etc.
        for (let i = 1; i <= 10; i++) {
            const tagData = playerControl.attr(`data-tag${i}`);
            if (tagData) {
                try {
                    const parsed = JSON.parse(tagData);
                    playerDataList.push({
                        index: i,
                        data: parsed,
                        password
                    });
                } catch (e) {
                    // Skip invalid JSON
                }
            }
        }

        return playerDataList.length > 0 ? playerDataList : null;
    } catch (e) {
        console.error('Error parsing player data:', e.message);
        return null;
    }
}

/**
 * Parse search results page
 *
 * @param {string} html - HTML content of search results
 * @returns {Array} - Array of search results
 */
function parseSearchResults(html) {
    const $ = cheerio.load(html);
    const items = [];

    $('.short-item').each((index, element) => {
        try {
            const $item = $(element);
            const $link = $item.find('a.short-img');
            const href = $link.attr('href') || '';

            const idMatch = href.match(/\/(\d+)-/);
            if (!idMatch) return;

            const id = idMatch[1];

            // Get poster
            const $img = $link.find('img');
            const poster = $img.attr('data-src') || $img.attr('src') || '';
            const fullPoster = poster.startsWith('http') ? poster : `${config.BASE_URL}${poster}`;

            // Get titles
            const titleUa = $item.find('.th-title').text().trim();
            const titleOriginal = $item.find('.th-title-oname').text().trim();

            // Determine type from labels (Серіал, Фільм, Мультсеріал, etc.)
            let type = 'movie';
            const labelText = $item.find('.short-label span').first().text().trim().toLowerCase();
            if (labelText.includes('серіал') || labelText.includes('сезон') || labelText.includes('серій')) {
                type = 'series';
            }

            items.push({
                id: `uas:${id}`,
                uasId: id,
                type,
                name: titleUa || titleOriginal,
                originalName: titleOriginal,
                poster: fullPoster,
                href
            });
        } catch (e) {
            console.error('Error parsing search result:', e.message);
        }
    });

    return items;
}

/**
 * Get total pages from pagination
 *
 * @param {string} html - HTML content
 * @returns {number} - Total number of pages
 */
function getTotalPages(html) {
    const $ = cheerio.load(html);
    const lastPageLink = $('.navigation a').last();

    if (lastPageLink.length) {
        const href = lastPageLink.attr('href') || '';
        const pageMatch = href.match(/page\/(\d+)/);
        if (pageMatch) {
            return parseInt(pageMatch[1], 10);
        }
    }

    return 1;
}

module.exports = {
    parseCatalog,
    parseContentPage,
    parsePlayerData,
    parseSearchResults,
    getTotalPages
};
