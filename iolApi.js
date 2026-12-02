/**
 * Integración IOL — cliente de Finto.
 *
 * No llama directamente a la API de IOL: usa Cloud Functions autenticadas.
 * La API de IOL bloquea las llamadas de navegador por CORS.
 */
(function () {
  'use strict';

  const IOL_REGION = 'southamerica-east1';
  const IOL_PLATFORM_NAME = 'IOL';
  const IOL_SOURCE = 'iol';

  const state = {
    available: true,
    connected: false,
    loadingStatus: false,
    syncing: false,
    usernameMasked: null,
    connectedAt: null,
    lastSyncAt: null,
    lastError: null,
    userId: null,
    testQuote: null
  };

  let functionsInstance = null;
  let buttonsWired = false;

  function getFunctions() {
    if (!window.firebase || typeof window.firebase.functions !== 'function') {
      throw new Error('El SDK de Firebase Functions no está cargado.');
    }
    if (!functionsInstance) {
      functionsInstance = window.firebase.app().functions(IOL_REGION);
    }
    return functionsInstance;
  }

  async function callIOL(name, data) {
    const callable = getFunctions().httpsCallable(name);
    const result = await callable(data || {});
    return result && result.data ? result.data : {};
  }

  function getErrorMessage(error) {
    const code = String(error && error.code ? error.code : '');
    const message = String(error && error.message ? error.message : '').trim();

    if (code.includes('unauthenticated')) {
      return 'Iniciá sesión en Finto para conectar IOL.';
    }
    if (code.includes('not-found')) {
      return 'La integración IOL todavía no está desplegada en Firebase.';
    }
    if (code.includes('unavailable')) {
      return 'No se pudo conectar con el servicio de integración.';
    }
    if (code.includes('resource-exhausted')) {
      return message || 'IOL está limitando las consultas. Esperá un momento.';
    }
    if (code.includes('failed-precondition')) {
      return message || 'Volvé a conectar tu cuenta de IOL.';
    }
    if (code.includes('invalid-argument')) {
      return message || 'Revisá los datos ingresados.';
    }
    return message || 'Ocurrió un error inesperado con IOL.';
  }

  function showToast(message, isError) {
    if (typeof window.showToast === 'function') {
      window.showToast(message, isError);
      return;
    }
    if (isError) console.error(message);
    else console.log(message);
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('es-AR');
  }

  function formatQuote(quote) {
    if (!quote || quote.price == null) return '—';
    const price = Number(quote.price).toLocaleString('es-AR', { minimumFractionDigits: 2 });
    const change = quote.changePercent != null
      ? ` (${quote.changePercent >= 0 ? '+' : ''}${Number(quote.changePercent).toFixed(2)}%)`
      : '';
    const sym = quote.symbol || 'GOOGL';
    return `${sym} ${price}${change}`;
  }

  function renderStatus() {
    const card = document.getElementById('iol-integration-card');
    if (!card) return;

    const connected = state.connected;
    const statusText = document.getElementById('iol-status-text');
    const lastSyncText = document.getElementById('iol-last-sync');
    const errorText = document.getElementById('iol-error-text');
    const connectBtn = document.getElementById('iol-connect-btn');
    const syncBtn = document.getElementById('iol-sync-btn');
    const disconnectBtn = document.getElementById('iol-disconnect-btn');
    const dot = document.getElementById('iol-status-dot');

    if (!state.available) {
      card.style.display = 'block';
      if (statusText) {
        statusText.textContent = state.lastError ||
          'La integración IOL no está disponible en este entorno.';
      }
      if (lastSyncText) lastSyncText.textContent = '';
      if (errorText) errorText.textContent = '';
      if (connectBtn) {
        connectBtn.style.display = 'inline-flex';
        connectBtn.disabled = true;
        connectBtn.textContent = 'No disponible';
      }
      if (syncBtn) syncBtn.style.display = 'none';
      if (disconnectBtn) disconnectBtn.style.display = 'none';
      if (dot) dot.className = 'iol-status-dot error';
      return;
    }

    card.style.display = 'block';

    if (statusText) {
      statusText.textContent = connected
        ? `Conectado como ${state.usernameMasked || 'cuenta IOL'}`
        : 'Conectá tu cuenta para sincronizar posiciones automáticamente.';
    }

    if (lastSyncText) {
      lastSyncText.textContent = state.lastSyncAt
        ? `Último sync: ${formatDate(state.lastSyncAt)}`
        : (connected ? 'Todavía no sincronizaste posiciones.' : '');
    }

    if (errorText) {
      errorText.textContent = state.lastError && state.available
        ? state.lastError
        : '';
    }

    const quoteEl = document.getElementById('iol-test-quote');
    if (quoteEl) {
      if (connected && state.testQuote) {
        quoteEl.textContent = `Cotización de prueba: ${formatQuote(state.testQuote)}`;
        quoteEl.style.display = 'block';
      } else {
        quoteEl.style.display = 'none';
      }
    }

    if (connectBtn) {
      const showConnect = !connected || Boolean(state.lastError);
      connectBtn.style.display = showConnect ? 'inline-flex' : 'none';
      connectBtn.disabled = state.syncing;
      connectBtn.textContent = connected ? 'Reconectar IOL' : 'Conectar IOL';
    }

    if (syncBtn) {
      syncBtn.style.display = connected ? 'inline-flex' : 'none';
      syncBtn.disabled = state.syncing;
      syncBtn.textContent = state.syncing ? 'Sincronizando...' : 'Sincronizar';
    }

    if (disconnectBtn) {
      disconnectBtn.style.display = connected ? 'inline-flex' : 'none';
      disconnectBtn.disabled = state.syncing;
    }

    if (dot) {
      dot.className = `iol-status-dot ${connected ? 'connected' : 'disconnected'}${
        state.lastError ? ' error' : ''
      }`;
    }
  }

  async function loadStatus() {
    const user = window.firebase && window.firebase.auth().currentUser;
    if (!user) {
      resetState();
      return null;
    }
    if (state.loadingStatus) return null;

    state.loadingStatus = true;
    state.userId = user.uid;
    renderStatus();

    try {
      const data = await callIOL('iolStatus');
      state.available = true;
      state.connected = Boolean(data.connected);
      state.usernameMasked = data.usernameMasked || null;
      state.connectedAt = data.connectedAt || null;
      state.lastSyncAt = data.lastSyncAt || null;
      state.lastError = data.lastError || null;
      return data;
    } catch (error) {
      const message = getErrorMessage(error);
      const code = String(error && error.code ? error.code : '');
      state.available = !(code.includes('not-found') || code.includes('unavailable'));
      state.lastError = message;
      return null;
    } finally {
      state.loadingStatus = false;
      renderStatus();
    }
  }

  function resetState() {
    state.connected = false;
    state.usernameMasked = null;
    state.connectedAt = null;
    state.lastSyncAt = null;
    state.lastError = null;
    state.userId = null;
    state.testQuote = null;
    const card = document.getElementById('iol-integration-card');
    if (card) card.style.display = 'none';
  }

  function stableHash(text) {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return Math.abs(hash) || 1;
  }

  function allocateIolId(externalId, usedIds) {
    let id = 900000000 + (stableHash(externalId) % 99999999);
    while (usedIds.has(id)) {
      id += 1;
      if (id > 999999999) id = 900000000;
    }
    usedIds.add(id);
    return id;
  }

  function ensureIolPlatform() {
    const platforms = Array.isArray(window.platforms) ? window.platforms : [];
    const existing = platforms.find(
      platform => String(platform.name || '').toUpperCase() === IOL_PLATFORM_NAME
    );
    if (existing) return { created: false, platform: existing };

    const usedPlatformIds = new Set(
      platforms.map(platform => Number(platform.id)).filter(Number.isFinite)
    );
    let platformId = Math.floor(Math.random() * 100000000);
    while (usedPlatformIds.has(platformId)) {
      platformId = Math.floor(Math.random() * 100000000);
    }

    const platform = {
      id: platformId,
      name: IOL_PLATFORM_NAME,
      initialBalance: 0,
      initialBalanceUSD: 0,
      source: IOL_SOURCE
    };
    platforms.push(platform);
    window.platforms = platforms;
    return { created: true, platform };
  }

  function mergePositions(positions, options = {}) {
    const sourcePositions = Array.isArray(positions) ? positions : [];
    // Si el sync no pudo leer un país (por ejemplo, una falla transitoria de
    // IOL), no se deben borrar las posiciones importadas de ese país.
    const syncedCountries = Array.isArray(options.syncedCountries) &&
      options.syncedCountries.length > 0
      ? new Set(options.syncedCountries.map(country => String(country).toUpperCase()))
      : null;
    const savings = Array.isArray(window.savings) ? window.savings : [];
    const usedIds = new Set(
      savings.map(item => Number(item.id)).filter(Number.isFinite)
    );
    const existingByExternalId = new Map();

    savings.forEach(item => {
      if (item && item.source === IOL_SOURCE && item.externalId) {
        existingByExternalId.set(item.externalId, item);
      }
    });

    const seenExternalIds = new Set();
    let added = 0;
    let updated = 0;
    let removed = 0;

    for (const position of sourcePositions) {
      const externalId = position.externalId ||
        `${position.country}:${position.symbol}:${position.nativeCurrency || position.currency}`;
      if (!externalId) continue;

      const existing = existingByExternalId.get(externalId);
      const base = existing || {
        id: allocateIolId(externalId, usedIds)
      };

      const entryDate = position.entryDate ||
        (existing && existing.date) ||
        new Date().toISOString().slice(0, 10);

      const item = {
        ...base,
        asset: String(position.symbol || '').toUpperCase(),
        platform: IOL_PLATFORM_NAME,
        category: position.category || 'otros',
        quantity: Number(position.quantity) || 0,
        price: Number(position.totalCost) || 0,
        currency: String(position.currency || 'ARS').toUpperCase(),
        date: entryDate,
        source: IOL_SOURCE,
        externalId,
        iol: {
          name: position.name || null,
          country: position.country || null,
          market: position.market || null,
          assetClass: position.assetClass || null,
          assetType: position.assetType || null,
          nativeCurrency: position.nativeCurrency || null,
          valuationCurrency: position.valuationCurrency || null,
          currentPrice: Number(position.currentPrice) || 0,
          priceChangePercent: Number(position.priceChangePercent) || 0,
          marketValue: Number(position.marketValue) || 0,
          unrealizedPl: Number(position.unrealizedPl) || 0,
          unrealizedPlPercent: Number(position.unrealizedPlPercent) || 0,
          portfolioWeightPercent: Number(position.portfolioWeightPercent) || 0,
          maturityDate: position.maturityDate || null,
          daysHeld: Number(position.daysHeld) || 0
        },
        lastPrice: Number(position.currentPrice) || 0,
        lastPriceChange: Number(position.priceChangePercent) || 0,
        lastSyncAt: new Date().toISOString()
      };

      if (existing) {
        Object.assign(existing, item);
        updated += 1;
      } else {
        savings.push(item);
        added += 1;
      }

      seenExternalIds.add(externalId);
    }

    for (let index = savings.length - 1; index >= 0; index -= 1) {
      const item = savings[index];
      if (
        item &&
        item.source === IOL_SOURCE &&
        item.externalId &&
        !seenExternalIds.has(item.externalId)
      ) {
        const itemCountry = String(
          (item.iol && item.iol.country) || ''
        ).toUpperCase();
        if (syncedCountries && (!itemCountry || !syncedCountries.has(itemCountry))) {
          continue;
        }
        savings.splice(index, 1);
        removed += 1;
      }
    }

    window.savings = savings;
    const platformResult = ensureIolPlatform();

    return {
      added,
      updated,
      removed,
      total: sourcePositions.length,
      platformCreated: platformResult.created
    };
  }

  function refreshAppAfterSync() {
    if (typeof window.updateLocalStorage === 'function') {
      window.updateLocalStorage();
    }
    if (typeof window.updateSavingsUI === 'function') window.updateSavingsUI();
    if (typeof window.updateDashboard === 'function') window.updateDashboard();
    if (typeof window.updatePlatformsUI === 'function') window.updatePlatformsUI();
  }

  async function syncNow(options = {}) {
    if (state.syncing) return null;
    if (!state.connected) {
      if (!options.silent) {
        showToast('Conectá tu cuenta de IOL antes de sincronizar.', true);
      }
      return null;
    }

    state.syncing = true;
    state.lastError = null;
    renderStatus();

    try {
      const data = await callIOL('iolSync');
      const syncedCountries = Array.isArray(data.sources)
        ? Array.from(
            new Set(
              data.sources
                .map(source => String(source && source.country || '').toUpperCase())
                .filter(Boolean)
            )
          )
        : [];
      const result = mergePositions(data.positions || [], { syncedCountries });
      state.lastSyncAt = data.lastSyncAt || new Date().toISOString();
      state.lastError = null;

      refreshAppAfterSync();
      renderStatus();

      if (!options.silent) {
        const parts = [];
        if (result.added) parts.push(`${result.added} nuevas`);
        if (result.updated) parts.push(`${result.updated} actualizadas`);
        if (result.removed) parts.push(`${result.removed} cerradas`);
        showToast(
          parts.length
            ? `IOL sincronizado: ${parts.join(', ')}.`
            : 'IOL sincronizado. No había cambios.',
          false
        );
      }

      if (Array.isArray(data.warnings) && data.warnings.length > 0) {
        console.warn('Advertencias de sincronización IOL:', data.warnings);
      }

      return result;
    } catch (error) {
      state.lastError = getErrorMessage(error);
      renderStatus();
      if (!options.silent) showToast(state.lastError, true);
      throw error;
    } finally {
      state.syncing = false;
      renderStatus();
    }
  }

  function ensureConnectModal() {
    let overlay = document.getElementById('iol-connect-modal');
    if (overlay) return overlay;

    overlay = document.createElement('div');
    overlay.id = 'iol-connect-modal';
    overlay.className = 'modal-overlay';
    overlay.style.display = 'none';
    overlay.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <h3>Conectar IOL</h3>
          <button type="button" class="btn-icon" id="iol-connect-close" aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-body">
          <form id="iol-connect-form">
            <div class="form-group">
              <label for="iol-username">Usuario de IOL</label>
              <input type="text" id="iol-username" autocomplete="username" required>
            </div>
            <div class="form-group">
              <label for="iol-password">Contraseña de IOL</label>
              <input type="password" id="iol-password" autocomplete="current-password" required>
            </div>
            <p style="font-size:0.78rem;color:var(--text-muted);line-height:1.45;margin:0 0 0.5rem;">
              Usá las mismas credenciales de la app de IOL. La contraseña se usa una sola vez
              y no se guarda. Finto guarda un token cifrado para sincronizar posiciones.
            </p>
            <p style="font-size:0.78rem;color:var(--text-muted);line-height:1.45;margin:0 0 1rem;">
              Si ya cargaste tus posiciones de IOL a mano, eliminalas antes de sincronizar
              para no duplicar activos en el portafolio.
            </p>
            <p id="iol-connect-error" style="display:none;color:var(--expense-light);font-size:0.82rem;margin:0 0 1rem;"></p>
            <div class="modal-footer" style="padding:0;border:0;">
              <button type="button" class="btn-secondary" id="iol-connect-cancel">Cancelar</button>
              <button type="submit" class="btn-primary" id="iol-connect-submit">Conectar</button>
            </div>
          </form>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const close = () => {
      overlay.style.display = 'none';
      const error = overlay.querySelector('#iol-connect-error');
      if (error) {
        error.style.display = 'none';
        error.textContent = '';
      }
    };

    overlay.querySelector('#iol-connect-close').addEventListener('click', close);
    overlay.querySelector('#iol-connect-cancel').addEventListener('click', close);
    overlay.addEventListener('click', event => {
      if (event.target === overlay) close();
    });

    overlay.querySelector('#iol-connect-form').addEventListener('submit', async event => {
      event.preventDefault();

      const usernameInput = overlay.querySelector('#iol-username');
      const passwordInput = overlay.querySelector('#iol-password');
      const submit = overlay.querySelector('#iol-connect-submit');
      const errorEl = overlay.querySelector('#iol-connect-error');
      const username = usernameInput.value.trim();
      const password = passwordInput.value;

      if (!username || !password) return;

      submit.disabled = true;
      submit.textContent = 'Conectando...';
      errorEl.style.display = 'none';
      errorEl.textContent = '';

      try {
        const data = await callIOL('iolConnect', { username, password });
        state.available = true;
        state.connected = true;
        state.usernameMasked = data.usernameMasked || username;
        state.lastError = null;
        close();
        passwordInput.value = '';
        await loadStatus();

        // Test: traer cotización de GOOGL como prueba de que la conexión funciona
        try {
          const quote = await callIOL('iolQuote', { symbol: 'GOOGL' });
          state.testQuote = quote;
          showToast(`IOL conectado. GOOGL: ${formatQuote(quote)}`, false);
        } catch (quoteError) {
          showToast('IOL conectado (no se pudo traer cotización de prueba).', false);
        }
      } catch (error) {
        const message = getErrorMessage(error);
        errorEl.textContent = message;
        errorEl.style.display = 'block';
      } finally {
        submit.disabled = false;
        submit.textContent = 'Conectar';
      }
    });

    return overlay;
  }

  function openConnectModal() {
    const overlay = ensureConnectModal();
    overlay.style.display = 'flex';
    const username = overlay.querySelector('#iol-username');
    const password = overlay.querySelector('#iol-password');
    if (password) password.value = '';
    setTimeout(() => {
      if (username) username.focus();
    }, 0);
  }

  async function disconnect() {
    if (!state.connected) return;
    const confirmed = window.confirm(
      '¿Desconectar IOL de Finto? Se borran las credenciales guardadas. ' +
      'Las posiciones importadas pueden quedar en el portafolio hasta que las elimines.'
    );
    if (!confirmed) return;

    try {
      await callIOL('iolDisconnect');
      state.connected = false;
      state.usernameMasked = null;
      state.lastSyncAt = null;
      state.lastError = null;
      state.testQuote = null;
      renderStatus();
      showToast('Cuenta de IOL desconectada.', false);
    } catch (error) {
      const message = getErrorMessage(error);
      state.lastError = message;
      renderStatus();
      showToast(message, true);
    }
  }

  function wireButtons() {
    const card = document.getElementById('iol-integration-card');
    if (!card || buttonsWired) return;
    buttonsWired = true;

    const connectBtn = document.getElementById('iol-connect-btn');
    const syncBtn = document.getElementById('iol-sync-btn');
    const disconnectBtn = document.getElementById('iol-disconnect-btn');

    if (connectBtn) connectBtn.addEventListener('click', openConnectModal);
    if (syncBtn) {
      syncBtn.addEventListener('click', () => {
        syncNow().catch(() => {});
      });
    }
    if (disconnectBtn) disconnectBtn.addEventListener('click', disconnect);
  }

  function init() {
    wireButtons();

    const user = window.firebase && window.firebase.auth().currentUser;
    if (!user) {
      resetState();
      return;
    }
    loadStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  if (window.firebase && typeof window.firebase.auth === 'function') {
    window.firebase.auth().onAuthStateChanged(user => {
      if (user) init();
      else resetState();
    });
  }

  window.IOLIntegration = {
    connect: openConnectModal,
    status: loadStatus,
    sync: syncNow,
    disconnect,
    mergePositions,
    state
  };
})();
