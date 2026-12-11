const CART_STORAGE_KEY = "crumb_cart_v1";
const SESSION_STORAGE_KEY = "ac_session";
const LEGACY_SESSION_STORAGE_KEY = "crumb_session_v1";

/* Built-in copy of the menu: used for the hero pictures, and as a fallback
   if the server cannot be reached. The live menu (prices, stock, hidden
   items) comes from api/menu.php when the page loads (FR-01.1, FR-01.3). */
const FALLBACK_MENU = [
  {
    id: "pastry-croissant",
    name: "Classic Butter Croissant",
    category: "Pastries",
    price: 4.5,
    stock: 14,
    description: "Flaky, laminated cultured-butter layers baked golden every morning.",
    image: "assets/images/classic_butter_croissant.jpg"
  },
  {
    id: "pastry-pain-chocolat",
    name: "Pain au Chocolat",
    category: "Pastries",
    price: 5.2,
    stock: 4,
    description: "Crisp pastry folded around two batons of dark couverture chocolate.",
    image: "assets/images/pain_au_chocolat.jpg"
  },
  {
    id: "beverage-iced-latte",
    name: "House Iced Latte",
    category: "Beverages",
    price: 5.5,
    stock: 20,
    description: "Double espresso poured over cold milk and ice.",
    image: "assets/images/house_iced_latte.jpg"
  },
  {
    id: "beverage-matcha-cloud",
    name: "Ceremonial Matcha Latte",
    category: "Beverages",
    price: 6.2,
    stock: 3,
    description: "Whisked green tea over chilled oat or dairy milk.",
    image: "assets/images/ceremonial_matcha_latte.jpg"
  },
  {
    id: "seasonal-spiced-brioche",
    name: "Cinnamon Spiced Brioche",
    category: "Seasonal",
    price: 6.0,
    stock: 8,
    description: "Tender brioche swirl glazed with warm cinnamon and vanilla bean.",
    image: "assets/images/cinnamon_spiced_brioche.jpg"
  },
  {
    id: "seasonal-berry-danish",
    name: "Wild Berry Custard Danish",
    category: "Seasonal",
    price: 5.8,
    stock: 0,
    description: "Crisp puff pastry filled with pastry cream and glazed berries.",
    image: "assets/images/wild_berry_custard_danish.jpg"
  },
  {
    id: "pastry-almond-frangipane-bostock",
    name: "Almond Frangipane Bostock",
    category: "Pastries",
    price: 11.5,
    stock: 10,
    description: "Twice-baked brioche soaked in orange blossom syrup, topped with roasted almond cream and flaked almonds.",
    image: "assets/images/almond_frangipane_bostock.jpg"
  },
  {
    id: "pastry-cardamom-sugar-knot",
    name: "Cardamom Sugar Knot",
    category: "Pastries",
    price: 9.8,
    stock: 10,
    description: "Hand-twisted laminated dough woven with freshly ground green cardamom, cultured butter, and pearl sugar.",
    image: "assets/images/cardamom_sugar_knot.jpg"
  },
  {
    id: "pastry-brown-butter-financier",
    name: "Brown Butter Financier",
    category: "Pastries",
    price: 7.5,
    stock: 10,
    description: "Crisp-edged French almond cake baked with nutty browned butter and a hint of vanilla bean.",
    image: "assets/images/brown_butter_financier.jpg"
  },
  {
    id: "beverage-yuzu-honey-sparkling-tonic",
    name: "Yuzu Honey Sparkling Tonic",
    category: "Beverages",
    price: 12.0,
    stock: 10,
    description: "Bright Japanese yuzu citrus and wildflower honey topped with chilled sparkling water and a sprig of rosemary.",
    image: "assets/images/yuzu_honey_sparkling_tonic.jpg"
  },
  {
    id: "beverage-salted-caramel-oat-flat-white",
    name: "Salted Caramel Oat Flat White",
    category: "Beverages",
    price: 13.5,
    stock: 10,
    description: "Velvety double ristretto poured over steamed oat milk with house-made sea salt caramel drizzle.",
    image: "assets/images/salted_caramel_oat_flat_white.jpg"
  },
  {
    id: "beverage-roasted-hojicha-latte",
    name: "Roasted Hojicha Latte",
    category: "Beverages",
    price: 13.0,
    stock: 10,
    description: "Charcoal-roasted Kyoto green tea whisked with creamy milk for a warm, nutty, low-caffeine finish.",
    image: "assets/images/roasted_hojicha_latte.jpg"
  },
  {
    id: "seasonal-pistachio-raspberry-croissant",
    name: "Pistachio Raspberry Croissant",
    category: "Seasonal",
    price: 14.9,
    stock: 10,
    description: "Flaky croissant filled with Sicilian pistachio praline cream and tart raspberry compote, dusted with crushed pistachios.",
    image: "assets/images/pistachio_raspberry_croissant.jpg"
  },
  {
    id: "seasonal-earl-grey-bergamot-tart",
    name: "Earl Grey Bergamot Tart",
    category: "Seasonal",
    price: 14.5,
    stock: 10,
    description: "Crisp pâte sucrée shell filled with silky Earl Grey-infused dark chocolate ganache and candied citrus peel.",
    image: "assets/images/earl_grey_bergamot_tart.jpg"
  },
  {
    id: "seasonal-pandan-kaya-cruffin",
    name: "Pandan Kaya Cruffin",
    category: "Seasonal",
    price: 12.5,
    stock: 10,
    description: "Laminated muffin-shaped pastry rolled in caster sugar and filled with fragrant pandan coconut custard.",
    image: "assets/images/pandan_kaya_cruffin.jpg"
  }
];

let MENU_ITEMS = FALLBACK_MENU.map((item) => ({ ...item }));

const HERO_SLIDE_IDS = new Set([
  "pastry-croissant",
  "pastry-pain-chocolat",
  "beverage-iced-latte",
  "beverage-matcha-cloud",
  "seasonal-spiced-brioche",
  "seasonal-berry-danish",
  "seasonal-pistachio-raspberry-croissant",
  "seasonal-pandan-kaya-cruffin"
]);

const state = {
  category: "All",
  search: "",
  sort: "featured",
  quantities: {}
};

let quickViewReturnFocus = null;

function initializeHeroCarousel() {
  const showcase = document.getElementById("heroShowcase");
  const image = document.getElementById("heroShowcaseImage");
  if (!showcase) return;
  const dots = document.getElementById("heroShowcaseDots");
  if (!image || !dots) return;

  const slides = FALLBACK_MENU.filter((item) => HERO_SLIDE_IDS.has(item.id)).map((item) => ({
    name: item.name,
    image: item.image
  }));
  let activeIndex = 0;
  let changeTimer;
  let autoSlideTimer;
  let manuallyPaused = false;
  let pointerStart = null;

  const stopAutoAdvance = () => {
    clearInterval(autoSlideTimer);
    autoSlideTimer = null;
  };
  const startAutoAdvance = () => {
    stopAutoAdvance();
    if (manuallyPaused || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    autoSlideTimer = setInterval(() => showSlide(activeIndex + 1, false), 4500);
  };

  const updateDots = () => {
    dots.querySelectorAll("button").forEach((dot, index) => {
      const active = index === activeIndex;
      dot.classList.toggle("is-active", active);
      dot.setAttribute("aria-pressed", String(active));
    });
  };

  const showSlide = (requestedIndex, manual = true) => {
    if (manual) {
      manuallyPaused = true;
      stopAutoAdvance();
    }
    const nextIndex = (requestedIndex + slides.length) % slides.length;
    if (nextIndex === activeIndex) return;
    activeIndex = nextIndex;
    const slide = slides[activeIndex];
    showcase.classList.add("is-changing");
    updateDots();
    clearTimeout(changeTimer);
    changeTimer = setTimeout(() => {
      image.src = slide.image;
      image.alt = slide.name;
      showcase.dataset.activeSlide = String(activeIndex);
      showcase.classList.remove("is-changing");
    }, 100);
  };

  slides.forEach((slide, index) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "editorial-hero-dot";
    dot.setAttribute("aria-label", `Show ${slide.name}`);
    dot.setAttribute("aria-pressed", "false");
    dot.addEventListener("click", () => showSlide(index));
    dots.appendChild(dot);
  });
  updateDots();

  showcase.querySelectorAll("[data-hero-step]").forEach((button) => {
    button.addEventListener("click", () => {
      showSlide(activeIndex + Number(button.dataset.heroStep));
    });
  });

  showcase.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      showSlide(activeIndex + (event.key === "ArrowRight" ? 1 : -1));
    }
  });

  showcase.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.target.closest("button")) return;
    pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    showcase.setPointerCapture(event.pointerId);
  });
  showcase.addEventListener("pointerup", (event) => {
    if (!pointerStart || event.pointerId !== pointerStart.id) return;
    const deltaX = event.clientX - pointerStart.x;
    const deltaY = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.abs(deltaX) < 40 || Math.abs(deltaX) < Math.abs(deltaY) * 1.2) return;
    showSlide(activeIndex + (deltaX < 0 ? 1 : -1));
  });
  showcase.addEventListener("pointercancel", () => {
    pointerStart = null;
  });

  showcase.addEventListener("mouseenter", stopAutoAdvance);
  showcase.addEventListener("mouseleave", startAutoAdvance);
  showcase.addEventListener("focusin", stopAutoAdvance);
  showcase.addEventListener("focusout", (event) => {
    if (!showcase.contains(event.relatedTarget)) startAutoAdvance();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopAutoAdvance();
    else startAutoAdvance();
  });
  startAutoAdvance();
}

function getSelectedQty(item) {
  if (item.stock <= 0) return 0;
  const current = state.quantities[item.id] ?? 1;
  return Math.max(1, Math.min(current, item.stock));
}

function setSelectedQty(itemId, nextQty, maxStock) {
  if (maxStock <= 0) {
    state.quantities[itemId] = 0;
    return;
  }
  state.quantities[itemId] = Math.max(1, Math.min(nextQty, maxStock));
}

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  updateCartBadge(cart);
  animateCartBadge();
}

function updateCartBadge(cart = loadCart()) {
  const badge = document.getElementById("navCartCount");
  if (!badge) return;
  const totalQty = cart.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  badge.textContent = String(totalQty);
}

function animateCartBadge() {
  const badge = document.getElementById("navCartCount");
  if (!badge || typeof badge.animate !== "function") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  badge.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.35)" },
      { transform: "scale(1)" }
    ],
    { duration: 360, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" }
  );
}

function syncNavbarAuthState() {
  const loginLink = document.getElementById("navLoginLink");
  const profileLink = document.getElementById("navProfileLink");
  const logoutBtn = document.getElementById("navLogoutBtn");
  if (!loginLink && !profileLink && !logoutBtn) return;

  let session = null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    const legacy = localStorage.getItem(LEGACY_SESSION_STORAGE_KEY);
    session = raw ? JSON.parse(raw) : legacy ? JSON.parse(legacy) : null;
  } catch {
    session = null;
  }

  const isLoggedIn = Boolean(session && (session.loggedIn || session.user || session.email || session.role));
  const isCustomer = isLoggedIn && (!session.role || session.role === "customer");
  if (loginLink) loginLink.classList.toggle("d-none", isLoggedIn);
  if (profileLink) {
    profileLink.href = isCustomer ? "member_dashboard.html" : "admin_dashboard.html";
    profileLink.textContent = isCustomer ? "Profile" : "Dashboard";
    profileLink.classList.toggle("d-none", !isLoggedIn);
  }
  if (logoutBtn) logoutBtn.classList.toggle("d-none", !isLoggedIn);

  if (document.getElementById("navCartCount")) updateCartBadge();
}

function formatPrice(amount) {
  return `RM ${Number(amount).toFixed(2)}`;
}

function getStockBadge(stock) {
  if (stock <= 0) {
    return `<span class="stock-badge badge-soldout">Sold Out</span>`;
  }
  if (stock <= 5) {
    return `<span class="stock-badge badge-low">Low Stock (${stock} left)</span>`;
  }
  return `<span class="stock-badge badge-available">Available</span>`;
}

function renderQuickView(item) {
  const content = document.getElementById("quickViewContent");
  if (!content) return;

  const isSoldOut = item.stock <= 0;
  const qty = getSelectedQty(item);

  content.innerHTML = `
    <div class="quick-view-img-wrap">
      <img src="${item.image}" alt="${item.name}" class="quick-view-img" loading="lazy">
    </div>
    <div class="quick-view-details">
      <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
        <span class="small fw-semibold" style="color: var(--color-text-muted);">${item.category}</span>
        ${getStockBadge(item.stock)}
      </div>
      <h2 id="quickViewTitle" class="h3 mb-2">${item.name}</h2>
      <p class="mb-3" style="color: var(--color-text-muted);">${item.description}</p>
      <div class="quick-view-actions">
        <span class="fw-bold fs-5">${formatPrice(item.price)}</span>
        <div class="d-flex align-items-center gap-2 ms-auto">
          <div class="qty-stepper" aria-label="Quantity for ${item.name}">
            <button type="button" class="quick-view-qty-dec" aria-label="Decrease quantity" ${isSoldOut || qty <= 1 ? "disabled" : ""}>&minus;</button>
            <input type="text" value="${qty}" readonly aria-label="Selected quantity">
            <button type="button" class="quick-view-qty-inc" aria-label="Increase quantity" ${isSoldOut || qty >= item.stock ? "disabled" : ""}>+</button>
          </div>
          <button type="button" class="btn-brand quick-view-add" data-id="${item.id}" ${isSoldOut ? "disabled" : ""}>
            ${isSoldOut ? "Sold Out" : "Add to Cart"}
          </button>
        </div>
      </div>
    </div>
  `;
}

function openQuickView(itemId) {
  const item = MENU_ITEMS.find((entry) => entry.id === itemId);
  const modal = document.getElementById("quickViewModal");
  if (!item || !modal) return;

  quickViewReturnFocus = document.activeElement;
  modal.dataset.itemId = item.id;
  renderQuickView(item);
  modal.hidden = false;
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("quick-view-open");
  modal.querySelector(".quick-view-close").focus();
}

function closeQuickView() {
  const modal = document.getElementById("quickViewModal");
  if (!modal || modal.hidden) return;

  modal.hidden = true;
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("quick-view-open");
  if (quickViewReturnFocus && typeof quickViewReturnFocus.focus === "function") {
    quickViewReturnFocus.focus();
  }
  quickViewReturnFocus = null;
}

function getFilteredAndSortedItems() {
  const query = state.search.trim().toLowerCase();

  const filtered = MENU_ITEMS.filter((item) => {
    const matchesCategory = state.category === "All" || item.category === state.category;
    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.description.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });

  const sorted = [...filtered];
  if (state.sort === "price-asc") {
    sorted.sort((a, b) => a.price - b.price);
  } else if (state.sort === "price-desc") {
    sorted.sort((a, b) => b.price - a.price);
  } else if (state.sort === "name-asc") {
    sorted.sort((a, b) => a.name.localeCompare(b.name));
  }

  return sorted;
}

function renderMenu() {
  const grid = document.getElementById("menuGrid");
  const emptyState = document.getElementById("emptyState");
  if (!grid || !emptyState) return;

  const items = getFilteredAndSortedItems();

  if (items.length === 0) {
    grid.innerHTML = "";
    emptyState.classList.remove("d-none");
    return;
  }

  emptyState.classList.add("d-none");
  grid.innerHTML = items
    .map((item) => {
      const isSoldOut = item.stock <= 0;
      const qty = getSelectedQty(item);

      return `
        <div class="col-12 col-sm-6 col-lg-4">
          <article class="app-card h-100 d-flex flex-column menu-product-card" data-card-id="${item.id}" tabindex="0" aria-haspopup="dialog" aria-label="Quick view: ${item.name}">
            <div class="product-img-wrap"><img src="${item.image}" alt="${item.name}" class="product-img" loading="lazy"></div>
            <div class="p-3 d-flex flex-column flex-grow-1">
              <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
                <span class="small fw-semibold" style="color: var(--color-text-muted);">${item.category}</span>
                ${getStockBadge(item.stock)}
              </div>
              <h2 class="h5 mb-1">${item.name}</h2>
              <p class="small flex-grow-1" style="color: var(--color-text-muted);">${item.description}</p>

              <div class="d-flex justify-content-between align-items-center gap-2 pt-3 mt-2 border-top" style="border-color: var(--color-border) !important;">
                <span class="fw-bold fs-6">${formatPrice(item.price)}</span>

                <div class="d-flex align-items-center gap-2">
                  <div class="qty-stepper" aria-label="Quantity for ${item.name}">
                    <button type="button" class="qty-dec" data-id="${item.id}" aria-label="Decrease quantity" ${isSoldOut || qty <= 1 ? "disabled" : ""}>&minus;</button>
                    <input type="text" class="qty-input" data-id="${item.id}" value="${qty}" readonly aria-label="Selected quantity">
                    <button type="button" class="qty-inc" data-id="${item.id}" aria-label="Increase quantity" ${isSoldOut || qty >= item.stock ? "disabled" : ""}>+</button>
                  </div>

                  <button
                    type="button"
                    class="btn-brand add-to-cart-btn"
                    data-id="${item.id}"
                    ${isSoldOut ? "disabled" : ""}
                  >
                    ${isSoldOut ? "Sold Out" : "Add to Cart"}
                  </button>
                </div>
              </div>
            </div>
          </article>
        </div>
      `;
    })
    .join("");
}

function showFeedback(message) {
  const toast = document.getElementById("cartToast");
  if (!toast) return;

  clearTimeout(showFeedback._timer);
  toast.textContent = message;
  toast.classList.add("is-visible");
  showFeedback._timer = setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 2500);
}

function animateAddToCart(itemId, buttonEl) {
  if (typeof anime !== "function") return;

  const cartLink = document.getElementById("navCartLink");
  if (cartLink) {
    anime.remove(cartLink);
    anime({
      targets: cartLink,
      scale: [1, 1.12, 1],
      duration: 360,
      easing: "easeOutElastic(1, .6)"
    });
  }

  if (buttonEl) {
    anime.remove(buttonEl);
    anime({
      targets: buttonEl,
      scale: [1, 0.94, 1],
      duration: 240,
      easing: "easeOutQuad"
    });
  }
}

function handleAddToCart(itemId, buttonEl) {
  const product = MENU_ITEMS.find((entry) => entry.id === itemId);
  if (!product || product.stock <= 0) return;

  const selectedQty = getSelectedQty(product);
  const cart = loadCart();
  const existing = cart.find((entry) => entry.id === product.id);
  const currentQty = existing ? existing.qty : 0;

  if (currentQty + selectedQty > product.stock) {
    const remaining = Math.max(0, product.stock - currentQty);
    showFeedback(
      remaining > 0
        ? `Only ${remaining} more of ${product.name} can be added (${product.stock} in stock).`
        : `Maximum available stock (${product.stock}) reached for ${product.name}.`
    );
    return;
  }

  if (existing) {
    existing.qty += selectedQty;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      price: product.price,
      qty: selectedQty,
      image: product.image
    });
  }

  saveCart(cart);
  animateAddToCart(itemId, buttonEl);
  showFeedback(`Added ${selectedQty} × "${product.name}" to your cart.`);
}

function bindEvents() {
  const browseMenuLink = document.getElementById("browseMenuLink");
  const menuGridTarget = document.getElementById("menuGrid");
  if (browseMenuLink && menuGridTarget) {
    browseMenuLink.addEventListener("click", (event) => {
      event.preventDefault();
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      menuGridTarget.scrollIntoView({ behavior, block: "start" });
    });
  }

  const searchInput = document.getElementById("globalSearchInput");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      state.search = e.target.value;
      renderMenu();
    });
  }

  const categoryContainer = document.getElementById("categoryFilters");
  if (categoryContainer) {
    categoryContainer.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip-btn");
      if (!btn) return;

      state.category = btn.dataset.category || "All";
      categoryContainer.querySelectorAll(".chip-btn").forEach((el) => {
        el.classList.toggle("active", el === btn);
      });
      renderMenu();
    });
  }

  const sortSelect = document.getElementById("sortSelect");
  if (sortSelect) {
    sortSelect.addEventListener("change", (e) => {
      state.sort = e.target.value;
      renderMenu();
    });
  }

  const resetBtn = document.getElementById("resetFiltersBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      state.category = "All";
      state.search = "";
      state.sort = "featured";
      if (searchInput) searchInput.value = "";
      if (sortSelect) sortSelect.value = "featured";

      document.querySelectorAll("#categoryFilters .chip-btn").forEach((el) => {
        el.classList.toggle("active", el.dataset.category === "All");
      });
      renderMenu();
    });
  }

  const menuGrid = document.getElementById("menuGrid");
  if (menuGrid) {
    menuGrid.addEventListener("click", (event) => {
      const decBtn = event.target.closest(".qty-dec");
      if (decBtn) {
        event.stopPropagation();
        const product = MENU_ITEMS.find((entry) => entry.id === decBtn.dataset.id);
        if (!product) return;
        setSelectedQty(product.id, getSelectedQty(product) - 1, product.stock);
        renderMenu();
        return;
      }

      const incBtn = event.target.closest(".qty-inc");
      if (incBtn) {
        event.stopPropagation();
        const product = MENU_ITEMS.find((entry) => entry.id === incBtn.dataset.id);
        if (!product) return;
        setSelectedQty(product.id, getSelectedQty(product) + 1, product.stock);
        renderMenu();
        return;
      }

      const addBtn = event.target.closest(".add-to-cart-btn");
      if (addBtn) {
        event.stopPropagation();
        handleAddToCart(addBtn.dataset.id, addBtn);
        return;
      }

      const card = event.target.closest(".menu-product-card");
      if (card && menuGrid.contains(card)) openQuickView(card.dataset.cardId);
    });

    menuGrid.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && event.target.matches(".menu-product-card")) {
        event.preventDefault();
        openQuickView(event.target.dataset.cardId);
      }
    });
  }

  const quickView = document.getElementById("quickViewModal");
  if (quickView) {
    quickView.addEventListener("click", (event) => {
      if (event.target === quickView || event.target.closest(".quick-view-close")) {
        closeQuickView();
        return;
      }

      const decrement = event.target.closest(".quick-view-qty-dec");
      const increment = event.target.closest(".quick-view-qty-inc");
      const addButton = event.target.closest(".quick-view-add");
      if (!decrement && !increment && !addButton) return;

      event.stopPropagation();
      const product = MENU_ITEMS.find((entry) => entry.id === quickView.dataset.itemId);
      if (!product) return;

      if (addButton) {
        handleAddToCart(addButton.dataset.id, addButton);
        return;
      }

      const actionClass = decrement ? ".quick-view-qty-dec" : ".quick-view-qty-inc";
      const nextQty = getSelectedQty(product) + (decrement ? -1 : 1);
      setSelectedQty(product.id, nextQty, product.stock);
      renderMenu();
      renderQuickView(product);
      quickView.querySelector(actionClass).focus();
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeQuickView();
  });

  const logoutBtn = document.getElementById("navLogoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      apiFetch("logout.php", {});
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      sessionStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
      syncNavbarAuthState();
      showFeedback("You have been logged out.");
    });
  }
}

/* ---------- PHP/MySQL ---------- */
async function apiFetch(path, body) {
  const opts = { credentials: "same-origin", headers: { "X-Requested-With": "fetch" } };
  if (body !== undefined) {
    opts.method = "POST";
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  try {
    const res = await fetch("api/" + path, opts);
    const data = await res.json();
    return { ok: res.ok && data.ok !== false, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: {} };
  }
}

/* Loads the live menu. Items keep the same shape as FALLBACK_MENU, with the
   database id. Carts saved with the old text ids are matched up by name. */
async function loadMenuFromServer() {
  const r = await apiFetch("menu.php");
  if (!r.ok || !Array.isArray(r.data.items)) return false;
  MENU_ITEMS = r.data.items.map((m) => ({
    id: String(m.id),
    name: m.name,
    category: m.category,
    price: Number(m.price),
    stock: Number(m.stock),
    description: m.description || "",
    image: m.image || "assets/images/atelier_crumb_logo.jpg"
  }));
  const byName = new Map(MENU_ITEMS.map((m) => [m.name.toLowerCase(), m]));
  const cart = loadCart();
  let changed = false;
  cart.forEach((entry) => {
    const live = MENU_ITEMS.find((m) => m.id === String(entry.id)) || byName.get(String(entry.name).toLowerCase());
    if (live && (entry.id !== live.id || entry.price !== live.price || !entry.image)) {
      entry.id = live.id; entry.price = live.price; entry.image = live.image; changed = true;
    }
  });
  if (changed) { localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart)); updateCartBadge(cart); }
  return true;
}

/* If PHP says nobody is logged in (session expired, logged out elsewhere), fix the navbar. */
async function verifySession() {
  const r = await apiFetch("session.php");
  if (!r.ok) return;
  if (!r.data.user) {
    if (localStorage.getItem(SESSION_STORAGE_KEY) || localStorage.getItem(LEGACY_SESSION_STORAGE_KEY)) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      sessionStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
      syncNavbarAuthState();
    }
  } else {
    const u = r.data.user;
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ name: u.name, email: u.email, phone: u.phone, role: u.role }));
    syncNavbarAuthState();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initializeHeroCarousel();
  syncNavbarAuthState();
  updateCartBadge();
  window.addEventListener("storage", (event) => {
    if (event.key === SESSION_STORAGE_KEY || event.key === LEGACY_SESSION_STORAGE_KEY) {
      syncNavbarAuthState();
    }
  });
  bindEvents();
  // Show the live menu from the database; fall back to the built-in copy if the server is unreachable.
  loadMenuFromServer().then((ok) => {
    renderMenu();
    if (!ok) showFeedback("Could not load the latest menu. Showing the standard menu; stock may be out of date.");
  });
  verifySession();
});