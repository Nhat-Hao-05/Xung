const PAYPAL_SANDBOX_API = "https://api-m.sandbox.paypal.com";
const PAYPAL_APPROVAL_ORIGIN = "https://www.sandbox.paypal.com";

function convertVndToUsd(amountVnd, vndPerUsd = 25000) {
  const amount = Number(amountVnd);
  const rate = Number(vndPerUsd);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    throw Object.assign(new Error("Số tiền đơn hàng không hợp lệ để thanh toán qua PayPal Sandbox."), { status: 400 });
  }
  if (!Number.isFinite(rate) || rate <= 0) {
    throw Object.assign(new Error("PAYPAL_VND_TO_USD_RATE phải là một số lớn hơn 0."), { status: 503 });
  }
  const cents = Math.round((amount / rate) * 100);
  if (!Number.isSafeInteger(cents) || cents < 1) {
    throw Object.assign(new Error("Số tiền sau khi quy đổi sang USD phải tối thiểu là 0,01 USD."), { status: 400 });
  }
  return (cents / 100).toFixed(2);
}

function assertPayPalSandboxUrl(value, label) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw Object.assign(new Error(`${label} không hợp lệ.`), { status: 503 });
  }
  const isLocalHost = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalHost)) {
    throw Object.assign(new Error(`${label} phải sử dụng HTTPS, ngoại trừ máy chủ local.`), { status: 503 });
  }
  return url.toString();
}

async function parsePayPalResponse(response) {
  let body;
  try {
    body = await response.json();
  } catch {
    throw Object.assign(new Error("PayPal Sandbox trả về phản hồi không hợp lệ."), { status: 502 });
  }
  if (!response.ok) {
    const description = body?.details?.[0]?.description || body?.message;
    throw Object.assign(
      new Error(description ? `PayPal Sandbox: ${description}` : "Không thể hoàn tất yêu cầu PayPal Sandbox."),
      { status: 502 }
    );
  }
  return body;
}

async function getAccessToken({ clientId, clientSecret, fetchImpl = fetch }) {
  if (!clientId || !clientSecret) {
    throw Object.assign(new Error("Chưa cấu hình PAYPAL_CLIENT_ID và PAYPAL_CLIENT_SECRET."), { status: 503 });
  }
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetchImpl(`${PAYPAL_SANDBOX_API}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  const body = await parsePayPalResponse(response);
  if (typeof body.access_token !== "string" || !body.access_token) {
    throw Object.assign(new Error("PayPal Sandbox không trả về mã truy cập hợp lệ."), { status: 502 });
  }
  return body.access_token;
}

async function paypalRequest({ clientId, clientSecret, fetchImpl = fetch }, path, options = {}) {
  const accessToken = await getAccessToken({ clientId, clientSecret, fetchImpl });
  const response = await fetchImpl(`${PAYPAL_SANDBOX_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  return parsePayPalResponse(response);
}

async function createPayPalOrder({
  clientId,
  clientSecret,
  orderReference,
  amountUsd,
  returnUrl,
  cancelUrl,
  fetchImpl = fetch,
}) {
  if (!/^[A-Za-z0-9]{1,32}$/.test(orderReference)) {
    throw Object.assign(new Error("Mã đơn hàng không hợp lệ để gửi sang PayPal Sandbox."), { status: 400 });
  }
  const parsedAmount = Number(amountUsd);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || !/^\d+\.\d{2}$/.test(String(amountUsd))) {
    throw Object.assign(new Error("Số tiền PayPal Sandbox không hợp lệ."), { status: 400 });
  }
  const safeReturnUrl = assertPayPalSandboxUrl(returnUrl, "PAYPAL return URL");
  const safeCancelUrl = assertPayPalSandboxUrl(cancelUrl, "PAYPAL cancel URL");
  const body = await paypalRequest({ clientId, clientSecret, fetchImpl }, "/v2/checkout/orders", {
    method: "POST",
    headers: { "PayPal-Request-Id": orderReference },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: orderReference,
        custom_id: orderReference,
        amount: { currency_code: "USD", value: amountUsd },
      }],
      application_context: {
        return_url: safeReturnUrl,
        cancel_url: safeCancelUrl,
        user_action: "PAY_NOW",
      },
    }),
  });
  if (typeof body.id !== "string" || !body.id) {
    throw Object.assign(new Error("PayPal Sandbox không trả về mã đơn hợp lệ."), { status: 502 });
  }
  const approvalLink = body.links?.find(link => link.rel === "approve")?.href;
  let parsedApprovalLink;
  try {
    parsedApprovalLink = new URL(approvalLink);
  } catch {
    throw Object.assign(new Error("PayPal Sandbox không trả về đường dẫn phê duyệt hợp lệ."), { status: 502 });
  }
  if (parsedApprovalLink.origin !== PAYPAL_APPROVAL_ORIGIN) {
    throw Object.assign(new Error("PayPal Sandbox trả về nguồn phê duyệt không hợp lệ."), { status: 502 });
  }
  return { id: body.id, approvalUrl: parsedApprovalLink.toString() };
}

async function getPayPalOrder({ clientId, clientSecret, fetchImpl = fetch }, paypalOrderId) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(paypalOrderId)) {
    throw Object.assign(new Error("Mã giao dịch PayPal Sandbox không hợp lệ."), { status: 400 });
  }
  return paypalRequest(
    { clientId, clientSecret, fetchImpl },
    `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`
  );
}

async function capturePayPalOrder({ clientId, clientSecret, fetchImpl = fetch }, paypalOrderId) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(paypalOrderId)) {
    throw Object.assign(new Error("Mã giao dịch PayPal Sandbox không hợp lệ."), { status: 400 });
  }
  return paypalRequest(
    { clientId, clientSecret, fetchImpl },
    `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
    { method: "POST", body: "{}" }
  );
}

function hasExpectedPayPalOrder(order, orderReference, amountUsd) {
  const purchaseUnit = order?.purchase_units?.find(unit =>
    unit.reference_id === orderReference &&
    unit.amount?.currency_code === "USD" &&
    unit.amount?.value === amountUsd
  );
  return Boolean(purchaseUnit);
}

function hasCompletedPayPalCapture(order, orderReference, amountUsd) {
  if (order?.status !== "COMPLETED" || !hasExpectedPayPalOrder(order, orderReference, amountUsd)) {
    return false;
  }
  return order.purchase_units.some(unit =>
    unit.reference_id === orderReference &&
    unit.payments?.captures?.some(capture =>
      capture.status === "COMPLETED" &&
      capture.amount?.currency_code === "USD" &&
      capture.amount?.value === amountUsd
    )
  );
}

module.exports = {
  convertVndToUsd,
  createPayPalOrder,
  getPayPalOrder,
  capturePayPalOrder,
  hasExpectedPayPalOrder,
  hasCompletedPayPalCapture,
};
