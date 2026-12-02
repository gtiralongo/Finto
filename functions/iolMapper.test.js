'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  mapCategory,
  normalizePosition,
  collectPositions,
  normalizeBalances,
  mergeBalances
} = require('./iolMapper');

test('mapCategory reconoce los tipos principales de IOL', () => {
  assert.equal(mapCategory({ type: 'Cedears' }), 'cedears');
  assert.equal(mapCategory({ asset_class: 'FCI' }), 'fondos');
  assert.equal(mapCategory({ type: 'Obligaciones Negociables' }), 'on');
  assert.equal(mapCategory({ type: 'Letras' }), 'letras');
  assert.equal(mapCategory({ type: 'Bonos' }), 'bonos');
  assert.equal(mapCategory({ asset_class: 'Crypto' }), 'crypto-ars');
  assert.equal(mapCategory({ type: 'Acciones' }), 'acciones');
  assert.equal(mapCategory({ type: 'Otra cosa' }), 'otros');
});

test('normalizePosition usa la moneda de valuación para costo y precio', () => {
  const position = {
    instrument: {
      symbol: 'ggal',
      name: 'Grupo Galicia',
      type: 'Acciones',
      currency: 'ARS',
      exchange: 'BCBA'
    },
    quantity: 10,
    cost_basis: {
      total_cost: 50000,
      entry_date: '2026-01-15T00:00:00Z'
    },
    market_value: {
      current_price: 6200,
      price_change_percent: 1.5
    },
    profit_loss: {
      unrealized_pl: 12000,
      unrealized_pl_percent: 24
    }
  };

  const normalized = normalizePosition(position, 'AR', 'ARS');

  assert.equal(normalized.externalId, 'AR:GGAL:ARS');
  assert.equal(normalized.symbol, 'GGAL');
  assert.equal(normalized.category, 'acciones');
  assert.equal(normalized.currency, 'ARS');
  assert.equal(normalized.nativeCurrency, 'ARS');
  assert.equal(normalized.totalCost, 50000);
  assert.equal(normalized.currentPrice, 6200);
  assert.equal(normalized.marketValue, 62000);
  assert.equal(normalized.entryDate, '2026-01-15');
});

test('normalizePosition respeta la valuación USD aunque el instrumento sea ARS', () => {
  const normalized = normalizePosition(
    {
      instrument: { symbol: 'AAPL', type: 'CEDEARs', currency: 'ARS' },
      quantity: 2,
      cost_basis: { total_cost: 100 },
      market_value: { current_price: 120 }
    },
    'AR',
    'USD'
  );

  assert.equal(normalized.currency, 'USD');
  assert.equal(normalized.nativeCurrency, 'ARS');
  assert.equal(normalized.valuationCurrency, 'USD');
});

test('collectPositions deduplica y prioriza la valuación nativa', () => {
  const sourceArs = {
    country: 'AR',
    valuationCurrency: 'ARS',
    data: {
      positions: [
        {
          instrument: { symbol: 'GGAL', type: 'Acciones', currency: 'ARS' },
          quantity: 1,
          cost_basis: { total_cost: 1000 },
          market_value: { current_price: 1100 }
        },
        {
          instrument: { symbol: 'AAPL', type: 'CEDEARs', currency: 'USD' },
          quantity: 1,
          cost_basis: { total_cost: 150000 },
          market_value: { current_price: 160000 }
        }
      ]
    }
  };

  const sourceUsd = {
    country: 'AR',
    valuationCurrency: 'USD',
    data: {
      positions: [
        {
          instrument: { symbol: 'AAPL', type: 'CEDEARs', currency: 'USD' },
          quantity: 1,
          cost_basis: { total_cost: 120 },
          market_value: { current_price: 130 }
        }
      ]
    }
  };

  const positions = collectPositions([sourceArs, sourceUsd]);
  const aapl = positions.find(position => position.symbol === 'AAPL');

  assert.equal(positions.length, 2);
  assert.equal(aapl.currency, 'USD');
  assert.equal(aapl.totalCost, 120);
  assert.equal(aapl.currentPrice, 130);
});

test('normalizeBalances y mergeBalances consolidan ARS y USD', () => {
  const ar = normalizeBalances(
    {
      ars: {
        currency: 'ARS',
        totals: { t0: 1000 },
        available: { t0: 800 },
        committed: { t0: 200 },
        available_for_withdrawal: 700
      }
    },
    'AR'
  );
  const us = normalizeBalances(
    {
      usd: {
        currency: 'USD',
        totals: { t0: 50 },
        available: { t0: 50 },
        committed: { t0: 0 },
        available_for_withdrawal: 50
      }
    },
    'US'
  );

  const merged = mergeBalances([ar, us]);

  assert.equal(merged.ARS.total, 1000);
  assert.equal(merged.ARS.country, 'AR');
  assert.equal(merged.USD.total, 50);
  assert.equal(merged.USD.country, 'US');
});
