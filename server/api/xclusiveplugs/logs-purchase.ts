import { checkXclusiveSupplierFunds } from '../_lib/supplier-alerts.js';
import { getAuthenticatedUser, getRecord, TABLES } from '../_lib/appwrite.js';
import {
  reserveProviderOrder,
  markProviderPending,
  markProviderFailed,
  releaseProviderReservation,
  saveLogsDeliveryCiphertext,
  encryptLogsDelivery,
  captureProviderReservation,
} from '../_lib/provider-wallet.js';

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
const BASE_URL = 'https://api.xclusiveplugs.com/api/v1';

function unwrap(value: any) {
  return value?.data && typeof value.data === 'object' ? value.data : value;
}
function ngnKobo(value: unknown) {
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('This product has an invalid price.');
  const kobo = Math.round(amount * 100);
  if (!Number.isSafeInteger(kobo) || kobo <= 0) throw new Error('This product price is outside the supported range.');
  return kobo;
}

export default async function handler(request: Request, response: ApiResponse) {
  // Successful responses can contain account credentials; never cache them or vary across customers.
  response.setHeader?.('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');
  response.setHeader?.('Vary', 'Authorization');
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  let user: { $id: string };
  try {
    user = await getAuthenticatedUser(request);
  } catch {
    response.status(401).json({ error: 'Please sign in to purchase Social Logs.' });
    return;
  }

  let body: any;
  try { body = await request.json(); } catch {
    response.status(400).json({ error: 'A valid JSON request is required.' });
    return;
  }
  const categoryId = Number(body?.category_id);
  const quantity = Number(body?.quantity);
  const idempotencyKey = String(body?.idempotency_key ?? '');
  if (!Number.isSafeInteger(categoryId) || categoryId <= 0 ||
      !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100 ||
      !/^[A-Za-z0-9_-]{16,32}$/.test(idempotencyKey)) {
    response.status(400).json({ error: 'Choose a valid product and quantity, then try again.' });
    return;
  }

  const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if (!apiKey) {
    response.status(503).json({ error: 'Social Logs purchasing is not configured yet.' });
    return;
  }

  // Validate the delivery-encryption secret before reserving funds or dispatching
  // to the supplier. Otherwise a successful supplier purchase could become
  // unrecoverable if credentials cannot be encrypted for customer delivery.
  if (!/^[a-f0-9]{64}$/i.test(process.env.LOGS_DELIVERY_ENCRYPTION_KEY?.trim() ?? '')) {
    response.status(503).json({ error: 'Secure Social Logs delivery is not configured yet. No wallet funds were reserved.' });
    return;
  }

  let supplierAttemptStarted = false;
  try {
    // Always re-read live supplier price and stock; never trust browser prices.
    const categoryResponse = await fetch(`${BASE_URL}/logs/categories/${categoryId}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!categoryResponse.ok) {
      response.status(categoryResponse.status === 404 ? 404 : 502).json({ error: 'This Social Logs product is currently unavailable.' });
      return;
    }
    const categoryPayload = await categoryResponse.json();
    if (categoryPayload?.success === false) {
      response.status(404).json({ error: 'This Social Logs product is currently unavailable.' });
      return;
    }
    const category = unwrap(categoryPayload);
    // Enforce the same product-level restriction server-side; category labels alone are not used.
    const accountAccessListing = /\b(?:facebook|instagram|tiktok|twitter|x|telegram|discord|snapchat|linkedin|hotmail|gmail|outlook|icloud|yahoo|twitch)\b.{0,60}\b(?:logs?|accounts?|logins?|passwords?|credentials?|cookies?|sessions?|tokens?|2fa|otp|full access|mail access)\b|\b(?:logs?|accounts?|logins?|passwords?|credentials?|cookies?|sessions?|tokens?|2fa|otp|full access|mail access)\b.{0,60}\b(?:facebook|instagram|tiktok|twitter|x|telegram|discord|snapchat|linkedin|hotmail|gmail|outlook|icloud|yahoo|twitch)\b/i;
    if (accountAccessListing.test(String(category?.name ?? '') + ' ' + String(category?.description ?? ''))) {
      response.status(403).json({ error: 'This listing is not eligible for purchase through LogifyX.' });
      return;
    }
    const supplierUnitPriceKobo = ngnKobo(category?.price);
    const stock = Number(category?.available_quantity);
    if (String(category?.currency ?? 'NGN').toUpperCase() !== 'NGN' ||
        !Number.isSafeInteger(stock) || stock < quantity ||
        category?.is_active === false || category?.active === false) {
      response.status(409).json({ error: 'This product does not have enough available stock.' });
      return;
    }
    // Use the Admin-saved Social Logs markup; never trust a browser-supplied price.
    const logsMargin = await getRecord<any>(TABLES.providerOrders, 'pc_margin_logs');
    // Preserve the previously approved 35% Social Logs markup until Admin saves a replacement.
    const marginPercent = logsMargin?.scope === 'logs_margin' ? Number(logsMargin.marginPercent) : 35;
    if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 500) {
      response.status(503).json({ error: 'Social Logs pricing is not configured yet.' });
      return;
    }
    const supplierTotalKobo = supplierUnitPriceKobo * quantity;
    const retailUnitPriceNaira = Math.round((supplierUnitPriceKobo / 100) * (1 + marginPercent / 100));
    const retailUnitPriceKobo = ngnKobo(retailUnitPriceNaira);
    const customerTotalKobo = retailUnitPriceKobo * quantity;
    if (!Number.isSafeInteger(supplierTotalKobo) || !Number.isSafeInteger(customerTotalKobo)) {
      throw new Error('The requested total is outside the supported range.');
    }

    const supplierFunds=await checkXclusiveSupplierFunds(supplierTotalKobo,{product:String(category?.name??'Social Logs'),orderReference:idempotencyKey});
    if(!supplierFunds.sufficient){response.status(503).json({code:'SUPPLIER_INSUFFICIENT_FUNDS',reason:'SUPPLIER_INSUFFICIENT_FUNDS',error:'This service is temporarily unavailable. Your LogifyX wallet has not been charged. Please try again shortly.'});return;}

    const reservation = await reserveProviderOrder({
      id: idempotencyKey,
      userId: user.$id,
      kind: 'logs',
      amountKobo: customerTotalKobo,
      details: {
        categoryId,
        productName: String(category?.name ?? 'Social Media Logs').slice(0, 180),
        quantity,
        supplierUnitPriceNaira: supplierUnitPriceKobo / 100,
        unitPriceNaira: retailUnitPriceNaira,
        profitMarginPercent: marginPercent,
        currency: 'NGN',
      },
    });

    const claimed = await markProviderPending(reservation.id);
    if (!claimed) {
      response.status(202).json({
        orderId: reservation.id,
        status: 'pending_reconciliation',
        message: 'This order is already being processed. Do not submit it again; check your order history shortly.',
      });
      return;
    }

    // Provider charges its own wallet here. Never blindly retry after this point.
    supplierAttemptStarted = true;
    let upstream: Response;
    try {
      upstream = await fetch(`${BASE_URL}/logs/orders`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          category_id: categoryId,
          quantity,
          idempotency_key: idempotencyKey,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(25000),
      });
    } catch {
      response.status(202).json({
        orderId: idempotencyKey,
        status: 'pending_reconciliation',
        message: 'The supplier response could not be confirmed. Your wallet reservation is held safely while the order is reconciled. Do not retry this purchase.',
      });
      return;
    }

    let payload: any;
    try { payload = await upstream.json(); } catch {
      response.status(202).json({
        orderId: idempotencyKey,
        status: 'pending_reconciliation',
        message: 'The supplier response could not be verified. Your wallet reservation is held while the order is reconciled.',
      });
      return;
    }

    // Only release for explicit supplier error codes that guarantee the
    // purchase was rejected before wallet deduction. Unknown 4xx/409 responses
    // (including idempotency conflicts) remain held for reconciliation.
    const supplierErrorCode = String(payload?.code ?? payload?.error?.code ?? '').toUpperCase();
    const definitiveNoPurchase = upstream.status >= 400 && upstream.status < 500 &&
      ['INSUFFICIENT_BALANCE', 'VALIDATION_FAILED', 'LOG_CATEGORY_NOT_FOUND', 'OUT_OF_STOCK', 'CATEGORY_NOT_FOUND', 'CATEGORY_UNAVAILABLE', 'INSUFFICIENT_STOCK'].includes(supplierErrorCode);
    if (definitiveNoPurchase) {
      await markProviderFailed(idempotencyKey, 'Supplier explicitly rejected the order before purchase.');
      await releaseProviderReservation(idempotencyKey, 'Supplier returned a documented pre-purchase rejection.');
      response.status(409).json({ error: 'The supplier rejected this order before purchase. The reserved wallet amount has been returned.' });
      return;
    }
    if (!upstream.ok || payload?.success === false) {
      response.status(202).json({
        orderId: idempotencyKey,
        status: 'pending_reconciliation',
        message: 'The supplier outcome is uncertain. Your wallet reservation is held safely; do not retry this purchase.',
      });
      return;
    }

    const result = unwrap(payload);
    const providerOrderId = String(result?.order_id ?? '');
    const items = Array.isArray(result?.items) ? result.items : [];
    if (items.length) {
      // Persist encrypted delivery before finalization so a local capture failure
      // cannot discard the supplier's already-paid delivery.
      await saveLogsDeliveryCiphertext(idempotencyKey, encryptLogsDelivery(items), providerOrderId || undefined);
    }
    const returnedTotal = Number(result?.total);
    const confirmedSupplierTotalKobo = Number.isFinite(returnedTotal) && returnedTotal > 0
      ? Math.round(returnedTotal * 100)
      : -1;
    if (!providerOrderId || !Number.isSafeInteger(confirmedSupplierTotalKobo) || confirmedSupplierTotalKobo !== supplierTotalKobo ||
        String(result?.currency ?? 'NGN').toUpperCase() !== 'NGN' || items.length !== quantity) {
      response.status(202).json({
        orderId: idempotencyKey,
        status: 'pending_reconciliation',
        message: 'The supplier accepted the request, but its receipt needs verification before the order can be finalized. Your reserved balance remains held.',
      });
      return;
    }

    await captureProviderReservation(idempotencyKey, providerOrderId);

    response.status(201).json({
      order: {
        id: idempotencyKey,
        providerOrderId,
        status: 'completed',
        productName: String(result?.product_name ?? category?.name ?? 'Social Media Logs'),
        quantity,
        amountKobo: customerTotalKobo,
        currency: 'NGN',
        createdAt: new Date().toISOString(),
      },
      // Returned only to the authenticated purchaser after confirmed provider success.
      delivery: items,
    });
  } catch (error) {
    if (supplierAttemptStarted) {
      response.status(202).json({
        orderId: idempotencyKey,
        status: 'pending_reconciliation',
        message: 'The supplier request was already sent, but finalizing the order could not be confirmed. Your wallet reservation remains held. Do not retry this purchase; contact support if it remains pending.',
      });
      return;
    }
    const message = error instanceof Error ? error.message : '';
    console.error('[LogifyX Social Logs purchase]', error);
    const balanceKobo = Number((error as any)?.balanceKobo);
    const requiredKobo = Number((error as any)?.requiredKobo);
    const lowBalance = (error as any)?.code === 'LOW_BALANCE' || message.toLowerCase().includes('insufficient');
    const status = lowBalance ? 402 :
      message.toLowerCase().includes('already associated') || message.toLowerCase().includes('finalized') ? 409 : 500;
    response.status(status).json({
      ...(lowBalance ? { code: 'LOW_BALANCE', reason: 'LOW_BALANCE', balanceKobo, requiredKobo, balanceNaira: balanceKobo / 100, requiredNaira: requiredKobo / 100 } : {}),
      error: lowBalance ? 'Insufficient wallet balance.' :
        status === 409 ? 'This purchase reference has already been used. Check your order history.' :
        'Social Logs purchase could not be completed.',
    });
  }
}
