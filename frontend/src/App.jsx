import React, { useState, useCallback, useEffect } from 'react';
import Navbar from './components/Navbar';
import StudentView from './components/StudentView';
import PorterView from './components/PorterView';
import LoginPage from './pages/LoginPage';
import { api, hasAuthToken, onUnauthorized } from './api';

const SESSION_KEY = 'dormshare.session';

function loadSession() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(user) {
  try {
    if (user) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    else window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Brak dostępu do sessionStorage — sesja działa tylko w pamięci
  }
}

export default function App() {
  // Użytkownik przywracany z sesji tylko, jeśli jest token; i tak jest weryfikowany przez GET /api/auth/me
  const [sessionUser, setSessionUser] = useState(() => (hasAuthToken() ? loadSession() : null));
  const [checkingSession, setCheckingSession] = useState(() => hasAuthToken());
  const [loginNotice, setLoginNotice] = useState('');
  const role = sessionUser?.role || 'STUDENT'; // rola wynika wyłącznie z zalogowanego konta (WF-02)
  const [studentTab, setStudentTab] = useState('LAUNDRY'); // 'LAUNDRY' | 'EQUIPMENT'
  const [toast, setToast] = useState(null); // { id, type: 'success' | 'error' | 'warning', message, undoLabel, onUndo, duration }
  const [equipmentCounts, setEquipmentCounts] = useState({ available: 2, total: 4 });
  const [syncVersion, setSyncVersion] = useState(0);

  const showToast = useCallback(
    ({ type = 'success', message, undoLabel = null, onUndo = null, duration = 5000 }) => {
      const id = Date.now() + Math.random();
      setToast({ id, type, message, undoLabel, onUndo, duration });
    },
    []
  );

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, toast.duration || 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleSessionExpired = useCallback((message) => {
    saveSession(null);
    setSessionUser(null);
    setToast(null);
    setLoginNotice(message || 'Sesja wygasła. Zaloguj się ponownie.');
  }, []);

  // 401 z dowolnego zapytania → powrót do ekranu logowania
  useEffect(() => {
    onUnauthorized(handleSessionExpired);
    return () => onUnauthorized(null);
  }, [handleSessionExpired]);

  // Weryfikacja zapamiętanej sesji po odświeżeniu strony
  useEffect(() => {
    if (!checkingSession) return;
    let cancelled = false;
    api
      .me()
      .then((user) => {
        if (cancelled) return;
        saveSession(user);
        setSessionUser(user);
      })
      .catch(() => {
        if (cancelled) return;
        api.logout();
        saveSession(null);
        setSessionUser(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, [checkingSession]);

  // Licznik "X/Y wolne" w zakładce sprzętu mieszkańca
  const refreshEquipmentCounts = useCallback(async () => {
    try {
      const data = await api.getLaundrySlots();
      const total = data.equipment.length;
      const available = data.equipment.filter((e) => e.status === 'AVAILABLE').length;
      setEquipmentCounts({ available, total });
    } catch {
      // Ignoruj błąd pomocniczego licznika
    }
  }, []);

  useEffect(() => {
    if (!sessionUser || checkingSession || sessionUser.role !== 'STUDENT') return;
    refreshEquipmentCounts();
  }, [sessionUser, checkingSession, studentTab, syncVersion, refreshEquipmentCounts]);

  const notifyDataChanged = useCallback(() => {
    setSyncVersion((v) => v + 1);
  }, []);

  const handleLogin = (user) => {
    saveSession(user);
    setSessionUser(user);
    setLoginNotice('');
    setStudentTab('LAUNDRY');
    showToast({
      type: 'success',
      message:
        user.role === 'PORTER'
          ? `Zalogowano: Portiernia (${user.full_name})`
          : `Zalogowano: Pokój ${user.room_number} (${user.full_name})`,
      duration: 3000,
    });
  };

  const handleLogoutClick = () => {
    api.logout();
    saveSession(null);
    setSessionUser(null);
    setToast(null);
    setLoginNotice('');
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] text-sm font-semibold text-[#475569]">
        Ładowanie…
      </div>
    );
  }

  if (!sessionUser) {
    return <LoginPage onLogin={handleLogin} notice={loginNotice} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F5F9] text-[#0F172A] overflow-x-hidden">
      <Navbar
        role={role}
        studentTab={studentTab}
        onSelectStudentTab={setStudentTab}
        onLogoutClick={handleLogoutClick}
        userLabel={
          sessionUser.role === 'PORTER' ? 'Portiernia' : `Pokój ${sessionUser.room_number}`
        }
        userTitle={`Zalogowano: ${sessionUser.full_name} (${sessionUser.email})`}
        availableEquipmentCount={equipmentCounts.available}
        totalEquipmentCount={equipmentCounts.total}
      />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-3 sm:px-6 py-5 sm:py-6">
        {role === 'STUDENT' ? (
          <StudentView
            activeTab={studentTab}
            onSwitchTab={setStudentTab}
            showToast={showToast}
            syncVersion={syncVersion}
            onDataChange={notifyDataChanged}
          />
        ) : (
          <PorterView
            showToast={showToast}
            syncVersion={syncVersion}
            onDataChange={notifyDataChanged}
          />
        )}
      </main>

      {/* Globalny system powiadomień Toast (prawy dolny róg na desktopie, dół ekranu na mobile) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-3 left-3 sm:left-auto sm:right-6 sm:max-w-md z-50 transition-all duration-200"
        >
          <div
            className={`rounded-[12px] px-4 py-3.5 shadow-lg border flex items-center justify-between gap-3 ${
              toast.type === 'error'
                ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
                : toast.type === 'warning'
                ? 'bg-[#FFFBEB] border-[#D97706] text-[#92400E]'
                : 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 text-white ${
                  toast.type === 'error'
                    ? 'bg-[#DC2626]'
                    : toast.type === 'warning'
                    ? 'bg-[#D97706]'
                    : 'bg-[#059669]'
                }`}
              >
                {toast.type === 'error' ? '✕' : toast.type === 'warning' ? '⚠' : '✓'}
              </span>
              <span className="text-xs sm:text-sm font-semibold leading-snug break-words">
                {toast.message}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {toast.onUndo && (
                <button
                  type="button"
                  onClick={async () => {
                    const undoFn = toast.onUndo;
                    setToast(null);
                    await undoFn();
                  }}
                  className="px-2.5 py-1 rounded-[8px] bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                >
                  {toast.undoLabel || 'Cofnij'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Zamknij powiadomienie"
                className="p-1 rounded-[8px] text-xs font-bold opacity-75 hover:opacity-100"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="bg-white border-t border-slate-200 py-4 mt-8">
        <div className="max-w-[1200px] mx-auto px-3 sm:px-6 flex flex-col sm:flex-row items-center justify-between text-xs text-[#475569] gap-2">
          <span>DormShare • System rezerwacji pralni i ewidencji sprzętu (Akademik DS-1)</span>
          <span>
            Aktywny widok:{' '}
            <strong className="text-[#0F172A]">
              {role === 'STUDENT'
                ? `Mieszkaniec — Pokój ${sessionUser.room_number} (${sessionUser.full_name})`
                : `Portiernia — Dyżurny (${sessionUser.full_name})`}
            </strong>
          </span>
        </div>
      </footer>
    </div>
  );
}
