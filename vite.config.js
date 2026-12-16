/*
|--------------------------------------------------------------------------
| Vite: compila CSS (Tailwind) e JavaScript delle pagine
|--------------------------------------------------------------------------
| - "npm run build": file compilati in public/build, con public/build/manifest.json che dice al server
|   (server/vite.js) come si chiama il file compilato di ogni sorgente.
| - "npm run dev": server di Vite su http://127.0.0.1:5173, sempre aggiornato. Finché è acceso il suo
|   indirizzo sta nel file public/hot (lo scrive il plugin qui sotto e lo toglie quando si chiude):
|   le pagine caricano CSS e JavaScript da lì.
*/

import { rmSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const DEV_SERVER = 'http://127.0.0.1:5173';
const HOT_FILE = 'public/hot';

function hotFile() {
    const remove = () => rmSync(HOT_FILE, { force: true });
    return {
        name: 'tab-manager-hot-file',
        configureServer(server) {
            server.httpServer?.once('listening', () => writeFileSync(HOT_FILE, DEV_SERVER));
            server.httpServer?.once('close', remove);
            process.once('exit', remove);
            for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
                process.once(signal, () => {
                    remove();
                    process.exit();
                });
            }
        },
    };
}

export default defineConfig(({ command }) => ({
    // I file compilati si servono da /build/; il server di sviluppo li serve dalla radice.
    base: command === 'build' ? '/build/' : '/',
    publicDir: false,
    plugins: [tailwindcss(), hotFile()],
    build: {
        outDir: 'public/build',
        emptyOutDir: true,
        manifest: 'manifest.json',
        rollupOptions: {
            input: ['resources/css/app.css', 'resources/js/app.js', 'resources/js/tab-editor.js', 'resources/js/tab-pages.js', 'resources/js/library.js', 'resources/js/music-stand.js'],
        },
    },
    server: {
        host: '127.0.0.1',
        port: 5173,
        strictPort: true,
        origin: DEV_SERVER,
        cors: true,
    },
}));
