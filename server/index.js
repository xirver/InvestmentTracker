const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const YahooFinanceClass = require('yahoo-finance2').default;
const yahooFinance = new YahooFinanceClass({ suppressNotices: ['yahooSurvey'] });

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const DATA_DIR = path.join(__dirname, '..', 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

app.use(cors());
app.use(express.json());

// Serve React build in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '..', 'client', 'dist')));
}

// ── Helpers ────────────────────────────────────────────────────────────────

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readUsers() {
  ensureDir(DATA_DIR);
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]');
  return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8'));
}

function writeUsers(users) {
  ensureDir(DATA_DIR);
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function dbPath(userId) {
  const dir = path.join(DATA_DIR, userId);
  ensureDir(dir);
  return path.join(dir, 'db.json');
}

const EMPTY_DB = {
  transactions: [],
  preferences: { assetOrder: [], hiddenAssets: [], goal: null, includeCryptoInDashboard: false },
  assets: {},
};

function readDB(userId) {
  const file = dbPath(userId);
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify(EMPTY_DB, null, 2));
    return JSON.parse(JSON.stringify(EMPTY_DB));
  }
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

function writeDB(userId, data) {
  fs.writeFileSync(dbPath(userId), JSON.stringify(data, null, 2));
}

// ── Auth middleware ────────────────────────────────────────────────────────

function authMiddleware(req, res, next) {
  const header = req.headers['authorization'];
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Non autenticato' });
  }
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET);
    req.userId = payload.userId;
    req.username = payload.username;
    next();
  } catch {
    res.status(401).json({ error: 'Token non valido o scaduto' });
  }
}

// ── Auth routes ────────────────────────────────────────────────────────────

app.post('/api/auth/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username e password obbligatori' });
  if (username.length < 3) return res.status(400).json({ error: 'Username troppo corto (min 3 caratteri)' });
  if (password.length < 6) return res.status(400).json({ error: 'Password troppo corta (min 6 caratteri)' });

  const users = readUsers();
  if (users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
    return res.status(409).json({ error: 'Username già in uso' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userId = Date.now().toString(36) + Math.random().toString(36).slice(2);
  users.push({ id: userId, username, passwordHash, createdAt: new Date().toISOString() });
  writeUsers(users);
  readDB(userId); // crea db vuoto per il nuovo utente

  const token = jwt.sign({ userId, username }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, username });
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username e password obbligatori' });

  const users = readUsers();
  const user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
  if (!user) return res.status(401).json({ error: 'Credenziali non valide' });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Credenziali non valide' });

  const token = jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, username: user.username });
});

// ── Portfolio API (tutte le route protette da JWT) ─────────────────────────

app.get('/api/portfolio', authMiddleware, (req, res) => {
  res.json(readDB(req.userId));
});

app.post('/api/transactions', authMiddleware, (req, res) => {
  const db = readDB(req.userId);
  const tx = { id: Date.now().toString(), ...req.body, createdAt: new Date().toISOString() };
  db.transactions.push(tx);
  writeDB(req.userId, db);
  res.json(tx);
});

app.put('/api/transactions/:id', authMiddleware, (req, res) => {
  const db = readDB(req.userId);
  const idx = db.transactions.findIndex(t => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  db.transactions[idx] = { ...db.transactions[idx], ...req.body };
  writeDB(req.userId, db);
  res.json(db.transactions[idx]);
});

app.delete('/api/transactions/:id', authMiddleware, (req, res) => {
  const db = readDB(req.userId);
  db.transactions = db.transactions.filter(t => t.id !== req.params.id);
  writeDB(req.userId, db);
  res.json({ ok: true });
});

app.put('/api/assets/:symbol/price', authMiddleware, (req, res) => {
  const db = readDB(req.userId);
  const { price, name, yahooSymbol } = req.body;
  const symbol = req.params.symbol;
  db.assets[symbol] = {
    ...db.assets[symbol],
    name: name || db.assets[symbol]?.name || symbol,
    currentPrice: parseFloat(price),
    lastUpdated: new Date().toISOString(),
    ...(yahooSymbol ? { yahooSymbol } : {}),
  };
  writeDB(req.userId, db);
  res.json(db.assets[symbol]);
});

app.put('/api/preferences', authMiddleware, (req, res) => {
  const db = readDB(req.userId);
  db.preferences = { ...db.preferences, ...req.body };
  writeDB(req.userId, db);
  res.json(db.preferences);
});

// ── Price fetch ────────────────────────────────────────────────────────────

async function fetchPrice(symbol, preferredExchange, instrumentType, cachedYahooSymbol) {
  const candidates = [];
  const add = (t) => { if (t && !candidates.includes(t)) candidates.push(t); };

  if (instrumentType === 'Crypto') {
    add(symbol + '-EUR');
    add(symbol + '-USD');
    if (cachedYahooSymbol && cachedYahooSymbol.endsWith('-EUR')) candidates.unshift(cachedYahooSymbol);
  } else {
    if (cachedYahooSymbol) add(cachedYahooSymbol);

    // Se il simbolo contiene già un suffisso (es. AGGH.MI), provalo direttamente
    // e ricava anche il simbolo base per esplorare tutte le borse
    const baseSymbol = symbol.includes('.') ? symbol.split('.')[0] : symbol;

    if (preferredExchange && preferredExchange !== 'US') add(baseSymbol + preferredExchange);
    if (preferredExchange === 'US') add(baseSymbol);

    // Se il simbolo ha già un suffisso, ha priorità massima
    if (symbol !== baseSymbol) add(symbol);

    for (const sfx of ['', '.DE', '.MI', '.AS', '.L', '.PA']) {
      add(baseSymbol + sfx);
    }
  }

  for (const ticker of candidates) {
    try {
      const quote = await yahooFinance.quote(ticker);
      if (quote?.regularMarketPrice) {
        return {
          price: quote.regularMarketPrice,
          currency: quote.currency || 'EUR',
          yahooSymbol: ticker,
          longName: quote.longName || quote.shortName || null,
        };
      }
    } catch {}
  }
  return null;
}

app.get('/api/prices/quote', authMiddleware, async (req, res) => {
  const { symbol } = req.query;
  if (!symbol) return res.status(400).json({ error: 'symbol obbligatorio' });
  const result = await fetchPrice(symbol.toUpperCase(), null, null);
  if (result) res.json(result);
  else res.status(404).json({ error: 'Simbolo non trovato' });
});

app.post('/api/prices/refresh', authMiddleware, async (req, res) => {
  const db = readDB(req.userId);
  const symbols = [...new Set(db.transactions.map(t => t.symbol))];

  const exchangeBySymbol = {};
  const instrumentTypeBySymbol = {};
  for (const tx of db.transactions) {
    if (tx.exchange) exchangeBySymbol[tx.symbol] = tx.exchange;
    if (tx.instrumentType) instrumentTypeBySymbol[tx.symbol] = tx.instrumentType;
  }

  const updated = [];
  const failed = [];

  for (const symbol of symbols) {
    const result = await fetchPrice(symbol, exchangeBySymbol[symbol], instrumentTypeBySymbol[symbol], db.assets[symbol]?.yahooSymbol);
    if (result) {
      db.assets[symbol] = {
        ...db.assets[symbol],
        name: db.assets[symbol]?.name || result.longName || symbol,
        currentPrice: result.price,
        currency: result.currency,
        yahooSymbol: result.yahooSymbol,
        lastUpdated: new Date().toISOString(),
      };
      updated.push({ symbol, price: result.price, yahooSymbol: result.yahooSymbol });
    } else {
      failed.push(symbol);
    }
  }

  writeDB(req.userId, db);
  res.json({ updated, failed, assets: db.assets });
});

// ── Catch-all per React Router (production) ───────────────────────────────

if (process.env.NODE_ENV === 'production') {
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'client', 'dist', 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server avviato su http://localhost:${PORT}`);
  console.log(`Dati in: ${DATA_DIR}`);
});