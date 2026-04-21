import { useState, useMemo } from 'react';
import { addTransaction, updateTransaction } from '../api';

const empty = {
  date:         new Date().toISOString().split('T')[0],
  name:         '',
  symbol:       '',
  type:         'buy',
  quantity:     '',
  totale:       '',   // totale pagato (es. 100 €)
  netto:        '',   // totale parziale / investito netto (es. 97.01 €)
  notes:        '',
};

function AssetAutocomplete({ value, onChange, onSelect, suggestions }) {
  const [open, setOpen] = useState(false);
  const filtered = useMemo(() => {
    if (!value.trim()) return suggestions.slice(0, 6);
    const q = value.toLowerCase();
    return suggestions
      .filter(a => a.name.toLowerCase().includes(q) || a.symbol.toLowerCase().includes(q))
      .slice(0, 6);
  }, [value, suggestions]);

  return (
    <div style={{ position: 'relative' }}>
      <input
        type="text"
        placeholder="es. Bitcoin"
        value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        autoComplete="off"
        required
      />
      {open && filtered.length > 0 && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
          background: 'var(--surface2)', border: '1px solid var(--border)',
          borderRadius: 8, zIndex: 300, overflow: 'hidden',
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
        }}>
          {filtered.map(a => (
            <div
              key={a.symbol}
              onMouseDown={() => { onSelect(a); setOpen(false); }}
              style={{
                padding: '9px 14px', cursor: 'pointer', display: 'flex',
                justifyContent: 'space-between', alignItems: 'center', gap: 12,
                fontSize: 13, borderBottom: '1px solid var(--border)',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--surface)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
              <span style={{ color: 'var(--accent)', fontWeight: 600, flexShrink: 0, fontSize: 12 }}>{a.symbol}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CryptoModal({ onClose, onSaved, transactions, transaction }) {
  const isEdit = !!transaction;

  const [form, setForm] = useState(() => isEdit ? {
    date:     transaction.date,
    name:     transaction.name,
    symbol:   transaction.symbol,
    type:     transaction.type,
    quantity: String(transaction.quantity),
    totale:   String(transaction.controvalore || ''),
    netto:    String(transaction.controvalore && transaction.fees
                ? (transaction.controvalore - transaction.fees).toFixed(2)
                : transaction.controvalore || ''),
    notes:    transaction.notes || '',
  } : empty);

  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const qty    = parseFloat(form.quantity) || 0;
  const totale = parseFloat(form.totale)   || 0;
  const netto  = parseFloat(form.netto)    || 0;

  const fees           = totale > 0 && netto > 0 ? Math.max(0, totale - netto) : 0;
  const prezzoUnitario = qty > 0 && netto > 0 ? netto / qty : null;

  const knownAssets = useMemo(() => {
    const map = {};
    for (const tx of (transactions || [])) {
      if (!map[tx.symbol]) map[tx.symbol] = { name: tx.name };
    }
    return Object.entries(map).map(([symbol, v]) => ({ symbol, name: v.name }));
  }, [transactions]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.symbol || !form.quantity || !form.totale || !form.netto) {
      setError('Compila tutti i campi obbligatori.');
      return;
    }
    if (netto > totale) {
      setError('Il totale parziale non può essere superiore al totale pagato.');
      return;
    }
    setSaving(true);
    const payload = {
      date:           form.date,
      name:           form.name.trim(),
      symbol:         form.symbol.trim().toUpperCase(),
      type:           form.type,
      quantity:       qty,
      price:          parseFloat((prezzoUnitario ?? 0).toFixed(8)),
      controvalore:   parseFloat(totale.toFixed(2)),
      fees:           parseFloat(fees.toFixed(2)),
      exchange:       '',
      instrumentType: 'Crypto',
      notes:          form.notes.trim(),
    };
    try {
      isEdit
        ? await updateTransaction(transaction.id, payload)
        : await addTransaction(payload);
      onSaved();
    } catch {
      setError('Errore nel salvataggio. Riprova.');
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-title">{isEdit ? 'Modifica Transazione Crypto' : 'Nuova Transazione Crypto'}</div>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label>Data *</label>
              <input type="date" value={form.date} onChange={e => set('date', e.target.value)} required />
            </div>
            <div className="form-group">
              <label>Tipo *</label>
              <select value={form.type} onChange={e => set('type', e.target.value)}>
                <option value="buy">Acquisto</option>
                <option value="sell">Vendita</option>
              </select>
            </div>

            <div className="form-group span-2">
              <label>Nome Asset *</label>
              <AssetAutocomplete
                value={form.name}
                onChange={v => set('name', v)}
                onSelect={a => setForm(f => ({ ...f, name: a.name, symbol: a.symbol }))}
                suggestions={knownAssets}
              />
            </div>

            <div className="form-group span-2">
              <label>Simbolo / Ticker *</label>
              <input
                type="text"
                placeholder="es. BTC, ETH, SOL"
                value={form.symbol}
                onChange={e => set('symbol', e.target.value.toUpperCase())}
                required
              />
            </div>

            <div className="form-group">
              <label>Totale pagato (€) *</label>
              <input
                type="number" min="0" step="any"
                placeholder="es. 100.00"
                value={form.totale}
                onChange={e => set('totale', e.target.value)}
                required
              />
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Quello che hai speso in totale</div>
            </div>
            <div className="form-group">
              <label>Totale parziale (€) *</label>
              <input
                type="number" min="0" step="any"
                placeholder="es. 97.01"
                value={form.netto}
                onChange={e => set('netto', e.target.value)}
                required
              />
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Senza commissioni (es. "Totale parziale" Coinbase)</div>
            </div>

            <div className="form-group span-2">
              <label>Quantità ricevuta *</label>
              <input
                type="number" min="0.00000001" step="any"
                placeholder="es. 0.00130415"
                value={form.quantity}
                onChange={e => set('quantity', e.target.value)}
                required
              />
            </div>

            <div className="form-group span-2">
              <label>Note</label>
              <input type="text" placeholder="Facoltativo" value={form.notes} onChange={e => set('notes', e.target.value)} />
            </div>
          </div>

          {totale > 0 && netto > 0 && (
            <div style={{
              marginTop: 16, padding: '12px 14px', background: 'var(--surface2)',
              borderRadius: 8, fontSize: 13, display: 'flex', gap: 20, flexWrap: 'wrap',
            }}>
              <div>
                <span className="text-muted">Totale pagato: </span>
                <strong>€ {totale.toFixed(2)}</strong>
              </div>
              <div>
                <span className="text-muted">Commissioni: </span>
                <strong style={{ color: fees > 0 ? 'var(--yellow)' : 'var(--muted)' }}>
                  € {fees.toFixed(2)}
                </strong>
              </div>
              <div>
                <span className="text-muted">Investito netto: </span>
                <strong style={{ color: 'var(--green)' }}>€ {netto.toFixed(2)}</strong>
              </div>
            </div>
          )}

          {error && <div style={{ color: 'var(--red)', fontSize: 13, marginTop: 12 }}>{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Annulla</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Salvataggio…' : isEdit ? 'Aggiorna' : 'Salva'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
