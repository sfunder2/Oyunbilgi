'use strict';
// Basit JSON dosyası tabanlı kalıcı depo. v1 için yeterli; ileride bir veritabanına taşınabilir.
const fs = require('fs');
const path = require('path');

class Store {
  constructor(file) {
    this.file = file;
    this.db = null;
    if (file && file.endsWith('.sqlite')) {
      const { DatabaseSync } = require('node:sqlite');
      fs.mkdirSync(path.dirname(file), {recursive:true});
      this.db = new DatabaseSync(file);
      this.db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL)');
    }
    this.data = { users: {}, tokens: {}, matches: [] };
    if (this.db) {
      const row = this.db.prepare('SELECT payload FROM state WHERE id=1').get();
      if(row) this.data = {...this.data,...JSON.parse(row.payload)};
    } else if (file && fs.existsSync(file)) {
      this.data = { ...this.data, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    }
  }

  save() {
    if (!this.file) return;
    if(this.db){this.db.prepare('INSERT INTO state(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').run(JSON.stringify(this.data));return;}
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store };
