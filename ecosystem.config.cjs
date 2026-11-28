module.exports = {
  apps: [{ name: 'cartown-hd', script: 'server/index.js', cwd: __dirname, instances: 1, max_memory_restart: '1500M',
    env: { NODE_ENV: 'production' } }],
};
