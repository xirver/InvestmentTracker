import { useState, useMemo, useRef } from 'react';
import { addTransaction, updateTransaction } from '../api';

const EXCHANGES = [
  { value: '',    label: 'Auto-detect' },
  { value: '.DE', label: 'Xetra (.DE)' },
  { value: '.MI', label: 'Borsa Italiana (.MI)' },
  { value: '.AS', label: 'Euronext Amsterdam (.AS)' },
  { value: '.L',  label: 'London (.L)' },
  { value: '.PA', label: 'Euronext Paris (.PA)' },
  { value: 'US',  label: 'NYSE / NASDAQ' },
];

const empty = {
  date: new Date().toISOString().split('T')[0],
  name: '',
  symbol: '',
  exchange: '',
  instrumentType: 'ETF',
  type: 'buy',
  quantity: '',
  price: '',
  controvalore: '',
  notes: '',
};

function AssetAutocomplete({ value, onChange, onSelect, suggestions }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const filtered = useMemo(() => {
    if (!value.trim()) return suggestions.slice(0, 6);
    const q = value.toLowerCase();
    return suggestions
      .filter(a => a.name.toLowerCase().includes(q) || a.symbol.toLowerCase().includes(q))
      .slice(0, 6);
  }, [value, suggestions]);

  const handleSelect = (asset) => {
    onSelect(asset);
    setOpen(false);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <input
        type="text"
        placeholder="es. iShares Core MSCI World ETF"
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
              onMouseDown={() => handleSelect(a)}
              style={{
                padding: '9px 14px', cursor: 'pointer', display: 'flex',
                justifyContent: 'space-between', alignItems: 'center', gap: 12,
                fontSize: 13, borderBottom: '1px solid var(--border)',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--surface)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {a.name}
              </span>
              <span style={{ color: 'var(--accent)', fontWeight: 600, flexShrink: 0, fontSize: 12 }}>
                {a.symbol}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TransactionModal({ onClose, onSaved, transactions, transaction }) {
  const isEdit = !!transaction;

  const [form, setForm] = useState(() => isEdit ? {
    date:           transaction.date,
    name:           transaction.name,
    symbol:         transaction.symbol,
    exchange:       transaction.exchange       || '',
    instrumentType: transaction.instrumentType || 'ETF',
    type:           transaction.type,
    quantity:       String(transaction.quantity),
    price:          String(transaction.price),
    controvalore:   String(transaction.controvalore || ''),
    notes:          transaction.notes || '',
  } : empty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const qty = parseFloat(form.quantity) || 0;
  const price = parseFloat(form.price) || 0;
  const controvalore = parseFloat(form.controvalore) || 0;
  const valorePuro = qty * price;
  const commissioni = controvalore > 0 && valorePuro > 0 ? controvalore - valorePuro : 0;

  // Build unique known assets from transactions history
  const knownAssets = useMemo(() => {
    const map = {};
    for (const tx of (transactions || [])) {
      if (!map[tx.symbol]) map[tx.symbol] = { name: tx.name, exchange: tx.exchange || '', instrumentType: tx.instrumentType || 'ETF' };
    }
    return Object.entries(map).map(([symbol, v]) => ({ symbol, name: v.name, exchange: v.exchange, instrumentType: v.instrumentType }));
  }, [transactions]);

  const handleSelectAsset = (asset) => {
    setForm(f => ({ ...f, name: asset.name, symbol: asset.symbol, exchange: asset.exchange ?? '', instrumentType: asset.instrumentType ?? 'ETF' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.symbol || !form.quantity || !form.price) {
      setError('Compila tutti i campi obbligatori.');
      return;
    }
    if (controvalore > 0 && controvalore < valorePuro) {
      setError('Il controvalore non può essere inferiore a quantità × prezzo.');
      return;
    }
    setSaving(true);
    const payload = {
      date:           form.date,
      name:           form.name.trim(),
      symbol:         form.symbol.trim().toUpperCase(),
      type:           form.type,
      quantity:       qty,
      price:          price,
      controvalore:   controvalore || valorePuro,
      fees:           parseFloat(commissioni.toFixed(4)),
      exchange:       form.exchange,
      instrumentType: form.instrumentType,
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
        <div className="modal-title">{isEdit ? 'Modifica Transazione' : 'Nuova Transazione'}</div>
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
                onSelect={handleSelectAsset}
                suggestions={knownAssets}
              />
            </div>

            <div className="form-group">
              <label>Simbolo / Ticker *</label>
              <input
                type="text"
                placeholder="es. SWDA"
                value={form.symbol}
                onChange={e => set('symbol', e.target.value.toUpperCase())}
                required
              />
            </div>
            <div className="form-group">
              <label>Borsa</label>
              <select value={form.exchange} onChange={e => set('exchange', e.target.value)}>
                {EXCHANGES.map(ex => (
                  <option key={ex.value} value={ex.value}>{ex.label}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Tipo Strumento</label>
              <select value={form.instrumentType} onChange={e => set('instrumentType', e.target.value)}>
                <option value="ETF">ETF</option>
                <option value="ETC">ETC</option>
                <option value="Azione">Azione</option>
                <option value="Altro">Altro</option>
              </select>
            </div>
            <div className="form-group">
              <label>Quantità *</label>
              <input
                type="number"
                min="0.000001"
                step="any"
                placeholder="0"
                value={form.quantity}
                onChange={e => set('quantity', e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Prezzo Unitario (€) *</label>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="0.00"
                value={form.price}
                onChange={e => set('price', e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Controvalore (€)</label>
              <input
                type="number"
                min="0"
                step="any"
                placeholder={valorePuro > 0 ? valorePuro.toFixed(2) : '0.00'}
                value={form.controvalore}
                onChange={e => set('controvalore', e.target.value)}
              />
            </div>
            <div className="form-group span-2">
              <label>Note</label>
              <input type="text" placeholder="Facoltativo" value={form.notes} onChange={e => set('notes', e.target.value)} />
            </div>
          </div>

          {qty > 0 && price > 0 && (
            <div style={{ marginTop: 16, padding: '12px 14px', background: 'var(--surface2)', borderRadius: 8, fontSize: 13, display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              <div>
                <span className="text-muted">Valore puro: </span>
                <strong>€ {valorePuro.toFixed(2)}</strong>
              </div>
              {commissioni > 0 && (
                <div>
                  <span className="text-muted">Commissioni: </span>
                  <strong style={{ color: 'var(--yellow)' }}>€ {commissioni.toFixed(2)}</strong>
                </div>
              )}
              <div>
                <span className="text-muted">Totale: </span>
                <strong>€ {(controvalore > 0 ? controvalore : valorePuro).toFixed(2)}</strong>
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
