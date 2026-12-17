import { getRecord, getTablesDB, listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type PriceRecord = StoredRecord & { kind: string; productName: string; supplierName: string; supplierCost: number; sellingPrice: number; status: string; availability: string; hidden?: boolean; createdAt: string; updatedAt: string };
type Res = { status: (code: number) => Res; json: (body: unknown) => void };
const forbidden = /(?:\b(?:instagram|facebook|tiktok|twitter|x account|snapchat|discord|linkedin)\b.{0,35}\b(?:account|login|password|credential|cookie|session|2fa|otp|mail access)\b)|(?:\b(?:account|login|password|credential|cookie|session|2fa|otp|mail access)\b.{0,35}\b(?:instagram|facebook|tiktok|twitter|snapchat|discord|linkedin)\b)/i;
const money = (v: unknown) => { const n = Number(v); if (!Number.isSafeInteger(n) || n < 0 || n > 100000000) throw new Error('Enter a valid Naira amount.'); return n; };

export default async function handler(request: Request, response: Res) {
  try {
    await requireAdmin(request);
    if (request.method === 'GET') {
      const records = (await listRecords<PriceRecord>(TABLES.providerOrders))
        .filter(x => x.kind === 'price_control')
        .map(x => ({ ...x, profit: Math.max(0, Number(x.sellingPrice) - Number(x.supplierCost)) }));
      const margin = await getRecord<any>(TABLES.providerOrders, 'pc_margin_numbers');
      const boostMargin = await getRecord<any>(TABLES.providerOrders, 'pc_margin_boost');
      const rentalsMargin = await getRecord<any>(TABLES.providerOrders, 'pc_margin_rentals');
      const logsMargin = await getRecord<any>(TABLES.providerOrders, 'pc_margin_logs');
      response.status(200).json({ products: records, numbersMarginPercent: margin?.scope === 'numbers_margin' ? Number(margin.marginPercent) : null, boostMarginPercent: boostMargin?.scope === 'boost_margin' ? Number(boostMargin.marginPercent) : null, rentalsMarginPercent: rentalsMargin?.scope === 'rentals_margin' ? Number(rentalsMargin.marginPercent) : null, logsMarginPercent: logsMargin?.scope === 'logs_margin' ? Number(logsMargin.marginPercent) : null });
      return;
    }
    const body = await request.json() as Record<string, unknown>;
    if (request.method === 'POST' && body.scope === 'numbers_margin') {
      const marginPercent = Number(body.marginPercent);
      if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 99.99) {
        response.status(400).json({ error: 'Enter a profit margin between 0% and 99.99%.' });
        return;
      }
      const id = 'pc_margin_numbers';
      const now = new Date().toISOString();
      const existing = await getRecord<any>(TABLES.providerOrders, id);
      const record = { id, userId: 'admin', kind: 'num_marg', scope: 'numbers_margin', marginPercent, createdAt: String(existing?.createdAt || now), updatedAt: now };
      if (existing) await getTablesDB().updateRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data: { userId: 'admin', kind: 'num_marg', status: 'active', amountKobo: 0, createdAt: record.createdAt, updatedAt: now, payload: JSON.stringify(record) } });
      else await getTablesDB().createRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data: { userId: 'admin', kind: 'num_marg', status: 'active', amountKobo: 0, createdAt: now, updatedAt: now, payload: JSON.stringify(record) } });
      response.status(200).json({ numbersMarginPercent: marginPercent });
      return;
    }
    if (request.method === 'POST' && body.scope === 'logs_margin') {
      const marginPercent = Number(body.marginPercent);
      if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 500) {
        response.status(400).json({ error: 'Enter a Social Logs markup between 0% and 500%.' });
        return;
      }
      const id = 'pc_margin_logs';
      const now = new Date().toISOString();
      const existing = await getRecord<any>(TABLES.providerOrders, id);
      const record = { id, userId: 'admin', kind: 'logs_marg', scope: 'logs_margin', marginPercent, createdAt: String(existing?.createdAt || now), updatedAt: now };
      const data = { userId: 'admin', kind: 'logs_marg', status: 'active', amountKobo: 0, createdAt: record.createdAt, updatedAt: now, payload: JSON.stringify(record) };
      if (existing) await getTablesDB().updateRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data });
      else await getTablesDB().createRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data });
      response.status(200).json({ logsMarginPercent: marginPercent });
      return;
    }
    if (request.method === 'POST' && body.scope === 'rentals_margin') {
      const marginPercent = Number(body.marginPercent);
      if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 99.99) {
        response.status(400).json({ error: 'Enter a profit margin between 0% and 99.99%.' });
        return;
      }
      const id = 'pc_margin_rentals';
      const now = new Date().toISOString();
      const existing = await getRecord<any>(TABLES.providerOrders, id);
      const record = { id, userId: 'admin', kind: 'rent_marg', scope: 'rentals_margin', marginPercent, createdAt: String(existing?.createdAt || now), updatedAt: now };
      const data = { userId: 'admin', kind: 'rent_marg', status: 'active', amountKobo: 0, createdAt: record.createdAt, updatedAt: now, payload: JSON.stringify(record) };
      if (existing) await getTablesDB().updateRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data });
      else await getTablesDB().createRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data });
      response.status(200).json({ rentalsMarginPercent: marginPercent });
      return;
    }
    if (request.method === 'POST' && body.scope === 'boost_margin') {
      const marginPercent = Number(body.marginPercent);
      if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 99.99) {
        response.status(400).json({ error: 'Enter a profit margin between 0% and 99.99%.' });
        return;
      }
      const id = 'pc_margin_boost';
      const now = new Date().toISOString();
      const existing = await getRecord<any>(TABLES.providerOrders, id);
      const record = { id, userId: 'admin', kind: 'boost_marg', scope: 'boost_margin', marginPercent, createdAt: String(existing?.createdAt || now), updatedAt: now };
      const data = { userId: 'admin', kind: 'boost_marg', status: 'active', amountKobo: 0, createdAt: record.createdAt, updatedAt: now, payload: JSON.stringify(record) };
      if (existing) await getTablesDB().updateRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data });
      else await getTablesDB().createRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data });
      response.status(200).json({ boostMarginPercent: marginPercent });
      return;
    }
    if (request.method === 'POST') {
      const productName = String(body.productName ?? '').trim();
      const supplierName = String(body.supplierName ?? '').trim();
      const supplierCost = money(body.supplierCost);
      const sellingPrice = money(body.sellingPrice ?? 0);
      if (!productName || productName.length > 180 || !supplierName || supplierName.length > 120 || forbidden.test(productName + ' ' + String(body.description ?? ''))) {
        response.status(400).json({ error: 'Enter an eligible digital service product and supplier. Social-media account access or login products cannot be listed.' });
        return;
      }
      const id = 'pc_' + crypto.randomUUID().replace(/-/g, '');
      const now = new Date().toISOString();
      const record = { id, userId: 'admin', kind: 'price_control', status: 'pending', amountKobo: 0, productName, supplierName, supplierCost, sellingPrice, profit: Math.max(0, sellingPrice - supplierCost), availability: body.availability === 'out_of_stock' ? 'out_of_stock' : 'in_stock', hidden: false, createdAt: now, updatedAt: now };
      await getTablesDB().createRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data: { userId: 'admin', kind: 'price_control', status: 'pending', amountKobo: 0, createdAt: now, updatedAt: now, payload: JSON.stringify(record) } });
      response.status(201).json({ product: record });
      return;
    }
    if (request.method === 'PATCH' && body.scope === 'numbers_margin') {
      const marginPercent = Number(body.marginPercent);
      if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 99.99) {
        response.status(400).json({ error: 'Enter a profit margin between 0% and 99.99%.' });
        return;
      }
      const id = 'pc_margin_numbers';
      const current = await getRecord<any>(TABLES.providerOrders, id);
      if (!current || current.scope !== 'numbers_margin') {
        response.status(404).json({ error: 'Save the number profit margin before updating it.' });
        return;
      }
      const now = new Date().toISOString();
      const record = { ...current, marginPercent, updatedAt: now };
      await getTablesDB().updateRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data: { userId: 'admin', kind: 'num_marg', status: 'active', amountKobo: 0, createdAt: String(current.createdAt), updatedAt: now, payload: JSON.stringify(record) } });
      response.status(200).json({ numbersMarginPercent: marginPercent });
      return;
    }
    if (request.method === 'PATCH') {
      const id = String(body.id ?? '');
      if (!/^pc_[a-f0-9]{32}$/.test(id)) {
        response.status(400).json({ error: 'Invalid product reference.' });
        return;
      }
      const current = await getRecord<PriceRecord>(TABLES.providerOrders, id);
      if (!current || current.kind !== 'price_control') {
        response.status(404).json({ error: 'Price control product not found.' });
        return;
      }
      const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
      if (body.sellingPrice !== undefined) {
        patch.sellingPrice = money(body.sellingPrice);
        patch.profit = Math.max(0, Number(patch.sellingPrice) - Number(current.supplierCost));
      }
      if (body.status !== undefined) {
        if (!['pending', 'approved', 'rejected'].includes(String(body.status))) {
          response.status(400).json({ error: 'Invalid approval status.' });
          return;
        }
        if (body.status === 'approved' && Number(body.sellingPrice ?? current.sellingPrice) < Number(current.supplierCost)) {
          response.status(400).json({ error: 'Selling price cannot be less than supplier cost.' });
          return;
        }
        if (body.status === 'approved' && Number(body.sellingPrice ?? current.sellingPrice) <= 0) {
          response.status(400).json({ error: 'Set a selling price before approval.' });
          return;
        }
        patch.status = body.status;
      }
      if (body.availability !== undefined) {
        if (!['in_stock', 'out_of_stock'].includes(String(body.availability))) {
          response.status(400).json({ error: 'Invalid availability.' });
          return;
        }
        patch.availability = body.availability;
      }
      if (body.hidden !== undefined) patch.hidden = Boolean(body.hidden);
      const updated = { ...current, ...patch, id };
      await getTablesDB().updateRow({ databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: id, data: { userId: 'admin', kind: 'price_control', status: String(updated.status), amountKobo: 0, createdAt: String(updated.createdAt), updatedAt: String(updated.updatedAt), payload: JSON.stringify(updated) } });
      response.status(200).json({ product: { ...updated, profit: Math.max(0, Number(updated.sellingPrice) - Number(updated.supplierCost)) } });
      return;
    }
    response.status(405).json({ error: 'Method not allowed.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Price controls request failed.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 400).json({ error: message });
  }
}
