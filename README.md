# 📈 InvestmentTracker

Webapp locale per il tracciamento degli investimenti personali (Fineco e non solo).  
Interfaccia dark, dati persistiti su file JSON locale, nessun database da installare.

---

## Avvio rapido

### Modalità locale (sviluppo)

**Prerequisiti:** [Node.js](https://nodejs.org/) v18 o superiore

```bash
# Installazione (prima volta)
npm install
cd client && npm install && cd ..

# Avvio
npm run dev
```

Apri il browser su **http://localhost:5173**

Al primo avvio ti verrà chiesto di registrare un account. I dati vengono salvati in `data/<userId>/db.json`.

### Modalità Docker (NAS / server)

**Prerequisiti:** Docker e Docker Compose installati

```bash
# 1. Modifica JWT_SECRET in docker-compose.yml con una stringa segreta a tua scelta

# 2. Build e avvio
docker-compose up -d

# 3. Aggiornamenti futuri
docker-compose build && docker-compose up -d
```

Apri il browser su **http://ip-del-nas:3001**

I dati vengono salvati nella cartella `data/` accanto al `docker-compose.yml` — fai il backup di questa cartella.

---

## Struttura del progetto

```
InvestmentTracker/
├── package.json              # Script root + dipendenze server
├── server/
│   ├── index.js              # Server Express — API REST
│   └── db.json               # Database locale (file JSON)
└── client/
    ├── package.json
    ├── vite.config.js        # Proxy /api → localhost:3001
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx            # Routing + fetch globale
        ├── index.css          # Design system dark theme
        ├── api.js             # Wrapper chiamate HTTP
        ├── utils.js           # Calcoli PMC, P&L, dati grafici
        └── components/
            ├── Navbar.jsx
            ├── Dashboard.jsx
            ├── Portfolio.jsx
            ├── CryptoPortfolio.jsx
            ├── Simulator.jsx
            ├── Transactions.jsx
            ├── TransactionModal.jsx
            ├── CryptoModal.jsx
            └── PriceModal.jsx
```

---

## Funzionalità

### Simulatore PAC `/simulator`
- Parametri: investimento mensile, durata (anni), rendimento annuo atteso
- Fiscalità per paese: Italia (26%), Germania (26.375%), Francia (30%), Spagna (19%), Portogallo (28%), Paesi Bassi (36%), Belgio (0%), UK (20%), Svizzera (0%), USA (15%), aliquota personalizzata
- KPI: totale versato, valore lordo, plusvalenza, imposte, valore netto
- Grafico area: proiezione versato / lordo / netto nel tempo
- Tabella milestone: confronto anno per anno

### Dashboard `/`
- KPI: totale investito, valore attuale, P&L in € e in %
- Grafico area: investimento cumulativo nel tempo
- Grafico torta: allocazione % per asset
- Grafico barre: importo investito per mese (PAC)
- **Obiettivo Portafoglio**: imposta un target in €, barra di progresso, calcolo del tempo stimato al ritmo attuale e del PAC mensile necessario per raggiungerlo entro una data

### Portafoglio `/portfolio`
- Solo strumenti Fineco (ETF, ETC, azioni) — le crypto da exchange sono escluse
- Tabella per asset con: quantità, PMC, prezzo attuale, valore, P&L € e %
- P&L separato in lordo (solo prezzi, stile Fineco) e netto (dopo commissioni)
- Posizioni chiuse: sezione dedicata per asset interamente venduti con P&L realizzato
- Drag & drop per riordinare, toggle visibilità, aggiornamento prezzi live via Yahoo Finance

### Crypto `/crypto`
- Portafoglio separato per asset detenuti su exchange (Coinbase, Binance, ecc.)
- Form ottimizzato Coinbase: inserisci Totale pagato + Totale parziale + Quantità → commissioni e prezzo calcolati automaticamente
- KPI: investito netto, valore attuale, P&L (basato su pureCost, commissioni escluse)
- Prezzi live via Yahoo Finance (simboli `-EUR`: BTC-EUR, ETH-EUR, XRP-EUR)
- P&L per singolo asset con data primo acquisto, storico transazioni, posizioni chiuse

### Transazioni `/transactions`
- Tabella di tutte le operazioni (acquisto/vendita), ordinate per data
- Aggiunta nuova transazione: data, asset, simbolo, tipo, quantità, prezzo, commissioni, note
- Eliminazione transazione
- KPI: totale acquistato, n° acquisti, n° vendite, commissioni totali

---

## API Server (porta 3001)

| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| GET | `/api/portfolio` | Restituisce tutti i dati (transazioni + asset) |
| POST | `/api/transactions` | Aggiunge una transazione |
| PUT | `/api/transactions/:id` | Modifica una transazione |
| DELETE | `/api/transactions/:id` | Elimina una transazione |
| PUT | `/api/assets/:symbol/price` | Aggiorna il prezzo attuale di un asset |
| POST | `/api/prices/refresh` | Fetch prezzi da Yahoo Finance per tutti gli asset |
| PUT | `/api/preferences` | Salva preferenze utente (ordine asset, nascosti, obiettivo, includeCrypto) |

---

## Database locale

Il file `server/db.json` è il "database". È leggibile e modificabile a mano.

```json
{
  "transactions": [
    {
      "id": "1713351600000",
      "date": "2024-04-17",
      "name": "iShares Core MSCI World ETF",
      "symbol": "SWDA",
      "type": "buy",
      "quantity": 10,
      "price": 85.50,
      "fees": 2.95,
      "notes": "PAC mensile",
      "createdAt": "2024-04-17T10:00:00.000Z"
    }
  ],
  "assets": {
    "SWDA": {
      "name": "iShares Core MSCI World ETF",
      "currentPrice": 92.30,
      "lastUpdated": "2024-04-17T10:00:00.000Z"
    }
  }
}
```

---

## Calcoli

- **PMC ETF/Azione/Crypto**: `somma(quantità × prezzo)` — senza commissioni (stile Fineco)
- **PMC ETC**: `controvalore / quantità` — commissioni incluse (stile Fineco per prodotti ETC)
- **P&L Lordo**: `(prezzo_attuale × quantità) - pureCost` — solo variazione prezzi, senza commissioni
- **P&L Netto**: P&L Lordo − commissioni totali — rendimento reale
- **Crypto P&L**: `currentValue - pureCost` — commissioni sempre escluse (non incidono sull'investimento)
- **Valore attuale**: calcolato solo se il prezzo è stato aggiornato (manualmente o via Yahoo Finance)

---

## Changelog

### v3.0.0 — 2026-04-21
- **Autenticazione multi-utente**: login/register con username e password (bcrypt + JWT 30 giorni)
- Ogni utente ha i propri dati isolati in `data/<userId>/db.json`
- Token salvato in localStorage, logout automatico alla scadenza
- Schermata login/register integrata nel frontend
- Navbar: mostra l'utente loggato e tasto "Esci"
- **Docker**: Dockerfile + docker-compose.yml per deploy su NAS o qualsiasi server
  - Un solo container, frontend React servito da Express in produzione
  - Volume `./data` per persistenza dei dati fuori dal container
  - Variabile `JWT_SECRET` configurabile via ambiente
- Modalità locale (`npm run dev`) e Docker identiche — stessa codebase, stesso auth

### v2.5.0 — 2026-04-17
- Fix prezzi live crypto: il server ora usa sempre `SYMBOL-EUR` come primo candidato per strumenti di tipo Crypto, evitando la risoluzione errata su ETF USA quotati con lo stesso ticker (es. `BTC` → Grayscale Bitcoin Mini Trust a $34 invece di Bitcoin a ~€65k)
- I prezzi BTC, XRP, ETH azzerati nel db e riscritti con i simboli Yahoo corretti (`BTC-EUR`, `XRP-EUR`, `ETH-EUR`)
- P&L crypto calcolato su `pureCost` (netto investito, senza commissioni) — le commissioni non incidono sul rendimento dell'investimento

### v2.4.0 — 2026-04-17
- Sezione Crypto dedicata (`/crypto`): portafoglio separato per asset su exchange crypto (Coinbase, Binance, ecc.)
  - Distinto dal portafoglio Fineco dove i prodotti crypto sono ETC/ETP (es. IB1T)
  - Storico transazioni, posizioni chiuse, P&L realizzato/non realizzato, fetch prezzi Yahoo (BTC-EUR, ETH-EUR…)
  - "+ Aggiungi" apre il form già preimpostato su tipo Crypto
- Dashboard: toggle "₿ Crypto incluse/escluse" per includere o escludere le crypto da exchange nei KPI e grafici
- Default: crypto escluse dalla Dashboard (portafoglio tradizionale separato)

### v2.3.0 — 2026-04-17
- Tipo strumento "Crypto": PMC calcolato con commissioni incluse (controvalore/qty), come per ETC
- Fetch prezzi automatico per crypto: prova `SYMBOL-EUR` e `SYMBOL-USD` su Yahoo Finance (es. BTC → BTC-EUR)
- Quantità crypto visualizzate con fino a 8 decimali significativi nel portafoglio
- Campo "Borsa" nascosto nel form transazione quando il tipo è Crypto (non rilevante)

### v2.2.0 — 2026-04-17
- Tracciamento vendite completo: P&L realizzato calcolato per ogni transazione di vendita (in base al PMC al momento della vendita)
- Tabella Transazioni: nuova colonna P&L per le righe di tipo "Vendita", con importo e percentuale
- Tabella Transazioni: KPI "P&L Realizzato Totale" visibile quando esistono vendite
- Portafoglio: KPI "P&L Realizzato" separato da quello non realizzato
- Portafoglio: sezione "Posizioni Chiuse" con asset interamente venduti — costo, ricavo, P&L lordo/netto per posizione

### v2.1.0 — 2026-04-17
- Simulatore PAC (`/simulator`): proiezione con interesse composto, calcolo fiscale per 10+ paesi, grafico area lordo/netto, tabella milestone
- Obiettivo Portafoglio (Dashboard): imposta target €, barra progresso, tempo stimato al ritmo PAC attuale, PAC mensile necessario per data fissa

### v1.9.0 — 2026-04-17
- Modifica transazione: pulsante ✎ su ogni riga apre il form pre-compilato con i valori esistenti
- Il modal rileva automaticamente se è in modalità "Nuova" o "Modifica" (titolo e tasto cambiano)

### v1.8.0 — 2026-04-17
- P&L separato in due metriche distinte su Dashboard e Portafoglio:
  - **P&L Prezzi**: guadagno/perdita da movimento dei prezzi, senza commissioni (allineato a Fineco)
  - **P&L Netto**: rendimento reale dopo aver sottratto tutte le commissioni pagate
- Aggiunta card "Commissioni Pagate" nel portafoglio
- Dashboard: card "Totale Investito" mostra anche le commissioni totali in sottotitolo

### v1.7.0 — 2026-04-17
- Drag & drop per riordinare gli asset nel portafoglio (handle ⠿, nativo HTML5, no librerie)
- Toggle visibilità per asset (👁/🙈): gli asset nascosti sono esclusi da KPI e grafici
- Ordine e visibilità persistiti in `db.json` sotto `preferences`
- Dashboard: KPI e grafici filtrano automaticamente gli asset nascosti

### v1.6.0 — 2026-04-17
- Campo "Tipo Strumento" nel form transazione: ETF / ETC / Azione / Altro
- PMC calcolato in modo diverso per ETF ed ETC, allineato al comportamento Fineco:
  - ETF/Azione: PMC = prezzo medio puro (senza commissioni)
  - ETC: PMC = controvalore totale / quantità (commissioni incluse)
- Corretto calcolo P&L per IB1T (Bitcoin ETP) e PPFB (Gold ETC)

### v1.5.0 — 2026-04-17
- PMC calcolato senza commissioni (stile Fineco): `PMC = somma prezzi / quantità`
- P&L di posizione = `(prezzo attuale − PMC) × quantità` — ora corrisponde ai valori Fineco
- P&L totale portafoglio rimane netto reale: valore attuale − tutto il denaro speso (commissioni incluse)
- Colonna "Costo Reale" mostra il controvalore totale con le commissioni in evidenza sotto

### v1.4.0 — 2026-04-17
- Campo "Borsa" nel form transazione: Xetra (.DE), Borsa Italiana (.MI), Euronext Amsterdam (.AS), London (.L), Paris (.PA), NYSE/NASDAQ
- Il fetch automatico dei prezzi usa la borsa specificata come priorità, evitando di prendere il ticker sbagliato (es. SMH USA invece di SMH.MI europeo)
- PriceModal: aggiunto campo "Simbolo Yahoo Finance" per override manuale (utile per correggere fetch errati)
- L'autocomplete nel form ora memorizza anche la borsa dell'asset per pre-compilarla al prossimo inserimento

### v1.3.0 — 2026-04-17
- Fetch prezzi automatico via Yahoo Finance (libreria `yahoo-finance2`)
- Bottone "↻ Aggiorna Prezzi" nella pagina Portafoglio: aggiorna tutti gli asset in un click
- Ricerca automatica del simbolo con suffisso di borsa (prova `.DE`, `.MI`, `.AS`, `.L`, `.PA`) — nessuna configurazione necessaria
- Feedback live: mostra i prezzi aggiornati e gli eventuali asset non trovati
- Il simbolo Yahoo risolutivo (es. `VWCE.DE`) viene salvato nel db per velocizzare i refresh futuri

### v1.2.0 — 2026-04-17
- Autocomplete nel form transazione: il campo "Nome Asset" suggerisce gli asset già presenti nello storico filtrando per nome o simbolo mentre si digita
- Selezionando un suggerimento vengono compilati automaticamente nome e simbolo
- I suggerimenti sono costruiti dall'intera cronologia delle transazioni (non solo dagli asset con prezzo aggiornato)

### v1.1.0 — 2026-04-17
- Form transazione: sostituito campo "Commissioni" con "Controvalore" (totale addebitato da Fineco)
- Commissioni calcolate automaticamente come `controvalore − (quantità × prezzo)` e salvate sul record
- Riepilogo live nel form: valore puro, commissioni calcolate, totale
- Tabella transazioni: colonna rinominata in "Controvalore" mostra il totale effettivo pagato

### v1.0.0 — 2026-04-17
- Setup iniziale: server Express + React + Vite
- Dashboard con KPI, grafico cumulativo, torta allocazione, bar chart PAC
- Pagina Portafoglio con breakdown per asset e aggiornamento prezzi
- Pagina Transazioni con aggiunta/eliminazione operazioni
- Persistenza su `db.json`
