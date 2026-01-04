import React, { useState } from 'react';

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('test@example.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('http://localhost:8000/api/v1/test/merchant');
      if (!res.ok) throw new Error('Unable to reach server');
      const data = await res.json();
      if (email !== data.email) {
        setError('Invalid email');
        return;
      }
      onLogin({ email: data.email, api_key: data.api_key, api_secret: 'secret_test_xyz789' });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="app-shell">
      <div className="card" style={{ maxWidth: 400 }}>
        <h2>Merchant Login</h2>
        <form data-test-id="login-form" onSubmit={handleSubmit}>
          <div style={{ marginBottom: 12 }}>
            <input
              data-test-id="email-input"
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ width: '100%', padding: 10 }}
            />
          </div>
          <div style={{ marginBottom: 12 }}>
            <input
              data-test-id="password-input"
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ width: '100%', padding: 10 }}
            />
          </div>
          <button data-test-id="login-button" className="button" type="submit" style={{ width: '100%' }}>
            Login
          </button>
        </form>
        {error && <p style={{ color: 'red' }}>{error}</p>}
      </div>
    </div>
  );
}
