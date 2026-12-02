'use strict';

const crypto = require('crypto');
const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { logger } = require('firebase-functions');

const {
  collectPositions,
  normalizeBalances,
  mergeBalances
} = require('./iolMapper');

admin.initializeApp();

const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;

const IOL_BASE = 'https://api.iolinversiones.com';
const REGION = 'southamerica-east1';
const IOL_TOKEN_ENC_KEY = defineSecret('IOL_TOKEN_ENC_KEY');

const CALLABLE_OPTIONS = {
  region: REGION,
  cors: true,
  secrets: [IOL_TOKEN_ENC_KEY]
};

const REQUEST_TIMEOUT_MS = 20000;

// Cache en memoria del access token. Vive lo que vive la instancia de la
// función. El refresh token siempre se lee de Firestore y se descifra.
const accessTokenCache = new Map();

class IolApiError extends Error {
  constructor(message, status, code, traceId, cause) {
    super(message);
    this.name = 'IolApiError';
    this.status = status;
    this.code = code || null;
    this.traceId = traceId || null;
    this.cause = cause || null;
  }
}

function integrationRef(uid) {
  return db
    .collection('users')
    .doc(uid)
    .collection('integrations')
    .doc('iol');
}

function privateRef(uid) {
  return db
    .collection('users')
    .doc(uid)
    .collection('private')
    .doc('iol');
}

function requireUser(request) {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError(
      'unauthenticated',
      'Tenés que iniciar sesión en Finto para conectar IOL.'
    );
  }
  return request.auth.uid;
}

function cleanString(value, field, maxLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) {
    throw new HttpsError('invalid-argument', `Falta ${field}.`);
  }
  if (text.length > maxLength) {
    throw new HttpsError('invalid-argument', `${field} es demasiado largo.`);
  }
  return text;
}

function maskUsername(username) {
  const text = String(username || '');
  if (text.length <= 4) return '••••';
  return `${text.slice(0, 2)}••${text.slice(-2)}`;
}

function toIso(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function getEncryptionKey() {
  const raw = String(IOL_TOKEN_ENC_KEY.value() || '').trim();
  if (!raw) {
    throw new HttpsError(
      'failed-precondition',
      'Falta configurar el secreto IOL_TOKEN_ENC_KEY en Firebase.'
    );
  }

  let key;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, 'hex');
  } else {
    key = Buffer.from(raw, 'base64');
  }

  if (key.length !== 32) {
    throw new HttpsError(
      'failed-precondition',
      'IOL_TOKEN_ENC_KEY debe tener 32 bytes (base64 o hex de 64 caracteres).'
    );
  }

  return key;
}

function encryptText(text) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(String(text), 'utf8'),
    cipher.final()
  ]);
  const tag = cipher.getAuthTag();

  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64')
  };
}

function decryptText(payload) {
  if (!payload || !payload.ciphertext || !payload.iv || !payload.tag) {
    throw new HttpsError(
      'failed-precondition',
      'La credencial guardada de IOL está incompleta.'
    );
  }

  try {
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(payload.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(payload.ciphertext, 'base64')),
      decipher.final()
    ]);
    return plaintext.toString('utf8');
  } catch (error) {
    throw new HttpsError(
      'failed-precondition',
      'No se pudo descifrar la credencial de IOL. Volvé a conectar la cuenta.'
    );
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function iolRequest(path, options = {}) {
  const url = new URL(path, IOL_BASE);
  if (options.query) {
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let body;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body,
      signal: controller.signal
    });
  } catch (error) {
    throw new IolApiError(
      'No se pudo conectar con IOL. Revisá tu conexión e intentá de nuevo.',
      0,
      'NETWORK_ERROR',
      null,
      error
    );
  } finally {
    clearTimeout(timeout);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (error) {
    payload = null;
  }

  if (!response.ok || (payload && payload.error)) {
    throw new IolApiError(
      payload?.error?.message || `IOL respondió HTTP ${response.status}.`,
      response.status,
      payload?.error?.code || null,
      payload?.meta?.trace_id || null
    );
  }

  return payload?.data;
}

async function withRetry(operation, attempts = 3) {
  let lastError;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const retryable =
        error instanceof IolApiError &&
        (error.status === 429 || error.status >= 500 || error.status === 0);

      if (!retryable || attempt === attempts - 1) throw error;
      await sleep(Math.min(1000 * 2 ** attempt, 5000));
    }
  }

  throw lastError;
}

function mapIolError(error, fallbackMessage) {
  if (error instanceof HttpsError) return error;

  if (error instanceof IolApiError) {
    if (error.status === 401) {
      return new HttpsError(
        'failed-precondition',
        'La sesión de IOL expiró. Volvé a conectar tu cuenta.'
      );
    }
    if (error.status === 429) {
      return new HttpsError(
        'resource-exhausted',
        'IOL está limitando las consultas. Esperá unos segundos e intentá de nuevo.'
      );
    }
    if (error.status === 0) {
      return new HttpsError('unavailable', error.message);
    }
    return new HttpsError(
      'internal',
      error.message || fallbackMessage,
      error.traceId ? { traceId: error.traceId } : undefined
    );
  }

  logger.error('Error inesperado en integración IOL', error);
  return new HttpsError('internal', fallbackMessage);
}

async function saveLastError(uid, message) {
  try {
    await integrationRef(uid).set(
      {
        lastError: message || null,
        lastErrorAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
  } catch (error) {
    logger.warn('No se pudo guardar el error de IOL', error);
  }
}

async function getAccessToken(uid) {
  const cached = accessTokenCache.get(uid);
  if (cached && cached.expiresAt > Date.now() + 30000) {
    return cached.accessToken;
  }

  const privateDoc = await privateRef(uid).get();
  if (!privateDoc.exists) {
    throw new HttpsError(
      'failed-precondition',
      'Conectá tu cuenta de IOL antes de sincronizar.'
    );
  }

  const refreshToken = decryptText(privateDoc.get('refreshToken'));

  let data;
  try {
    data = await withRetry(() =>
      iolRequest('/auth/token', {
        method: 'POST',
        body: {
          grant_type: 'refresh_token',
          refresh_token: refreshToken
        }
      })
    );
  } catch (error) {
    accessTokenCache.delete(uid);
    const mapped = mapIolError(
      error,
      'No se pudo renovar la sesión de IOL.'
    );
    await saveLastError(uid, mapped.message);
    throw mapped;
  }

  if (!data?.access_token) {
    throw new HttpsError(
      'internal',
      'IOL no devolvió un access token válido.'
    );
  }

  const expiresIn = Number(data.expires_in) || 900;
  accessTokenCache.set(uid, {
    accessToken: data.access_token,
    expiresAt: Date.now() + expiresIn * 1000
  });

  // IOL puede rotar el refresh token. Si lo hace, guardamos el nuevo.
  if (data.refresh_token && data.refresh_token !== refreshToken) {
    await privateRef(uid).set(
      {
        refreshToken: encryptText(data.refresh_token),
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
  }

  return data.access_token;
}

async function fetchPositions(token, source) {
  const data = await withRetry(() =>
    iolRequest(`/broker/accounts/${source.country}/positions`, {
      token,
      query: { valuation_currency: source.valuationCurrency }
    })
  );

  return { ...source, data };
}

async function fetchBalances(token, source) {
  const data = await withRetry(() =>
    iolRequest(`/broker/accounts/${source.country}/balances`, {
      token
    })
  );

  return normalizeBalances(data, source.country);
}

exports.iolConnect = onCall(CALLABLE_OPTIONS, async request => {
  const uid = requireUser(request);
  const username = cleanString(request.data?.username, 'el usuario de IOL', 120);
  const password = cleanString(
    request.data?.password,
    'la contraseña de IOL',
    200
  );

  try {
    const data = await withRetry(() =>
      iolRequest('/auth/token', {
        method: 'POST',
        body: {
          grant_type: 'password',
          username,
          password
        }
      })
    );

    if (!data?.refresh_token) {
      throw new HttpsError(
        'internal',
        'IOL no devolvió un refresh token. No se pudo guardar la conexión.'
      );
    }

    accessTokenCache.delete(uid);

    await privateRef(uid).set(
      {
        refreshToken: encryptText(data.refresh_token),
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    await integrationRef(uid).set(
      {
        status: 'connected',
        usernameMasked: maskUsername(username),
        connectedAt: FieldValue.serverTimestamp(),
        lastSyncAt: null,
        lastError: null,
        lastErrorAt: null
      },
      { merge: true }
    );

    return {
      connected: true,
      usernameMasked: maskUsername(username)
    };
  } catch (error) {
    if (error instanceof IolApiError && error.status === 401) {
      throw new HttpsError(
        'invalid-argument',
        'Usuario o contraseña de IOL incorrectos.'
      );
    }
    throw mapIolError(error, 'No se pudo conectar con IOL.');
  }
});

exports.iolStatus = onCall(CALLABLE_OPTIONS, async request => {
  const uid = requireUser(request);
  const doc = await integrationRef(uid).get();

  if (!doc.exists) {
    return { connected: false };
  }

  const data = doc.data() || {};
  return {
    connected: data.status === 'connected',
    usernameMasked: data.usernameMasked || maskUsername(data.username),
    connectedAt: toIso(data.connectedAt),
    lastSyncAt: toIso(data.lastSyncAt),
    lastError: data.lastError || null,
    lastErrorAt: toIso(data.lastErrorAt)
  };
});

exports.iolDisconnect = onCall(CALLABLE_OPTIONS, async request => {
  const uid = requireUser(request);
  accessTokenCache.delete(uid);

  await Promise.all([
    privateRef(uid).delete(),
    integrationRef(uid).delete()
  ]);

  return { connected: false };
});

exports.iolSync = onCall(CALLABLE_OPTIONS, async request => {
  const uid = requireUser(request);

  try {
    const token = await getAccessToken(uid);

    const positionSources = [
      { country: 'AR', valuationCurrency: 'ARS' },
      { country: 'AR', valuationCurrency: 'USD' },
      { country: 'US', valuationCurrency: 'USD' }
    ];

    const [positionResults, balanceResults] = await Promise.all([
      Promise.allSettled(
        positionSources.map(source => fetchPositions(token, source))
      ),
      Promise.allSettled([
        fetchBalances(token, { country: 'AR' }),
        fetchBalances(token, { country: 'US' })
      ])
    ]);

    const warnings = [];
    const successfulPositionSources = [];

    positionResults.forEach((result, index) => {
      const source = positionSources[index];
      if (result.status === 'fulfilled') {
        successfulPositionSources.push(result.value);
        return;
      }

      const error = result.reason;
      if (error instanceof IolApiError && error.status === 404) {
        warnings.push(
          `No hay cuenta ${source.country} ${source.valuationCurrency} disponible.`
        );
        return;
      }

      warnings.push(
        `No se pudieron leer posiciones ${source.country} ${source.valuationCurrency}.`
      );
      logger.warn('Falló una fuente de posiciones de IOL', {
        country: source.country,
        valuationCurrency: source.valuationCurrency,
        error
      });
    });

    if (successfulPositionSources.length === 0) {
      const firstError = positionResults.find(
        result => result.status === 'rejected'
      );
      throw firstError?.reason || new Error('IOL no devolvió posiciones.');
    }

    const positions = collectPositions(successfulPositionSources);

    const balanceSets = [];
    balanceResults.forEach((result, index) => {
      const country = index === 0 ? 'AR' : 'US';
      if (result.status === 'fulfilled') {
        balanceSets.push(result.value);
        return;
      }

      const error = result.reason;
      if (error instanceof IolApiError && error.status === 404) return;

      warnings.push(`No se pudieron leer los saldos de ${country}.`);
      logger.warn('Falló la lectura de saldos de IOL', { country, error });
    });

    const balances = mergeBalances(balanceSets);

    await integrationRef(uid).set(
      {
        status: 'connected',
        lastSyncAt: FieldValue.serverTimestamp(),
        lastError: null,
        lastErrorAt: null,
        positionsCount: positions.length
      },
      { merge: true }
    );

    return {
      positions,
      balances,
      warnings,
      sources: successfulPositionSources.map(source => ({
        country: source.country,
        valuationCurrency: source.valuationCurrency
      })),
      lastSyncAt: new Date().toISOString()
    };
  } catch (error) {
    const mapped = mapIolError(error, 'No se pudo sincronizar con IOL.');
    await saveLastError(uid, mapped.message);
    throw mapped;
  }
});

exports.iolQuote = onCall(CALLABLE_OPTIONS, async request => {
  const uid = requireUser(request);

  try {
    const token = await getAccessToken(uid);
    const symbol = String(request.data?.symbol || 'GOOGL').toUpperCase();
    const market = String(request.data?.market || 'BCBA');
    const term = String(request.data?.term || 'T0');

    const data = await withRetry(() =>
      iolRequest(`/broker/market-data/${symbol}/quote`, {
        token,
        query: { market, term }
      })
    );

    return {
      symbol,
      price: data?.last ?? data?.current_price ?? data?.price ?? null,
      change: data?.change ?? data?.price_change ?? null,
      changePercent: data?.change_percent ?? data?.price_change_percent ?? null,
      currency: data?.currency ?? 'ARS',
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    const mapped = mapIolError(error, 'No se pudo obtener la cotización.');
    await saveLastError(uid, mapped.message);
    throw mapped;
  }
});
