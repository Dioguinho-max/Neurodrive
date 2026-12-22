'use strict';
const path = require('node:path');
const { createApp } = require('./server.cjs');
if (!process.env.ND_DATA) throw new Error('Missing desktop data directory');
const server = createApp({database: path.join(process.env.ND_DATA, 'neurodrive.sqlite')});
server.on('error', () => process.exit(1));
server.listen(47962, '127.0.0.1', () => console.log('ready'));
// EOF also handles a launcher crash. Never leave the local server running.
process.stdin.on('end', () => {
  server.close(() => process.exit(0));
  server.closeAllConnections();
});
process.stdin.resume();
