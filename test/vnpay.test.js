const assert = require("node:assert/strict");
const test = require("node:test");
const { buildVnpayPaymentUrl, verifyVnpayResponse } = require("../lib/vnpay");

const config = {
  tmnCode: "DEMOV210",
  hashSecret: "sandbox-secret-for-test",
  returnUrl: "http://localhost:3000/api/payment/vnpay/return",
};

test("builds a signed sandbox payment URL with VNPay-selected payment methods", () => {
  const paymentUrl = buildVnpayPaymentUrl({
    ...config,
    orderReference: "XUNG20261209123456ABCDEF",
    amount: 125000,
    ipAddress: "127.0.0.1",
    now: new Date("2026-12-09T05:00:00.000Z"),
  });
  const url = new URL(paymentUrl);
  const params = Object.fromEntries(url.searchParams.entries());

  assert.equal(url.origin, "https://sandbox.vnpayment.vn");
  assert.equal(url.pathname, "/paymentv2/vpcpay.html");
  assert.equal(params.vnp_BankCode, undefined);
  assert.equal(params.vnp_Amount, "12500000");
  assert.equal(params.vnp_CreateDate, "20261209120000");
  assert.equal(params.vnp_ExpireDate, "20261209121500");
  assert.equal(verifyVnpayResponse(params, config), true);

  params.vnp_Amount = "1";
  assert.equal(verifyVnpayResponse(params, config), false);
});

test("rejects payment URLs with invalid order references or fractional amounts", () => {
  assert.throws(() => buildVnpayPaymentUrl({
    ...config,
    orderReference: "XUNG-ORDER-1",
    amount: 125000,
    ipAddress: "127.0.0.1",
  }), /Mã đơn hàng không hợp lệ/);
  assert.throws(() => buildVnpayPaymentUrl({
    ...config,
    orderReference: "XUNGORDER1",
    amount: 125000.5,
    ipAddress: "127.0.0.1",
  }), /Số tiền đơn hàng không hợp lệ/);
});
