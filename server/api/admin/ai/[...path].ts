import { listRecords, requireAdmin, TABLES, type StoredRecord } from '../../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };
type Product = StoredRecord & { name?: string; category?: string; price?: number; description?: string; published?: boolean };
type Order = StoredRecord & { status?: string; paymentStatus?: string; createdAt?: string; items?: Array<{ id?: number | string; productId?: number | string; name?: string; quantity?: number }> };
type Stock = StoredRecord & { productId?: number | string; status?: string };

const money = (value: number) => '₦' + Math.max(0, value).toLocaleString('en-NG', { maximumFractionDigits: 2 });
const clean = (value: unknown, max = 500) => String(value ?? '').trim().replace(/[\u0000-\u001f]/g, ' ').slice(0, max);

async function marketingCopy(body: Record<string, unknown>) {
  const products = await listRecords<Product>(TABLES.catalogue);
  const product = products.find(item => String(item.id) === String(body.productId));
  if (!product || product.published !== true) return { status: 404, body: { error: 'Choose a published catalogue product before creating a campaign draft.' } };
  const name = clean(product.name, 160);
  const description = clean(product.description, 700);
  const price = Number(product.price) || 0;
  const channel = clean(body.channel, 40) || 'Facebook';
  const goal = clean(body.goal, 80) || 'Product awareness';
  const tone = clean(body.tone, 80) || 'Engaging and professional';
  const offer = clean(body.offer, 300);
  const hook = goal === 'Drive sales' ? 'Ready to get started?' : goal === 'Product launch' ? 'Meet your next digital essential.' : goal === 'Engagement' ? 'What would you create with this?' : 'Discover something useful on LogifyX.';
  const opener = tone.includes('Luxury') ? 'A refined digital essential, selected for a smoother online experience.' : tone.includes('Friendly') ? 'Looking for a simple way to get what you need online?' : tone.includes('Bold') ? 'Make your next digital move count.' : 'Find the digital product you need, all in one place.';
  const action = channel === 'WhatsApp' ? 'Message LogifyX to get started.' : channel === 'Email' ? 'Visit LogifyX to view the product and place your order.' : 'Explore the catalogue at www.logifyx.xyz.';
  const copy = [
    hook,
    '',
    opener,
    name,
    description || 'Available now in the LogifyX digital marketplace.',
    price > 0 ? 'Price: ' + money(price) : '',
    offer ? 'Current offer: ' + offer : '',
    action,
    '',
    '#LogifyX #DigitalMarketplace'
  ].filter(Boolean).join('\n');
  return { status: 200, body: { copy, channel, goal, source: 'published_catalogue', posted: false } };
}

function productDescription(body: Record<string, unknown>) {
  const name = clean(body.name, 160);
  const category = clean(body.category, 100);
  const details = clean(body.details, 1500);
  const tone = clean(body.tone, 80) || 'Professional and persuasive';
  const price = Number(body.price) || 0;
  if (!name || !category || !details) return { status: 400, body: { error: 'Enter the product name, category and factual inclusions before generating a description.' } };
  const intro = tone.includes('Luxury') ? 'A premium choice for customers who value a clear, convenient digital experience.' : tone.includes('Friendly') ? 'Get what you need with a simple, straightforward digital product.' : tone.includes('Bold') ? 'Make your next digital move with a product built around the details below.' : 'Discover a practical digital product with clear inclusions and straightforward ordering.';
  const description = [
    name,
    '',
    intro,
    '',
    'Category: ' + category,
    '',
    'What is included:',
    details,
    price > 0 ? '\nPrice: ' + money(price) : '',
    '',
    'Available through LogifyX. Please review the listed inclusions and product terms before ordering.'
  ].filter(Boolean).join('\n');
  return { status: 200, body: { description, source: 'user_supplied_product_facts', generatedBy: 'template_assistant' } };
}

async function salesInsights() {
  const [orders, stock, products] = await Promise.all([
    listRecords<Order>(TABLES.orders),
    listRecords<Stock>(TABLES.inventory),
    listRecords<Product>(TABLES.catalogue)
  ]);
  const now = Date.now();
  const cutoff = now - 30 * 24 * 60 * 60 * 1000;
  const paid = orders.filter(order => ['paid', 'delivered', 'completed'].includes(String(order.status || '').toLowerCase()) && (!order.paymentStatus || ['paid', 'approved_manually'].includes(String(order.paymentStatus).toLowerCase())));
  const datedRecent = paid.filter(order => {
    const time = Date.parse(String(order.createdAt || ''));
    return Number.isFinite(time) && time >= cutoff && time <= now;
  });
  const units = new Map<string, number>();
  for (const order of datedRecent) for (const line of order.items || []) {
    const id = String(line.id ?? line.productId ?? '');
    const quantity = Math.max(0, Number(line.quantity) || 0);
    if (id) units.set(id, (units.get(id) || 0) + quantity);
  }
  const available = new Map<string, number>();
  for (const item of stock.filter(item => String(item.status || '').toLowerCase() === 'available')) {
    const id = String(item.productId ?? '');
    if (id) available.set(id, (available.get(id) || 0) + 1);
  }
  const byId = new Map(products.map(product => [String(product.id), product]));
  const ranked = [...units.entries()].sort((a,b) => b[1]-a[1]).slice(0,5);
  const lines = [
    'STOCK & RESTOCK REVIEW',
    'Based on confirmed paid orders and available inventory records.',
    '',
    'Confirmed paid orders in the last 30 days: ' + datedRecent.length,
    'Units sold in the last 30 days: ' + [...units.values()].reduce((sum,value)=>sum+value,0),
    'Products currently listed: ' + products.filter(product=>product.published===true).length,
    'Available stock units: ' + [...available.values()].reduce((sum,value)=>sum+value,0),
    ''
  ];
  if (!datedRecent.length) {
    lines.push('There is not enough dated paid-order history in the last 30 days to calculate a reliable sales rate. No demand forecast has been invented.');
  } else {
    lines.push('TOP RECENT SELLERS');
    if (!ranked.length) lines.push('No product-level quantities were available in the paid order records.');
    for (const [id,sold] of ranked) {
      const product=byId.get(id);
      const onHand=available.get(id)||0;
      const daily=sold/30;
      const cover=daily>0?onHand/daily:Infinity;
      lines.push('- '+(product?.name||'Product '+id)+': '+sold+' sold in 30 days; '+onHand+' available'+(Number.isFinite(cover)?'; estimated stock cover '+cover.toFixed(1)+' days.':'.'));
      if (Number.isFinite(cover)&&cover<14) lines.push('  Restock priority: HIGH — current stock is below 14 days of recent sales.');
    }
    const low=[...available.entries()].filter(([,count])=>count<5);
    if (low.length) {
      lines.push('', 'LOW STOCK CHECK (fewer than 5 available units)');
      for(const [id,count] of low) lines.push('- '+(byId.get(id)?.name||'Product '+id)+': '+count+' available.');
    }
  }
  lines.push('', 'This is a planning aid, not an automatic purchase or stock adjustment. Review supplier lead times before restocking.');
  return { status: 200, body: { insights: lines.join('\n'), periodDays: 30, generatedAt: new Date().toISOString(), writesPerformed: false } };
}

export default async function handler(request: Request, response: ApiResponse) {
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  try {
    await requireAdmin(request);
    const path = new URL(request.url || '/', 'https://localhost').pathname;
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    let result: { status: number; body: Record<string, unknown> };
    if (path.endsWith('/marketing')) result = await marketingCopy(body);
    else if (path.endsWith('/product-description')) result = productDescription(body);
    else if (path.endsWith('/sales-insights')) result = await salesInsights();
    else { response.status(404).json({ error: 'Marketing assistant action not found.' }); return; }
    response.status(result.status).json(result.body);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The assistant could not complete this request.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}
