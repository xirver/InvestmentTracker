import { useState } from 'react';
import { deleteTransaction } from '../api';
import TransactionModal from './TransactionModal';
import { formatEUR, formatDate, formatPct, computeRealizedPL } from '../utils';

export default function Transactions({ data, loading, onRefresh }) {
  const [showModal, setShowModal] = useState(false);
  const [editTx, setEditTx] = useState(null);

  const { transactions, assets } = data;

  const sorted = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));

  const handleDelete = async (id) => {
    if (!confirm('Eliminare questa transazione?')) return;
    await deleteTransaction(id);
    onRefresh();
  };

  const handleSaved = () => {
    setShowModal(false);
    setEditTx(null);
    onRefresh();
  };

  const handleEdit = (tx) => {
    setEditTx(tx);
    setShowModal(true);
  };

  if (loading) return <div className="loading">Caricamento…</div>;

  const totalBuy = transactions.filter(t => t.type === 'buy')
    .reduce((s, t) => s + t.quantity * t.price + (t.fees || 0), 0);

  const { realizedPerTx, totalRealizedPL, totalRealizedFees } = computeRealizedPL(transactions);
  const hasSells = transactions.some(t => t.type === 'sell');

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Transazioni</div>
          <div className="page-subtitle">{transactions.length} operazioni registrate</div>
        </div>
        <button className="btn btn-primary" onClick={() => { setEditTx(null); setShowModal(true); }}>
          + Aggiungi
        </button>
      </div>

      {transactions.length > 0 && (
        <div className="kpi-grid" style={{ marginBottom: 20 }}>
          <div className="card">
            <div className="card-title">Totale Acquistato</div>
            <div className="kpi-value">{formatEUR(totalBuy)}</div>
          </div>
          <div className="card">
            <div className="card-title">N° Acquisti</div>
            <div className="kpi-value">{transactions.filter(t => t.type === 'buy').length}</div>
          </div>
          <div className="card">
            <div className="card-title">N° Vendite</div>
            <div className="kpi-value">{transactions.filter(t => t.type === 'sell').length}</div>
          </div>
          <div className="card">
            <div className="card-title">Commissioni Totali</div>
            <div className="kpi-value">{formatEUR(transactions.reduce((s, t) => s + (t.fees || 0), 0))}</div>
          </div>
          {hasSells && (
            <div className="card">
              <div className="card-title">P&L Realizzato (vendite)</div>
              <div className={`kpi-value ${totalRealizedPL >= 0 ? 'text-green' : 'text-red'}`}>
                {formatEUR(totalRealizedPL)}
              </div>
              <div className="kpi-sub text-muted">
                al lordo delle comm. sulle vendite ({formatEUR(totalRealizedFees)})
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card">
        {sorted.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <p>Nessuna transazione.<br />Clicca <strong>+ Aggiungi</strong> per registrare il tuo primo investimento.</p>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Asset</th>
                  <th>Simbolo</th>
                  <th>Tipo</th>
                  <th style={{ textAlign: 'right' }}>Quantità</th>
                  <th style={{ textAlign: 'right' }}>Prezzo</th>
                  <th style={{ textAlign: 'right' }}>Commissioni</th>
                  <th style={{ textAlign: 'right' }}>Controvalore</th>
                  <th style={{ textAlign: 'right' }}>P&L</th>
                  <th>Note</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map(tx => (
                  <tr key={tx.id}>
                    <td className="text-muted">{formatDate(tx.date)}</td>
                    <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>{tx.name}</td>
                    <td className="text-accent">{tx.symbol}</td>
                    <td>
                      <span className={`badge badge-${tx.type}`}>
                        {tx.type === 'buy' ? 'Acquisto' : 'Vendita'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>{tx.quantity}</td>
                    <td style={{ textAlign: 'right' }}>{formatEUR(tx.price)}</td>
                    <td style={{ textAlign: 'right' }} className="text-muted">
                      {tx.fees ? formatEUR(tx.fees) : '—'}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>
                      {formatEUR(tx.controvalore || tx.quantity * tx.price + (tx.fees || 0))}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {tx.type === 'sell' && realizedPerTx[tx.id] != null ? (
                        <div>
                          <div style={{
                            fontWeight: 600,
                            color: realizedPerTx[tx.id].plGross >= 0 ? 'var(--green)' : 'var(--red)',
                          }}>
                            {formatEUR(realizedPerTx[tx.id].plGross)}
                          </div>
                          {realizedPerTx[tx.id].plPct != null && (
                            <div style={{ fontSize: 11, opacity: 0.8, color: realizedPerTx[tx.id].plGross >= 0 ? 'var(--green)' : 'var(--red)' }}>
                              {formatPct(realizedPerTx[tx.id].plPct)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="text-muted" style={{ fontSize: 12, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {tx.notes || '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button className="btn-icon" onClick={() => handleEdit(tx)} title="Modifica">✎</button>
                        <button className="btn-icon danger" onClick={() => handleDelete(tx.id)} title="Elimina">✕</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <TransactionModal
          onClose={() => { setShowModal(false); setEditTx(null); }}
          onSaved={handleSaved}
          transactions={transactions}
          transaction={editTx}
        />
      )}
    </>
  );
}
