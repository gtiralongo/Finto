'use strict';

/**
 * Normalización de datos de IOL hacia el modelo de Finto.
 * Este archivo no depende de Firebase ni de red: se puede testear aislado.
 */

const CATEGORY_RULES = [
  ['cedears', /cedear/i],
  ['fondos', /\bfci\b|fondo|mutual|fund/i],
  ['on', /obligaci[oó]n|obligacion|\bon\b|corporate.?bond/i],
  ['letras', /letra|letter|treasury|lecapa|lecap/i],
  ['bonos', /bono|bond|government|soberan/i],
  ['crypto-ars', /crypto|cripto|bitcoin|ethereum/i],
  ['acciones', /acci[oó]n|accion|stock|equity|share/i]
];

function mapCategory(instrument = {}) {
  const text = [instrument.asset_class, instrument.type, instrument.name]
    .filter(Boolean)
    .join(' ');

  for (const [category, regex] of CATEGORY_RULES) {
    if (regex.test(text)) return category;
  }
  return 'otros';
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function toDate(value) {
  if (!value) return null;
  const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

/**
 * Normaliza una posición de IOL.
 *
 * Importante: `currency` es la moneda de valuación de la respuesta
 * (`valuation_currency`). El precio y el costo que devuelve IOL están en esa
 * moneda. La moneda nativa del instrumento se conserva en `nativeCurrency`.
 */
function normalizePosition(position = {}, country, valuationCurrency) {
  const instrument = position.instrument || {};
  const symbol = String(instrument.symbol || '').trim().toUpperCase();
  if (!symbol) return null;

  const nativeCurrency = String(
    instrument.currency || valuationCurrency || 'ARS'
  ).toUpperCase();
  const currency = String(valuationCurrency || nativeCurrency).toUpperCase();
  const quantity = toNumber(position.quantity);
  const totalCost = toNumber(position.cost_basis?.total_cost);
  const currentPrice = toNumber(position.market_value?.current_price);

  return {
    externalId: `${country}:${symbol}:${nativeCurrency}`,
    symbol,
    name: instrument.name || symbol,
    country,
    market: instrument.exchange || (country === 'US' ? 'NYSE' : 'BCBA'),
    assetClass: instrument.asset_class || '',
    assetType: instrument.type || '',
    category: mapCategory(instrument),
    nativeCurrency,
    currency,
    valuationCurrency: currency,
    quantity,
    totalCost,
    entryDate: toDate(position.cost_basis?.entry_date),
    daysHeld: toNumber(position.cost_basis?.days_held),
    currentPrice,
    priceChangePercent: toNumber(position.market_value?.price_change_percent),
    marketValue: quantity * currentPrice,
    unrealizedPl: toNumber(position.profit_loss?.unrealized_pl),
    unrealizedPlPercent: toNumber(position.profit_loss?.unrealized_pl_percent),
    portfolioWeightPercent: toNumber(position.portfolio_weight_percent),
    maturityDate: toDate(position.maturity_date)
  };
}

/**
 * Recibe varias respuestas de /positions y deja una sola posición por
 * país+símbolo+moneda nativa. Si la misma posición aparece valuada en ARS y en
 * USD, prioriza la respuesta cuya moneda de valuación coincide con la moneda
 * nativa del instrumento.
 */
function collectPositions(sources = []) {
  const byId = new Map();

  for (const source of sources) {
    if (!source || !source.data) continue;

    const positions = Array.isArray(source.data.positions)
      ? source.data.positions
      : [];

    for (const rawPosition of positions) {
      const normalized = normalizePosition(
        rawPosition,
        source.country,
        source.valuationCurrency
      );
      if (!normalized) continue;

      const preferred = normalized.nativeCurrency === normalized.currency;
      const existing = byId.get(normalized.externalId);

      if (!existing || (preferred && !existing.preferred)) {
        byId.set(normalized.externalId, { preferred, position: normalized });
      }
    }
  }

  return Array.from(byId.values())
    .map(entry => entry.position)
    .sort((a, b) => a.symbol.localeCompare(b.symbol));
}

function normalizeBalances(data = {}, country) {
  const balances = {};

  for (const [key, value] of Object.entries(data || {})) {
    if (!value || typeof value !== 'object') continue;

    const currency = String(value.currency || key).toUpperCase();
    balances[currency] = {
      country,
      currency,
      total: toNumber(value.totals?.t0),
      available: toNumber(value.available?.t0),
      committed: toNumber(value.committed?.t0),
      availableForWithdrawal: toNumber(value.available_for_withdrawal)
    };
  }

  return balances;
}

function mergeBalances(balanceSets = []) {
  const merged = {};
  for (const set of balanceSets) {
    for (const [currency, value] of Object.entries(set || {})) {
      merged[currency] = { ...(merged[currency] || {}), ...value };
    }
  }
  return merged;
}

module.exports = {
  mapCategory,
  normalizePosition,
  collectPositions,
  normalizeBalances,
  mergeBalances
};
