import { useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import {
  computeHoldings, computeTimeSeries, computeMonthly,
  formatEUR, formatPct, CHART_COLORS,
} from '../utils';
import { savePreferences } from '../api';

function KpiCard({ title, value, sub, subColor }) {
  return (
    <div className="card">
      <div className="card-title">{title}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="kpi-sub" style={{ color: subColor }}>{sub}</div>}
    </div>
  );
}

function CustomTooltip({ active, payload, label, prefix = '' }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--surface2)', border: '1px solid var(--border)',
      borderRadius: 8, padding: '10px 14px', fontSize: 13,
    }}>
      <div style={{ color: 'var(--muted)', marginBottom: 4 }}>{label}</div>
      {payload.map((p) => (
        <div key={p.name} style={{ color: p.color }}>
          {prefix}{formatEUR(p.value)}
        </div>
      ))}
    </div>
  );
}

function GoalSection({ preferences, onRefresh, totalCurrentValue, totalInvested, visibleTransactions }) {
  const goal = preferences?.goal || {};
  const [editing, setEditing]     = useState(false);
  const [target, setTarget]       = useState(String(goal.targetAmount || ''));
  const [targetDate, setTargetDate] = useState(goal.targetDate || '');
  const [rate, setRate]           = useState(String(goal.expectedReturn ?? 7));

  const targetAmount   = parseFloat(goal.targetAmount) || 0;
  const expectedReturn = parseFloat(goal.expectedReturn ?? 7);
  const currentValue   = totalCurrentValue ?? totalInvested;

  const progress = targetAmount > 0 ? Math.min(100, (currentValue / targetAmount) * 100) : 0;
  const remaining = Math.max(0, targetAmount - currentValue);

  // Average monthly investment from transaction history
  const buyTx = visibleTransactions.filter(t => t.type === 'buy');
  const avgMonthly = (() => {
    if (buyTx.length === 0) return 0;
    const first = new Date(Math.min(...buyTx.map(t => new Date(t.date).getTime())));
    const monthsElapsed = Math.max(1, (new Date() - first) / (1000 * 60 * 60 * 24 * 30.44));
    return totalInvested / monthsElapsed;
  })();

  const r = expectedReturn / 100 / 12;

  // Time to goal at current pace (iterative)
  const monthsToGoal = (() => {
    if (targetAmount <= 0 || currentValue >= targetAmount) return 0;
    if (avgMonthly <= 0 && r <= 0) return null;
    let v = currentValue;
    for (let m = 1; m <= 1200; m++) {
      v = v * (1 + r) + avgMonthly;
      if (v >= targetAmount) return m;
    }
    return null;
  })();

  // Required monthly to reach target by date
  const requiredMonthly = (() => {
    if (!goal.targetDate || targetAmount <= 0 || currentValue >= targetAmount) return null;
    const months = Math.round((new Date(goal.targetDate) - new Date()) / (1000 * 60 * 60 * 24 * 30.44));
    if (months <= 0) return null;
    if (r === 0) return remaining / months;
    const factor = Math.pow(1 + r, months);
    const pmt = (targetAmount - currentValue * factor) * r / (factor - 1);
    return Math.max(0, pmt);
  })();

  const handleSave = async () => {
    const t = parseFloat(target);
    if (!t || t <= 0) return;
    await savePreferences({
      ...preferences,
      goal: {
        targetAmount: t,
        targetDate: targetDate || null,
        expectedReturn: parseFloat(rate) || 7,
      },
    });
    setEditing(false);
    onRefresh();
  };

  const handleClear = async () => {
    await savePreferences({ ...preferences, goal: null });
    setTarget('');
    setTargetDate('');
    setRate('7');
    setEditing(false);
    onRefresh();
  };

  if (!goal.targetAmount && !editing) {
    return (
      <div className="card" style={{ marginTop: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div className="card-title">Obiettivo Portafoglio</div>
            <div style={{ color: 'var(--muted)', fontSize: 13 }}>Imposta un traguardo per monitorare i progressi</div>
          </div>
          <button className="btn btn-ghost" onClick={() => setEditing(true)}>+ Imposta Obiettivo</button>
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ marginTop: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <div className="card-title" style={{ marginBottom: 0 }}>Obiettivo Portafoglio</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {!editing && <button className="btn-icon" title="Modifica obiettivo" onClick={() => { setTarget(String(goal.targetAmount || '')); setTargetDate(goal.targetDate || ''); setRate(String(goal.expectedReturn ?? 7)); setEditing(true); }}>✎</button>}
          {!editing && <button className="btn-icon danger" title="Rimuovi obiettivo" onClick={handleClear}>✕</button>}
        </div>
      </div>

      {editing ? (
        <div>
          <div className="form-grid">
            <div className="form-group">
              <label>Importo Obiettivo (€) *</label>
              <input type="number" min="1" step="any" placeholder="es. 100000" value={target} onChange={e => setTarget(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Data Obiettivo (opzionale)</label>
              <input type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Rendimento Annuo Atteso (%)</label>
              <input type="number" min="0" max="30" step="0.1" value={rate} onChange={e => setRate(e.target.value)} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn btn-primary" onClick={handleSave}>Salva</button>
            <button className="btn btn-ghost" onClick={() => setEditing(false)}>Annulla</button>
          </div>
        </div>
      ) : (
        <>
          {/* Progress bar */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
              <span style={{ color: 'var(--muted)' }}>Progresso verso {formatEUR(targetAmount)}</span>
              <span style={{ fontWeight: 600, color: progress >= 100 ? 'var(--green)' : 'var(--accent)' }}>
                {progress.toFixed(1)}%
              </span>
            </div>
            <div style={{ height: 10, background: 'var(--surface2)', borderRadius: 999, overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                width: `${progress}%`,
                background: progress >= 100 ? 'var(--green)' : 'var(--accent)',
                borderRadius: 999,
                transition: 'width 0.4s ease',
              }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
              <span>Attuale: <strong style={{ color: 'var(--text)' }}>{formatEUR(currentValue)}</strong></span>
              <span>Mancano: <strong style={{ color: remaining > 0 ? 'var(--text)' : 'var(--green)' }}>{remaining > 0 ? formatEUR(remaining) : 'Raggiunto!'}</strong></span>
            </div>
          </div>

          {/* Projections */}
          {remaining > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              {avgMonthly > 0 && (
                <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: '14px 16px' }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600, marginBottom: 6 }}>
                    Al tuo ritmo attuale
                  </div>
                  <div style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 2 }}>
                    Media mensile: <strong style={{ color: 'var(--text)' }}>{formatEUR(avgMonthly)}</strong>
                  </div>
                  {monthsToGoal != null ? (
                    <div style={{ fontWeight: 600, color: 'var(--accent)' }}>
                      {monthsToGoal >= 12
                        ? `${Math.floor(monthsToGoal / 12)}a ${monthsToGoal % 12}m`
                        : `${monthsToGoal} mesi`}
                    </div>
                  ) : (
                    <div style={{ color: 'var(--muted)', fontSize: 13 }}>Oltre 100 anni</div>
                  )}
                </div>
              )}
              {requiredMonthly != null && (
                <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: '14px 16px' }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600, marginBottom: 6 }}>
                    Per raggiungere entro {new Date(goal.targetDate).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 22, color: 'var(--accent)', lineHeight: 1.1 }}>
                    {formatEUR(requiredMonthly)}<span style={{ fontSize: 13, fontWeight: 400, color: 'var(--muted)' }}>/mese</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                    con {expectedReturn}% rendimento annuo
                  </div>
                </div>
              )}
              <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600, marginBottom: 6 }}>
                  Moltiplicatore atteso
                </div>
                <div style={{ fontWeight: 700, fontSize: 22, color: 'var(--green)', lineHeight: 1.1 }}>
                  ×{(targetAmount / Math.max(currentValue, 1)).toFixed(2)}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  dal valore attuale all'obiettivo
                </div>
              </div>
            </div>
          )}

          {remaining <= 0 && (
            <div style={{ textAlign: 'center', padding: '16px 0', fontSize: 22 }}>
              Obiettivo raggiunto! 🎉
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function Dashboard({ data, loading, preferences, onRefresh }) {
  if (loading) return <div className="loading">Caricamento…</div>;

  const { transactions, assets } = data;
  const hiddenSet = new Set(preferences?.hiddenAssets || []);
  const includeCrypto = preferences?.includeCryptoInDashboard ?? false;

  const toggleCrypto = async () => {
    await savePreferences({ ...preferences, includeCryptoInDashboard: !includeCrypto });
    onRefresh();
  };

  // Crypto: controlled only by the includeCrypto toggle (not by hiddenAssets)
  // Non-crypto: controlled by hiddenAssets (Portfolio drag & hide feature)
  const visibleTransactions = transactions.filter(t => {
    if (t.instrumentType === 'Crypto') return includeCrypto;
    return !hiddenSet.has(t.symbol);
  });

  const { holdings, totalInvested, totalCurrentValue, totalPLLordo, totalPLLordoPct, totalPL, totalPLPct, totalFees } = computeHoldings(visibleTransactions, assets);
  const timeSeries = computeTimeSeries(visibleTransactions);
  const monthly = computeMonthly(visibleTransactions);

  const hasData = transactions.length > 0;
  const hasPrices = totalCurrentValue != null;

  const pieTotal = holdings.reduce((s, h) => s + (h.currentValue ?? h.totalCost), 0);
  const pieData = holdings.map(h => ({
    name: h.symbol,
    value: h.currentValue ?? h.totalCost,
    pct: pieTotal > 0 ? ((h.currentValue ?? h.totalCost) / pieTotal) * 100 : 0,
  }));

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Dashboard</div>
          <div className="page-subtitle">Panoramica del tuo portafoglio</div>
        </div>
        <button
          className={`btn ${includeCrypto ? 'btn-primary' : 'btn-ghost'}`}
          onClick={toggleCrypto}
          title="Includi o escludi le crypto da exchange (Coinbase, Binance…) nei totali"
          style={{ fontSize: 13 }}
        >
          ₿ Crypto {includeCrypto ? 'incluse' : 'escluse'}
        </button>
      </div>

      <div className="kpi-grid">
        <KpiCard
          title="Totale Investito"
          value={formatEUR(totalInvested)}
          sub={`${visibleTransactions.filter(t => t.type === 'buy').length} acquisti · comm. ${formatEUR(totalFees)}`}
        />
        <KpiCard
          title="Valore Attuale"
          value={hasPrices ? formatEUR(totalCurrentValue) : '—'}
          sub={hasPrices ? null : 'Aggiorna i prezzi nel portafoglio'}
        />
        <KpiCard
          title="P&L Prezzi"
          value={totalPLLordo != null ? formatEUR(totalPLLordo) : '—'}
          sub={totalPLLordo != null ? formatPct(totalPLLordoPct) + ' · senza commissioni' : null}
          subColor={totalPLLordo != null ? (totalPLLordo >= 0 ? 'var(--green)' : 'var(--red)') : undefined}
        />
        <KpiCard
          title="P&L Netto"
          value={totalPL != null ? formatEUR(totalPL) : '—'}
          sub={totalPL != null ? formatPct(totalPLPct) + ' · dopo commissioni' : null}
          subColor={totalPL != null ? (totalPL >= 0 ? 'var(--green)' : 'var(--red)') : undefined}
        />
      </div>

      <GoalSection
        preferences={preferences}
        onRefresh={onRefresh}
        totalCurrentValue={totalCurrentValue}
        totalInvested={totalInvested}
        visibleTransactions={visibleTransactions}
      />

      {!hasData ? (
        <div className="card" style={{ marginTop: 24 }}>
          <div className="empty-state">
            <div className="empty-icon">📈</div>
            <p>Nessuna transazione ancora.<br />Vai su <strong>Transazioni</strong> per aggiungere il tuo primo investimento.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="charts-grid" style={{ marginTop: 24 }}>
            <div className="card">
              <div className="card-title">Investito nel tempo (cumulativo)</div>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={timeSeries} margin={{ top: 5, right: 10, left: 10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `€${(v / 1000).toFixed(0)}k`} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="invested" stroke="var(--accent)" strokeWidth={2} fill="url(#grad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="card">
              <div className="card-title">Allocazione asset</div>
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={85}
                      dataKey="value" nameKey="name" paddingAngle={3}>
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v, name, props) => [
                        `${formatEUR(v)}  (${props.payload.pct.toFixed(1)}%)`,
                        name,
                      ]}
                      contentStyle={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 8 }}
                    />
                    <Legend iconType="circle" iconSize={9} wrapperStyle={{ fontSize: 12, color: 'var(--muted)' }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-state"><p>Nessun asset</p></div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-title">PAC mensile — importo investito per mese</div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={monthly} margin={{ top: 5, right: 10, left: 10, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `€${v}`} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="amount" fill="var(--accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </>
  );
}
