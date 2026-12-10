(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.HasakiWatcherCore = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  function parseVnd(value) {
    if (typeof value === "number") return Number.isFinite(value) ? Math.round(value) : null;
    const text = String(value ?? "").trim();
    if (!text) return null;
    const digits = text.replace(/[^0-9]/g, "");
    if (!digits) return null;
    const result = Number(digits);
    return Number.isSafeInteger(result) ? result : null;
  }

  function formatVnd(value) {
    const amount = parseVnd(value);
    return amount == null ? "—" : `${new Intl.NumberFormat("vi-VN").format(amount)} đ`;
  }

  function normalizeText(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function clamp(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, number));
  }

  function getPageType(pathname) {
    const path = String(pathname ?? "").replace(/\/+$/, "");
    if (path === "/checkout/cart") return "cart";
    if (path === "/checkout") return "checkout";
    return "other";
  }

  function shouldCheckPrice(pathname) {
    return getPageType(pathname) === "cart";
  }

  return { parseVnd, formatVnd, normalizeText, clamp, getPageType, shouldCheckPrice };
});
