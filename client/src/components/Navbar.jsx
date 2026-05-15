import { NavLink } from 'react-router-dom';

const links = [
  { to: '/', icon: '📊', label: 'Dashboard' },
  { to: '/portfolio', icon: '💼', label: 'Portafoglio' },
  { to: '/crypto', icon: '₿', label: 'Crypto' },
  { to: '/strategy', icon: '🎯', label: 'Strategia' },
  { to: '/transactions', icon: '📋', label: 'Transazioni' },
  { to: '/simulator', icon: '🧮', label: 'Simulatore' },
];

export default function Navbar({ username, onLogout, collapsed, onToggle }) {
  return (
    <>
      {/* Top header — mobile only (CSS shows/hides) */}
      <header className="mobile-header">
        <div className="mobile-header-logo">
          📈 <span>InvestTracker</span>
        </div>
        {username && (
          <div className="mobile-header-user">
            <span>👤 {username}</span>
            <button
              onClick={onLogout}
              style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--muted)', padding: '4px 10px', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}
            >
              Esci
            </button>
          </div>
        )}
      </header>

      {/* Sidebar (desktop) / bottom nav (mobile via CSS) */}
      <aside className={`sidebar${collapsed ? ' collapsed' : ''}`}>
        <div className="sidebar-logo">
          <div className="sidebar-logo-text">
            <span>📈</span>
            <span>InvestTracker</span>
          </div>
          <button className="sidebar-toggle" onClick={onToggle} title={collapsed ? 'Espandi menu' : 'Riduci menu'}>
            {collapsed ? '›' : '‹'}
          </button>
        </div>

        <nav className="sidebar-nav">
          {links.map(({ to, icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
              title={collapsed ? label : undefined}
            >
              <span className="nav-icon">{icon}</span>
              <span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        {username && (
          <div className="sidebar-user" style={{ padding: '16px 12px', borderTop: '1px solid var(--border)', marginTop: 'auto' }}>
            {!collapsed && (
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8, paddingLeft: 4, whiteSpace: 'nowrap', overflow: 'hidden' }}>
                👤 {username}
              </div>
            )}
            <button
              onClick={onLogout}
              className="nav-link"
              style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 13 }}
              title={collapsed ? 'Esci' : undefined}
            >
              <span className="nav-icon">⎋</span>
              <span className="nav-label">Esci</span>
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
