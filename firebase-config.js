// Firebase Configuration (Placeholder - User needs to fill this)
const firebaseConfig = {
    apiKey: "AIzaSyDFGCyd8F-Q6HR03YRpfPQHJ8G1LnTN5RI",
    authDomain: "finto-543a9.firebaseapp.com",
    projectId: "finto-543a9",
    storageBucket: "finto-543a9.firebasestorage.app",
    messagingSenderId: "632935492462",
    appId: "1:632935492462:web:e8d1a6cd3ec3fe4b16317f"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// ===== SYNC STATE =====
// _cloudUpdatedAt: updatedAt del documento en la nube (lo que vimos por última vez)
// _lastSyncedAt: updatedAt con el que quedó nuestro último write o nuestra última lectura
let _cloudUpdatedAt = 0;
let _lastSyncedAt = parseInt(localStorage.getItem('lastSyncedAt') || '0', 10) || 0;
let _pendingLocalWrite = false;
let _remoteSnapshot = null;
let _syncUnsubscribe = null;

// Auth Elements
const authOverlay = document.getElementById('auth-overlay');
const loginForm = document.getElementById('login-form');
const logoutBtn = document.getElementById('logout-btn');
const logoutBtnSide = document.getElementById('logout-btn-side');
const mainApp = document.querySelector('.main-app');
const googleLoginBtn = document.getElementById('google-login');

// Listen for Auth State Changes
auth.onAuthStateChanged(user => {
    if (user) {
        authOverlay.style.display = 'none';
        mainApp.style.display = 'flex';
        loadUserTransactions(user.uid);

        // Update sidebar user info
        const sidebarEmail = document.getElementById('sidebar-email');
        const sidebarAvatar = document.getElementById('sidebar-avatar');
        if (sidebarEmail) {
            const displayName = user.displayName || user.email || 'Usuario';
            sidebarEmail.innerText = displayName.length > 20 ? displayName.substring(0, 20) + '…' : displayName;
        }
        if (sidebarAvatar) {
            const initial = (user.displayName || user.email || 'U')[0].toUpperCase();
            sidebarAvatar.innerText = initial;
        }
    } else {
        authOverlay.style.display = 'flex';
        mainApp.style.display = 'none';
        window.transactions = [];
        window.savings = [];
        window.closedTrades = [];
        window.platforms = [];
        window.amortizations = [];
        window.coupons = [];
        window.cauciones = [];
        window.archivedPlatforms = [];
        if (_syncUnsubscribe) {
            try { _syncUnsubscribe(); } catch (e) {}
            _syncUnsubscribe = null;
        }
        _cloudUpdatedAt = 0;
        _lastSyncedAt = parseInt(localStorage.getItem('lastSyncedAt') || '0', 10) || 0;
        if (typeof window.init === 'function') window.init();
    }
});

// Login with Email/Password
loginForm.addEventListener('submit', e => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    auth.signInWithEmailAndPassword(email, password)
        .catch(error => alert(error.message));
});

// Login with Google
googleLoginBtn.addEventListener('click', () => {
    const provider = new firebase.auth.GoogleAuthProvider();
    auth.signInWithPopup(provider)
        .catch(error => alert(error.message));
});

// Logout
const logoutHandler = () => {
    auth.signOut();
};

if (logoutBtn) logoutBtn.addEventListener('click', logoutHandler);
if (logoutBtnSide) logoutBtnSide.addEventListener('click', logoutHandler);

// ===== HELPERS =====
function readLocalDescriptionCatalog() {
    try {
        const parsed = JSON.parse(localStorage.getItem('descriptionCatalog') || 'null');
        if (parsed && typeof parsed === 'object') {
            return {
                expense: Array.isArray(parsed.expense) ? parsed.expense : [],
                income: Array.isArray(parsed.income) ? parsed.income : [],
                hidden: Array.isArray(parsed.hidden) ? parsed.hidden : []
            };
        }
    } catch (e) {}
    return { expense: [], income: [], hidden: [] };
}

function readLocalArchivedPlatforms() {
    try {
        const parsed = JSON.parse(localStorage.getItem('archivedPlatforms') || 'null');
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {}
    return [];
}

function cacheLocally() {
    localStorage.setItem('transactions', JSON.stringify(window.transactions || []));
    localStorage.setItem('savings', JSON.stringify(window.savings || []));
    localStorage.setItem('closedTrades', JSON.stringify(window.closedTrades || []));
    localStorage.setItem('platforms', JSON.stringify(window.platforms || []));
    localStorage.setItem('amortizations', JSON.stringify(window.amortizations || []));
    localStorage.setItem('coupons', JSON.stringify(window.coupons || []));
    localStorage.setItem('cauciones', JSON.stringify(window.cauciones || []));
    localStorage.setItem('archivedPlatforms', JSON.stringify(window.archivedPlatforms || []));
    localStorage.setItem('descriptionCatalog', JSON.stringify(window.descriptionCatalog || readLocalDescriptionCatalog()));
}

// Replace LocalStorage with Firestore Logic
function updateLocalStorage(options = {}) {
    // Save locally for instant persistence
    cacheLocally();

    const user = auth.currentUser;
    if (!user) return;

    // Si otro dispositivo escribió después de nuestra última sincronización, no pisamos nada.
    if (!options.force && _cloudUpdatedAt > _lastSyncedAt) {
        showSyncConflict();
        return;
    }

    const payload = {
        transactions: window.transactions || [],
        savings: window.savings || [],
        closedTrades: window.closedTrades || [],
        platforms: window.platforms || [],
        amortizations: window.amortizations || [],
        coupons: window.coupons || [],
        cauciones: window.cauciones || [],
        archivedPlatforms: window.archivedPlatforms || [],
        descriptionCatalog: window.descriptionCatalog || readLocalDescriptionCatalog(),
        updatedAt: Date.now()
    };

    // Optimista: evitamos que el onSnapshot interprete nuestro propio write como conflicto.
    _lastSyncedAt = payload.updatedAt;
    _cloudUpdatedAt = payload.updatedAt;
    localStorage.setItem('lastSyncedAt', String(payload.updatedAt));
    _pendingLocalWrite = true;

    db.collection('users').doc(user.uid).set(payload, { merge: true })
        .then(() => {
            _pendingLocalWrite = false;
        })
        .catch(err => {
            _pendingLocalWrite = false;
            console.error("Error saving to Firebase: ", err);
            showToast('No se pudo guardar en la nube. Se conservó la copia local.', true);
        });
}

function loadUserTransactions(uid) {
    db.collection('users').doc(uid).get().then(doc => {
        // Load cloud data or default
        const data = doc.exists ? doc.data() : {};
        applyRemoteData(data, true);

        const cloudAt = data.updatedAt || 0;
        _cloudUpdatedAt = cloudAt;
        _lastSyncedAt = cloudAt || Date.now();
        localStorage.setItem('lastSyncedAt', String(_lastSyncedAt));

        startUserSyncListener(uid);
    }).catch(err => {
        console.error("Error fetching data from Firebase: ", err);
        // Fallback to local storage if cloud fails
        if (typeof window.init === 'function') window.init();
    });
}

// Aplica un snapshot (nube) al estado local + caché
function applyRemoteData(data, skipInit) {
    if (!data) return;
    window.transactions = data.transactions || [];
    window.savings = data.savings || [];
    window.closedTrades = data.closedTrades || [];
    window.platforms = data.platforms || [];
    window.amortizations = data.amortizations || [];
    window.coupons = data.coupons || [];
    window.cauciones = data.cauciones || [];
    window.archivedPlatforms = data.archivedPlatforms || [];
    window.descriptionCatalog = data.descriptionCatalog || readLocalDescriptionCatalog();

    cacheLocally();

    if (!skipInit && typeof window.init === 'function') window.init();
}

// Escucha cambios remotos en tiempo real (otros dispositivos)
function startUserSyncListener(uid) {
    if (_syncUnsubscribe) {
        try { _syncUnsubscribe(); } catch (e) {}
    }
    _syncUnsubscribe = db.collection('users').doc(uid).onSnapshot(snap => {
        const data = snap.exists ? snap.data() : {};
        const at = data.updatedAt || 0;
        if (at <= _lastSyncedAt) {
            _cloudUpdatedAt = Math.max(_cloudUpdatedAt, at);
            return;
        }
        _cloudUpdatedAt = at;
        if (_pendingLocalWrite) {
            _remoteSnapshot = data;
            showSyncConflict(data);
            return;
        }
        applyRemoteData(data);
        _lastSyncedAt = at;
        localStorage.setItem('lastSyncedAt', String(at));
        showToast('Datos actualizados desde otro dispositivo');
    }, err => {
        console.error('Error en listener de sincronización:', err);
    });
}

// ===== CONFLICT BANNER =====
function getSyncConflictBanner() {
    let banner = document.getElementById('sync-conflict-banner');
    if (banner) return banner;
    banner = document.createElement('div');
    banner.id = 'sync-conflict-banner';
    banner.style.cssText = 'display:none;position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:3000;background:#2b2b2b;border:1px solid #f0a020;border-radius:12px;padding:12px 16px;box-shadow:0 8px 24px rgba(0,0,0,.45);gap:12px;align-items:center;max-width:92vw;flex-wrap:wrap;';
    banner.innerHTML = `
        <span style="font-size:0.85rem;color:var(--text);">Hay datos más nuevos guardados en otro dispositivo. ¿Cuál versión querés usar?</span>
        <button id="sync-use-cloud" style="padding:0.35rem 0.7rem;border:none;border-radius:8px;background:var(--primary);color:#fff;cursor:pointer;font-size:0.8rem;">Usar la nube</button>
        <button id="sync-keep-local" style="padding:0.35rem 0.7rem;border:1px solid var(--border);border-radius:8px;background:transparent;color:var(--text);cursor:pointer;font-size:0.8rem;">Conservar los míos</button>
        <button id="sync-dismiss" style="padding:0.35rem 0.5rem;border:none;background:transparent;color:var(--text-muted);cursor:pointer;font-size:0.8rem;">✕</button>
    `;
    document.body.appendChild(banner);
    banner.querySelector('#sync-use-cloud').addEventListener('click', () => {
        const data = _remoteSnapshot;
        if (data) {
            applyRemoteData(data);
            _lastSyncedAt = data.updatedAt || Date.now();
            _cloudUpdatedAt = _lastSyncedAt;
            localStorage.setItem('lastSyncedAt', String(_lastSyncedAt));
        }
        banner.style.display = 'none';
    });
    banner.querySelector('#sync-keep-local').addEventListener('click', () => {
        _lastSyncedAt = _cloudUpdatedAt;
        banner.style.display = 'none';
        updateLocalStorage({ force: true });
    });
    banner.querySelector('#sync-dismiss').addEventListener('click', () => {
        banner.style.display = 'none';
    });
    return banner;
}

function showSyncConflict(remoteData) {
    if (remoteData) {
        _remoteSnapshot = remoteData;
    } else {
        const user = auth.currentUser;
        if (!user) return;
        db.collection('users').doc(user.uid).get().then(snap => {
            _remoteSnapshot = snap.exists ? snap.data() : {};
            getSyncConflictBanner().style.display = 'flex';
        }).catch(() => {});
        return;
    }
    getSyncConflictBanner().style.display = 'flex';
}

// ===== TOAST =====
function showToast(message, isError) {
    let toast = document.getElementById('finto-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'finto-toast';
        toast.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:3000;background:#2b2b2b;border:1px solid #333;border-radius:10px;padding:10px 14px;color:var(--text);font-size:0.85rem;box-shadow:0 8px 24px rgba(0,0,0,.45);max-width:90vw;';
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.borderColor = isError ? '#e74c3c' : '#333';
    toast.style.display = 'block';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.style.display = 'none'; }, 3500);
}
