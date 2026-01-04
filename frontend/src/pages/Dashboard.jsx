import React, { useEffect, useState } from 'react';

export default function Dashboard({ merchant }) {
  const [metrics, setMetrics] = useState({ total_transactions: 0, total_amount: 0, success_rate: 0 });

  useEffect(() => {
    async function loadMetrics() {
      try {
        const res = await fetch('http://localhost:8000/api/v1/metrics', {
          headers: {
            'X-Api-Key': merchant.api_key,
            'X-Api-Secret': merchant.api_secret
          }
        });
        if (res.ok) {
          const data = await res.json();
          setMetrics(data);
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadMetrics();
  }, [merchant]);

  return (
    <div data-test-id="dashboard">
      <div data-test-id="api-credentials" style={{ marginBottom: 24 }}>
        <div>
          <label>API Key</label>
          <span data-test-id="api-key" style={{ marginLeft: 8 }}>{merchant.api_key}</span>
        </div>
        <div>
          <label>API Secret</label>
          <span data-test-id="api-secret" style={{ marginLeft: 8 }}>{merchant.api_secret}</span>
        </div>
      </div>

      <div data-test-id="stats-container" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        <div style={{ padding: 12, background: '#eef2ff', borderRadius: 8 }}>
          <div>Transactions</div>
          <div data-test-id="total-transactions" style={{ fontSize: 24, fontWeight: 600 }}>{metrics.total_transactions}</div>
        </div>
        <div style={{ padding: 12, background: '#ecfeff', borderRadius: 8 }}>
          <div>Total Amount (paise)</div>
          <div data-test-id="total-amount" style={{ fontSize: 24, fontWeight: 600 }}>{metrics.total_amount}</div>
        </div>
        <div style={{ padding: 12, background: '#fef9c3', borderRadius: 8 }}>
          <div>Success Rate</div>
          <div data-test-id="success-rate" style={{ fontSize: 24, fontWeight: 600 }}>{metrics.success_rate}%</div>
        </div>
      </div>
    </div>
  );
}
