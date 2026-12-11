(() => {
  const api = window.XungAPI;
  const ordersRoot = document.getElementById("ordersList");
  const refreshButton = document.getElementById("refreshOrdersButton");
  const paymentMessage = document.getElementById("ordersPaymentMessage");
  const query = new URLSearchParams(location.search);
  const vnpayReturn = query.get("vnpay");
  const paypalReturn = query.get("paypal");
  const returnedOrderNumber = query.get("order");
  let user;
  let requestId = 0;

  const statusLabels = {
    pending: "Chờ xác nhận",
    confirmed: "Đã xác nhận",
    shipping: "Đang giao hàng",
    completed: "Đã giao",
    cancelled: "Đã hủy",
  };
  const paymentLabels = {
    cod: "Thanh toán khi nhận hàng",
    bank_transfer: "Chuyển khoản",
    online: "VNPay Sandbox (thử nghiệm)",
    paypal: "PayPal Sandbox (thử nghiệm bằng USD)",
  };
  const paymentStatusLabels = {
    unpaid: "Chưa thanh toán",
    pending: "Đang xử lý thanh toán",
    paid: "Đã thanh toán",
    refunded: "Đã hoàn tiền",
    failed: "Thanh toán thất bại",
  };
  const stages = ["pending", "confirmed", "shipping", "completed"];

  function renderOrder(order) {
    const currentStage = stages.indexOf(order.status);
    const progress = order.status === "cancelled"
      ? '<p class="account-order-cancelled">Đơn hàng đã bị hủy.</p>'
      : `<ol class="account-order-progress" aria-label="Tiến độ đơn hàng">${stages.map((stage, index) => {
        const state = index < currentStage ? "done" : index === currentStage ? "current" : "";
        return `<li class="${state}"><span></span><small>${statusLabels[stage]}</small></li>`;
      }).join("")}</ol>`;
    const items = (order.items || []).map(item => `
      <li><span>${api.escapeHtml(item.name)} × ${Number(item.quantity)}</span><strong>${api.formatPrice(item.total)}</strong></li>
    `).join("");
    const date = new Date(order.createdAt);
    const displayDate = Number.isNaN(date.getTime()) ? "" : date.toLocaleString("vi-VN");
    return `
      <article class="account-order">
        <header class="account-order-header">
          <div><span class="account-order-label">Mã đơn hàng</span><strong>${api.escapeHtml(order.number)}</strong></div>
          <span class="account-order-status ${order.status === "cancelled" ? "cancelled" : ""}">${statusLabels[order.status] || api.escapeHtml(order.status)}</span>
        </header>
        <p class="account-order-date">${api.escapeHtml(displayDate)}</p>
        ${progress}
        <details class="account-order-details">
          <summary>Xem chi tiết đơn hàng</summary>
          <ul class="account-order-items">${items}</ul>
          <div class="account-order-shipping">
            <span>Người nhận: ${api.escapeHtml(order.customerName)}</span>
            <span>Điện thoại: ${api.escapeHtml(order.customerPhone)}</span>
            <span>Địa chỉ: ${api.escapeHtml(order.shippingAddress)}</span>
            <span>Thanh toán: ${paymentLabels[order.paymentMethod] || api.escapeHtml(order.paymentMethod)} (${paymentStatusLabels[order.paymentStatus] || api.escapeHtml(order.paymentStatus)})</span>
          </div>
          ${order.note ? `<p class="account-order-date">Ghi chú: ${api.escapeHtml(order.note)}</p>` : ""}
          <div class="account-order-total"><span>Tổng cộng</span><strong>${api.formatPrice(order.total)}</strong></div>
        </details>
      </article>
    `;
  }

  async function loadOrders() {
    const currentRequest = ++requestId;
    ordersRoot.setAttribute("aria-busy", "true");
    refreshButton.disabled = true;
    try {
      const orders = await api.get("/api/orders");
      if (currentRequest !== requestId) return;
      ordersRoot.innerHTML = orders.length
        ? orders.map(renderOrder).join("")
        : '<p class="account-orders-state">Chưa có đơn hàng nào.</p>';
      if (vnpayReturn) {
        const order = orders.find(item => item.number === returnedOrderNumber);
        const message = order?.paymentStatus === "paid"
          ? `VNPay Sandbox xác nhận thanh toán thành công cho đơn ${order.number}.`
          : order?.paymentStatus === "failed"
            ? `Thanh toán VNPay Sandbox cho đơn ${order.number} chưa thành công.`
            : "Chưa nhận được xác nhận thanh toán từ VNPay Sandbox. Hãy làm mới để kiểm tra trạng thái đơn hàng.";
        paymentMessage.textContent = message;
        paymentMessage.hidden = false;
        paymentMessage.classList.toggle("error", order?.paymentStatus === "failed");
      } else if (paypalReturn) {
        const order = orders.find(item => item.number === returnedOrderNumber);
        const message = paypalReturn === "cancelled"
          ? "Bạn đã hủy thanh toán PayPal Sandbox."
          : order?.paymentStatus === "paid"
            ? `PayPal Sandbox xác nhận thanh toán thành công cho đơn ${order.number}.`
            : order?.paymentStatus === "failed"
              ? `Thanh toán PayPal Sandbox cho đơn ${order.number} chưa thành công.`
              : "Chưa nhận được xác nhận thanh toán từ PayPal Sandbox. Hãy làm mới để kiểm tra trạng thái đơn hàng.";
        paymentMessage.textContent = message;
        paymentMessage.hidden = false;
        paymentMessage.classList.toggle("error", paypalReturn === "failed" || order?.paymentStatus === "failed");
      }
    } catch (error) {
      if (currentRequest !== requestId) return;
      if (error.status === 401) {
        window.location.replace("/tai-khoan?next=don-hang");
        return;
      }
      if (error.status === 403) {
        ordersRoot.innerHTML = '<p class="account-orders-state error">Bạn không có quyền xem danh sách này.</p>';
        return;
      }
      ordersRoot.innerHTML = `<p class="account-orders-state error">Không tải được đơn hàng: ${api.escapeHtml(error.message)}</p>`;
    } finally {
      if (currentRequest === requestId) {
        ordersRoot.removeAttribute("aria-busy");
        refreshButton.disabled = false;
      }
    }
  }

  refreshButton.addEventListener("click", loadOrders);

  api.get("/api/auth/me")
    .then(result => {
      user = result.user;
      if (!user) {
        window.location.replace("/tai-khoan?next=don-hang");
        return;
      }
      if (user.role === "admin") {
        window.location.replace("/quan-tri");
        return;
      }
      loadOrders();
    })
    .catch(error => {
      ordersRoot.innerHTML = `<p class="account-orders-state error">Không xác minh được phiên đăng nhập: ${api.escapeHtml(error.message)}</p>`;
      ordersRoot.removeAttribute("aria-busy");
      refreshButton.disabled = true;
    });
})();
