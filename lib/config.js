module.exports = {
    // Base URL of the site
    BASE_URL: 'https://uaserials.com',

    // Player decryption password (extracted from obfuscated player.min.js)
    // The password is hardcoded in the JS as a hex string + '12'
    PLAYER_PASSWORD: '297796CCB81D25512',

    // Categories configuration
    CATEGORIES: {
        series: {
            path: '/series/',
            type: 'series',
            name: 'Серіали'
        },
        films: {
            path: '/films/',
            type: 'movie',
            name: 'Фільми'
        },
        cartoons: {
            path: '/cartoons/',
            type: 'series',
            name: 'Мультсеріали'
        },
        fcartoon: {
            path: '/fcartoon/',
            type: 'movie',
            name: 'Мультфільми'
        }
    },

    // Genres mapping (category ID -> name)
    GENRES: {
        // Series genres
        2: 'Міні-серіал',
        3: 'Фантастика',
        4: 'Драма',
        5: 'Детектив',
        6: 'Трилер',
        7: 'Комедія',
        8: 'Вестерн',
        9: 'Кримінал',
        10: 'Біографічний',
        11: 'Жахи',
        12: 'Фентезі',
        13: 'Бойовик',
        14: 'Мелодрама',
        16: 'Пригоди',
        17: 'Історичний',
        18: 'Військовий',
        19: 'Музичний',
        20: 'Сімейний',
        25: 'Документальний',
        27: 'Субтитрований',
        // Film genres
        29: 'Драма',
        30: 'Комедія',
        31: 'Мелодрама',
        32: 'Фантастика',
        33: 'Фентезі',
        34: 'Жахи',
        35: 'Трилер',
        36: 'Детектив',
        37: 'Кримінал',
        38: 'Бойовик',
        39: 'Вестерн',
        40: 'Сімейний',
        41: 'Пригоди',
        42: 'Історичний',
        43: 'Військовий',
        44: 'Музичний',
        45: 'Мюзикл',
        46: 'Біографічний',
        47: 'Документальний',
        48: 'Спортивний',
        51: 'Реаліті-шоу',
        53: 'Короткометражний',
        54: 'Спортивний'
    },

    // Request headers to mimic browser
    HEADERS: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'uk-UA,uk;q=0.9,en-US;q=0.8,en;q=0.7',
        'Accept-Encoding': 'gzip, deflate, br'
    },

    // Cache TTL in seconds
    CACHE_TTL: {
        catalog: 3600,      // 1 hour
        meta: 86400,        // 24 hours
        streams: 1800       // 30 minutes
    }
};
