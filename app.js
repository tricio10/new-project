const STORAGE_KEY = "whatsapp-shop-state-v1";
const CLOUD_STATUS_KEY = "whatsapp-shop-cloud-config-v1";
const SHOP_SETTINGS_ID = "default";

function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const seedState = {
  settings: {
    shopName: "Maison Kivu",
    tagline: "Produits frais, commande directe",
    description:
      "Une boutique simple pour presenter vos articles, gerer le stock et recevoir les commandes directement sur WhatsApp.",
    whatsappNumber: "243900000000",
    currency: "FCFA",
    adminPassword: "admin123",
    supabaseUrl: window.SHOP_CONFIG?.supabaseUrl || "",
    supabaseAnonKey: window.SHOP_CONFIG?.supabaseAnonKey || "",
  },
  categories: [
    { id: uid(), name: "Epicerie" },
    { id: uid(), name: "Mode" },
    { id: uid(), name: "Maison" },
  ],
  products: [],
  cart: [],
  adminAuthenticated: false,
};

seedState.products = [
  {
    id: uid(),
    name: "Panier gourmand",
    description: "Un assortiment de produits du quotidien soigneusement selectionnes.",
    price: 12500,
    stock: 14,
    categoryId: seedState.categories[0].id,
    image:
      "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80",
    visible: true,
    featured: true,
  },
  {
    id: uid(),
    name: "Sac urbain",
    description: "Sac pratique pour les sorties, le travail et les petites courses.",
    price: 18000,
    stock: 6,
    categoryId: seedState.categories[1].id,
    image:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80",
    visible: true,
    featured: true,
  },
  {
    id: uid(),
    name: "Lampe de table",
    description: "Lampe decorative avec une lumiere douce pour la maison.",
    price: 22000,
    stock: 0,
    categoryId: seedState.categories[2].id,
    image:
      "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80",
    visible: true,
    featured: false,
  },
];

const app = document.querySelector("#app");
let state = loadState();
let currentAdminTab = "overview";
let editingProductId = null;
let editingCategoryId = null;
let cloudLoaded = false;
let cloudStatus = "local";
let cloudSaveTimer = null;

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  const cloudConfig = JSON.parse(localStorage.getItem(CLOUD_STATUS_KEY) || "{}");
  if (!saved) {
    const loaded = clone(seedState);
    loaded.settings.supabaseUrl =
      cloudConfig.supabaseUrl || loaded.settings.supabaseUrl || window.SHOP_CONFIG?.supabaseUrl || "";
    loaded.settings.supabaseAnonKey =
      cloudConfig.supabaseAnonKey ||
      loaded.settings.supabaseAnonKey ||
      window.SHOP_CONFIG?.supabaseAnonKey ||
      "";
    return loaded;
  }

  try {
    const parsed = JSON.parse(saved);
    const loaded = {
      ...clone(seedState),
      ...parsed,
      settings: { ...seedState.settings, ...parsed.settings },
      adminAuthenticated: false,
    };
    loaded.settings.supabaseUrl =
      cloudConfig.supabaseUrl || loaded.settings.supabaseUrl || window.SHOP_CONFIG?.supabaseUrl || "";
    loaded.settings.supabaseAnonKey =
      cloudConfig.supabaseAnonKey ||
      loaded.settings.supabaseAnonKey ||
      window.SHOP_CONFIG?.supabaseAnonKey ||
      "";
    return loaded;
  } catch {
    return clone(seedState);
  }
}

function saveState(options = {}) {
  const { adminAuthenticated, ...data } = state;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  localStorage.setItem(
    CLOUD_STATUS_KEY,
    JSON.stringify({
      supabaseUrl: state.settings.supabaseUrl || "",
      supabaseAnonKey: state.settings.supabaseAnonKey || "",
    }),
  );
  updateHeader();
  if (!options.skipCloud) scheduleCloudSave();
}

function hasCloudConfig() {
  return Boolean(state.settings.supabaseUrl && state.settings.supabaseAnonKey && window.supabase);
}

function cloudClient() {
  if (!hasCloudConfig()) return null;
  return window.supabase.createClient(state.settings.supabaseUrl, state.settings.supabaseAnonKey);
}

function setCloudStatus(status) {
  cloudStatus = status;
  updateHeader();
}

async function loadCloudState() {
  const client = cloudClient();
  if (!client || cloudLoaded) {
    cloudLoaded = true;
    return;
  }

  setCloudStatus("loading");
  try {
    const [{ data: settings, error: settingsError }, { data: categories, error: categoriesError }, { data: products, error: productsError }] =
      await Promise.all([
        client.from("shop_settings").select("*").eq("id", SHOP_SETTINGS_ID).maybeSingle(),
        client.from("categories").select("*").order("created_at", { ascending: true }),
        client.from("products").select("*").order("created_at", { ascending: false }),
      ]);

    if (settingsError || categoriesError || productsError) {
      throw settingsError || categoriesError || productsError;
    }

    if (settings) {
      state.settings = {
        ...state.settings,
        shopName: settings.shop_name || state.settings.shopName,
        tagline: settings.tagline || state.settings.tagline,
        description: settings.description || state.settings.description,
        whatsappNumber: settings.whatsapp_number || state.settings.whatsappNumber,
        currency: settings.currency || state.settings.currency,
      };
    }

    if (Array.isArray(categories) && categories.length) {
      state.categories = categories.map((category) => ({
        id: category.id,
        name: category.name,
      }));
    }

    if (Array.isArray(products) && products.length) {
      state.products = products.map((product) => ({
        id: product.id,
        name: product.name,
        description: product.description || "",
        price: Number(product.price || 0),
        stock: Number(product.stock || 0),
        categoryId: product.category_id,
        image: product.image_url || "",
        visible: Boolean(product.visible),
        featured: Boolean(product.featured),
      }));
    }

    cloudLoaded = true;
    setCloudStatus("connected");
    saveState({ skipCloud: true });
  } catch (error) {
    console.error(error);
    cloudLoaded = true;
    setCloudStatus("error");
  }
}

function scheduleCloudSave() {
  if (!cloudLoaded || !hasCloudConfig()) return;
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(saveCloudState, 650);
}

async function saveCloudState() {
  const client = cloudClient();
  if (!client) return;

  setCloudStatus("saving");
  try {
    const settingsPayload = {
      id: SHOP_SETTINGS_ID,
      shop_name: state.settings.shopName,
      tagline: state.settings.tagline,
      description: state.settings.description,
      whatsapp_number: state.settings.whatsappNumber,
      currency: state.settings.currency,
      updated_at: new Date().toISOString(),
    };

    const categoriesPayload = state.categories.map((category) => ({
      id: category.id,
      name: category.name,
    }));

    const productsPayload = state.products.map((product) => ({
      id: product.id,
      name: product.name,
      description: product.description,
      price: Number(product.price || 0),
      stock: Number(product.stock || 0),
      category_id: product.categoryId,
      image_url: product.image,
      visible: Boolean(product.visible),
      featured: Boolean(product.featured),
    }));

    const { error: settingsError } = await client.from("shop_settings").upsert(settingsPayload);
    if (settingsError) throw settingsError;

    const { error: deleteProductsError } = await client.from("products").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    if (deleteProductsError) throw deleteProductsError;

    const { error: deleteCategoriesError } = await client.from("categories").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    if (deleteCategoriesError) throw deleteCategoriesError;

    if (categoriesPayload.length) {
      const { error } = await client.from("categories").insert(categoriesPayload);
      if (error) throw error;
    }

    if (productsPayload.length) {
      const { error } = await client.from("products").insert(productsPayload);
      if (error) throw error;
    }

    setCloudStatus("connected");
  } catch (error) {
    console.error(error);
    setCloudStatus("error");
    toast("La synchronisation Supabase a echoue. Verifiez la configuration et les policies.");
  }
}

function updateHeader() {
  document.querySelector("#brandName").textContent = state.settings.shopName;
  document.querySelector("#brandTagline").textContent = state.settings.tagline;
  document.querySelector("#cartCount").textContent = state.cart.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const cloudNode = document.querySelector("#cloudStatus");
  if (cloudNode) {
    const labels = {
      local: "Local",
      loading: "Chargement",
      saving: "Sync...",
      connected: "Cloud",
      error: "Erreur cloud",
    };
    cloudNode.textContent = labels[cloudStatus] || "Local";
    cloudNode.dataset.status = cloudStatus;
  }
}

function money(value) {
  return `${Number(value || 0).toLocaleString("fr-FR")} ${state.settings.currency}`;
}

function getCategoryName(categoryId) {
  return state.categories.find((category) => category.id === categoryId)?.name || "Sans categorie";
}

function visibleProducts() {
  return state.products.filter((product) => product.visible);
}

function cartProduct(item) {
  return state.products.find((product) => product.id === item.productId);
}

function route() {
  const hash = location.hash || "#/";
  updateHeader();

  if (hash.startsWith("#/product/")) {
    renderProductDetail(hash.replace("#/product/", ""));
    return;
  }

  if (hash === "#/cart") {
    renderCart();
    return;
  }

  if (hash === "#/admin") {
    renderAdmin();
    return;
  }

  renderShop();
}

function setPage(html) {
  app.innerHTML = html;
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 2600);
}

function renderShop() {
  const products = visibleProducts();
  const featuredCount = products.filter((product) => product.featured).length;

  setPage(`
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">Catalogue en ligne</p>
        <h1>${escapeHtml(state.settings.shopName)}</h1>
        <p class="lead">${escapeHtml(state.settings.description)}</p>
        <div class="detail-actions">
          <a class="primary-button" href="#catalogue">Voir les articles</a>
          <a class="ghost-button" href="#/cart">Voir le panier</a>
        </div>
      </div>
      <aside class="hero-panel" aria-label="Apercu boutique">
        <div class="hero-stat">
          <strong>${products.length}</strong>
          <span>produits visibles, ${featuredCount} mis en avant</span>
        </div>
      </aside>
    </section>

    <section id="catalogue">
      <div class="section-head">
        <div>
          <h2>Articles disponibles</h2>
          <p class="muted">Filtrez par categorie ou recherchez rapidement un produit.</p>
        </div>
      </div>
      <div class="toolbar">
        <input id="searchInput" class="search-input" type="search" placeholder="Rechercher un produit" />
        <select id="categoryFilter" class="search-input">
          <option value="all">Toutes les categories</option>
          ${state.categories.map((category) => `<option value="${category.id}">${escapeHtml(category.name)}</option>`).join("")}
        </select>
        <button id="stockToggle" class="ghost-button" type="button" data-active="false">En stock</button>
      </div>
      <div id="productGrid" class="product-grid"></div>
    </section>
  `);

  const filters = { search: "", category: "all", stockOnly: false };
  const searchInput = document.querySelector("#searchInput");
  const categoryFilter = document.querySelector("#categoryFilter");
  const stockToggle = document.querySelector("#stockToggle");

  searchInput.addEventListener("input", () => {
    filters.search = searchInput.value.toLowerCase().trim();
    drawProductGrid(filters);
  });
  categoryFilter.addEventListener("change", () => {
    filters.category = categoryFilter.value;
    drawProductGrid(filters);
  });
  stockToggle.addEventListener("click", () => {
    filters.stockOnly = !filters.stockOnly;
    stockToggle.dataset.active = String(filters.stockOnly);
    stockToggle.textContent = filters.stockOnly ? "Tous les produits" : "En stock";
    drawProductGrid(filters);
  });

  drawProductGrid(filters);
}

function drawProductGrid(filters) {
  const grid = document.querySelector("#productGrid");
  const template = document.querySelector("#productCardTemplate");
  let products = visibleProducts();

  if (filters.category !== "all") {
    products = products.filter((product) => product.categoryId === filters.category);
  }

  if (filters.stockOnly) {
    products = products.filter((product) => product.stock > 0);
  }

  if (filters.search) {
    products = products.filter((product) =>
      `${product.name} ${product.description}`.toLowerCase().includes(filters.search),
    );
  }

  products.sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
  grid.innerHTML = "";

  if (!products.length) {
    grid.innerHTML = `<div class="empty-state"><h3>Aucun produit trouve</h3><p class="muted">Essayez une autre recherche ou une autre categorie.</p></div>`;
    return;
  }

  products.forEach((product) => {
    const card = template.content.cloneNode(true);
    const media = card.querySelector(".product-media");
    media.style.backgroundImage = `url("${product.image}")`;
    media.addEventListener("click", () => (location.hash = `#/product/${product.id}`));
    card.querySelector(".category-pill").textContent = getCategoryName(product.categoryId);
    const stock = card.querySelector(".stock-label");
    stock.textContent = product.stock > 0 ? `${product.stock} en stock` : "Rupture";
    if (product.stock <= 0) stock.classList.add("stock-out");
    const title = card.querySelector(".product-title");
    title.textContent = product.name;
    title.addEventListener("click", () => (location.hash = `#/product/${product.id}`));
    card.querySelector(".product-description").textContent = product.description;
    card.querySelector(".product-price").textContent = money(product.price);
    const addButton = card.querySelector(".add-button");
    addButton.disabled = product.stock <= 0;
    addButton.addEventListener("click", () => addToCart(product.id));
    grid.appendChild(card);
  });
}

function renderProductDetail(productId) {
  const product = state.products.find((item) => item.id === productId && item.visible);
  if (!product) {
    setPage(`<div class="empty-state"><h2>Produit introuvable</h2><a class="primary-button" href="#/">Retour boutique</a></div>`);
    return;
  }

  setPage(`
    <section class="detail-layout">
      <div class="detail-image" style="background-image: url('${escapeAttr(product.image)}')"></div>
      <article class="detail-panel panel">
        <span class="pill">${escapeHtml(getCategoryName(product.categoryId))}</span>
        <h1>${escapeHtml(product.name)}</h1>
        <p class="lead">${escapeHtml(product.description)}</p>
        <p class="detail-price">${money(product.price)}</p>
        <p class="${product.stock <= 0 ? "stock-out" : "muted"}">${product.stock > 0 ? `${product.stock} article(s) disponible(s)` : "Produit en rupture de stock"}</p>
        <div class="detail-actions">
          <button class="primary-button" type="button" ${product.stock <= 0 ? "disabled" : ""} id="detailAdd">Ajouter au panier</button>
          <a class="ghost-button" href="#/">Retour au catalogue</a>
        </div>
      </article>
    </section>
  `);

  document.querySelector("#detailAdd")?.addEventListener("click", () => addToCart(product.id));
}

function addToCart(productId) {
  const product = state.products.find((item) => item.id === productId);
  if (!product || product.stock <= 0) return;

  const existing = state.cart.find((item) => item.productId === productId);
  if (existing) {
    if (existing.quantity >= product.stock) {
      toast("Stock maximum atteint pour ce produit.");
      return;
    }
    existing.quantity += 1;
  } else {
    state.cart.push({ productId, quantity: 1 });
  }

  saveState();
  toast("Produit ajoute au panier.");
}

function changeCartQuantity(productId, delta) {
  const item = state.cart.find((cartItem) => cartItem.productId === productId);
  const product = state.products.find((entry) => entry.id === productId);
  if (!item || !product) return;

  item.quantity += delta;
  if (item.quantity <= 0) {
    state.cart = state.cart.filter((cartItem) => cartItem.productId !== productId);
  } else if (item.quantity > product.stock) {
    item.quantity = product.stock;
    toast("Stock maximum atteint.");
  }

  saveState();
  renderCart();
}

function renderCart() {
  const validCart = state.cart.filter((item) => cartProduct(item));
  state.cart = validCart;
  saveState();

  const subtotal = validCart.reduce((sum, item) => {
    const product = cartProduct(item);
    return sum + product.price * item.quantity;
  }, 0);

  if (!validCart.length) {
    setPage(`
      <div class="empty-state">
        <h2>Votre panier est vide</h2>
        <p class="muted">Ajoutez des produits puis envoyez la commande au commercant sur WhatsApp.</p>
        <a class="primary-button" href="#/">Voir la boutique</a>
      </div>
    `);
    return;
  }

  setPage(`
    <section class="detail-layout">
      <div>
        <div class="section-head">
          <div>
            <h1>Panier</h1>
            <p class="muted">Controlez les quantites avant d'envoyer la commande.</p>
          </div>
        </div>
        <div class="cart-list">
          ${validCart
            .map((item) => {
              const product = cartProduct(item);
              return `
                <article class="cart-row">
                  <div class="cart-info">
                    <strong>${escapeHtml(product.name)}</strong>
                    <small>${money(product.price)} x ${item.quantity}</small>
                  </div>
                  <div class="quantity-stepper">
                    <button type="button" data-cart-minus="${product.id}">-</button>
                    <span>${item.quantity}</span>
                    <button type="button" data-cart-plus="${product.id}">+</button>
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>
      </div>
      <aside class="panel cart-summary">
        <h2>Resume</h2>
        <div class="summary-row"><span>Articles</span><strong>${validCart.reduce((sum, item) => sum + item.quantity, 0)}</strong></div>
        <div class="summary-row total"><span>Total</span><strong>${money(subtotal)}</strong></div>
        <button id="checkoutButton" class="primary-button" type="button">Commander sur WhatsApp</button>
        <button id="clearCartButton" class="ghost-button" type="button">Vider le panier</button>
      </aside>
    </section>
  `);

  document.querySelectorAll("[data-cart-minus]").forEach((button) => {
    button.addEventListener("click", () => changeCartQuantity(button.dataset.cartMinus, -1));
  });
  document.querySelectorAll("[data-cart-plus]").forEach((button) => {
    button.addEventListener("click", () => changeCartQuantity(button.dataset.cartPlus, 1));
  });
  document.querySelector("#clearCartButton").addEventListener("click", () => {
    state.cart = [];
    saveState();
    renderCart();
  });
  document.querySelector("#checkoutButton").addEventListener("click", checkout);
}

function checkout() {
  const lines = state.cart
    .map((item) => {
      const product = cartProduct(item);
      return product
        ? `- ${item.quantity} x ${product.name} (${money(product.price * item.quantity)})`
        : "";
    })
    .filter(Boolean);
  const total = state.cart.reduce((sum, item) => {
    const product = cartProduct(item);
    return product ? sum + product.price * item.quantity : sum;
  }, 0);
  const message = [
    `Bonjour ${state.settings.shopName}, je veux passer une commande :`,
    ...lines,
    `Total : ${money(total)}`,
    "Merci.",
  ].join("\n");
  const phone = state.settings.whatsappNumber.replace(/\D/g, "");
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, "_blank");
}

function renderAdmin() {
  if (!state.adminAuthenticated) {
    renderLogin();
    return;
  }

  const productCount = state.products.length;
  const visibleCount = visibleProducts().length;
  const stockCount = state.products.reduce((sum, product) => sum + Number(product.stock || 0), 0);

  setPage(`
    <section>
      <div class="section-head">
        <div>
          <p class="eyebrow">Espace commercant</p>
          <h1>Tableau de bord</h1>
          <p class="muted">Gerez le catalogue, les categories, le stock et le WhatsApp de commande.</p>
        </div>
        <button id="logoutButton" class="ghost-button" type="button">Deconnexion</button>
      </div>

      <div class="status-strip">
        <div class="status-item"><strong>${productCount}</strong><span>produits</span></div>
        <div class="status-item"><strong>${visibleCount}</strong><span>visibles</span></div>
        <div class="status-item"><strong>${state.categories.length}</strong><span>categories</span></div>
        <div class="status-item"><strong>${stockCount}</strong><span>stock total</span></div>
      </div>

      <div class="admin-tabs" role="tablist">
        ${[
          ["overview", "Apercu"],
          ["products", "Produits"],
          ["categories", "Categories"],
          ["settings", "Parametres"],
        ]
          .map(
            ([key, label]) =>
              `<button type="button" class="${currentAdminTab === key ? "active" : ""}" data-tab="${key}">${label}</button>`,
          )
          .join("")}
      </div>

      <div id="adminPanel"></div>
    </section>
  `);

  document.querySelector("#logoutButton").addEventListener("click", async () => {
    if (hasCloudConfig()) {
      await cloudClient().auth.signOut();
    }
    state.adminAuthenticated = false;
    renderAdmin();
  });
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      currentAdminTab = button.dataset.tab;
      editingProductId = null;
      editingCategoryId = null;
      renderAdmin();
    });
  });

  renderAdminPanel();
}

function renderLogin() {
  setPage(`
    <section class="detail-layout">
      <div class="hero-copy">
        <p class="eyebrow">Connexion</p>
        <h1>Espace commercant</h1>
        <p class="lead">Connectez-vous pour gerer les produits, les categories, le stock et les informations WhatsApp.</p>
      </div>
      <form id="loginForm" class="panel">
        <div class="field">
          <label for="email">Email Supabase admin</label>
          <input id="email" type="email" placeholder="Optionnel pour la version cloud" />
        </div>
        <div class="field">
          <label for="password">Mot de passe</label>
          <input id="password" type="password" placeholder="Mot de passe commercant" required />
        </div>
        <button class="primary-button" type="submit">Se connecter</button>
        <p class="muted">En local : admin123. En cloud : utilisez l'email et le mot de passe du compte Supabase Auth.</p>
      </form>
    </section>
  `);

  document.querySelector("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;

    if (email && hasCloudConfig()) {
      const client = cloudClient();
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        toast("Connexion Supabase refusee.");
        return;
      }
      state.adminAuthenticated = true;
      renderAdmin();
      return;
    }

    if (password === state.settings.adminPassword) {
      state.adminAuthenticated = true;
      renderAdmin();
    } else {
      toast("Mot de passe incorrect.");
    }
  });
}

function renderAdminPanel() {
  if (currentAdminTab === "products") return renderProductsAdmin();
  if (currentAdminTab === "categories") return renderCategoriesAdmin();
  if (currentAdminTab === "settings") return renderSettingsAdmin();
  return renderOverviewAdmin();
}

function renderOverviewAdmin() {
  document.querySelector("#adminPanel").innerHTML = `
    <div class="admin-grid">
      <div class="panel">
        <h2>Produits a surveiller</h2>
        <div class="admin-list">
          ${state.products
            .filter((product) => product.stock <= 3)
            .map(
              (product) => `
                <div class="admin-list-row">
                  <div>
                    <strong>${escapeHtml(product.name)}</strong>
                    <small class="muted">${product.stock} en stock</small>
                  </div>
                  <button class="ghost-button" type="button" data-edit-product="${product.id}">Modifier</button>
                </div>
              `,
            )
            .join("") || `<p class="muted">Aucun stock critique pour le moment.</p>`}
        </div>
      </div>
      <div class="panel">
        <h2>Prochaines ameliorations</h2>
        <p class="muted">Cette version fonctionne en local. Pour une vraie mise en ligne avec plusieurs appareils, la prochaine etape sera de brancher Supabase pour sauvegarder les produits, categories et images dans le cloud.</p>
        <button class="primary-button" type="button" data-tab-jump="products">Ajouter un produit</button>
      </div>
    </div>
  `;

  document.querySelectorAll("[data-edit-product]").forEach((button) => {
    button.addEventListener("click", () => {
      currentAdminTab = "products";
      editingProductId = button.dataset.editProduct;
      renderAdmin();
    });
  });
  document.querySelector("[data-tab-jump]")?.addEventListener("click", () => {
    currentAdminTab = "products";
    renderAdmin();
  });
}

function renderProductsAdmin() {
  const product = state.products.find((entry) => entry.id === editingProductId);
  const formTitle = product ? "Modifier le produit" : "Ajouter un produit";
  document.querySelector("#adminPanel").innerHTML = `
    <div class="admin-grid">
      <form id="productForm" class="panel">
        <h2>${formTitle}</h2>
        <div class="field"><label for="productName">Nom</label><input id="productName" required value="${escapeAttr(product?.name || "")}" /></div>
        <div class="field"><label for="productCategory">Categorie</label><select id="productCategory" required>${state.categories.map((category) => `<option value="${category.id}" ${product?.categoryId === category.id ? "selected" : ""}>${escapeHtml(category.name)}</option>`).join("")}</select></div>
        <div class="field"><label for="productPrice">Prix</label><input id="productPrice" type="number" min="0" required value="${escapeAttr(product?.price ?? "")}" /></div>
        <div class="field"><label for="productStock">Quantite en stock</label><input id="productStock" type="number" min="0" required value="${escapeAttr(product?.stock ?? "")}" /></div>
        <div class="field"><label for="productImage">Image URL</label><input id="productImage" type="url" required value="${escapeAttr(product?.image || "")}" /></div>
        <div class="field"><label for="productDescription">Description</label><textarea id="productDescription" required>${escapeHtml(product?.description || "")}</textarea></div>
        <label class="checkbox-field"><input id="productVisible" type="checkbox" ${product?.visible !== false ? "checked" : ""} /> Visible par les clients</label>
        <label class="checkbox-field"><input id="productFeatured" type="checkbox" ${product?.featured ? "checked" : ""} /> Mettre en avant</label>
        <div class="form-actions">
          <button class="primary-button" type="submit">${product ? "Enregistrer" : "Ajouter"}</button>
          ${product ? `<button id="cancelProductEdit" class="ghost-button" type="button">Annuler</button>` : ""}
        </div>
      </form>

      <div class="panel">
        <h2>Catalogue</h2>
        <div class="admin-list">
          ${state.products
            .map(
              (entry) => `
                <div class="admin-list-row">
                  <div>
                    <strong>${escapeHtml(entry.name)}</strong>
                    <small class="muted">${money(entry.price)} - ${escapeHtml(getCategoryName(entry.categoryId))} - ${entry.stock} en stock - ${entry.visible ? "visible" : "masque"}</small>
                  </div>
                  <div class="row-actions">
                    <button class="ghost-button" type="button" data-edit-product="${entry.id}">Modifier</button>
                    <button class="danger-button" type="button" data-delete-product="${entry.id}">Supprimer</button>
                  </div>
                </div>
              `,
            )
            .join("") || `<p class="muted">Aucun produit pour le moment.</p>`}
        </div>
      </div>
    </div>
  `;

  document.querySelector("#productForm").addEventListener("submit", saveProductFromForm);
  document.querySelector("#cancelProductEdit")?.addEventListener("click", () => {
    editingProductId = null;
    renderAdmin();
  });
  document.querySelectorAll("[data-edit-product]").forEach((button) => {
    button.addEventListener("click", () => {
      editingProductId = button.dataset.editProduct;
      renderAdmin();
    });
  });
  document.querySelectorAll("[data-delete-product]").forEach((button) => {
    button.addEventListener("click", () => deleteProduct(button.dataset.deleteProduct));
  });
}

function saveProductFromForm(event) {
  event.preventDefault();
  const payload = {
    name: document.querySelector("#productName").value.trim(),
    categoryId: document.querySelector("#productCategory").value,
    price: Number(document.querySelector("#productPrice").value),
    stock: Number(document.querySelector("#productStock").value),
    image: document.querySelector("#productImage").value.trim(),
    description: document.querySelector("#productDescription").value.trim(),
    visible: document.querySelector("#productVisible").checked,
    featured: document.querySelector("#productFeatured").checked,
  };

  if (editingProductId) {
    const index = state.products.findIndex((product) => product.id === editingProductId);
    state.products[index] = { ...state.products[index], ...payload };
    toast("Produit modifie.");
  } else {
    state.products.unshift({ id: uid(), ...payload });
    toast("Produit ajoute.");
  }

  editingProductId = null;
  saveState();
  renderAdmin();
}

function deleteProduct(productId) {
  const product = state.products.find((entry) => entry.id === productId);
  if (!product || !confirm(`Supprimer "${product.name}" ?`)) return;
  state.products = state.products.filter((entry) => entry.id !== productId);
  state.cart = state.cart.filter((item) => item.productId !== productId);
  saveState();
  renderAdmin();
}

function renderCategoriesAdmin() {
  const category = state.categories.find((entry) => entry.id === editingCategoryId);
  document.querySelector("#adminPanel").innerHTML = `
    <div class="admin-grid">
      <form id="categoryForm" class="panel">
        <h2>${category ? "Modifier la categorie" : "Nouvelle categorie"}</h2>
        <div class="field"><label for="categoryName">Nom</label><input id="categoryName" required value="${escapeAttr(category?.name || "")}" /></div>
        <div class="form-actions">
          <button class="primary-button" type="submit">${category ? "Enregistrer" : "Creer"}</button>
          ${category ? `<button id="cancelCategoryEdit" class="ghost-button" type="button">Annuler</button>` : ""}
        </div>
      </form>

      <div class="panel">
        <h2>Categories</h2>
        <div class="admin-list">
          ${state.categories
            .map(
              (entry) => `
                <div class="admin-list-row">
                  <div>
                    <strong>${escapeHtml(entry.name)}</strong>
                    <small class="muted">${state.products.filter((product) => product.categoryId === entry.id).length} produit(s)</small>
                  </div>
                  <div class="row-actions">
                    <button class="ghost-button" type="button" data-edit-category="${entry.id}">Modifier</button>
                    <button class="danger-button" type="button" data-delete-category="${entry.id}">Supprimer</button>
                  </div>
                </div>
              `,
            )
            .join("")}
        </div>
      </div>
    </div>
  `;

  document.querySelector("#categoryForm").addEventListener("submit", saveCategoryFromForm);
  document.querySelector("#cancelCategoryEdit")?.addEventListener("click", () => {
    editingCategoryId = null;
    renderAdmin();
  });
  document.querySelectorAll("[data-edit-category]").forEach((button) => {
    button.addEventListener("click", () => {
      editingCategoryId = button.dataset.editCategory;
      renderAdmin();
    });
  });
  document.querySelectorAll("[data-delete-category]").forEach((button) => {
    button.addEventListener("click", () => deleteCategory(button.dataset.deleteCategory));
  });
}

function saveCategoryFromForm(event) {
  event.preventDefault();
  const name = document.querySelector("#categoryName").value.trim();
  if (!name) return;

  if (editingCategoryId) {
    const category = state.categories.find((entry) => entry.id === editingCategoryId);
    category.name = name;
    toast("Categorie modifiee.");
  } else {
    state.categories.push({ id: uid(), name });
    toast("Categorie creee.");
  }

  editingCategoryId = null;
  saveState();
  renderAdmin();
}

function deleteCategory(categoryId) {
  const linkedProducts = state.products.filter((product) => product.categoryId === categoryId);
  if (linkedProducts.length) {
    toast("Impossible de supprimer une categorie utilisee par des produits.");
    return;
  }
  if (!confirm("Supprimer cette categorie ?")) return;
  state.categories = state.categories.filter((entry) => entry.id !== categoryId);
  saveState();
  renderAdmin();
}

function renderSettingsAdmin() {
  document.querySelector("#adminPanel").innerHTML = `
    <form id="settingsForm" class="panel">
      <h2>Parametres boutique</h2>
      <div class="field"><label for="shopName">Nom de la boutique</label><input id="shopName" required value="${escapeAttr(state.settings.shopName)}" /></div>
      <div class="field"><label for="tagline">Slogan court</label><input id="tagline" required value="${escapeAttr(state.settings.tagline)}" /></div>
      <div class="field"><label for="description">Description</label><textarea id="description" required>${escapeHtml(state.settings.description)}</textarea></div>
      <div class="field"><label for="whatsappNumber">Numero WhatsApp avec indicatif pays</label><input id="whatsappNumber" required value="${escapeAttr(state.settings.whatsappNumber)}" /></div>
      <div class="field"><label for="currency">Devise</label><input id="currency" required value="${escapeAttr(state.settings.currency)}" /></div>
      <div class="field"><label for="adminPassword">Mot de passe commercant</label><input id="adminPassword" type="password" required value="${escapeAttr(state.settings.adminPassword)}" /></div>
      <h3>Synchronisation Supabase</h3>
      <p class="muted">Laissez vide pour utiliser seulement le stockage local. Ajoutez ces deux valeurs apres avoir cree le projet Supabase.</p>
      <div class="field"><label for="supabaseUrl">URL Supabase</label><input id="supabaseUrl" type="url" placeholder="https://xxxxx.supabase.co" value="${escapeAttr(state.settings.supabaseUrl || "")}" /></div>
      <div class="field"><label for="supabaseAnonKey">Cle publique anon</label><input id="supabaseAnonKey" placeholder="eyJ..." value="${escapeAttr(state.settings.supabaseAnonKey || "")}" /></div>
      <div class="form-actions">
        <button class="primary-button" type="submit">Enregistrer les parametres</button>
        <button id="syncNowButton" class="ghost-button" type="button">Synchroniser maintenant</button>
      </div>
    </form>
  `;

  document.querySelector("#settingsForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.settings = {
      shopName: document.querySelector("#shopName").value.trim(),
      tagline: document.querySelector("#tagline").value.trim(),
      description: document.querySelector("#description").value.trim(),
      whatsappNumber: document.querySelector("#whatsappNumber").value.trim(),
      currency: document.querySelector("#currency").value.trim(),
      adminPassword: document.querySelector("#adminPassword").value,
      supabaseUrl: document.querySelector("#supabaseUrl").value.trim(),
      supabaseAnonKey: document.querySelector("#supabaseAnonKey").value.trim(),
    };
    cloudLoaded = false;
    saveState();
    toast("Parametres enregistres.");
    loadCloudState().then(() => renderAdmin());
  });

  document.querySelector("#syncNowButton").addEventListener("click", async () => {
    saveState({ skipCloud: true });
    cloudLoaded = true;
    await saveCloudState();
    toast("Synchronisation demandee.");
    renderAdmin();
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}

window.addEventListener("hashchange", route);
loadCloudState().then(route);
