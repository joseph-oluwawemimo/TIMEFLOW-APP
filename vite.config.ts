import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';
const { createRemoteRelay } = createRequire(import.meta.url)('./electron/remoteRelay.cjs');

const DISPLAY_RELAY_PATH = '/__timeflow/display-sync';

function timeflowDisplayRelay() {
  let latestState = '';
  let latestTimestamp = 0;
  const configureServer = (server: any) => {
      server.middlewares.use(createRemoteRelay({ getState: () => latestState }));
      server.middlewares.use((req: any, res: any, next: () => void) => {
        if (req.url?.split('?')[0] !== DISPLAY_RELAY_PATH) {
          next();
          return;
        }

        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(`http://${req.headers.host}`).hostname) || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) {
          res.statusCode = 403; res.end('Use a paired phone remote for LAN access. Display relay is laptop-local.'); return;
        }

        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Cache-Control', 'no-store');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method === 'DELETE') {
          latestState = '';
          latestTimestamp = 0;
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method === 'GET') {
          if (!latestState) {
            res.statusCode = 204;
            res.end();
            return;
          }
          res.setHeader('Content-Type', 'application/json');
          res.statusCode = 200;
          res.end(latestState);
          return;
        }

        if (req.method === 'POST') {
          let body = '';
          let tooLarge = false;
          req.on('data', (chunk: Buffer) => {
            if (tooLarge) return;
            body += chunk.toString();
            if (body.length > 1_000_000) {
              tooLarge = true;
              console.error('TIMEFLOW display relay rejected a payload larger than 1 MB.');
              res.statusCode = 413;
              res.end('TIMEFLOW display state exceeded 1 MB');
            }
          });
          req.on('end', () => {
            if (tooLarge) return;
            try {
              const parsed = JSON.parse(body);
              if (parsed?.type !== 'SYNC_STATE') throw new Error('Expected a SYNC_STATE payload');
              const msgTs = parsed.broadcastTimestamp || Date.now();
              if (latestTimestamp > 0 && msgTs < latestTimestamp) {
                // Ignore stale message from former event or slower client
                res.statusCode = 204;
                res.end();
                return;
              }
              latestTimestamp = msgTs;
              latestState = JSON.stringify(parsed);
              res.statusCode = 204;
              res.end();
            } catch (error) {
              console.error('TIMEFLOW display relay rejected a payload:', error);
              res.statusCode = 400;
              res.end('Invalid TIMEFLOW display state');
            }
          });
          req.on('error', (error: Error) => console.error('TIMEFLOW display relay request failed:', error));
          return;
        }

        res.statusCode = 405;
        res.end('Method not allowed');
      });
  };
  return { name: 'timeflow-display-relay', configureServer, configurePreviewServer: configureServer };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), timeflowDisplayRelay()],
  server: {
    port: 5173,
    host: true,
    watch: {
      ignored: ['**/dist-electron/**']
    }
  }
});
