import { useState, useMemo } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from 'recharts';
import { formatEUR, formatPct } from '../utils';

const TAX_RATES = [
  { label: 'Italia — 26%',          value: 'IT',     rate: 0.26,    note: 'Imposta sostitutiva 26% sulle plusvalenze (ETF, azioni)' },
  { label: 'Germania — 26.375%',    value: 'DE',     rate: 0.26375, note: 'Abgeltungsteuer 25% + Solidaritätszuschlag 5.5%' },
  { label: 'Francia — 30%',         value: 'FR',     rate: 0.30,    note: 'Prélèvement Forfaitaire Unique (PFU / flat tax)' },
  { label: 'Spagna — 19%',          value: 'ES',     rate: 0.19,    note: 'Aliquota base (19-26% in base all\'importo della plusvalenza)' },
  { label: 'Portogallo — 28%',      value: 'PT',     rate: 0.28,    note: 'Taxa sobre mais-valias 28%' },
  { label: 'Paesi Bassi — 36%',     value: 'NL',     rate: 0.36,    note: 'Box 3 rendement fictief ~36% su rendimento presunto' },
  { label: 'Belgio — 0%',           value: 'BE',     rate: 0,       note: 'Nessuna imposta sulle plusvalenze per investitori privati' },
  { label: 'Regno Unito — 20%',     value: 'UK',     rate: 0.20,    note: 'CGT 20% su plusvalenze oltre l\'esenzione annua (£3.000)' },
  { label: 'Svizzera — 0%',         value: 'CH',     rate: 0,       note: 'Nessuna imposta sulle plusvalenze per privati' },
  { label: 'USA — 15%',             value: 'US',     rate: 0.15,    note: 'Long-term CGT 15% (reddito medio; range 0-20%)' },
  { label: 'Personalizzata',        value: 'CUSTOM', rate: null,    note: '' },
];

function simulate(monthly, years, annualReturn, taxRate) {
  const r = annualReturn / 100 / 12;
  const data = [];
  for (let yr = 1; yr <= years; yr++) {
    const n = yr * 12;
    const invested = monthly * n;
    const value = r === 0 ? invested : monthly * ((Math.pow(1 + r, n) - 1) / r);
    const profit = Math.max(0, value - invested);
    const tax = profit * taxRate;
    data.push({
      anno: `A${yr}`,
      investito: Math.round(invested),
      lordo: Math.round(value),
      netto: Math.round(value - tax),
    });
  }
  return data;
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--surface2)', border: '1px solid var(--border)',
      borderRadius: 8, padding: '10px 14px', fontSize: 13,
    }}>
      <div style={{ color: 'var(--muted)', marginBottom: 6 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ color: p.color, marginBottom: 2 }}>
          {p.name}: <strong>{formatEUR(p.value)}</strong>
        </div>
      ))}
    </div>
  );
}

export default function Simulator() {
  const [monthly, setMonthly]         = useState('500');
  const [years, setYears]             = useState('20');
  const [annualReturn, setAnnualReturn] = useState('7');
  const [country, setCountry]         = useState('IT');
  const [customRate, setCustomRate]   = useState('25');

  const taxEntry = TAX_RATES.find(t => t.value === country);
  const taxRate  = country === 'CUSTOM'
    ? (parseFloat(customRate) || 0) / 100
    : (taxEntry?.rate ?? 0);
  const countryNote = taxEntry?.note || '';

  const m = parseFloat(monthly) || 0;
  const y = Math.min(Math.max(parseInt(years) || 1, 1), 50);
  const ret = parseFloat(annualReturn) || 0;

  const chartData = useMemo(
    () => (m > 0 ? simulate(m, y, ret, taxRate) : []),
    [m, y, ret, taxRate],
  );

  const last = chartData[chartData.length - 1];
  const finalInvested = last?.investito ?? 0;
  const finalValue    = last?.lordo ?? 0;
  const netValue      = last?.netto ?? 0;
  const profit        = Math.max(0, finalValue - finalInvested);
  const tax           = profit * taxRate;
  const netProfit     = profit - tax;

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Simulatore PAC</div>
          <div className="page-subtitle">Proiezione con interesse composto e calcolo dell'imposta sul capital gain</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">Parametri della Simulazione</div>
        <div className="form-grid">
          <div className="form-group">
            <label>Investimento Mensile (€)</label>
            <input type="number" min="1" step="any" value={monthly}
              onChange={e => setMonthly(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Durata (anni)</label>
            <input type="number" min="1" max="50" step="1" value={years}
              onChange={e => setYears(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Rendimento Annuo Atteso (%)</label>
            <input type="number" min="0" max="30" step="0.1" value={annualReturn}
              onChange={e => setAnnualReturn(e.target.value)} />
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
              Storico S&P 500 ≈ 7–10% reale annuo
            </div>
          </div>
          <div className="form-group">
            <label>Paese di Residenza Fiscale</label>
            <select value={country} onChange={e => setCountry(e.target.value)}>
              {TAX_RATES.map(t => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            {countryNote && (
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{countryNote}</div>
            )}
          </div>
          {country === 'CUSTOM' && (
            <div className="form-group">
              <label>Aliquota Personalizzata (%)</label>
              <input type="number" min="0" max="100" step="0.1" value={customRate}
                onChange={e => setCustomRate(e.target.value)} />
            </div>
          )}
        </div>
      </div>

      {m > 0 && (
        <>
          <div className="kpi-grid" style={{ marginBottom: 20 }}>
            <div className="card">
              <div className="card-title">Totale Versato</div>
              <div className="kpi-value">{formatEUR(finalInvested)}</div>
              <div className="kpi-sub text-muted">{y} anni × {formatEUR(m)}/mese</div>
            </div>
            <div className="card">
              <div className="card-title">Valore Lordo Finale</div>
              <div className="kpi-value text-accent">{formatEUR(finalValue)}</div>
              <div className="kpi-sub text-muted">prima delle imposte · {ret}% annuo</div>
            </div>
            <div className="card">
              <div className="card-title">Plusvalenza Lorda</div>
              <div className="kpi-value text-green">{formatEUR(profit)}</div>
              <div className="kpi-sub text-muted">
                {finalInvested > 0 ? formatPct((profit / finalInvested) * 100) + ' sul versato' : ''}
              </div>
            </div>
            <div className="card">
              <div className="card-title">Imposte ({(taxRate * 100).toFixed(3).replace(/\.?0+$/, '')}%)</div>
              <div className="kpi-value text-yellow">{formatEUR(tax)}</div>
              <div className="kpi-sub text-muted">capital gain al momento del disinvestimento</div>
            </div>
            <div className="card">
              <div className="card-title">Valore Netto Finale</div>
              <div className="kpi-value text-green">{formatEUR(netValue)}</div>
              <div className="kpi-sub text-muted">dopo le imposte</div>
            </div>
            <div className="card">
              <div className="card-title">Plusvalenza Netta</div>
              <div className="kpi-value text-green">{formatEUR(netProfit)}</div>
              <div className="kpi-sub text-muted">
                {finalInvested > 0 ? formatPct((netProfit / finalInvested) * 100) + ' sul versato' : ''}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">Proiezione nel Tempo</div>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradInv" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--muted)" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="var(--muted)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradLordo" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradNetto" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--green)" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="var(--green)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="anno" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false}
                  tickFormatter={v => `€${(v / 1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="investito" name="Versato"
                  stroke="var(--muted)" strokeWidth={1.5} fill="url(#gradInv)" />
                <Area type="monotone" dataKey="lordo" name="Lordo"
                  stroke="var(--accent)" strokeWidth={2} fill="url(#gradLordo)" />
                <Area type="monotone" dataKey="netto" name="Netto (dopo imposte)"
                  stroke="var(--green)" strokeWidth={2} fill="url(#gradNetto)" />
              </AreaChart>
            </ResponsiveContainer>
            <div style={{ display: 'flex', gap: 20, marginTop: 12, fontSize: 12, color: 'var(--muted)', justifyContent: 'center', flexWrap: 'wrap' }}>
              <LegendDot color="var(--muted)" label="Versato" />
              <LegendDot color="var(--accent)" label="Lordo (prima tasse)" />
              <LegendDot color="var(--green)" label="Netto (dopo imposte)" />
            </div>
          </div>

          <div className="card" style={{ marginTop: 14 }}>
            <div className="card-title">Confronto Rendimenti</div>
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Orizzonte</th>
                    <th style={{ textAlign: 'right' }}>Versato</th>
                    <th style={{ textAlign: 'right' }}>Valore Lordo</th>
                    <th style={{ textAlign: 'right' }}>Plusvalenza</th>
                    <th style={{ textAlign: 'right' }}>Imposte</th>
                    <th style={{ textAlign: 'right' }}>Valore Netto</th>
                    <th style={{ textAlign: 'right' }}>Rendimento Netto</th>
                  </tr>
                </thead>
                <tbody>
                  {chartData
                    .filter((_, i) => {
                      const milestonesYears = [1, 3, 5, 10, 15, 20, 25, 30, 40, 50];
                      return milestonesYears.includes(i + 1) && i + 1 <= y;
                    })
                    .concat(chartData.length > 0 && !([1,3,5,10,15,20,25,30,40,50].includes(y)) ? [chartData[chartData.length - 1]] : [])
                    .map(row => {
                      const p = Math.max(0, row.lordo - row.investito);
                      const t = p * taxRate;
                      const nr = row.investito > 0 ? ((row.netto - row.investito) / row.investito) * 100 : 0;
                      return (
                        <tr key={row.anno}>
                          <td className="text-accent" style={{ fontWeight: 600 }}>{row.anno}</td>
                          <td style={{ textAlign: 'right' }}>{formatEUR(row.investito)}</td>
                          <td style={{ textAlign: 'right' }}>{formatEUR(row.lordo)}</td>
                          <td style={{ textAlign: 'right', color: 'var(--green)' }}>{formatEUR(p)}</td>
                          <td style={{ textAlign: 'right', color: 'var(--yellow)' }}>{formatEUR(t)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatEUR(row.netto)}</td>
                          <td style={{ textAlign: 'right', color: nr >= 0 ? 'var(--green)' : 'var(--red)' }}>
                            {formatPct(nr)}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function LegendDot({ color, label }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ width: 16, height: 2, background: color, display: 'inline-block', borderRadius: 1 }} />
      {label}
    </span>
  );
}
