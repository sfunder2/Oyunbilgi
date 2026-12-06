'use strict';
const path = require('path');
const { createApp } = require('./src/app');

const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json');

const { server } = createApp({ dataFile: DATA_FILE });
// Görsel sorular: Steam'in herkese açık verisi arka planda yüklenir (VISUAL_QUESTIONS=0 ile kapatılır).
if (process.env.VISUAL_QUESTIONS !== '0') require('./src/visual').start({ dir: path.dirname(DATA_FILE) });
server.listen(PORT, () => {
  console.log(`Oyunbilgi http://localhost:${PORT} adresinde çalışıyor`);
});
