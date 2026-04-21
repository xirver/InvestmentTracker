import { useState } from 'react';
import { updateAssetPrice } from '../api';

export default function PriceModal({ asset, assetData, onClose, onSaved }) {
  const [price, setPrice] = useState(asset.currentPrice ?? '');
  const [yahooSymbol, setYahooSymbol] = useState(assetData?.yahooSymbol ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!price || parseFloat(price) <= 0) {
      setError('Inserisci un prezzo valido.');
      return;
    }
    setSaving(true);
    try {
      await updateAssetPrice(asset.symbol, parseFloat(price), asset.name, yahooSymbol.trim() || undefined);
      onSaved();
    } catch {
      setError('Errore nell\'aggiornamento. Riprova.');
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 400 }}>
        <div className="modal-title">Aggiorna Prezzo</div>
        <div style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 18 }}>
          {asset.name} <span style={{ color: 'var(--accent)' }}>({asset.symbol})</span>
        </div>
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-group">
              <label>Prezzo Attuale (€) *</label>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="0.00"
                value={price}
                onChange={e => setPrice(e.target.value)}
                autoFocus
                required
              />
            </div>
            <div className="form-group">
              <label>Simbolo Yahoo Finance</label>
              <input
                type="text"
                placeholder={`es. ${asset.symbol}.MI`}
                value={yahooSymbol}
                onChange={e => setYahooSymbol(e.target.value.toUpperCase())}
              />
              <span style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>
                {assetData?.yahooSymbol
                  ? `Attuale: ${assetData.yahooSymbol} — cambia solo se il prezzo auto è sbagliato`
                  : 'Imposta per correggere il fetch automatico (es. SMH.MI invece di SMH)'}
              </span>
            </div>
          </div>
          {error && <div style={{ color: 'var(--red)', fontSize: 13, marginTop: 10 }}>{error}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Annulla</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Salvataggio…' : 'Aggiorna'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
