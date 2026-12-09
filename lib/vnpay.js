const crypto = require("node:crypto");

const VNPAY_SANDBOX_URL = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";

function encode(value) {
  return encodeURIComponent(String(value)).replace(/%20/g, "+");
}

function serializeVnpayParams(params) {
  return Object.keys(params)
    .filter(key => params[key] !== undefined && params[key] !== null && String(params[key]) !== "")
    .sort()
    .map(key => `${encode(key)}=${encode(params[key])}`)
    .join("&");
}

function signVnpayParams(params, hashSecret) {
  return crypto.createHmac("sha512", hashSecret)
    .update(serializeVnpayParams(params), "utf8")
    .digest("hex");
}

function formatVnpayDate(date) {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000)
    .toISOString()
    .replace(/[-:TZ.]/g, "")
    .slice(0, 14);
}

function buildVnpayPaymentUrl({
  tmnCode,
  hashSecret,
  returnUrl,
  orderReference,
  amount,
  ipAddress,
  now = new Date(),
}) {
  if (!tmnCode || !hashSecret || !returnUrl) {
    throw Object.assign(new Error("Chưa cấu hình thông tin merchant VNPay Sandbox trong file .env."), { status: 503 });
  }
  if (!/^[A-Za-z0-9]{1,100}$/.test(orderReference)) {
    throw Object.assign(new Error("Mã đơn hàng không hợp lệ để gửi sang VNPay."), { status: 400 });
  }
  const amountInVnd = Number(amount);
  const amountForVnpay = amountInVnd * 100;
  if (!Number.isSafeInteger(amountInVnd) || amountInVnd < 1 ||
      !Number.isSafeInteger(amountForVnpay) || String(amountForVnpay).length > 12) {
    throw Object.assign(new Error("Số tiền đơn hàng không hợp lệ để thanh toán qua VNPay."), { status: 400 });
  }
  let parsedReturnUrl;
  try {
    parsedReturnUrl = new URL(returnUrl);
  } catch {
    throw Object.assign(new Error("VNPAY_RETURN_URL trong file .env không hợp lệ."), { status: 503 });
  }
  if (!["http:", "https:"].includes(parsedReturnUrl.protocol)) {
    throw Object.assign(new Error("VNPAY_RETURN_URL phải bắt đầu bằng http:// hoặc https://."), { status: 503 });
  }

  const createdAt = new Date(now);
  const expiresAt = new Date(createdAt.getTime() + 15 * 60 * 1000);
  const params = {
    vnp_Amount: String(amountForVnpay),
    vnp_Command: "pay",
    vnp_CreateDate: formatVnpayDate(createdAt),
    vnp_CurrCode: "VND",
    vnp_ExpireDate: formatVnpayDate(expiresAt),
    vnp_IpAddr: String(ipAddress || "127.0.0.1").slice(0, 45),
    vnp_Locale: "vn",
    vnp_OrderInfo: `Thanh toan don hang ${orderReference}`,
    vnp_OrderType: "other",
    vnp_ReturnUrl: parsedReturnUrl.toString(),
    vnp_TmnCode: tmnCode,
    vnp_TxnRef: orderReference,
    vnp_Version: "2.1.0",
  };
  const secureHash = signVnpayParams(params, hashSecret);
  return `${VNPAY_SANDBOX_URL}?${serializeVnpayParams(params)}&vnp_SecureHash=${secureHash}`;
}

function verifyVnpayResponse(params, { tmnCode, hashSecret }) {
  if (!params || !tmnCode || !hashSecret || params.vnp_TmnCode !== tmnCode) return false;
  const suppliedHash = params.vnp_SecureHash;
  if (typeof suppliedHash !== "string" || !/^[a-f\d]{128}$/i.test(suppliedHash)) return false;
  const signedParams = Object.fromEntries(
    Object.entries(params).filter(([key]) => key !== "vnp_SecureHash" && key !== "vnp_SecureHashType")
  );
  const expectedHash = signVnpayParams(signedParams, hashSecret);
  return crypto.timingSafeEqual(Buffer.from(expectedHash, "hex"), Buffer.from(suppliedHash, "hex"));
}

module.exports = {
  buildVnpayPaymentUrl,
  verifyVnpayResponse,
};
