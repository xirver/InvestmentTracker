import { useState, useMemo } from 'react';
import { computeHoldings, formatEUR } from '../utils';
import { savePreferences } from '../api';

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

export default function Strategy({ data, loading, preferences, onRefresh }) {
  const [availableAmount, setAvailableAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (loading) return <div className="loading">Caricamento…</div>;

  const { transactions, assets } = data;
  const finecoTxs = transactions.filter(t => t.instrumentType !== 'Crypto');
  const { holdings } = computeHoldings(finecoTxs, assets);
  const visibleHoldings = holdings.filter(h => !(preferences?.hiddenAssets || []).includes(h.symbol));

  const savedTargets = preferences?.targetAllocation || {};

  const [targets, setTargets] = useState(() => {
    const t = {};
    visibleHoldings.forEach(h => { t[h.symbol] = savedTargets[h.symbol] ?? ''; });
    return t;
  });

  // Symbols manually set by the user — others are auto-distributed
  const [locked, setLocked] = useState(() => new Set(
    Object.keys(savedTargets).filter(k => (savedTargets[k] ?? 0) > 0)
  ));

  const redistribute = (newTargets, newLocked) => {
    const lockedTotal = [...newLocked].reduce((s, sym) => s + (parseFloat(newTargets[sym]) || 0), 0);
    const unlocked = visibleHoldings.filter(h => !newLocked.has(h.symbol));
    if (unlocked.length > 0) {
      const remaining = Math.max(0, 100 - lockedTotal);
      const base = Math.floor((remaining / unlocked.length) * 10) / 10;
      const leftover = parseFloat((remaining - base * unlocked.length).toFixed(1));
      unlocked.forEach((h, i) => {
        newTargets[h.symbol] = i === 0 ? parseFloat((base + leftover).toFixed(1)) : base;
      });
    }
    return { ...newTargets };
  };

  const handleTargetChange = (symbol, value) => {
    const newLocked = new Set(locked);
    newLocked.add(symbol);
    setLocked(newLocked);
    const newTargets = redistribute({ ...targets, [symbol]: value }, newLocked);
    setTargets(newTargets);
  };

  const handleUnlock = (symbol) => {
    const newLocked = new Set(locked);
    newLocked.delete(symbol);
    setLocked(newLocked);
    const newTargets = redistribute({ ...targets }, newLocked);
    setTargets(newTargets);
  };

  const totalTarget = Object.values(targets).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const isValid = Math.abs(totalTarget - 100) < 0.01;

  const totalValue = visibleHoldings.reduce((s, h) => s + (h.currentValue ?? h.pureCost), 0);
  const currentPct = (h) => totalValue > 0 ? ((h.currentValue ?? h.pureCost) / totalValue) * 100 : 0;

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
    // All saved targets become locked
    setLocked(new Set(visibleHoldings.map(h => h.symbol)));
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onRefresh();
  };

  const distributeEvenly = () => {
    const n = visibleHoldings.length;
    if (n === 0) return;
    setLocked(new Set());
    const newTargets = redistribute({}, new Set());
    setTargets(newTargets);
  };

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Strategia</div>
          <div className="page-subtitle">Imposta quanto vuoi avere in ogni asset e calcola come investire</div>
        </div>
      </div>

      {visibleHoldings.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon">🎯</div>
            <p>Nessun asset nel portafoglio.<br />Aggiungi delle transazioni per iniziare.</p>
          </div>
        </div>
      ) : (
        <>
          {/* ── Sezione 1: imposta i target ── */}
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div className="card-title" style={{ marginBottom: 2 }}>Obiettivi di allocazione</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Imposta la % che vuoi avere per ogni asset (totale = 100%)</div>
              </div>
              <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={distributeEvenly}>
                Dividi uniformemente
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {visibleHoldings.map(h => {
                const cur = currentPct(h);
                const tgt = parseFloat(targets[h.symbol]) || 0;
                const drift = tgt > 0 ? cur - tgt : null;
                const statusColor = drift == null ? 'var(--muted)'
                  : Math.abs(drift) <= 2 ? 'var(--green)'
                  : Math.abs(drift) <= 6 ? 'var(--yellow)'
                  : 'var(--red)';
                const statusText = drift == null ? null
                  : Math.abs(drift) <= 2 ? '✓ In target'
                  : drift > 0 ? `▲ Sovrappesato +${drift.toFixed(1)}%`
                  : `▼ Sottopesato ${drift.toFixed(1)}%`;

                return (
                  <div key={h.symbol} style={{ padding: '16px', background: 'var(--surface2)', borderRadius: 10 }}>
                    {/* Header: nome + input target + status */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name}</div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 2, flexWrap: 'wrap' }}>
                          <span className="text-accent" style={{ fontSize: 12 }}>{h.symbol}</span>
                          {statusText && (
                            <span style={{ fontSize: 12, color: statusColor, fontWeight: 600 }}>{statusText}</span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {locked.has(h.symbol) ? (
                          <button
                            onClick={() => handleUnlock(h.symbol)}
                            title="Sblocca (torna automatico)"
                            style={{ background: 'rgba(129,140,248,0.15)', border: 'none', color: 'var(--accent)', fontSize: 11, padding: '3px 7px', borderRadius: 5, cursor: 'pointer', fontWeight: 600, whiteSpace: 'nowrap' }}
                          >
                            🔒 fisso
                          </button>
                        ) : (
                          <span style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>auto</span>
                        )}
                        <div style={{ position: 'relative', width: 76 }}>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            value={targets[h.symbol]}
                            onChange={e => handleTargetChange(h.symbol, e.target.value)}
                            style={{ paddingRight: 22, textAlign: 'right', opacity: locked.has(h.symbol) ? 1 : 0.6 }}
                          />
                          <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 12, color: 'var(--muted)', pointerEvents: 'none' }}>%</span>
                        </div>
                      </div>
                    </div>

                    {/* Barre attuale vs target */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      <AllocationBar pct={cur} color="var(--accent)" label="Attuale" />
                      <AllocationBar pct={tgt} color={statusColor} label="Obiettivo" />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer: totale + salva */}
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ fontSize: 14 }}>
                Totale:{' '}
                <strong style={{ color: isValid ? 'var(--green)' : totalTarget > 100 ? 'var(--red)' : 'var(--yellow)', fontSize: 18 }}>
                  {totalTarget.toFixed(1)}%
                </strong>
                {!isValid && totalTarget > 0 && (
                  <span style={{ marginLeft: 10, fontSize: 12, color: 'var(--muted)' }}>
                    {totalTarget > 100
                      ? `Togli ${(totalTarget - 100).toFixed(1)}% da qualche asset`
                      : `Aggiungi ${(100 - totalTarget).toFixed(1)}% a qualche asset`}
                  </span>
                )}
              </div>
              <button className="btn btn-primary" onClick={handleSave} disabled={!isValid || saving}>
                {saving ? 'Salvataggio…' : saved ? '✓ Salvato' : 'Salva obiettivi'}
              </button>
            </div>
          </div>

          {/* ── Sezione 2: calcolatore ── */}
          <div className="card">
            <div className="card-title" style={{ marginBottom: 4 }}>Quanto vuoi investire adesso?</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 16 }}>
              Inserisci l'importo disponibile e ti dico dove metterlo per avvicinarti ai tuoi obiettivi.
            </div>

            {!isValid ? (
              <div style={{ padding: '14px 16px', background: 'var(--surface2)', borderRadius: 8, fontSize: 13, color: 'var(--muted)' }}>
                Prima imposta gli obiettivi qui sopra (il totale deve fare 100%).
              </div>
            ) : (
              <>
                <div style={{ marginBottom: 20 }}>
                  <div className="form-group" style={{ maxWidth: 260 }}>
                    <label>Importo disponibile</label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      placeholder="es. 500"
                      value={availableAmount}
                      onChange={e => setAvailableAmount(e.target.value)}
                    />
                  </div>
                </div>

                {rebalancing && rebalancing.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {rebalancing.map(r => (
                      <div key={r.symbol} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 16px', background: 'var(--surface2)', borderRadius: 10, flexWrap: 'wrap' }}>
                        <div style={{ flex: 1, minWidth: 140 }}>
                          <div style={{ fontWeight: 600 }}>{r.name}</div>
                          <div className="text-accent" style={{ fontSize: 12 }}>{r.symbol}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 2 }}>Compra</div>
                          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--accent)' }}>{formatEUR(r.toBuy)}</div>
                        </div>
                        <div style={{ textAlign: 'right', minWidth: 60 }}>
                          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 2 }}>del budget</div>
                          <div style={{ fontSize: 16, fontWeight: 600 }}>
                            {totalToBuy > 0 ? ((r.toBuy / totalToBuy) * 100).toFixed(0) : 0}%
                          </div>
                        </div>
                      </div>
                    ))}

                    {totalToBuy < parseFloat(availableAmount) - 0.01 && (
                      <div style={{ fontSize: 12, color: 'var(--yellow)', padding: '10px 14px', background: 'rgba(251,191,36,0.08)', borderRadius: 8, border: '1px solid rgba(251,191,36,0.2)' }}>
                        ⚠ {formatEUR(parseFloat(availableAmount) - totalToBuy)} non vengono allocati perché quegli asset sono già in sovrappeso.
                      </div>
                    )}
                  </div>
                )}

                {rebalancing && rebalancing.length === 0 && (
                  <div style={{ color: 'var(--green)', fontSize: 13, padding: '14px 16px', background: 'rgba(34,197,94,0.08)', borderRadius: 8, border: '1px solid rgba(34,197,94,0.2)' }}>
                    ✓ Il portafoglio è già bilanciato rispetto ai tuoi obiettivi.
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
