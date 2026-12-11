const assert = require("node:assert/strict");
const test = require("node:test");
const {
  convertVndToUsd,
  createPayPalOrder,
  hasCompletedPayPalCapture,
  hasExpectedPayPalOrder,
} = require("../lib/paypal");

test("converts VND to USD cents using the configured demo rate", () => {
  assert.equal(convertVndToUsd(250000, 25000), "10.00");
  assert.equal(convertVndToUsd(125000, 25000), "5.00");
  assert.equal(convertVndToUsd(126250, 25000), "5.05");
});

test("rejects invalid VND amounts and exchange rates", () => {
  assert.throws(() => convertVndToUsd(0, 25000), /Số tiền đơn hàng không hợp lệ/);
  assert.throws(() => convertVndToUsd(25000, 0), /PAYPAL_VND_TO_USD_RATE/);
  assert.throws(() => convertVndToUsd(1, 25000), /tối thiểu là 0,01 USD/);
});

test("creates a sandbox order and accepts only PayPal's sandbox approval URL", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/v1/oauth2/token")) {
      return new Response(JSON.stringify({ access_token: "sandbox-token" }), { status: 200 });
    }
    return new Response(JSON.stringify({
      id: "PAYPALORDER123",
      links: [{ rel: "approve", href: "https://www.sandbox.paypal.com/checkoutnow?token=PAYPALORDER123" }],
    }), { status: 201 });
  };
  const result = await createPayPalOrder({
    clientId: "client-id",
    clientSecret: "client-secret",
    orderReference: "XG123456ABCDEF",
    amountUsd: "5.00",
    returnUrl: "https://shop.example/api/payment/paypal/return",
    cancelUrl: "https://shop.example/api/payment/paypal/cancel",
    fetchImpl,
  });

  assert.equal(result.id, "PAYPALORDER123");
  assert.equal(result.approvalUrl, "https://www.sandbox.paypal.com/checkoutnow?token=PAYPALORDER123");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.body, "grant_type=client_credentials");
  assert.equal(calls[1].options.headers.Authorization, "Bearer sandbox-token");
  assert.equal(JSON.parse(calls[1].options.body).purchase_units[0].amount.value, "5.00");
});

test("rejects approval URLs outside PayPal Sandbox", async () => {
  const fetchImpl = async url => url.endsWith("/v1/oauth2/token")
    ? new Response(JSON.stringify({ access_token: "sandbox-token" }), { status: 200 })
    : new Response(JSON.stringify({
      id: "PAYPALORDER123",
      links: [{ rel: "approve", href: "https://attacker.example/checkout" }],
    }), { status: 201 });

  await assert.rejects(createPayPalOrder({
    clientId: "client-id",
    clientSecret: "client-secret",
    orderReference: "XG123456ABCDEF",
    amountUsd: "5.00",
    returnUrl: "https://shop.example/api/payment/paypal/return",
    cancelUrl: "https://shop.example/api/payment/paypal/cancel",
    fetchImpl,
  }), /nguồn phê duyệt không hợp lệ/);
});

test("verifies the PayPal order reference, amount, and completed capture", () => {
  const order = {
    status: "COMPLETED",
    purchase_units: [{
      reference_id: "XG123456ABCDEF",
      amount: { currency_code: "USD", value: "5.00" },
      payments: {
        captures: [{
          status: "COMPLETED",
          amount: { currency_code: "USD", value: "5.00" },
        }],
      },
    }],
  };

  assert.equal(hasExpectedPayPalOrder(order, "XG123456ABCDEF", "5.00"), true);
  assert.equal(hasCompletedPayPalCapture(order, "XG123456ABCDEF", "5.00"), true);
  assert.equal(hasExpectedPayPalOrder(order, "OTHER", "5.00"), false);
  assert.equal(hasCompletedPayPalCapture(order, "XG123456ABCDEF", "5.01"), false);
});
