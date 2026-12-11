function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character]);
}

function escapeXml(value) {
  return escapeHtml(value).replace(/&#39;/g, "&apos;");
}

function productSeoData(product, siteUrl) {
  const site = new URL(siteUrl).origin;
  const canonicalUrl = new URL(`/san-pham/${encodeURIComponent(product.slug)}`, `${site}/`).href;
  const parsedImageUrl = new URL(product.image, `${site}/`);
  const imageUrl = ["http:", "https:"].includes(parsedImageUrl.protocol)
    ? parsedImageUrl.href
    : new URL("/", `${site}/`).href;
  const description = String(product.description || `${product.name} tại XUNG.`)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description,
    image: [imageUrl],
    sku: product.slug,
    brand: { "@type": "Brand", name: "XUNG" },
    offers: {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: "VND",
      price: Number(product.price).toFixed(0),
      availability: product.stockQuantity > 0
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    },
  };

  if (Number(product.reviewCount) > 0 && Number(product.ratingValue) > 0) {
    productSchema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(product.ratingValue),
      reviewCount: Number(product.reviewCount),
    };
  }

  return { site, canonicalUrl, imageUrl, description, productSchema };
}

function renderProductSeoHead(product, siteUrl) {
  const seo = productSeoData(product, siteUrl);
  const title = `${product.name} ${product.cat} | XUNG`;
  const schema = JSON.stringify(seo.productSchema).replace(/</g, "\\u003c");

  return `<title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(seo.description)}" />
    <link rel="canonical" href="${escapeHtml(seo.canonicalUrl)}" />
    <meta property="og:type" content="product" />
    <meta property="og:site_name" content="XUNG" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(seo.description)}" />
    <meta property="og:url" content="${escapeHtml(seo.canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(seo.imageUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(seo.description)}" />
    <meta name="twitter:image" content="${escapeHtml(seo.imageUrl)}" />
    <script type="application/ld+json">${schema}</script>`;
}

function renderProductContent(product, siteUrl) {
  const oldPrice = product.oldPrice && product.oldPrice > product.price
    ? `<span class="price-old">${Number(product.oldPrice).toLocaleString("vi-VN")}đ</span>`
    : "";
  const imageAlt = `${product.name} - ${product.spec}`;
  const canonicalUrl = productSeoData(product, siteUrl).canonicalUrl;
  const facebookShareUrl = new URL("https://www.facebook.com/sharer/sharer.php");
  facebookShareUrl.searchParams.set("u", canonicalUrl);

  return `<div class="detail-image"><span class="tag ${product.hot ? "hot" : ""}">${escapeHtml(product.tag)}</span><img src="${escapeHtml(product.image)}" alt="${escapeHtml(imageAlt)}"></div>
    <div class="detail-copy"><span class="card-cat">${escapeHtml(product.cat)}</span><h1>${escapeHtml(product.name)}</h1><div class="rating"><b>★</b><span>${escapeHtml(product.rating)}</span></div><p class="detail-description-copy">${escapeHtml(product.description)}</p>
      <div class="detail-price">${oldPrice}<strong>${Number(product.price).toLocaleString("vi-VN")}đ</strong></div><p class="detail-spec">${escapeHtml(product.detail)}</p>
      <p class="stock-note">Còn ${Number(product.stockQuantity)} sản phẩm</p>
      <div class="detail-actions"><button class="btn btn-primary" data-add-product="${escapeHtml(product.id)}" type="button">Thêm vào giỏ <img src="images/icons/shopping-bag.svg" alt=""></button><a class="btn btn-secondary" href="/gio-hang">Xem giỏ hàng</a><a class="btn btn-secondary" href="${escapeHtml(facebookShareUrl.href)}" target="_blank" rel="noopener noreferrer">Chia sẻ Facebook</a></div>
      <div class="detail-delivery"><img src="images/icons/truck.svg" alt=""><span>Giao hàng nhanh, miễn phí vận chuyển cho đơn hàng này.</span></div>
    </div>`;
}

module.exports = {
  escapeXml,
  productSeoData,
  renderProductContent,
  renderProductSeoHead,
};
