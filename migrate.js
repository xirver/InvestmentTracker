// Migra server/db.json nell'account utente specificato
// Uso: node migrate.js <username>

const fs = require('fs');
const path = require('path');

const username = process.argv[2];
if (!username) {
  console.error('Uso: node migrate.js <username>');
  process.exit(1);
}

const usersFile = path.join(__dirname, 'data', 'users.json');
const sourceDB  = path.join(__dirname, 'server', 'db.json');

if (!fs.existsSync(usersFile)) {
  console.error('Errore: data/users.json non trovato. Registra prima l\'account nell\'app.');
  process.exit(1);
}
if (!fs.existsSync(sourceDB)) {
  console.error('Errore: server/db.json non trovato.');
  process.exit(1);
}

const users = JSON.parse(fs.readFileSync(usersFile, 'utf-8'));
const user  = users.find(u => u.username.toLowerCase() === username.toLowerCase());

if (!user) {
  console.error(`Utente "${username}" non trovato. Utenti registrati: ${users.map(u => u.username).join(', ') || 'nessuno'}`);
  process.exit(1);
}

const destDir = path.join(__dirname, 'data', user.id);
const destDB  = path.join(destDir, 'db.json');

if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(sourceDB, destDB);

console.log(`Migrazione completata!`);
console.log(`  Utente : ${user.username} (${user.id})`);
console.log(`  Origine: server/db.json`);
console.log(`  Dest.  : data/${user.id}/db.json`);
