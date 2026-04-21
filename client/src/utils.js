export const formatEUR = (n) =>
  new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n ?? 0);

export const formatPct = (n) =>
  n == null ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;

export const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('it-IT');
};

export const formatDateShort = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('it-IT', { month: 'short', year: '2-digit' });
};

export function computeHoldings(transactions, assets) {
  const map = {};

  const sorted = [...transactions].sort((a, b) => new Date(a.date) - new Date(b.date));

  for (const tx of sorted) {
    const sym = tx.symbol;
    if (!map[sym]) {
      map[sym] = { symbol: sym, name: tx.name, instrumentType: tx.instrumentType || 'ETF', quantity: 0, pureCost: 0, totalFees: 0 };
    }
    const h = map[sym];

    if (tx.type === 'buy') {
      h.quantity  += tx.quantity;
      // ETC: PMC = controvalore / qty (commissioni incluse) — allineato Fineco
      // ETF / Azione / Crypto: PMC = prezzo puro (qty × price, senza commissioni)
      h.pureCost  += tx.instrumentType === 'ETC'
        ? (tx.controvalore || tx.quantity * tx.price + (tx.fees || 0))
        : tx.quantity * tx.price;
      h.totalFees += tx.fees || 0;
    } else {
      const pmcPuro = h.quantity > 0 ? h.pureCost / h.quantity : 0;
      h.quantity -= tx.quantity;
      h.pureCost -= pmcPuro * tx.quantity;
    }
  }

  let totalInvested = 0;   // controvalore reale (include commissioni)
  let totalPureCost = 0;   // costo puro (esclude commissioni, base per P&L stile Fineco)
  let totalCurrentValue = 0;
  let hasPrices = false;

  const holdings = Object.values(map)
    .filter(h => h.quantity > 0.0001)
    .map(h => {
      const assetData = assets[h.symbol];
      const currentPrice = assetData?.currentPrice ?? null;

      // PMC stile Fineco: prezzo medio puro senza commissioni
      const pmc = h.quantity > 0 ? h.pureCost / h.quantity : 0;

      // Costo totale reale (quello che hai effettivamente speso)
      const totalCost = h.pureCost + h.totalFees;

      const currentValue  = currentPrice != null ? currentPrice * h.quantity : null;
      const plEur         = currentValue  != null ? currentValue - h.pureCost : null;
      const plPct         = h.pureCost > 0 && plEur != null ? (plEur / h.pureCost) * 100 : null;

      totalInvested     += totalCost;
      totalPureCost     += h.pureCost;
      if (currentValue != null) {
        totalCurrentValue += currentValue;
        hasPrices = true;
      }

      return {
        ...h,
        totalCost,
        pmc,
        currentPrice,
        currentValue,
        plEur,
        plPct,
        lastUpdated: assetData?.lastUpdated ?? null,
      };
    });

  // P&L netto reale = valore attuale − tutto il denaro uscito (commissioni incluse)
  // P&L lordo: solo movimento dei prezzi, senza commissioni (come Fineco)
  const totalPLLordo    = hasPrices ? totalCurrentValue - totalPureCost : null;
  const totalPLLordoPct = totalPureCost > 0 && totalPLLordo != null ? (totalPLLordo / totalPureCost) * 100 : null;

  // P&L netto: dopo commissioni (realtà economica)
  const totalPL    = hasPrices ? totalCurrentValue - totalInvested : null;
  const totalPLPct = totalInvested > 0 && totalPL != null ? (totalPL / totalInvested) * 100 : null;

  return {
    holdings,
    totalInvested,
    totalPureCost,
    totalFees: totalInvested - totalPureCost,
    totalCurrentValue: hasPrices ? totalCurrentValue : null,
    totalPLLordo,
    totalPLLordoPct,
    totalPL,
    totalPLPct,
  };
}

export function computeTimeSeries(transactions) {
  const sorted = [...transactions]
    .filter(t => t.type === 'buy')
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  let cumulative = 0;
  return sorted.map(tx => {
    cumulative += tx.quantity * tx.price + (tx.fees || 0);
    return { date: formatDateShort(tx.date), invested: parseFloat(cumulative.toFixed(2)) };
  });
}

export function computeMonthly(transactions) {
  const monthly = {};
  for (const tx of transactions) {
    if (tx.type !== 'buy') continue;
    const month = tx.date.substring(0, 7);
    monthly[month] = (monthly[month] || 0) + tx.quantity * tx.price + (tx.fees || 0);
  }
  return Object.entries(monthly)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, amount]) => ({
      month: formatDateShort(month + '-01'),
      amount: parseFloat(amount.toFixed(2)),
    }));
}

export const CHART_COLORS = ['#818cf8', '#22c55e', '#60a5fa', '#fbbf24', '#f472b6', '#34d399', '#fb923c', '#a78bfa'];

/**
 * Calculates realized P&L for every sell transaction and tracks closed positions.
 * Returns:
 *   realizedPerTx  — map of txId -> { plGross, plNet, pmcAtSale, plPct }
 *   closedPositions — array of fully-sold holdings with cost basis and proceeds
 *   totalRealizedPL — sum of gross realized P&L across all sells
 *   totalRealizedFees — total fees paid on sell transactions
 */
export function computeRealizedPL(transactions) {
  const sorted = [...transactions].sort((a, b) => new Date(a.date) - new Date(b.date));
  const map = {};
  const realizedPerTx = {};
  const closedMap = {};
  let totalRealizedPL = 0;
  let totalRealizedFees = 0;

  for (const tx of sorted) {
    const sym = tx.symbol;
    if (!map[sym]) map[sym] = { quantity: 0, pureCost: 0 };
    const h = map[sym];

    if (tx.type === 'buy') {
      h.quantity += tx.quantity;
      h.pureCost += tx.instrumentType === 'ETC'
        ? (tx.controvalore || tx.quantity * tx.price + (tx.fees || 0))
        : tx.quantity * tx.price;
    } else {
      const pmcAtSale = h.quantity > 0 ? h.pureCost / h.quantity : 0;
      const proceeds  = tx.quantity * tx.price;
      const costBasis = pmcAtSale * tx.quantity;
      const plGross   = proceeds - costBasis;
      const plNet     = plGross - (tx.fees || 0);

      realizedPerTx[tx.id] = {
        plGross,
        plNet,
        pmcAtSale,
        plPct: costBasis > 0 ? (plGross / costBasis) * 100 : null,
      };
      totalRealizedPL   += plGross;
      totalRealizedFees += tx.fees || 0;

      if (!closedMap[sym]) closedMap[sym] = { symbol: sym, name: tx.name, totalProceeds: 0, totalCostBasis: 0, totalFees: 0, lastSaleDate: null };
      closedMap[sym].totalProceeds  += proceeds;
      closedMap[sym].totalCostBasis += costBasis;
      closedMap[sym].totalFees      += tx.fees || 0;
      closedMap[sym].lastSaleDate    = tx.date;

      h.quantity -= tx.quantity;
      h.pureCost -= pmcAtSale * tx.quantity;
    }
  }

  // Only include truly closed (no remaining quantity)
  const closedPositions = Object.values(closedMap).filter(c => {
    const remaining = map[c.symbol]?.quantity ?? 0;
    return remaining < 0.0001;
  }).map(c => ({
    ...c,
    plGross: c.totalProceeds - c.totalCostBasis,
    plNet:   c.totalProceeds - c.totalCostBasis - c.totalFees,
  }));

  return { realizedPerTx, closedPositions, totalRealizedPL, totalRealizedFees };
}
