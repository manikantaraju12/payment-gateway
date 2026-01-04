import React, { useEffect, useMemo, useState } from 'react';

function getOrderId() {
  const params = new URLSearchParams(window.location.search);
  return params.get('order_id');
}

export default function Checkout() {
  const orderIdParam = getOrderId();
  const [order, setOrder] = useState(null);
  const [method, setMethod] = useState('');
  const [vpa, setVpa] = useState('');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '', name: '' });
  const [processing, setProcessing] = useState(false);
  const [paymentId, setPaymentId] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const amountLabel = useMemo(() => {
    if (!order) return '';
    const rupees = (order.amount / 100).toFixed(2);
    return `₹${rupees}`;
  }, [order]);

  useEffect(() => {
    async function loadOrder() {
      if (!orderIdParam) {
        setError('Missing order_id');
        return;
      }
      try {
        const res = await fetch(`http://localhost:8000/api/v1/orders/${orderIdParam}/public`);
        if (!res.ok) {
          setError('Order not found');
          return;
        }
        const data = await res.json();
        setOrder(data);
      } catch (err) {
        setError('Unable to fetch order');
      }
    }
    loadOrder();
  }, [orderIdParam]);

  useEffect(() => {
    let timer;
    if (paymentId && status === 'processing') {
      timer = setInterval(async () => {
        const res = await fetch(`http://localhost:8000/api/v1/payments/${paymentId}/public`);
        if (res.ok) {
          const data = await res.json();
          setStatus(data.status);
          if (data.status === 'success' || data.status === 'failed') {
            clearInterval(timer);
          }
        }
      }, 2000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [paymentId, status]);

  const handleMethod = (selected) => {
    setMethod(selected);
    setError('');
    setStatus('');
    setPaymentId('');
  };

  const submitPayment = async (e) => {
    e.preventDefault();
    setError('');
    if (!order) return;
    let payload = { order_id: order.id, method };
    if (method === 'upi') {
      payload.vpa = vpa;
    }
    if (method === 'card') {
      const [mm, yy] = card.expiry.split('/');
      payload.card = {
        number: card.number,
        expiry_month: mm,
        expiry_year: yy,
        cvv: card.cvv,
        holder_name: card.name
      };
    }
    try {
      setProcessing(true);
      setStatus('processing');
      const res = await fetch('http://localhost:8000/api/v1/payments/public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        setProcessing(false);
        setStatus('failed');
        setError(data?.error?.description || 'Payment could not be processed');
        return;
      }
      setPaymentId(data.id);
      setStatus(data.status);
      if (data.status !== 'processing') {
        setProcessing(false);
      }
    } catch (err) {
      setProcessing(false);
      setStatus('failed');
      setError('Payment could not be processed');
    }
  };

  const showPayButtonLabel = order ? `Pay ${amountLabel}` : 'Pay';
  const showSuccess = status === 'success';
  const showError = status === 'failed';

  return (
    <div className="container" data-test-id="checkout-container">
      <div data-test-id="order-summary" style={{ marginBottom: 16 }}>
        <h2>Complete Payment</h2>
        <div>
          <span>Amount: </span>
          <span data-test-id="order-amount">{amountLabel}</span>
        </div>
        <div>
          <span>Order ID: </span>
          <span data-test-id="order-id">{order?.id || ''}</span>
        </div>
      </div>

      <div data-test-id="payment-methods" style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
        <button data-test-id="method-upi" data-method="upi" className={method === 'upi' ? '' : 'secondary'} onClick={() => handleMethod('upi')}>
          UPI
        </button>
        <button data-test-id="method-card" data-method="card" className={method === 'card' ? '' : 'secondary'} onClick={() => handleMethod('card')}>
          Card
        </button>
      </div>

      <form data-test-id="upi-form" onSubmit={submitPayment} style={{ display: method === 'upi' ? 'block' : 'none', marginBottom: 12 }}>
        <input data-test-id="vpa-input" placeholder="username@bank" type="text" value={vpa} onChange={(e) => setVpa(e.target.value)} />
        <button data-test-id="pay-button" type="submit" style={{ marginTop: 10 }}>{showPayButtonLabel}</button>
      </form>

      <form data-test-id="card-form" onSubmit={submitPayment} style={{ display: method === 'card' ? 'block' : 'none', marginBottom: 12 }}>
        <input data-test-id="card-number-input" placeholder="Card Number" type="text" value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} style={{ marginBottom: 8 }} />
        <div className="row" style={{ marginBottom: 8 }}>
          <input data-test-id="expiry-input" placeholder="MM/YY" type="text" value={card.expiry} onChange={(e) => setCard({ ...card, expiry: e.target.value })} />
          <input data-test-id="cvv-input" placeholder="CVV" type="text" value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value })} />
        </div>
        <input data-test-id="cardholder-name-input" placeholder="Name on Card" type="text" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} />
        <button data-test-id="pay-button" type="submit" style={{ marginTop: 10 }}>{showPayButtonLabel}</button>
      </form>

      <div data-test-id="processing-state" style={{ display: processing ? 'flex' : 'none', alignItems: 'center', gap: 10 }}>
        <div className="spinner" />
        <span data-test-id="processing-message">Processing payment...</span>
      </div>

      <div data-test-id="success-state" style={{ display: showSuccess ? 'block' : 'none', marginTop: 12 }}>
        <h2>Payment Successful!</h2>
        <div>
          <span>Payment ID: </span>
          <span data-test-id="payment-id">{paymentId}</span>
        </div>
        <span data-test-id="success-message">Your payment has been processed successfully</span>
      </div>

      <div data-test-id="error-state" style={{ display: showError ? 'block' : 'none', marginTop: 12 }}>
        <h2>Payment Failed</h2>
        <span data-test-id="error-message">{error || 'Payment could not be processed'}</span>
        <button data-test-id="retry-button" className="secondary" style={{ marginLeft: 12 }} onClick={() => { setStatus(''); setProcessing(false); }}>
          Try Again
        </button>
      </div>

      {error && !showError && <p style={{ color: 'red' }}>{error}</p>}
    </div>
  );
}
