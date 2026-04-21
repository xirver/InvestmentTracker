import { NavLink } from 'react-router-dom';

const links = [
  { to: '/', icon: '📊', label: 'Dashboard' },
  { to: '/portfolio', icon: '💼', label: 'Portafoglio' },
  { to: '/crypto', icon: '₿', label: 'Crypto' },
  { to: '/transactions', icon: '📋', label: 'Transazioni' },
  { to: '/simulator', icon: '🧮', label: 'Simulatore PAC' },
];

export default function Navbar({ username, onLogout }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        📈 <span>InvestTracker</span>
      </div>
      <nav className="sidebar-nav">
        {links.map(({ to, icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
          >
            <span className="nav-icon">{icon}</span>
            {label}
          </NavLink>
        ))}
      </nav>
      {username && (
        <div style={{ padding: '16px 12px', borderTop: '1px solid var(--border)', marginTop: 'auto' }}>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8, paddingLeft: 4 }}>
            👤 {username}
          </div>
          <button
            onClick={onLogout}
            className="nav-link"
            style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 13 }}
          >
            <span className="nav-icon">⎋</span>
            Esci
          </button>
        </div>
      )}
    </aside>
  );
}
