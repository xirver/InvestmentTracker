import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Dashboard from './components/Dashboard';
import Transactions from './components/Transactions';
import Portfolio from './components/Portfolio';
import Simulator from './components/Simulator';
import CryptoPortfolio from './components/CryptoPortfolio';
import Strategy from './components/Strategy';
import Login from './components/Login';
import { getPortfolio, isAuthenticated, logout, getSavedUsername } from './api';

export default function App() {
  const [authed, setAuthed]   = useState(isAuthenticated());
  const [username, setUsername] = useState(getSavedUsername() || '');
  const [data, setData]       = useState({ transactions: [], assets: {}, preferences: { assetOrder: [], hiddenAssets: [] } });
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem('sidebar_collapsed') === 'true'
  );

  const toggleSidebar = () => {
    setSidebarCollapsed(prev => {
      localStorage.setItem('sidebar_collapsed', String(!prev));
      return !prev;
    });
  };

  const refresh = async () => {
    if (!isAuthenticated()) return;
    try {
      const d = await getPortfolio();
      setData(d);
      setError(null);
    } catch (e) {
      if (e.message !== 'Non autenticato') {
        setError('Impossibile connettersi al server. Assicurati che sia in esecuzione.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authed) {
      refresh();
    } else {
      setLoading(false);
    }
  }, [authed]);

  // Logout automatico se il token scade (evento da api.js)
  useEffect(() => {
    const handler = () => { setAuthed(false); setUsername(''); };
    window.addEventListener('auth:logout', handler);
    return () => window.removeEventListener('auth:logout', handler);
  }, []);

  const handleLogin = (uname) => {
    setUsername(uname);
    setAuthed(true);
    setLoading(true);
  };

  const handleLogout = () => {
    logout();
    setAuthed(false);
    setUsername('');
    setData({ transactions: [], assets: {}, preferences: { assetOrder: [], hiddenAssets: [] } });
  };

  if (!authed) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <BrowserRouter>
      <div className="app">
        <Navbar username={username} onLogout={handleLogout} collapsed={sidebarCollapsed} onToggle={toggleSidebar} />
        <main className={`main${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
          {error ? (
            <div className="empty-state">
              <div className="empty-icon">⚠️</div>
              <p>{error}</p>
            </div>
          ) : (
            <Routes>
              <Route path="/" element={<Dashboard data={data} loading={loading} preferences={data.preferences} onRefresh={refresh} />} />
              <Route path="/transactions" element={<Transactions data={data} loading={loading} onRefresh={refresh} />} />
              <Route path="/portfolio" element={<Portfolio data={data} loading={loading} preferences={data.preferences} onRefresh={refresh} />} />
              <Route path="/crypto" element={<CryptoPortfolio data={data} loading={loading} onRefresh={refresh} />} />
              <Route path="/simulator" element={<Simulator />} />
              <Route path="/strategy" element={<Strategy data={data} loading={loading} preferences={data.preferences} onRefresh={refresh} />} />
            </Routes>
          )}
        </main>
      </div>
    </BrowserRouter>
  );
}