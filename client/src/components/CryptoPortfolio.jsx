import { useState } from 'react';
import { computeHoldings, computeRealizedPL, formatEUR, formatPct, formatDate } from '../utils';
import CryptoModal from './CryptoModal';
import PriceModal from './PriceModal';
import { refreshPrices, deleteTransaction } from '../api';

function RefreshStatus({ status }) {
  if (!status) return null;
  const base = { fontSize: 13, marginBottom: 16, padding: '10px 14px', borderRadius: 8, display: 'flex', flexWrap: 'wrap', gap: 12 };
  if (status.type === 'loading') return <div style={{ ...base, background: 'var(--surface2)', color: 'var(--muted)' }}>⏳ Recupero prezzi live…</div>;
  if (status.type === 'success') return (
    <div style={{ ...base, background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)' }}>
      <span className="text-green">✓ {status.updated.map(u => `${u.symbol} ${formatEUR(u.price)}`).join('  ·  ')}</span>
      {status.failed.length > 0 && <span className="text-yellow">⚠ Non trovati: {status.failed.join(', ')}</span>}
    </div>
  );
  if (status.type === 'error') return <div style={{ ...base, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: 'var(--red)' }}>✕ {status.message}</div>;
  return null;
}

export default function CryptoPortfolio({ data, loading, onRefresh }) {
  const [showModal, setShowModal]         = useState(false);
  const [editTx, setEditTx]               = useState(null);
  const [priceModal, setPriceModal]       = useState(null);
  const [refreshing, setRefreshing]       = useState(false);
  const [refreshStatus, setRefreshStatus] = useState(null);

  if (loading) return <div className="loading">Caricamento…</div>;

  const { transactions, assets } = data;
  const cryptoTxs = transactions.filter(t => t.instrumentType === 'Crypto');
  const { holdings } = computeHoldings(cryptoTxs, assets);
  const { closedPositions, totalRealizedPL, totalRealizedFees } = computeRealizedPL(cryptoTxs);

  // KPI totali — pureCost = netto investito in crypto (senza commissioni)
  const totalInvestito    = holdings.reduce((s, h) => s + h.pureCost, 0);
  const totalFees         = holdings.reduce((s, h) => s + h.totalFees, 0);
  const hasPrices         = holdings.some(h => h.currentValue != null);
  const totalCurrentValue = hasPrices ? holdings.reduce((s, h) => s + (h.currentValue ?? 0), 0) : null;
  const totalPL           = totalCurrentValue != null ? totalCurrentValue - totalInvestito : null;
  const totalPLPct        = totalInvestito > 0 && totalPL != null ? (totalPL / totalInvestito) * 100 : null;
  const hasSells          = cryptoTxs.some(t => t.type === 'sell');

  // Prima data di acquisto
  const buyDates = cryptoTxs.filter(t => t.type === 'buy').map(t => t.date).sort();
  const firstBuy = buyDates[0] ? new Date(buyDates[0]).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

  const handleDelete = async (id) => {
    if (!confirm('Eliminare questa transazione?')) return;
    await deleteTransaction(id);
    onRefresh();
  };

  const handleSaved = () => { setShowModal(false); setEditTx(null); onRefresh(); };

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshStatus({ type: 'loading' });
    try {
      const result = await refreshPrices();
      const cryptoSymbols = new Set(cryptoTxs.map(t => t.symbol));
      setRefreshStatus({
        type: 'success',
        updated: result.updated.filter(u => cryptoSymbols.has(u.symbol)),
        failed:  result.failed.filter(s => cryptoSymbols.has(s)),
      });
      onRefresh();
    } catch {
      setRefreshStatus({ type: 'error', message: 'Errore nella connessione. Riprova.' });
    } finally {
      setRefreshing(false);
    }
  };

  // Prima data di acquisto per asset
  const firstBuyBySymbol = {};
  for (const tx of cryptoTxs) {
    if (tx.type !== 'buy') continue;
    if (!firstBuyBySymbol[tx.symbol] || tx.date < firstBuyBySymbol[tx.symbol]) {
      firstBuyBySymbol[tx.symbol] = tx.date;
    }
  }

  const sortedTxs = [...cryptoTxs].sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Crypto</div>
          <div className="page-subtitle">
            {firstBuy ? `Dal ${firstBuy}` : 'Nessun acquisto ancora'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {holdings.length > 0 && (
            <button className="btn btn-ghost" onClick={handleRefresh} disabled={refreshing}>
              {refreshing ? '⏳ Aggiornamento…' : '↻ Prezzi Live'}
            </button>
          )}
          <button className="btn btn-primary" onClick={() => { setEditTx(null); setShowModal(true); }}>
            + Aggiungi
          </button>
        </div>
      </div>

      <RefreshStatus status={refreshStatus} />

      {/* KPI */}
      <div className="kpi-grid" style={{ marginBottom: 20 }}>
        <div className="card">
          <div className="card-title">Totale Investito</div>
          <div className="kpi-value">{formatEUR(totalInvestito)}</div>
          <div className="kpi-sub text-muted">
            {cryptoTxs.filter(t => t.type === 'buy').length} acquisti · comm. pagate {formatEUR(totalFees)}
          </div>
        </div>
        <div className="card">
          <div className="card-title">Valore Attuale</div>
          <div className="kpi-value">{totalCurrentValue != null ? formatEUR(totalCurrentValue) : '—'}</div>
          <div className="kpi-sub text-muted">
            {totalCurrentValue == null ? 'Clicca "↻ Prezzi Live"' : 'prezzi aggiornati'}
          </div>
        </div>
        <div className="card">
          <div className="card-title">Profit / Loss</div>
          <div className={`kpi-value ${totalPL != null ? (totalPL >= 0 ? 'text-green' : 'text-red') : 'text-muted'}`}>
            {totalPL != null ? formatEUR(totalPL) : '—'}
          </div>
          <div className="kpi-sub" style={{ color: totalPL != null ? (totalPL >= 0 ? 'var(--green)' : 'var(--red)') : 'var(--muted)' }}>
            {totalPLPct != null ? formatPct(totalPLPct) : '—'}
          </div>
        </div>
        {hasSells && (
          <div className="card">
            <div className="card-title">P&L Realizzato</div>
            <div className={`kpi-value ${totalRealizedPL >= 0 ? 'text-green' : 'text-red'}`}>
              {formatEUR(totalRealizedPL)}
            </div>
            <div className="kpi-sub text-muted">da vendite chiuse</div>
          </div>
        )}
      </div>

      {/* Tabella posizioni aperte */}
      <div className="card">
        {holdings.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">₿</div>
            <p>Nessuna posizione aperta.<br />Clicca <strong>+ Aggiungi</strong> per registrare il primo acquisto.</p>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th style={{ textAlign: 'right' }}>Quantità</th>
                  <th style={{ textAlign: 'right' }}>Prezzo Live</th>
                  <th style={{ textAlign: 'right' }}>Investito</th>
                  <th style={{ textAlign: 'right' }}>Valore Attuale</th>
                  <th style={{ textAlign: 'right' }}>Profit / Loss</th>
                  <th style={{ width: 40 }}></th>
                </tr>
              </thead>
              <tbody>
                {holdings.map(h => {
                  const plEur  = h.currentValue != null ? h.currentValue - h.pureCost : null;
                  const plPct  = plEur != null && h.pureCost > 0 ? (plEur / h.pureCost) * 100 : null;
                  const plColor = plEur == null ? 'var(--muted)' : plEur >= 0 ? 'var(--green)' : 'var(--red)';
                  const assetData = assets[h.symbol];
                  const currency  = assetData?.currency || 'EUR';
                  const isUSD     = currency === 'USD';
                  const since     = firstBuyBySymbol[h.symbol];
                  return (
                    <tr key={h.symbol}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{h.name}</div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 2 }}>
                          <span className="text-accent" style={{ fontSize: 12 }}>{h.symbol}</span>
                          {since && <span className="text-muted" style={{ fontSize: 11 }}>dal {new Date(since).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                        {h.quantity.toFixed(8).replace(/\.?0+$/, '')}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {h.currentPrice != null ? (
                          <>
                            <div style={{ fontWeight: 600 }}>{formatEUR(h.currentPrice)}</div>
                            {isUSD && <div style={{ fontSize: 11, color: 'var(--yellow)' }}>⚠ prezzo in USD</div>}
                          </>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div>{formatEUR(h.pureCost)}</div>
                        {h.totalFees > 0 && <div style={{ fontSize: 11, color: 'var(--muted)' }}>+comm. {formatEUR(h.totalFees)}</div>}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {h.currentValue != null ? formatEUR(h.currentValue) : <span className="text-muted">—</span>}
                      </td>
                      <td style={{ textAlign: 'right', color: plColor }}>
                        {plEur != null ? (
                          <>
                            <div style={{ fontWeight: 600 }}>{formatEUR(plEur)}</div>
                            <div style={{ fontSize: 12, opacity: 0.85 }}>{formatPct(plPct)}</div>
                          </>
                        ) : <span className="text-muted">—</span>}
                      </td>
                      <td>
                        <button className="btn-icon" title="Aggiorna prezzo manualmente" onClick={() => setPriceModal(h)}>✎</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Posizioni chiuse */}
      {closedPositions.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="card-title" style={{ marginBottom: 14 }}>Posizioni Chiuse</div>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th style={{ textAlign: 'right' }}>Speso</th>
                  <th style={{ textAlign: 'right' }}>Incassato</th>
                  <th style={{ textAlign: 'right' }}>P&L</th>
                  <th>Ultima Vendita</th>
                </tr>
              </thead>
              <tbody>
                {closedPositions.map(c => (
                  <tr key={c.symbol}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.name}</div>
                      <div className="text-accent" style={{ fontSize: 12 }}>{c.symbol}</div>
                    </td>
                    <td style={{ textAlign: 'right' }}>{formatEUR(c.totalCostBasis)}</td>
                    <td style={{ textAlign: 'right' }}>{formatEUR(c.totalProceeds)}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600, color: c.plNet >= 0 ? 'var(--green)' : 'var(--red)' }}>
                      <div>{formatEUR(c.plNet)}</div>
                      <div style={{ fontSize: 11, opacity: 0.85 }}>
                        {c.totalCostBasis > 0 ? formatPct((c.plNet / c.totalCostBasis) * 100) : ''}
                      </div>
                    </td>
                    <td className="text-muted" style={{ fontSize: 12 }}>{formatDate(c.lastSaleDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Storico transazioni */}
      {sortedTxs.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="card-title" style={{ marginBottom: 14 }}>Storico Transazioni</div>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Asset</th>
                  <th>Tipo</th>
                  <th style={{ textAlign: 'right' }}>Quantità</th>
                  <th style={{ textAlign: 'right' }}>Speso</th>
                  <th style={{ textAlign: 'right' }}>Comm.</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sortedTxs.map(tx => (
                  <tr key={tx.id}>
                    <td className="text-muted">{formatDate(tx.date)}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{tx.name}</div>
                      <div className="text-accent" style={{ fontSize: 12 }}>{tx.symbol}</div>
                    </td>
                    <td>
                      <span className={`badge badge-${tx.type}`}>
                        {tx.type === 'buy' ? 'Acquisto' : 'Vendita'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                      {tx.quantity.toFixed(8).replace(/\.?0+$/, '')}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>
                      {formatEUR(tx.controvalore || tx.quantity * tx.price + (tx.fees || 0))}
                    </td>
                    <td style={{ textAlign: 'right' }} className="text-muted">
                      {tx.fees ? formatEUR(tx.fees) : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button className="btn-icon" onClick={() => { setEditTx(tx); setShowModal(true); }} title="Modifica">✎</button>
                        <button className="btn-icon danger" onClick={() => handleDelete(tx.id)} title="Elimina">✕</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && (
        <CryptoModal
          onClose={() => { setShowModal(false); setEditTx(null); }}
          onSaved={handleSaved}
          transactions={cryptoTxs}
          transaction={editTx}
        />
      )}

      {priceModal && (
        <PriceModal
          asset={priceModal}
          assetData={assets[priceModal.symbol]}
          onClose={() => setPriceModal(null)}
          onSaved={() => { setPriceModal(null); onRefresh(); }}
        />
      )}
    </>
  );
}
