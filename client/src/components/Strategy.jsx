import { useState, useMemo } from 'react';
import { computeHoldings, formatEUR } from '../utils';
import { savePreferences, fetchQuote } from '../api';

function AllocationBar({ pct, color, label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ fontSize: 11, color: 'var(--muted)', width: 52, flexShrink: 0 }}>{label}</div>
      <div style={{ flex: 1, height: 8, background: 'var(--surface2)', borderRadius: 999, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.min(100, pct)}%`, background: color, borderRadius: 999, transition: 'width 0.3s ease' }} />
      </div>
      <div style={{ fontSize: 13, fontWeight: 600, width: 40, textAlign: 'right', color: 'var(--text)', flexShrink: 0 }}>
        {pct.toFixed(1)}%
      </div>
    </div>
  );
}

// ── Tab Obiettivi ─────────────────────────────────────────────────────────

function TabObiettivi({ visibleHoldings, preferences, onRefresh }) {
  const [availableAmount, setAvailableAmount] = useState('');
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);

  const savedTargets = preferences?.targetAllocation || {};

  const [targets, setTargets] = useState(() => {
    const t = {};
    visibleHoldings.forEach(h => { t[h.symbol] = savedTargets[h.symbol] ?? ''; });
    return t;
  });

  const [locked, setLocked] = useState(() => new Set(
    Object.keys(savedTargets).filter(k => (savedTargets[k] ?? 0) > 0)
  ));

  const totalValue = visibleHoldings.reduce((s, h) => s + (h.currentValue ?? h.pureCost), 0);
  const currentPct = (h) => totalValue > 0 ? ((h.currentValue ?? h.pureCost) / totalValue) * 100 : 0;

  const redistribute = (newTargets, newLocked) => {
    const lockedTotal = [...newLocked].reduce((s, sym) => s + (parseFloat(newTargets[sym]) || 0), 0);
    const unlocked = visibleHoldings.filter(h => !newLocked.has(h.symbol));
    if (unlocked.length > 0) {
      const remaining = Math.max(0, 100 - lockedTotal);
      const base = Math.floor((remaining / unlocked.length) * 10) / 10;
      const leftover = parseFloat((remaining - base * unlocked.length).toFixed(1));
      unlocked.forEach((h, i) => { newTargets[h.symbol] = i === 0 ? parseFloat((base + leftover).toFixed(1)) : base; });
    }
    return { ...newTargets };
  };

  const handleTargetChange = (symbol, value) => {
    const newLocked = new Set(locked);
    newLocked.add(symbol);
    setLocked(newLocked);
    setTargets(redistribute({ ...targets, [symbol]: value }, newLocked));
  };

  const handleUnlock = (symbol) => {
    const newLocked = new Set(locked);
    newLocked.delete(symbol);
    setLocked(newLocked);
    setTargets(redistribute({ ...targets }, newLocked));
  };

  const distributeEvenly = () => {
    setLocked(new Set());
    setTargets(redistribute({}, new Set()));
  };

  const totalTarget = Object.values(targets).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const isValid = Math.abs(totalTarget - 100) < 0.01;

  const rebalancing = useMemo(() => {
    if (!isValid || !availableAmount) return null;
    const amount = parseFloat(availableAmount);
    if (!amount || amount <= 0) return null;
    const newTotal = totalValue + amount;
    return visibleHoldings.map(h => {
      const target = parseFloat(targets[h.symbol]) || 0;
      const current = h.currentValue ?? h.pureCost;
      const toBuy = Math.max(0, newTotal * (target / 100) - current);
      return { ...h, target, current, toBuy };
    }).filter(h => h.toBuy > 0.01);
  }, [isValid, availableAmount, targets, visibleHoldings, totalValue]);

  const totalToBuy = rebalancing?.reduce((s, r) => s + r.toBuy, 0) ?? 0;

  const handleSave = async () => {
    if (!isValid) return;
    setSaving(true);
    const allocation = {};
    Object.entries(targets).forEach(([k, v]) => { allocation[k] = parseFloat(v) || 0; });
    await savePreferences({ ...preferences, targetAllocation: allocation });
    setLocked(new Set(visibleHoldings.map(h => h.symbol)));
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onRefresh();
  };

  return (
    <>
      {/* Sezione 1: obiettivi */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div className="card-title" style={{ marginBottom: 2 }}>Obiettivi di allocazione</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Imposta la % per ogni asset (totale = 100%)</div>
          </div>
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={distributeEvenly}>Dividi uniformemente</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {visibleHoldings.map(h => {
            const cur = currentPct(h);
            const tgt = parseFloat(targets[h.symbol]) || 0;
            const drift = tgt > 0 ? cur - tgt : null;
            const statusColor = drift == null ? 'var(--muted)' : Math.abs(drift) <= 2 ? 'var(--green)' : Math.abs(drift) <= 6 ? 'var(--yellow)' : 'var(--red)';
            const statusText = drift == null ? null : Math.abs(drift) <= 2 ? '✓ In target' : drift > 0 ? `▲ Sovrappesato +${drift.toFixed(1)}%` : `▼ Sottopesato ${drift.toFixed(1)}%`;

            return (
              <div key={h.symbol} style={{ padding: 16, background: 'var(--surface2)', borderRadius: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.name}</div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 2, flexWrap: 'wrap' }}>
                      <span className="text-accent" style={{ fontSize: 12 }}>{h.symbol}</span>
                      {statusText && <span style={{ fontSize: 12, color: statusColor, fontWeight: 600 }}>{statusText}</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {locked.has(h.symbol)
                      ? <button onClick={() => handleUnlock(h.symbol)} style={{ background: 'rgba(129,140,248,0.15)', border: 'none', color: 'var(--accent)', fontSize: 11, padding: '3px 7px', borderRadius: 5, cursor: 'pointer', fontWeight: 600 }}>🔒 fisso</button>
                      : <span style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>auto</span>}
                    <div style={{ position: 'relative', width: 76 }}>
                      <input type="number" min="0" max="100" step="1" value={targets[h.symbol]}
                        onChange={e => handleTargetChange(h.symbol, e.target.value)}
                        style={{ paddingRight: 22, textAlign: 'right', opacity: locked.has(h.symbol) ? 1 : 0.6 }} />
                      <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 12, color: 'var(--muted)', pointerEvents: 'none' }}>%</span>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <AllocationBar pct={cur} color="var(--accent)" label="Attuale" />
                  <AllocationBar pct={tgt} color={statusColor} label="Obiettivo" />
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ fontSize: 14 }}>
            Totale: <strong style={{ color: isValid ? 'var(--green)' : totalTarget > 100 ? 'var(--red)' : 'var(--yellow)', fontSize: 18 }}>{totalTarget.toFixed(1)}%</strong>
            {!isValid && totalTarget > 0 && (
              <span style={{ marginLeft: 10, fontSize: 12, color: 'var(--muted)' }}>
                {totalTarget > 100 ? `Togli ${(totalTarget - 100).toFixed(1)}%` : `Aggiungi ${(100 - totalTarget).toFixed(1)}%`}
              </span>
            )}
          </div>
          <button className="btn btn-primary" onClick={handleSave} disabled={!isValid || saving}>
            {saving ? 'Salvataggio…' : saved ? '✓ Salvato' : 'Salva obiettivi'}
          </button>
        </div>
      </div>

      {/* Sezione 2: calcolatore */}
      <div className="card">
        <div className="card-title" style={{ marginBottom: 4 }}>Quanto vuoi investire adesso?</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 16 }}>
          Inserisci l'importo e ti dico dove metterlo per avvicinarti agli obiettivi.
        </div>
        {!isValid ? (
          <div style={{ padding: '14px 16px', background: 'var(--surface2)', borderRadius: 8, fontSize: 13, color: 'var(--muted)' }}>
            Prima imposta gli obiettivi qui sopra (totale = 100%).
          </div>
        ) : (
          <>
            <div style={{ marginBottom: 20 }}>
              <div className="form-group" style={{ maxWidth: 260 }}>
                <label>Importo disponibile</label>
                <input type="number" min="0" step="50" placeholder="es. 500" value={availableAmount} onChange={e => setAvailableAmount(e.target.value)} />
              </div>
            </div>
            {rebalancing && rebalancing.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {rebalancing.map(r => (
                  <div key={r.symbol} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 16px', background: 'var(--surface2)', borderRadius: 10, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</div>
                      <div className="text-accent" style={{ fontSize: 12 }}>{r.symbol}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 2 }}>Compra</div>
                      <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--accent)' }}>{formatEUR(r.toBuy)}</div>
                    </div>
                    <div style={{ textAlign: 'right', minWidth: 56 }}>
                      <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 2 }}>del budget</div>
                      <div style={{ fontSize: 16, fontWeight: 600 }}>{totalToBuy > 0 ? ((r.toBuy / totalToBuy) * 100).toFixed(0) : 0}%</div>
                    </div>
                  </div>
                ))}
                {totalToBuy < parseFloat(availableAmount) - 0.01 && (
                  <div style={{ fontSize: 12, color: 'var(--yellow)', padding: '10px 14px', background: 'rgba(251,191,36,0.08)', borderRadius: 8, border: '1px solid rgba(251,191,36,0.2)' }}>
                    ⚠ {formatEUR(parseFloat(availableAmount) - totalToBuy)} non allocati (asset già in sovrappeso).
                  </div>
                )}
              </div>
            )}
            {rebalancing?.length === 0 && (
              <div style={{ color: 'var(--green)', fontSize: 13, padding: '14px 16px', background: 'rgba(34,197,94,0.08)', borderRadius: 8, border: '1px solid rgba(34,197,94,0.2)' }}>
                ✓ Portafoglio già bilanciato.
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

// ── Tab Simula ────────────────────────────────────────────────────────────

function TabSimula({ visibleHoldings, assets }) {
  const totalValue = visibleHoldings.reduce((s, h) => s + (h.currentValue ?? h.pureCost), 0);

  const [simAssets, setSimAssets] = useState([{ id: 1, name: '', symbol: '', pct: '', price: '', fetching: false, fetchError: false }]);
  const nextId = () => Date.now();

  const addAsset = () => setSimAssets(a => [...a, { id: nextId(), name: '', symbol: '', pct: '', price: '', fetching: false, fetchError: false }]);

  const handleSymbolBlur = async (id, symbol) => {
    if (!symbol || symbol.length < 1) return;
    const sym = symbol.toUpperCase();
    // Skip if already in portfolio (price already auto-filled)
    const alreadyKnown = visibleHoldings.find(h => h.symbol === sym) || assets[sym]?.currentPrice;
    if (alreadyKnown) return;

    setSimAssets(a => a.map(x => x.id === id ? { ...x, fetching: true, fetchError: false } : x));
    try {
      const result = await fetchQuote(sym);
      setSimAssets(a => a.map(x => x.id === id ? {
        ...x,
        fetching: false,
        price: String(result.price),
        name: x.name || result.longName || sym,
      } : x));
    } catch {
      setSimAssets(a => a.map(x => x.id === id ? { ...x, fetching: false, fetchError: true } : x));
    }
  };
  const removeAsset = (id) => setSimAssets(a => a.filter(x => x.id !== id));

  const updateAsset = (id, field, value) => {
    setSimAssets(a => a.map(x => {
      if (x.id !== id) return x;
      const updated = { ...x, [field]: value };
      // Auto-fill price when symbol matches a known holding or asset
      if (field === 'symbol') {
        const sym = value.toUpperCase();
        const holding = visibleHoldings.find(h => h.symbol === sym);
        const assetPrice = assets[sym]?.currentPrice ?? holding?.currentPrice ?? null;
        if (assetPrice != null) {
          updated.price = String(assetPrice);
          updated.name  = updated.name || holding?.name || assets[sym]?.name || '';
        }
      }
      return updated;
    }));
  };

  const simTotal = simAssets.reduce((s, a) => s + (parseFloat(a.pct) || 0), 0);
  const isOver = simTotal > 100;

  // Simulation math
  const simulation = useMemo(() => {
    if (simTotal <= 0 || simTotal >= 100) return null;
    // Existing portfolio becomes (100 - simTotal)% of new total
    const existingPctAfter = 100 - simTotal;
    const newTotal = totalValue / (existingPctAfter / 100);
    const totalToBuy = newTotal - totalValue;

    const newAssets = simAssets
      .filter(a => a.symbol && parseFloat(a.pct) > 0)
      .map(a => {
        const toBuy = newTotal * (parseFloat(a.pct) / 100);
        const price = parseFloat(a.price) || null;
        const qty   = price ? toBuy / price : null;
        return {
          name: a.name || a.symbol,
          symbol: a.symbol.toUpperCase(),
          pct: parseFloat(a.pct),
          toBuy,
          price,
          qty,
          isNew: true,
        };
      });

    const existingUpdated = visibleHoldings.map(h => ({
      name: h.name,
      symbol: h.symbol,
      currentValue: h.currentValue ?? h.pureCost,
      currentPrice: h.currentPrice ?? null,
      oldPct: totalValue > 0 ? ((h.currentValue ?? h.pureCost) / totalValue) * 100 : 0,
      newPct: ((h.currentValue ?? h.pureCost) / newTotal) * 100,
      isNew: false,
    }));

    return { newTotal, totalToBuy, newAssets, existingUpdated };
  }, [simAssets, simTotal, totalValue, visibleHoldings]);

  return (
    <>
      {/* Aggiungi nuovi asset */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ marginBottom: 20 }}>
          <div className="card-title" style={{ marginBottom: 2 }}>Aggiungi asset da simulare</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            Inserisci i nuovi asset con la percentuale di peso desiderata nel portafoglio futuro
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {simAssets.map((a) => (
            <div key={a.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', padding: 14, background: 'var(--surface2)', borderRadius: 10 }}>
              <div className="form-group" style={{ flex: 2, minWidth: 120 }}>
                <label>Nome asset</label>
                <input type="text" placeholder="es. iShares MSCI World" value={a.name} onChange={e => updateAsset(a.id, 'name', e.target.value)} />
              </div>
              <div className="form-group" style={{ flex: 1, minWidth: 80 }}>
                <label>
                  Simbolo
                  {a.fetching && <span style={{ marginLeft: 6, color: 'var(--muted)', fontStyle: 'italic', textTransform: 'none', letterSpacing: 0 }}>ricerca…</span>}
                  {a.fetchError && <span style={{ marginLeft: 6, color: 'var(--yellow)', textTransform: 'none', letterSpacing: 0 }}>⚠ non trovato</span>}
                </label>
                <input
                  type="text"
                  placeholder="es. SWDA"
                  value={a.symbol}
                  onChange={e => updateAsset(a.id, 'symbol', e.target.value.toUpperCase())}
                  onBlur={e => handleSymbolBlur(a.id, e.target.value)}
                />
              </div>
              <div className="form-group" style={{ width: 90 }}>
                <label>Peso %</label>
                <div style={{ position: 'relative' }}>
                  <input type="number" min="0" max="99" step="1" placeholder="10"
                    value={a.pct} onChange={e => updateAsset(a.id, 'pct', e.target.value)}
                    style={{ paddingRight: 22, textAlign: 'right' }} />
                  <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 12, color: 'var(--muted)', pointerEvents: 'none' }}>%</span>
                </div>
              </div>
              <div className="form-group" style={{ width: 110 }}>
                <label>Prezzo/unità (€)</label>
                <input type="number" min="0" step="any" placeholder="opzionale"
                  value={a.price} onChange={e => updateAsset(a.id, 'price', e.target.value)} />
              </div>
              {simAssets.length > 1 && (
                <button className="btn-icon danger" onClick={() => removeAsset(a.id)} style={{ marginBottom: 2 }}>✕</button>
              )}
            </div>
          ))}
        </div>

        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={addAsset}>+ Aggiungi altro asset</button>
          <div style={{ fontSize: 13 }}>
            Peso nuovi asset:{' '}
            <strong style={{ color: isOver ? 'var(--red)' : simTotal > 0 ? 'var(--accent)' : 'var(--muted)' }}>
              {simTotal.toFixed(1)}%
            </strong>
            {isOver && <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--red)' }}>supera il 100%</span>}
          </div>
        </div>
      </div>

      {/* Risultati simulazione */}
      {simulation ? (
        <div className="card">
          <div className="card-title" style={{ marginBottom: 4 }}>Risultato simulazione</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 20 }}>
            Come sarà il tuo portafoglio dopo gli acquisti
          </div>

          {/* KPI */}
          <div className="kpi-grid" style={{ marginBottom: 20 }}>
            <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: '14px 16px' }}>
              <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Valore attuale</div>
              <div style={{ fontSize: 20, fontWeight: 700 }}>{formatEUR(totalValue)}</div>
            </div>
            <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: '14px 16px' }}>
              <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Da investire</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--accent)' }}>{formatEUR(simulation.totalToBuy)}</div>
            </div>
            <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: '14px 16px' }}>
              <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Nuovo totale</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--green)' }}>{formatEUR(simulation.newTotal)}</div>
            </div>
          </div>

          {/* Nuovi asset da comprare */}
          {simulation.newAssets.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
                Acquisti da effettuare
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {simulation.newAssets.map(a => (
                  <div key={a.symbol} style={{ padding: '14px 16px', background: 'rgba(129,140,248,0.08)', border: '1px solid rgba(129,140,248,0.2)', borderRadius: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{a.name}</div>
                        <div className="text-accent" style={{ fontSize: 12 }}>{a.symbol} · nuovo</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 2 }}>Da investire</div>
                        <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--accent)' }}>{formatEUR(a.toBuy)}</div>
                      </div>
                      <div style={{ textAlign: 'right', minWidth: 56 }}>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 2 }}>Peso futuro</div>
                        <div style={{ fontSize: 16, fontWeight: 600 }}>{a.pct.toFixed(1)}%</div>
                      </div>
                    </div>
                    {(a.price || a.qty) && (
                      <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(129,140,248,0.2)', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                        {a.price && (
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                            Prezzo: <strong style={{ color: 'var(--text)' }}>{formatEUR(a.price)}</strong> / unità
                          </span>
                        )}
                        {a.qty && (
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                            Unità da comprare: <strong style={{ color: 'var(--text)' }}>
                              {a.qty >= 1 ? a.qty.toFixed(2) : a.qty.toFixed(4)}
                            </strong>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Allocazione futura di tutti gli asset */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
              Allocazione futura
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[...simulation.existingUpdated, ...simulation.newAssets].map(a => {
                const newPct = a.isNew ? a.pct : a.newPct;
                return (
                  <div key={a.symbol} style={{ padding: '12px 14px', background: 'var(--surface2)', borderRadius: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600 }}>{a.name}</span>
                          <span className="text-accent" style={{ fontSize: 12 }}>{a.symbol}</span>
                          {a.isNew && <span style={{ fontSize: 11, color: 'var(--accent)', background: 'rgba(129,140,248,0.15)', padding: '1px 6px', borderRadius: 4 }}>nuovo</span>}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                          {!a.isNew && (
                            a.currentPrice != null
                              ? <span>{formatEUR(a.currentPrice)}/unità</span>
                              : <span style={{ fontStyle: 'italic' }}>prezzo non aggiornato</span>
                          )}
                          {a.isNew && a.price != null && (
                            <span>{formatEUR(a.price)}/unità</span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        {!a.isNew && (
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>{a.oldPct.toFixed(1)}% →</span>
                        )}
                        <span style={{ fontWeight: 700, fontSize: 15, color: a.isNew ? 'var(--accent)' : 'var(--text)' }}>
                          {newPct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div style={{ height: 6, background: 'var(--bg)', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${Math.min(100, newPct)}%`, background: a.isNew ? 'var(--accent)' : 'var(--muted)', borderRadius: 999, transition: 'width 0.3s ease' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : simTotal >= 100 ? (
        <div className="card" style={{ color: 'var(--red)', fontSize: 13 }}>
          Il peso totale dei nuovi asset non può essere 100% o più — deve restare spazio per il portafoglio esistente.
        </div>
      ) : simTotal > 0 ? (
        <div className="card" style={{ color: 'var(--muted)', fontSize: 13 }}>
          Inserisci almeno un asset con simbolo e percentuale per vedere la simulazione.
        </div>
      ) : null}
    </>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export default function Strategy({ data, loading, preferences, onRefresh }) {
  const [tab, setTab] = useState('obiettivi');

  if (loading) return <div className="loading">Caricamento…</div>;

  const { transactions, assets } = data;
  const finecoTxs = transactions.filter(t => t.instrumentType !== 'Crypto');
  const { holdings } = computeHoldings(finecoTxs, assets);
  const visibleHoldings = holdings.filter(h => !(preferences?.hiddenAssets || []).includes(h.symbol));

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Strategia</div>
          <div className="page-subtitle">
            {tab === 'obiettivi' ? 'Gestisci i tuoi obiettivi e ribilancia il portafoglio' : 'Simula l\'aggiunta di nuovi asset'}
          </div>
        </div>
      </div>

      {/* Tab switcher */}
      <div style={{ display: 'flex', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 4, gap: 4, marginBottom: 20, width: 'fit-content' }}>
        {[
          { key: 'obiettivi', label: '🎯 Obiettivi' },
          { key: 'simula',    label: '🔭 Simula' },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              padding: '8px 20px',
              border: 'none',
              borderRadius: 7,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 13,
              transition: 'all 0.15s',
              background: tab === t.key ? 'var(--surface2)' : 'transparent',
              color: tab === t.key ? 'var(--text)' : 'var(--muted)',
              boxShadow: tab === t.key ? '0 1px 3px rgba(0,0,0,0.3)' : 'none',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {visibleHoldings.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon">🎯</div>
            <p>Nessun asset nel portafoglio.<br />Aggiungi delle transazioni per iniziare.</p>
          </div>
        </div>
      ) : tab === 'obiettivi' ? (
        <TabObiettivi visibleHoldings={visibleHoldings} preferences={preferences} onRefresh={onRefresh} />
      ) : (
        <TabSimula visibleHoldings={visibleHoldings} assets={assets} />
      )}
    </>
  );
}
