'use strict';
const path = require('path');
const { createApp } = require('./src/app');

const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json');

const { server } = createApp({ dataFile: DATA_FILE });
server.listen(PORT, () => {
  console.log(`Oyunbilgi http://localhost:${PORT} adresinde çalışıyor`);
});
