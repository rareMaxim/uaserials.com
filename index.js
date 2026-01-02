const { serveHTTP } = require('stremio-addon-sdk');
const os = require('os');
const addon = require('./addon');

const PORT = process.env.PORT || 7000;

// Get local network IP
function getLocalIP() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return 'localhost';
}

const localIP = getLocalIP();

serveHTTP(addon, { port: PORT });

console.log(`
╔════════════════════════════════════════════════════════════════╗
║                    UASerials Stremio Addon                     ║
╠════════════════════════════════════════════════════════════════╣
║                                                                ║
║  Local:   http://localhost:${PORT}/manifest.json                   ║
║  Network: http://${localIP}:${PORT}/manifest.json${' '.repeat(Math.max(0, 20 - localIP.length))}║
║                                                                ║
║  Для встановлення в Stremio:                                   ║
║  1. Відкрийте Stremio на будь-якому пристрої в мережі          ║
║  2. Перейдіть в Addons -> Community Addons                     ║
║  3. Введіть Network URL в пошукове поле                        ║
║  4. Натисніть "Install"                                        ║
║                                                                ║
╚════════════════════════════════════════════════════════════════╝
`);
