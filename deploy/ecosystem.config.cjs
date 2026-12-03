/**
 * PM2 (https://pm2.keymetrics.io) for DEVELOPMENT: `npm run pm2:start` keeps the built server running in the
 * background with automatic restart and `npm run pm2:logs` to follow it. For everyday use prefer the
 * system service (`npm run service install`), which also starts at boot.
 */
module.exports = {
  apps: [
    {
      name: 'lousia',
      script: 'dist/server.js',
      cwd: require('node:path').join(__dirname, '..'),
      env: { LOUSA_KEEPALIVE: '1' },
      autorestart: true,
      restart_delay: 2000,
      max_restarts: 10,
      // rebuild with `npm run build` and PM2 restarts on its own
      watch: ['dist/server.js'],
      kill_timeout: 10000,
      out_file: '.lousa-cache/logs/pm2-out.log',
      error_file: '.lousa-cache/logs/pm2-error.log',
      time: true,
    },
  ],
}
