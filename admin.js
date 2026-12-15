
const c = window.KIBAA_CONFIG || {};

const ready =
  window.supabase &&
  c.supabaseUrl?.startsWith('https://') &&
  c.supabaseAnonKey &&
  !c.supabaseAnonKey.includes('YOUR_');

const sb = ready
  ? window.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey)
  : null;

const $ = id => document.getElementById(id);

function statusMsg(message) {
  $('loginMessage').textContent = message;
}

function showSession(session) {
  const logged = !!session;

  $('loginPanel').classList.toggle('hidden', logged);
  $('ordersPanel').classList.toggle('hidden', !logged);
  $('logout').classList.toggle('hidden', !logged);

  if (logged) loadOrders();
}

if (!sb) {
  statusMsg('Database not connected. Check config.js.');
} else {
  sb.auth.getSession().then(({ data }) => {
    showSession(data.session);
  });

  sb.auth.onAuthStateChange((_event, session) => {
    showSession(session);
  });
}

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();

  if (!sb) return;

  const f = new FormData(e.currentTarget);

  statusMsg('Signing in...');

  const { error } = await sb.auth.signInWithPassword({
    email: f.get('email'),
    password: f.get('password')
  });

  statusMsg(error ? error.message : 'Signed in successfully.');
});

$('logout').addEventListener('click', async () => {
  if (sb) await sb.auth.signOut();
});

$('refresh').addEventListener('click', loadOrders);

async function loadOrders() {
  if (!sb) return;

  $('ordersList').textContent = 'Loading orders...';

  const { data, error } = await sb
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    $('ordersList').textContent =
      'Unable to load orders: ' + error.message;
    return;
  }

  if (!data.length) {
    $('ordersList').textContent = 'No orders received yet.';
    return;
  }

  const totalSales = data
    .filter(o => (o.status || o.order_status) !== 'Cancelled')
    .reduce((sum, o) =>
      sum + Number(o.total ?? o.total_amount ?? 0), 0);

  const delivered = data.filter(o =>
    (o.status || o.order_status) === 'Delivered'
  ).length;

  $('ordersList').innerHTML = `
    <div class="order-card">
      <h3>Sales Overview</h3>
      <p><strong>Total orders:</strong> ${data.length}</p>
      <p><strong>Sales value:</strong> ₹${totalSales}</p>
      <p><strong>Delivered:</strong> ${delivered}</p>
    </div>
    ${data.map(o => {
      const total = Number(o.total ?? o.total_amount ?? 0);
      const delivery = Number(o.delivery_fee ?? o.delivery_charge ?? 20);
      const currentStatus = o.status || o.order_status || 'New';

      return `
        <article class="order-card">
          <div class="admin-top">
            <strong>Order #${o.id}</strong>
            <strong>₹${total}</strong>
          </div>

          <p><strong>${esc(o.customer_name)}</strong></p>
          <p>Phone: ${esc(o.phone)}</p>
          <p>Address: ${esc(o.address)}</p>
          ${o.landmark ? `<p>Landmark: ${esc(o.landmark)}</p>` : ''}

          <h4>Items</h4>
          <ul>
            ${(o.items || []).map(i => `
              <li>
                ${esc(i.name)} × ${Number(i.quantity)}
                — ₹${Number(i.line_total || 0)}
              </li>
            `).join('')}
          </ul>

          <p>Delivery charge: ₹${delivery}</p>
          <p>
            Date:
            ${o.created_at
              ? new Date(o.created_at).toLocaleString('en-IN')
              : 'Not available'}
          </p>

          <label>
            Order status:
            <select data-id="${o.id}" class="status-select">
              ${[
                'New',
                'Accepted',
                'Preparing',
                'Out for Delivery',
                'Delivered',
                'Cancelled'
              ].map(s => `
                <option value="${s}" ${currentStatus === s ? 'selected' : ''}>
                  ${s}
                </option>
              `).join('')}
            </select>
          </label>
        </article>
      `;
    }).join('')}
  `;

  document.querySelectorAll('.status-select').forEach(el => {
    el.addEventListener('change', async () => {
      const { error } = await sb
        .from('orders')
        .update({
          status: el.value,
          order_status: el.value === 'New' ? 'Pending' : el.value
        })
        .eq('id', el.dataset.id);

      if (error) {
        alert('Status update failed: ' + error.message);
        loadOrders();
      }
    });
  });
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}
