import { useState, useMemo } from 'react';
import { computeHoldings, computeRealizedPL, formatEUR, formatPct, formatDate } from '../utils';
import PriceModal from './PriceModal';
import { refreshPrices, savePreferences } from '../api';

function PlCell({ value, pct }) {
  if (value == null) return <td className="text-muted" style={{ textAlign: 'right' }}>—</td>;
  const color = value >= 0 ? 'var(--green)' : 'var(--red)';
  return (
    <td style={{ color, textAlign: 'right' }}>
      <div style={{ fontWeight: 600 }}>{formatEUR(value)}</div>
      <div style={{ fontSize: 12, opacity: 0.85 }}>{formatPct(pct)}</div>
    </td>
  );
}

function RefreshStatus({ status }) {
  if (!status) return null;
  const base = { fontSize: 13, marginBottom: 16, padding: '10px 14px', borderRadius: 8, display: 'flex', flexWrap: 'wrap', gap: 12 };
  if (status.type === 'loading') return <div style={{ ...base, background: 'var(--surface2)', color: 'var(--muted)' }}>⏳ Recupero prezzi da Yahoo Finance…</div>;
  if (status.type === 'success') return (
    <div style={{ ...base, background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)' }}>
      <span className="text-green">✓ Aggiornati: {status.updated.map(u => `${u.symbol} → ${formatEUR(u.price)}`).join('  ·  ')}</span>
      {status.failed.length > 0 && <span className="text-yellow">⚠ Non trovati: {status.failed.join(', ')} — aggiorna manualmente con ✎</span>}
    </div>
  );
  if (status.type === 'error') return <div style={{ ...base, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: 'var(--red)' }}>✕ {status.message}</div>;
  return null;
}

export default function Portfolio({ data, loading, preferences, onRefresh }) {
  const [priceModal, setPriceModal] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  if (loading) return <div className="loading">Caricamento…</div>;

  const { transactions: allTransactions, assets } = data;
  // Exclude crypto-exchange assets — managed in the dedicated Crypto section
  const transactions = allTransactions.filter(t => t.instrumentType !== 'Crypto');
  const { holdings } = computeHoldings(transactions, assets);
  const { closedPositions, totalRealizedPL, totalRealizedFees } = computeRealizedPL(transactions);
  const hasRealizedData = closedPositions.length > 0 || transactions.some(t => t.type === 'sell');

  const assetOrder = preferences?.assetOrder || [];
  const hiddenSet = new Set(preferences?.hiddenAssets || []);

  // Apply saved order
  const orderedHoldings = useMemo(() => {
    if (assetOrder.length === 0) return holdings;
    return [...holdings].sort((a, b) => {
      const ia = assetOrder.indexOf(a.symbol);
      const ib = assetOrder.indexOf(b.symbol);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [holdings, assetOrder]);

  // KPIs only on visible assets
  const visibleHoldings = orderedHoldings.filter(h => !hiddenSet.has(h.symbol));
  const totalInvested    = visibleHoldings.reduce((s, h) => s + h.totalCost,  0);
  const totalPureCost    = visibleHoldings.reduce((s, h) => s + h.pureCost,   0);
  const totalFees        = visibleHoldings.reduce((s, h) => s + h.totalFees,  0);
  const hasPrices        = visibleHoldings.some(h => h.currentValue != null);
  const totalCurrentValue = hasPrices ? visibleHoldings.reduce((s, h) => s + (h.currentValue ?? 0), 0) : null;
  const totalPLLordo     = totalCurrentValue != null ? totalCurrentValue - totalPureCost : null;
  const totalPLLordoPct  = totalPureCost > 0 && totalPLLordo != null ? (totalPLLordo / totalPureCost) * 100 : null;
  const totalPL          = totalCurrentValue != null ? totalCurrentValue - totalInvested : null;
  const totalPLPct       = totalInvested > 0 && totalPL != null ? (totalPL / totalInvested) * 100 : null;

  const hiddenCount = hiddenSet.size;

  // Base per il peso: valore attuale se disponibile, altrimenti pureCost
  const weightBase = visibleHoldings.reduce((s, h) => s + (h.currentValue ?? h.pureCost), 0);
  const weightOf = (h) => weightBase > 0 ? ((h.currentValue ?? h.pureCost) / weightBase) * 100 : null;

  // ── Preferences helpers ──
  const updatePrefs = (patch) => savePreferences({ ...preferences, ...patch });

  const toggleVisibility = (symbol) => {
    const next = new Set(hiddenSet);
    next.has(symbol) ? next.delete(symbol) : next.add(symbol);
    updatePrefs({ hiddenAssets: [...next] });
    onRefresh();
  };

  // ── Drag & Drop ──
  const handleDragStart = (e, index) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIndex(index);
  };

  const handleDrop = (e, index) => {
    e.preventDefault();
    if (dragIndex == null || dragIndex === index) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    const reordered = [...orderedHoldings];
    const [moved] = reordered.splice(dragIndex, 1);
    reordered.splice(index, 0, moved);
    updatePrefs({ assetOrder: reordered.map(h => h.symbol) });
    setDragIndex(null);
    setDragOverIndex(null);
    onRefresh();
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleSaved = () => { setPriceModal(null); onRefresh(); };

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshStatus({ type: 'loading' });
    try {
      const result = await refreshPrices();
      setRefreshStatus({ type: 'success', updated: result.updated, failed: result.failed });
      onRefresh();
    } catch {
      setRefreshStatus({ type: 'error', message: 'Errore nella connessione a Yahoo Finance. Riprova.' });
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Portafoglio</div>
          <div className="page-subtitle">
            Trascina ⠿ per riordinare · occhio per nascondere
            {hiddenCount > 0 && <span style={{ color: 'var(--yellow)', marginLeft: 8 }}>· {hiddenCount} nascost{hiddenCount === 1 ? 'o' : 'i'}</span>}
          </div>
        </div>
        {holdings.length > 0 && (
          <button className="btn btn-primary" onClick={handleRefresh} disabled={refreshing}>
            {refreshing ? '⏳ Aggiornamento…' : '↻ Aggiorna Prezzi'}
          </button>
        )}
      </div>

      <RefreshStatus status={refreshStatus} />

      {/* Riga 1: investito e valore */}
      <div className="kpi-grid" style={{ marginBottom: 12 }}>
        <div className="card">
          <div className="card-title">Totale Investito{hiddenCount > 0 ? ' (visibili)' : ''}</div>
          <div className="kpi-value">{formatEUR(totalInvested)}</div>
        </div>
        <div className="card">
          <div className="card-title">Valore Attuale{hiddenCount > 0 ? ' (visibili)' : ''}</div>
          <div className="kpi-value">{totalCurrentValue != null ? formatEUR(totalCurrentValue) : '—'}</div>
          {totalCurrentValue == null && <div className="kpi-sub text-muted">Clicca "Aggiorna Prezzi" →</div>}
        </div>
      </div>

      {/* Riga 2: P&L separati */}
      <div className="kpi-grid" style={{ marginBottom: 20 }}>
        <div className="card">
          <div className="card-title">P&L Prezzi (non realizzato)</div>
          <div className={`kpi-value ${totalPLLordo != null ? (totalPLLordo >= 0 ? 'text-green' : 'text-red') : 'text-muted'}`}>
            {totalPLLordo != null ? formatEUR(totalPLLordo) : '—'}
          </div>
          <div className="kpi-sub text-muted">
            {totalPLLordoPct != null ? formatPct(totalPLLordoPct) + ' · ' : ''}senza commissioni
          </div>
        </div>
        <div className="card">
          <div className="card-title">Commissioni Pagate</div>
          <div className="kpi-value text-yellow">{formatEUR(totalFees)}</div>
          <div className="kpi-sub text-muted">costo di ingresso</div>
        </div>
        <div className="card">
          <div className="card-title">P&L Netto (non realizzato)</div>
          <div className={`kpi-value ${totalPL != null ? (totalPL >= 0 ? 'text-green' : 'text-red') : 'text-muted'}`}>
            {totalPL != null ? formatEUR(totalPL) : '—'}
          </div>
          <div className="kpi-sub text-muted">
            {totalPLPct != null ? formatPct(totalPLPct) + ' · ' : ''}dopo commissioni
          </div>
        </div>
        {hasRealizedData && (
          <div className="card">
            <div className="card-title">P&L Realizzato (vendite)</div>
            <div className={`kpi-value ${totalRealizedPL >= 0 ? 'text-green' : 'text-red'}`}>
              {formatEUR(totalRealizedPL)}
            </div>
            <div className="kpi-sub text-muted">
              lordo · comm. vendita {formatEUR(totalRealizedFees)}
            </div>
          </div>
        )}
      </div>

      <div className="card">
        {orderedHoldings.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">💼</div>
            <p>Nessun asset in portafoglio.<br />Aggiungi delle transazioni per iniziare.</p>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 28 }}></th>
                  <th>Asset</th>
                  <th style={{ textAlign: 'right' }}>Quantità</th>
                  <th style={{ textAlign: 'right' }}>PMC</th>
                  <th style={{ textAlign: 'right' }}>Costo Reale</th>
                  <th style={{ textAlign: 'right' }}>Prezzo Attuale</th>
                  <th style={{ textAlign: 'right' }}>Valore</th>
                  <th style={{ textAlign: 'right' }}>Peso</th>
                  <th style={{ textAlign: 'right' }}>P&L</th>
                  <th>Aggiornato</th>
                  <th style={{ width: 60 }}></th>
                </tr>
              </thead>
              <tbody>
                {orderedHoldings.map((h, index) => {
                  const hidden = hiddenSet.has(h.symbol);
                  const isDragging = dragIndex === index;
                  const isOver = dragOverIndex === index && dragIndex !== index;
                  return (
                    <tr
                      key={h.symbol}
                      draggable
                      onDragStart={e => handleDragStart(e, index)}
                      onDragOver={e => handleDragOver(e, index)}
                      onDrop={e => handleDrop(e, index)}
                      onDragEnd={handleDragEnd}
                      style={{
                        opacity: hidden ? 0.35 : isDragging ? 0.4 : 1,
                        cursor: 'default',
                        borderTop: isOver ? '2px solid var(--accent)' : undefined,
                        transition: 'opacity 0.15s',
                      }}
                    >
                      {/* Drag handle */}
                      <td style={{ cursor: 'grab', color: 'var(--muted)', fontSize: 16, userSelect: 'none', textAlign: 'center' }}
                        title="Trascina per riordinare">
                        ⠿
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, textDecoration: hidden ? 'line-through' : 'none' }}>{h.name}</div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 2 }}>
                          <span className="text-accent" style={{ fontSize: 12 }}>{h.symbol}</span>
                          {assets[h.symbol]?.yahooSymbol && assets[h.symbol].yahooSymbol !== h.symbol && (
                            <span className="text-muted" style={{ fontSize: 11 }}>({assets[h.symbol].yahooSymbol})</span>
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {h.quantity % 1 === 0
                          ? h.quantity
                          : h.instrumentType === 'Crypto'
                            ? h.quantity.toFixed(8).replace(/\.?0+$/, '')
                            : h.quantity.toFixed(4)}
                      </td>
                      <td style={{ textAlign: 'right' }}>{formatEUR(h.pmc)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div>{formatEUR(h.totalCost)}</div>
                        {h.totalFees > 0 && <div style={{ fontSize: 11, color: 'var(--muted)' }}>comm. {formatEUR(h.totalFees)}</div>}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {h.currentPrice != null
                          ? <span style={{ fontWeight: 600 }}>{formatEUR(h.currentPrice)}</span>
                          : <span className="text-muted">—</span>}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {h.currentValue != null ? formatEUR(h.currentValue) : <span className="text-muted">—</span>}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {!hidden && weightOf(h) != null ? (
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--accent)' }}>
                              {weightOf(h).toFixed(1)}%
                            </div>
                            <div style={{ height: 4, background: 'var(--surface2)', borderRadius: 999, marginTop: 4, width: 48, marginLeft: 'auto' }}>
                              <div style={{ height: '100%', width: `${Math.min(100, weightOf(h))}%`, background: 'var(--accent)', borderRadius: 999 }} />
                            </div>
                          </div>
                        ) : <span className="text-muted">—</span>}
                      </td>
                      <PlCell value={h.plEur} pct={h.plPct} />
                      <td className="text-muted" style={{ fontSize: 12 }}>
                        {h.lastUpdated ? formatDate(h.lastUpdated) : '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 2 }}>
                          <button
                            className="btn-icon"
                            title={hidden ? 'Mostra asset' : 'Nascondi asset'}
                            onClick={() => toggleVisibility(h.symbol)}
                            style={{ fontSize: 14, opacity: hidden ? 0.5 : 1 }}
                          >
                            {hidden ? '🙈' : '👁'}
                          </button>
                          <button
                            className="btn-icon"
                            title="Aggiorna prezzo manualmente"
                            onClick={() => setPriceModal(h)}
                          >
                            ✎
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {closedPositions.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="card-title" style={{ marginBottom: 14 }}>Posizioni Chiuse</div>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th style={{ textAlign: 'right' }}>Costo Totale</th>
                  <th style={{ textAlign: 'right' }}>Ricavo Totale</th>
                  <th style={{ textAlign: 'right' }}>P&L Lordo</th>
                  <th style={{ textAlign: 'right' }}>Comm. Vendita</th>
                  <th style={{ textAlign: 'right' }}>P&L Netto</th>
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
                    <td style={{ textAlign: 'right', fontWeight: 600, color: c.plGross >= 0 ? 'var(--green)' : 'var(--red)' }}>
                      <div>{formatEUR(c.plGross)}</div>
                      <div style={{ fontSize: 11, opacity: 0.85 }}>
                        {c.totalCostBasis > 0 ? formatPct((c.plGross / c.totalCostBasis) * 100) : ''}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--yellow)' }}>{formatEUR(c.totalFees)}</td>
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

      {priceModal && (
        <PriceModal
          asset={priceModal}
          assetData={assets[priceModal.symbol]}
          onClose={() => setPriceModal(null)}
          onSaved={handleSaved}
        />
      )}
    </>
  );
}
