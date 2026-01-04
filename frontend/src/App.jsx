import React, { useEffect, useState } from 'react';
import { Routes, Route, useNavigate, Navigate, Link } from 'react-router-dom';
import LoginPage from './pages/Login.jsx';
import DashboardPage from './pages/Dashboard.jsx';
import TransactionsPage from './pages/Transactions.jsx';

function AppShell({ merchant, onLogout }) {
  return (
    <div className="app-shell">
      <div className="card">
        <div className="flex-between" style={{ marginBottom: 16 }}>
          <div>
            <strong>Gateway Dashboard</strong>
          </div>
          <div>
            <Link style={{ marginRight: 12 }} to="/dashboard">Dashboard</Link>
            <Link style={{ marginRight: 12 }} to="/dashboard/transactions">Transactions</Link>
            <button className="button secondary" onClick={onLogout}>Logout</button>
          </div>
        </div>
        <Routes>
          <Route path="/dashboard" element={<DashboardPage merchant={merchant} />} />
          <Route path="/dashboard/transactions" element={<TransactionsPage merchant={merchant} />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </div>
    </div>
  );
}

export default function App() {
  const [merchant, setMerchant] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const stored = localStorage.getItem('gateway-merchant');
    if (stored) {
      setMerchant(JSON.parse(stored));
    }
  }, []);

  const handleLogin = (data) => {
    setMerchant(data);
    localStorage.setItem('gateway-merchant', JSON.stringify(data));
    navigate('/dashboard');
  };

  const handleLogout = () => {
    setMerchant(null);
    localStorage.removeItem('gateway-merchant');
    navigate('/login');
  };

  if (!merchant) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage onLogin={handleLogin} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return <AppShell merchant={merchant} onLogout={handleLogout} />;
}
