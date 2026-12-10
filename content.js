(() => {
  "use strict";

  if (window.top !== window || window.__HASAKI_PRICE_WATCHER__) return;
  window.__HASAKI_PRICE_WATCHER__ = true;

  const Core = window.HasakiWatcherCore;
  const EXTENSION_VERSION = "1.4.0";
  const STORAGE_KEY = "hasakiPriceWatcher.settings.v1";
  const RUNTIME_KEY = "hasakiPriceWatcher.runtime.v1";
  const defaults = {
    targetPrice: "",
    refreshSeconds: 1,
    buttonAttempts: 5,
    autoSubmit: true,
    acknowledged: false,
    armed: false
  };

  let settings = loadJson(STORAGE_KEY, defaults);
  let runtime = loadJson(RUNTIME_KEY, {
    phase: "idle",
    armedAt: 0,
    lastSeenPrice: null,
    clicks: 0
  });
  let timer = null;
  let countdownTimer = null;
  let processing = false;
  let observedPrice = null;
  let observedSince = 0;

  function loadJson(key, fallback) {
    try {
      return { ...fallback, ...JSON.parse(localStorage.getItem(key) || "{}") };
    } catch {
      return { ...fallback };
    }
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }

  function saveRuntime() {
    localStorage.setItem(RUNTIME_KEY, JSON.stringify(runtime));
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
  }

  function isDisabled(element) {
    return Boolean(
      element.disabled ||
      element.getAttribute("aria-disabled") === "true" ||
      element.classList.contains("disabled") ||
      getComputedStyle(element).pointerEvents === "none"
    );
  }

  function elementText(element) {
    return String(element?.innerText || element?.textContent || element?.value || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function extractPriceFromText(text) {
    const matches = [...String(text).matchAll(/(\d{1,3}(?:[.\s,]\d{3})+|\d+)\s*(?:₫|đ|VND)/gi)];
    if (!matches.length) return null;
    return Core.parseVnd(matches[matches.length - 1][0]);
  }

  function findPriceNearLabel(labels) {
    const normalizedLabels = labels.map(Core.normalizeText);
    const nodes = [...document.querySelectorAll("body *")].filter((element) => {
      if (!isVisible(element)) return false;
      const own = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent)
        .join(" ");
      const text = Core.normalizeText(own);
      return text && normalizedLabels.some((label) => text.includes(label));
    });

    const candidates = [];
    for (const labelNode of nodes) {
      let current = labelNode;
      for (let depth = 0; current && depth < 4; depth += 1, current = current.parentElement) {
        const price = extractPriceFromText(elementText(current));
        if (price != null) {
          const rect = current.getBoundingClientRect();
          candidates.push({ price, depth, area: rect.width * rect.height });
          break;
        }
      }
    }

    candidates.sort((a, b) => a.depth - b.depth || a.area - b.area);
    return candidates[0]?.price ?? null;
  }

  function findCurrentTotal() {
    const checkout = location.pathname.replace(/\/+$/, "") === "/checkout";
    const labels = checkout ? ["Thành tiền (Đã VAT)", "Tổng tiền"] : ["Tổng cộng", "Thành tiền"];
    const primary = findPriceNearLabel(labels);
    if (primary != null) return primary;

    const text = document.body?.innerText || "";
    const normalizedPage = Core.normalizeText(text);
    for (const label of labels) {
      const index = normalizedPage.lastIndexOf(Core.normalizeText(label));
      if (index >= 0) {
        const price = extractPriceFromText(text.slice(index, index + 180));
        if (price != null) return price;
      }
    }
    return null;
  }

  function findButton(label, preferBottom = false) {
    const wanted = Core.normalizeText(label);
    const candidates = [...document.querySelectorAll("button, a, input[type='button'], input[type='submit'], [role='button']")]
      .filter((element) => isVisible(element) && !isDisabled(element))
      .filter((element) => Core.normalizeText(elementText(element)) === wanted)
      .map((element) => ({ element, rect: element.getBoundingClientRect() }));

    candidates.sort((a, b) => {
      if (preferBottom) return b.rect.top - a.rect.top || b.rect.width - a.rect.width;
      return b.rect.width - a.rect.width || a.rect.top - b.rect.top;
    });
    return candidates[0]?.element ?? null;
  }

  function getPageType() {
    return Core.getPageType(location.pathname);
  }

  function setStatus(message, tone = "neutral") {
    const status = document.querySelector("#hpw-status");
    if (!status) return;
    status.textContent = message;
    status.dataset.tone = tone;
  }

  function updateSeenPrice(price) {
    runtime.lastSeenPrice = price;
    saveRuntime();
    const seen = document.querySelector("#hpw-seen-price");
    if (seen) seen.textContent = Core.formatVnd(price);
  }

  function stopTimers() {
    clearTimeout(timer);
    clearInterval(countdownTimer);
    timer = null;
    countdownTimer = null;
  }

  function disarm(message = "Đã dừng.", tone = "neutral") {
    stopTimers();
    settings.armed = false;
    runtime.phase = "idle";
    saveSettings();
    saveRuntime();
    syncControls();
    setStatus(message, tone);
  }

  function scheduleReload() {
    stopTimers();
    const seconds = Core.clamp(settings.refreshSeconds, 1, 60, 1);
    const endAt = Date.now() + seconds * 1000;
    const renderCountdown = () => {
      const remaining = Math.max(0, endAt - Date.now());
      setStatus(`Chưa đúng giá. Refresh sau ${(remaining / 1000).toFixed(1)} giây…`, "waiting");
    };
    renderCountdown();
    countdownTimer = setInterval(renderCountdown, 100);
    timer = setTimeout(() => location.reload(), seconds * 1000);
  }

  async function clickWithRetries(element, label, maxAttempts) {
    const initialUrl = location.href;
    const attempts = Core.clamp(maxAttempts, 1, 5, 1);
    for (let index = 0; index < attempts; index += 1) {
      if (!settings.armed || !document.contains(element) || !isVisible(element) || isDisabled(element)) break;
      runtime.clicks += 1;
      saveRuntime();
      element.scrollIntoView({ block: "center", behavior: "auto" });
      element.focus({ preventScroll: true });
      element.click();
      setStatus(`Đã bấm “${label}” lần ${index + 1}/${attempts}. Đang chờ trang phản hồi…`, "matched");
      await new Promise((resolve) => setTimeout(resolve, 350));
      if (location.href !== initialUrl || !document.contains(element) || isDisabled(element)) break;
    }
  }

  function scheduleActionRetry(message, delay = 300) {
    stopTimers();
    setStatus(message, "matched");
    timer = setTimeout(() => {
      timer = null;
      processPage();
    }, delay);
  }

  function looksLikeOrderSuccess() {
    const text = Core.normalizeText(document.body?.innerText || "");
    return (
      text.includes("dat hang thanh cong") ||
      text.includes("cam on ban da dat hang") ||
      text.includes("don hang cua ban da duoc tiep nhan")
    );
  }

  async function processPage() {
    if (processing || !settings.armed) return;
    processing = true;
    try {
      const pageType = getPageType();
      if (pageType === "other") {
        if (runtime.phase === "submitting" || looksLikeOrderSuccess()) {
          disarm("Hasaki đã chuyển khỏi checkout; vòng spam đã dừng.", "matched");
        } else {
          setStatus("Hãy mở trang Giỏ hàng hoặc Checkout của Hasaki.", "waiting");
        }
        return;
      }

      if (runtime.phase === "submitting" && looksLikeOrderSuccess()) {
        disarm("Hasaki báo đặt hàng thành công; vòng spam đã dừng.", "matched");
        return;
      }

      // Giá mục tiêu chỉ dùng ở giỏ hàng. Khi đã sang checkout, tổng tiền có thể
      // thay đổi vì phí vận chuyển; bỏ qua toàn bộ giá và chỉ chờ/spam nút đặt hàng.
      if (pageType === "checkout") {
        const seenLabel = document.querySelector(".hpw-price-row span");
        const seenValue = document.querySelector("#hpw-seen-price");
        if (seenLabel) seenLabel.textContent = "Giá tại checkout";
        if (seenValue) seenValue.textContent = "BỎ QUA";
        if (!settings.autoSubmit) {
          disarm("Đã vào checkout. Bạn có thể tự bấm “Đặt hàng”.", "matched");
          return;
        }
        if (!settings.acknowledged) {
          disarm("Chưa xác nhận cho phép tạo đơn thật.", "error");
          return;
        }

        const button = findButton("Đặt hàng", true);
        if (!button) {
          setStatus("Đã vào checkout; bỏ qua giá và đang chờ nút “Đặt hàng”…", "waiting");
          timer = setTimeout(() => {
            timer = null;
            processPage();
          }, 200);
          return;
        }

        runtime.phase = "submitting";
        saveRuntime();
        setStatus("Đã vào checkout; bỏ qua giá và đang spam nút “Đặt hàng”…", "matched");
        await clickWithRetries(button, "Đặt hàng", settings.buttonAttempts);
        if (!settings.armed) return;
        if (getPageType() !== "checkout" || looksLikeOrderSuccess()) {
          disarm("Hasaki đã chuyển trang hoặc báo thành công; vòng spam đã dừng.", "matched");
          return;
        }
        scheduleActionRetry(
          `Chưa có xác nhận thành công; tiếp tục tìm và spam “Đặt hàng” (đã click ${runtime.clicks} lần)…`,
          250
        );
        return;
      }

      // Bất biến quan trọng: chỉ nhánh cart này mới được phép đọc/so giá.
      const target = Core.parseVnd(settings.targetPrice);
      if (!target) {
        disarm("Giá mục tiêu tại giỏ chưa hợp lệ.", "error");
        return;
      }

      const price = findCurrentTotal();
      updateSeenPrice(price);
      if (price == null) {
        setStatus("Chưa đọc được tổng tiền; đang chờ trang tải…", "waiting");
        timer = setTimeout(() => {
          timer = null;
          processPage();
        }, 300);
        return;
      }

      if (price !== observedPrice) {
        observedPrice = price;
        observedSince = Date.now();
      }

      if (price !== target) {
        const cartReady = Boolean(findButton("Tiến hành đặt hàng"));
        const stableFor = Date.now() - observedSince;
        if (!cartReady || stableFor < 500) {
          const reason = !cartReady ? "giao diện/nút chưa tải xong" : "giá chưa ổn định";
          setStatus(
            `Đang thấy ${Core.formatVnd(price)} nhưng ${reason}; chưa reload để tránh F5 quá sớm…`,
            "waiting"
          );
          timer = setTimeout(() => {
            timer = null;
            processPage();
          }, 200);
          return;
        }
        runtime.phase = "watching";
        saveRuntime();
        scheduleReload();
        return;
      }

      stopTimers();
      if (pageType === "cart") {
        runtime.phase = "opening-checkout";
        saveRuntime();
        setStatus(`Đúng giá ${Core.formatVnd(price)}! Đang mở checkout…`, "matched");
        const button = findButton("Tiến hành đặt hàng");
        if (!button) {
          setStatus("Đúng giá nhưng chưa thấy nút “Tiến hành đặt hàng”; đang chờ…", "waiting");
          timer = setTimeout(() => {
            timer = null;
            processPage();
          }, 200);
          return;
        }
        await clickWithRetries(button, "Tiến hành đặt hàng", settings.buttonAttempts);
        if (settings.armed && getPageType() === "cart") {
          scheduleActionRetry(
            `Trang chưa chuyển; tiếp tục tìm và bấm “Tiến hành đặt hàng” (đã click ${runtime.clicks} lần)…`,
            250
          );
        }
        return;
      }

    } finally {
      processing = false;
    }
  }

  function readControls() {
    const price = Core.parseVnd(document.querySelector("#hpw-target")?.value);
    settings.targetPrice = price ? String(price) : "";
    settings.refreshSeconds = Core.clamp(document.querySelector("#hpw-interval")?.value, 1, 60, 1);
    settings.buttonAttempts = Core.clamp(document.querySelector("#hpw-attempts")?.value, 1, 5, 1);
    settings.autoSubmit = Boolean(document.querySelector("#hpw-auto-submit")?.checked);
    settings.acknowledged = Boolean(document.querySelector("#hpw-ack")?.checked);
  }

  function syncControls() {
    const start = document.querySelector("#hpw-start");
    if (start) start.textContent = settings.armed ? "Đang canh…" : "Bắt đầu canh giá";
    if (start) start.disabled = settings.armed;
    const stop = document.querySelector("#hpw-stop");
    if (stop) stop.disabled = !settings.armed;
  }

  function buildPanel() {
    const panel = document.createElement("section");
    panel.id = "hasaki-price-watcher";
    panel.innerHTML = `
      <button id="hpw-collapse" type="button" aria-label="Thu gọn">−</button>
      <div class="hpw-title"><span>H</span><div><strong>Hasaki Price Watcher <em>v${EXTENSION_VERSION}</em></strong><small>Checkout: tuyệt đối không so giá</small></div></div>
      <div id="hpw-body">
        <label>Giá mục tiêu tại giỏ (VND)<input id="hpw-target" inputmode="numeric" placeholder="Ví dụ: 9000"></label>
        <div class="hpw-grid">
          <label>Refresh (giây)<input id="hpw-interval" type="number" min="1" max="60" step="0.5"></label>
          <label>Click mỗi nhịp<input id="hpw-attempts" type="number" min="1" max="5" step="1"></label>
        </div>
        <label class="hpw-check"><input id="hpw-auto-submit" type="checkbox"> Tự bấm “Đặt hàng” ở checkout</label>
        <label class="hpw-check hpw-warning"><input id="hpw-ack" type="checkbox"> Tôi hiểu thao tác này có thể tạo đơn thật</label>
        <div class="hpw-price-row"><span>${getPageType() === "checkout" ? "Giá tại checkout" : "Giá giỏ đang thấy"}</span><strong id="hpw-seen-price">${getPageType() === "checkout" ? "BỎ QUA" : Core.formatVnd(runtime.lastSeenPrice)}</strong></div>
        <div id="hpw-status" data-tone="neutral">${getPageType() === "checkout" ? "CHECKOUT MODE: chỉ spam nút Đặt hàng, không kiểm tra giá." : "Nhập giá rồi bấm bắt đầu."}</div>
        <div class="hpw-actions"><button id="hpw-start" type="button">Bắt đầu canh giá</button><button id="hpw-stop" type="button">Dừng</button></div>
        <p class="hpw-note">Giá chỉ được so tại /checkout/cart. Sang /checkout thì mọi mức giá và phí ship đều bị bỏ qua.</p>
      </div>`;
    document.documentElement.appendChild(panel);

    panel.querySelector("#hpw-target").value = settings.targetPrice;
    panel.querySelector("#hpw-interval").value = settings.refreshSeconds;
    panel.querySelector("#hpw-attempts").value = settings.buttonAttempts;
    panel.querySelector("#hpw-auto-submit").checked = settings.autoSubmit;
    panel.querySelector("#hpw-ack").checked = settings.acknowledged;

    panel.querySelector("#hpw-collapse").addEventListener("click", () => {
      panel.classList.toggle("is-collapsed");
      panel.querySelector("#hpw-collapse").textContent = panel.classList.contains("is-collapsed") ? "+" : "−";
    });

    panel.querySelector("#hpw-start").addEventListener("click", () => {
      readControls();
      const target = Core.parseVnd(settings.targetPrice);
      if (!target) {
        setStatus("Hãy nhập giá mục tiêu hợp lệ.", "error");
        return;
      }
      if (settings.autoSubmit && !settings.acknowledged) {
        setStatus("Hãy tích xác nhận tạo đơn thật trước khi bắt đầu.", "error");
        return;
      }
      settings.armed = true;
      runtime.phase = "watching";
      runtime.armedAt = Date.now();
      runtime.clicks = 0;
      saveSettings();
      saveRuntime();
      syncControls();
      setStatus("Đang đọc tổng tiền…", "waiting");
      processPage();
    });

    panel.querySelector("#hpw-stop").addEventListener("click", () => disarm());
    panel.querySelectorAll("input").forEach((input) => {
      input.addEventListener("change", () => {
        if (!settings.armed) {
          readControls();
          saveSettings();
        }
      });
    });
    syncControls();
  }

  function boot() {
    buildPanel();
    const observer = new MutationObserver(() => {
      if (settings.armed && !processing && !timer) processPage();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    if (settings.armed) {
      setStatus("Khôi phục phiên canh giá…", "waiting");
      processPage();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
