
const MENU = [
  {id:'chicken-biryani',name:'Chicken Biryani',description:'Classic chicken biryani',price:130},
  {id:'biryani-fry',name:'Chicken Biryani + Chicken Fry',description:'Biryani served with chicken fry',price:190},
  {id:'mini-biryani',name:'Mini Chicken Biryani',description:'A smaller serving, full of flavour',price:100},
  {id:'mixed-pulao',name:'Paneer Mushroom Mixed Pulao',description:'Paneer and mushroom combination',price:120},
  {id:'paneer-pulao',name:'Paneer Pulao',description:'Flavourful paneer pulao',price:140},
  {id:'mushroom-pulao',name:'Mushroom Pulao',description:'Delicious mushroom pulao',price:140}
];

const cart = {};
const fmt = n => '₹' + Number(n).toFixed(0);
const config = window.KIBAA_CONFIG || {};

const db = window.supabase &&
  config.supabaseUrl &&
  config.supabaseUrl.startsWith('https://') &&
  config.supabaseAnonKey &&
  config.supabaseAnonKey.startsWith('sb_publishable_')
  ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey)
  : null;

function renderMenu() {
  document.getElementById('menuGrid').innerHTML = MENU.map(m => `
    <article class="menu-item">
      <div>
        <h3>${m.name}</h3>
        <small>${m.description}</small>
        <div class="qty">
          <button type="button" onclick="changeQty('${m.id}',-1)">−</button>
          <span id="qty-${m.id}">${cart[m.id] || 0}</span>
          <button type="button" onclick="changeQty('${m.id}',1)">+</button>
        </div>
      </div>
      <div class="price">${fmt(m.price)}</div>
    </article>
  `).join('');
  renderCart();
}

function changeQty(id, delta) {
  cart[id] = Math.max(0, (cart[id] || 0) + delta);
  document.getElementById('qty-' + id).textContent = cart[id];
  renderCart();
}

function renderCart() {
  const lines = MENU.filter(m => cart[m.id] > 0);
  const sub = lines.reduce((s, m) => s + m.price * cart[m.id], 0);
  const box = document.getElementById('cartSummary');

  if (!lines.length) {
    box.textContent = 'Your cart is empty.';
    return;
  }

  box.innerHTML = lines.map(m => `
    <div class="cart-line">
      <span>${m.name} × ${cart[m.id]}</span>
      <strong>${fmt(m.price * cart[m.id])}</strong>
    </div>
  `).join('') + `
    <div class="cart-line"><span>Delivery charge</span><strong>₹20</strong></div>
    <div class="cart-line cart-total"><span>Total</span><span>${fmt(sub + 20)}</span></div>
  `;
}

const orderForm = document.getElementById('orderForm');

orderForm.addEventListener('submit', async e => {
  e.preventDefault();

  const msg = document.getElementById('orderMessage');
  const btn = orderForm.querySelector('button[type="submit"]');

  const lines = MENU.filter(m => cart[m.id] > 0).map(m => ({
    id: m.id,
    name: m.name,
    unit_price: m.price,
    quantity: cart[m.id],
    line_total: m.price * cart[m.id]
  }));

  if (!lines.length) {
    msg.textContent = 'Please add at least one item to your cart.';
    return;
  }

  if (!db) {
    msg.textContent = 'Database connection problem. Please check config.js and Supabase loading.';
    return;
  }

  const f = new FormData(orderForm);
  const subtotal = lines.reduce((s, x) => s + x.line_total, 0);
  const total = subtotal + 20;

  const order = {
    customer_name: String(f.get('customer_name') || '').trim(),
    phone: String(f.get('phone') || '').trim(),
    address: String(f.get('address') || '').trim(),
    landmark: String(f.get('landmark') || '').trim(),
    notes: String(f.get('notes') || '').trim(),
    items: lines,
    subtotal: subtotal,
    delivery_fee: 20,
    total: total,
    status: 'New',

    // Compatibility with original database columns
    total_amount: total,
    delivery_charge: 20,
    order_status: 'Pending'
  };

  if (!order.customer_name || !order.phone || !order.address) {
    msg.textContent = 'Please enter your name, phone number and address.';
    return;
  }

  btn.disabled = true;
  msg.textContent = 'Submitting your order...';

  try {
    const { data, error } = await db
      .from('orders')
      .insert(order)
      .select('id')
      .single();

    if (error) {
      console.error('Supabase order error:', error);
      throw error;
    }

    const orderId = data.id;

    const waText =
      `Hello Kibaa Cloud! I have placed order #${orderId}. ` +
      `Name: ${order.customer_name}. ` +
      `Phone: ${order.phone}. Total: ₹${total}. Please confirm.`;

    msg.innerHTML = `
      Order submitted successfully!
      Your order number is <strong>${orderId}</strong>.
      <a href="https://wa.me/918847893176?text=${encodeURIComponent(waText)}"
      target="_blank" rel="noopener">Send order details on WhatsApp</a>.
    `;

    orderForm.reset();

    Object.keys(cart).forEach(k => cart[k] = 0);
    renderMenu();

  } catch (err) {
    console.error('Complete order error:', err);

    msg.textContent = 'ORDER ERROR: ' +
      [err.message, err.details, err.hint, err.code]
      .filter(Boolean).join(' | ');

  } finally {
    btn.disabled = false;
  }
});

document.getElementById('year').textContent = new Date().getFullYear();
renderMenu();
