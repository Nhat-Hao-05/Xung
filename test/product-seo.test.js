const assert = require("node:assert/strict");
const test = require("node:test");
const {
  productSeoData,
  renderProductContent,
  renderProductSeoHead,
} = require("../lib/product-seo");

const product = {
  id: "blade-16",
  slug: "blade-16",
  name: "XUNG Blade 16",
  cat: "Laptop",
  spec: "Core i7 · RTX 4060",
  description: "Laptop gaming hiệu năng cao.",
  detail: "Màn hình 165Hz.",
  image: "images/products/blade-16.png",
  tag: "MỚI",
  price: 32990000,
  oldPrice: 36990000,
  stockQuantity: 3,
  ratingValue: 4.9,
  reviewCount: 128,
  rating: "4,9 · 128 đánh giá",
  hot: true,
};

test("generates canonical product metadata and schema from product data", () => {
  const seo = productSeoData(product, "https://shop.example");
  const head = renderProductSeoHead(product, "https://shop.example");

  assert.equal(seo.canonicalUrl, "https://shop.example/san-pham/blade-16");
  assert.equal(seo.imageUrl, "https://shop.example/images/products/blade-16.png");
  assert.equal(seo.productSchema.offers.priceCurrency, "VND");
  assert.equal(seo.productSchema.aggregateRating.reviewCount, 128);
  assert.match(head, /rel="canonical"/);
  assert.match(head, /property="og:image"/);
  assert.match(head, /application\/ld\+json/);
});

test("escapes product content inserted into server-rendered HTML", () => {
  const unsafeProduct = { ...product, name: '<img src=x onerror="alert(1)">' };

  assert.doesNotMatch(renderProductSeoHead(unsafeProduct, "https://shop.example"), /<img src=x/);
  assert.doesNotMatch(renderProductContent(unsafeProduct, "https://shop.example"), /<img src=x/);
});

test("renders a Facebook share link for the canonical product URL", () => {
  const content = renderProductContent(product, "https://shop.example");
  assert.match(content, /Chia sẻ Facebook/);
  assert.match(content, /facebook\.com\/sharer\/sharer\.php/);
  assert.match(content, /shop\.example%2Fsan-pham%2Fblade-16/);
});
