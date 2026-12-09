const CART_STORAGE_KEY = "crumb_cart_v1";
const SESSION_STORAGE_KEY = "crumb_session_v1";

const MENU_ITEMS = [
  {
    id: "pastry-croissant",
    name: "Classic Butter Croissant",
    category: "Pastries",
    price: 4.5,
    stock: 14,
    description: "Flaky, laminated cultured-butter layers baked golden every morning.",
    image: "assets/img/croissant.jpg"
  },
  {
    id: "pastry-pain-chocolat",
    name: "Pain au Chocolat",
    category: "Pastries",
    price: 5.2,
    stock: 4,
    description: "Crisp pastry folded around two batons of dark couverture chocolate.",
    image: "assets/img/pain-au-chocolat.jpg"
  },
  {
    id: "beverage-iced-latte",
    name: "House Iced Latte",
    category: "Beverages",
    price: 5.5,
    stock: 20,
    description: "Double espresso poured over cold milk and ice.",
    image: "assets/img/iced-latte.jpg"
  },
  {
    id: "beverage-matcha-cloud",
    name: "Ceremonial Matcha Latte",
    category: "Beverages",
    price: 6.2,
    stock: 3,
    description: "Whisked green tea over chilled oat or dairy milk.",
    image: "assets/img/matcha-latte.jpg"
  },
  {
    id: "seasonal-spiced-brioche",
    name: "Cinnamon Spiced Brioche",
    category: "Seasonal",
    price: 6.0,
    stock: 8,
    description: "Tender brioche swirl glazed with warm cinnamon and vanilla bean.",
    image: "assets/img/spiced-brioche.jpg"
  },
  {
    id: "seasonal-berry-danish",
    name: "Wild Berry Custard Danish",
    category: "Seasonal",
    price: 5.8,
    stock: 0,
    description: "Crisp puff pastry filled with pastry cream and glazed berries.",
    image: "assets/img/berry-danish.jpg"
  }
];

const state = {
  category: "All",
  search: "",
  sort: "featured",
  quantities: {}
};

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
}

function updateCartBadge(cart = loadCart()) {
  const badge = document.getElementById("navCartCount");
  if (!badge) return;
  const totalQty = cart.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  badge.textContent = String(totalQty);
}

function syncNavbarAuthState() {
  const loginLink = document.getElementById("navLoginLink");
  const logoutBtn = document.getElementById("navLogoutBtn");
  if (!loginLink || !logoutBtn) return;

  let isLoggedIn = false;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    const session = raw ? JSON.parse(raw) : null;
    isLoggedIn = Boolean(session && (session.loggedIn || session.user || session.email));
  } catch {
    isLoggedIn = false;
  }

  loginLink.classList.toggle("d-none", isLoggedIn);
  logoutBtn.classList.toggle("d-none", !isLoggedIn);
}

function formatPrice(amount) {
  return `$${Number(amount).toFixed(2)}`;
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
          <article class="app-card h-100 d-flex flex-column" data-card-id="${item.id}">
            <img
              src="${item.image}"
              class="w-100"
              style="height: 190px; object-fit: cover;"
              alt="${item.name}"
              onerror="this.style.display='none';"
            >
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
  const alertEl = document.getElementById("browseFeedback");
  if (!alertEl) return;
  alertEl.textContent = message;
  alertEl.classList.remove("d-none");
  clearTimeout(showFeedback._timer);
  showFeedback._timer = setTimeout(() => {
    alertEl.classList.add("d-none");
  }, 2200);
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
      qty: selectedQty
    });
  }

  saveCart(cart);
  animateAddToCart(itemId, buttonEl);
  showFeedback(`Added ${selectedQty} × "${product.name}" to your cart.`);
}

function bindEvents() {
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
    menuGrid.addEventListener("click", (e) => {
      const decBtn = e.target.closest(".qty-dec");
      if (decBtn) {
        const product = MENU_ITEMS.find((entry) => entry.id === decBtn.dataset.id);
        if (!product) return;
        setSelectedQty(product.id, getSelectedQty(product) - 1, product.stock);
        renderMenu();
        return;
      }

      const incBtn = e.target.closest(".qty-inc");
      if (incBtn) {
        const product = MENU_ITEMS.find((entry) => entry.id === incBtn.dataset.id);
        if (!product) return;
        setSelectedQty(product.id, getSelectedQty(product) + 1, product.stock);
        renderMenu();
        return;
      }

      const addBtn = e.target.closest(".add-to-cart-btn");
      if (addBtn) {
        handleAddToCart(addBtn.dataset.id, addBtn);
      }
    });
  }

  const logoutBtn = document.getElementById("navLogoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      syncNavbarAuthState();
      showFeedback("You have been logged out.");
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  syncNavbarAuthState();
  updateCartBadge();
  bindEvents();
  renderMenu();
});