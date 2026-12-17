// pm2 process for Movement Twin (SheROX survey). Started/reloaded by backend/deploy/deploy.sh:
//   pm2 startOrReload backend/deploy/ecosystem.config.cjs && pm2 save
// Settings come from backend/.env (read by the app itself). Port: APP_PORT in backend/.env, default 8020.
const path = require('path');
const fs = require('fs');

const backend = path.resolve(__dirname, '..');
const env = fs.existsSync(path.join(backend, '.env')) ? fs.readFileSync(path.join(backend, '.env'), 'utf8') : '';
const port = (env.match(/^APP_PORT=(\d+)/m) || [])[1] || '8020';

module.exports = {
  apps: [
    {
      name: 'sherox-servey',
      cwd: backend,
      script: path.join(backend, '.venv', 'bin', 'uvicorn'),
      args: `app.main:app --host 127.0.0.1 --port ${port} --workers 2 --proxy-headers --forwarded-allow-ips 127.0.0.1`,
      interpreter: 'none',
      autorestart: true,
      max_restarts: 20,
      restart_delay: 3000,
      kill_timeout: 8000,
      env: { PYTHONUNBUFFERED: '1' },
    },
  ],
};
