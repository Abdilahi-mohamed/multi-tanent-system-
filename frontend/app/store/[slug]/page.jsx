"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Boxes, CheckCircle2, ChevronDown, ChevronRight, Grid2X2, Heart, List, LockKeyhole,
  MessageCircle, Search, Send, ShoppingBag, SlidersHorizontal, Tag, UserRound, X
} from "lucide-react";
import { api, money } from "../../../lib/api";
import { StoreSupportChat, StoreSupportNotifications } from "../../../components/StoreSupportChat";
import "./storefront.css";

const accessKey = (slug) => `aura-order-chat-${slug}`;
const cartKey = (slug) => `vendora-store-cart-${slug}`;
const wishlistKey = (slug) => `vendora-store-wishlist-${slug}`;
const chatDate = (value) => new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

function attributesForVariant(variant) {
  const attributes = [];
  if (variant.size) attributes.push({ name: "Size", value: variant.size });
  if (variant.color) attributes.push({ name: "Color", value: variant.color });
  for (const attribute of variant.attributes || []) {
    if (!attributes.some((item) => item.name.toLowerCase() === attribute.name.toLowerCase())) {
      attributes.push(attribute);
    }
  }
  return attributes;
}

function variantSummary(variant) {
  return [
    ...attributesForVariant(variant).map(({ name, value }) => `${name}: ${value}`),
    variant.sku
  ].filter(Boolean).join(" · ");
}

export default function StorefrontPage({ params }) {
  const [slug, setSlug] = useState("");
  const [store, setStore] = useState(null);
  const [error, setError] = useState("");
  const [typeId, setTypeId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [sections, setSections] = useState([]);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [sectionsReadyFor, setSectionsReadyFor] = useState("");
  const [sectionsError, setSectionsError] = useState("");
  const [catalogPagination, setCatalogPagination] = useState({ page: 1, limit: 24, total: 0, pages: 0 });
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [productId, setProductId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sizeFilter, setSizeFilter] = useState("");
  const [colorFilter, setColorFilter] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [priceMin, setPriceMin] = useState(null);
  const [priceMax, setPriceMax] = useState(null);
  const [sortBy, setSortBy] = useState("featured");
  const [viewMode, setViewMode] = useState("grid");
  const [currentPage, setCurrentPage] = useState(1);
  const [wishlist, setWishlist] = useState([]);
  const [wishlistReady, setWishlistReady] = useState(false);
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [storeUrl, setStoreUrl] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [cart, setCart] = useState([]);
  const [cartProducts, setCartProducts] = useState([]);
  const [cartReady, setCartReady] = useState(false);
  const [customer, setCustomer] = useState({ name: "", phone: "", email: "", address: "", location: "", instructions: "" });
  const [purchaseFormFields, setPurchaseFormFields] = useState([]);
  const [purchaseAnswers, setPurchaseAnswers] = useState({});
  const [customerAccount, setCustomerAccount] = useState(null);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("pay_on_delivery");
  const [paymentDetails, setPaymentDetails] = useState({ senderName: "", senderPhone: "", transactionReference: "", paidAmount: "", paidAt: "" });
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState(null);
  const [orderError, setOrderError] = useState("");
  const [chatToken, setChatToken] = useState("");
  const [chat, setChat] = useState(null);
  const [chatBody, setChatBody] = useState("");
  const [accessForm, setAccessForm] = useState({ orderNumber: "", name: "", phone: "" });
  const [chatError, setChatError] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [supportTab, setSupportTab] = useState("order");
  const idempotencyKey = useRef("");
  const storeLoaded = useRef(false);
  const catalogRequestId = useRef(0);

  useEffect(() => { Promise.resolve(params).then((value) => setSlug(value.slug)); }, [params]);
  useEffect(() => {
    if (slug) setStoreUrl(new URL(`/store/${encodeURIComponent(slug)}`, window.location.origin).toString());
  }, [slug]);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setTypeId(query.get("type") || "");
    setSectionId(query.get("section") || "");
    const googleError = query.get("customerAuthError");
    if (googleError === "google_not_configured") {
      setAuthError("Google sign-in is not configured for this store yet.");
    } else if (googleError === "google_account_conflict") {
      setAuthError("This Google account conflicts with an existing customer account. Sign in with email or contact support.");
    } else if (googleError) {
      setAuthError("Google sign-in could not be completed. Please try again.");
    }
  }, []);
  const loadOrderChat = useCallback(async (token) => {
    const result = await api("/customer/order-chat", { headers: { Authorization: `Bearer ${token}` } });
    setChat(result);
    setOrder(result.order);
  }, []);

  const refreshStorefront = useCallback(async (isCurrent) => {
    const [result, catalog, purchaseForm] = await Promise.all([
      api(`/store/${encodeURIComponent(slug)}?catalog=metadata`),
      api(`/store/${encodeURIComponent(slug)}/product-types`),
      api(`/store/${encodeURIComponent(slug)}/purchase-form`)
    ]);
    if (!isCurrent()) return;
    if (result.canonicalSlug && result.canonicalSlug !== slug) {
      const savedCart = window.sessionStorage.getItem(cartKey(slug));
      if (savedCart) window.sessionStorage.setItem(cartKey(result.canonicalSlug), savedCart);
      const savedChatAccess = window.localStorage.getItem(accessKey(slug));
      if (savedChatAccess) window.localStorage.setItem(accessKey(result.canonicalSlug), savedChatAccess);
      window.location.replace(`/store/${encodeURIComponent(result.canonicalSlug)}${window.location.search}${window.location.hash}`);
      return;
    }
    storeLoaded.current = true;
    const fields = purchaseForm.fields || [];
    setPurchaseFormFields(fields);
    setPurchaseAnswers((current) => Object.fromEntries(
      fields.filter((field) => Object.prototype.hasOwnProperty.call(current, field.key))
        .map((field) => [field.key, current[field.key]])
    ));
    setStore((current) => ({
      ...result,
      productTypes: catalog.items,
      productCount: catalog.productCount,
      sections: [],
      products: current?.products || []
    }));
    setCatalogRefresh((current) => current + 1);
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    let timer;
    let loadStore;
    let onVisibilityChange;
    catalogRequestId.current += 1;
    storeLoaded.current = false;
    setStore(null);
    setError("");
    setProductId("");
    setVariantId("");
    setSections([]);
    setSectionsReadyFor("");
    setSectionsError("");
    setCatalogPagination({ page: 1, limit: 24, total: 0, pages: 0 });
    setCatalogError("");
    setCategoryFilter("");
    setSizeFilter("");
    setColorFilter("");
    setAvailabilityFilter("all");
    setPriceMin(null);
    setPriceMax(null);
    setWishlist([]);
    setWishlistReady(false);
    setWishlistOnly(false);
    const savedWishlist = window.localStorage.getItem(wishlistKey(slug));
    if (savedWishlist) {
      try {
        const parsedWishlist = JSON.parse(savedWishlist);
        setWishlist(Array.isArray(parsedWishlist) ? parsedWishlist : []);
      } catch {
        window.localStorage.removeItem(wishlistKey(slug));
      }
    }
    setWishlistReady(true);
    setCart([]);
    setCartProducts([]);
    setCartReady(false);
    setOrder(null);
    setChatToken("");
    setChat(null);
    setChatError("");
    setCustomerAccount(null);
    setCustomer({ name: "", phone: "", email: "", address: "", location: "", instructions: "" });
    setPurchaseFormFields([]);
    setPurchaseAnswers({});
    const initializeStorefront = async () => {
      let account = null;
      try {
        const result = await api("/customer/auth/me");
        account = result.customer;
      } catch (reason) {
        if (!active) return;
        if (reason.status !== 401) {
          setError(reason.message);
          return;
        }
      }
      if (!active) return;
      setCustomerAccount(account);
      if (account) {
        setCustomer((current) => ({
          ...current,
          name: current.name || account.name,
          email: account.email
        }));
      }
      const savedCart = window.sessionStorage.getItem(cartKey(slug));
      if (savedCart) {
        try {
          const parsedCart = JSON.parse(savedCart);
          const validCart = Array.isArray(parsedCart) ? parsedCart : [];
          setCart(validCart);
          const productIds = [...new Set(validCart.map((line) => line.productId).filter(Boolean))];
          if (productIds.length) {
            const query = new URLSearchParams({ ids: productIds.join(","), limit: "48" });
            api(`/store/${encodeURIComponent(slug)}/products?${query}`)
              .then((result) => { if (active) setCartProducts(result.items); })
              .catch((reason) => { if (active) setCatalogError(reason.message); });
          }
        } catch {
          window.sessionStorage.removeItem(cartKey(slug));
        }
      }
      setCartReady(true);
      idempotencyKey.current = "";
      loadStore = async () => {
        try {
          await refreshStorefront(() => active);
          if (!active) return;
          setError("");
        } catch (reason) {
          if (active && !storeLoaded.current) setError(reason.message);
          else if (active) setCatalogError(reason.message);
        }
      };
      loadStore();
      timer = window.setInterval(loadStore, 30000);
      window.addEventListener("focus", loadStore);
      onVisibilityChange = () => {
        if (document.visibilityState === "visible") loadStore();
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
      const saved = window.localStorage.getItem(accessKey(slug));
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed.accessToken) {
            setChatToken(parsed.accessToken);
            loadOrderChat(parsed.accessToken).catch(() => {
              if (active) setChatError("Order chat access expired. Verify your order details to continue.");
            });
          }
        } catch {
          window.localStorage.removeItem(accessKey(slug));
        }
      }
    };
    initializeStorefront();
    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
      if (loadStore) window.removeEventListener("focus", loadStore);
      if (onVisibilityChange) document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [slug, loadOrderChat, refreshStorefront]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(catalogSearch.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [catalogSearch]);

  useEffect(() => {
    if (!store || !typeId) {
      setSections([]);
      setSectionsReadyFor("");
      setSectionsLoading(false);
      setSectionsError("");
      return undefined;
    }
    let active = true;
    setSections([]);
    setSectionsReadyFor("");
    setSectionsLoading(true);
    setSectionsError("");
    api(`/store/${encodeURIComponent(slug)}/product-types/${encodeURIComponent(typeId)}/sections`)
      .then((result) => {
        if (active) {
          setSections(result.items);
          setSectionsReadyFor(typeId);
        }
      })
      .catch((reason) => {
        if (active) setSectionsError(reason.message);
      })
      .finally(() => {
        if (active) setSectionsLoading(false);
      });
    return () => { active = false; };
  }, [slug, store?.tenant?._id, typeId, catalogRefresh]);

  useEffect(() => {
    if (!store) return;
    if (typeId && !store.productTypes.some((productType) => productType._id === typeId)) {
      setTypeId("");
      setSectionId("");
      return;
    }
    if (sectionId && sectionsReadyFor === typeId && !sections.some((section) => section._id === sectionId)) {
      setSectionId("");
    }
  }, [store, typeId, sectionId, sections, sectionsReadyFor]);

  useEffect(() => {
    if (!store || (typeId && sectionsReadyFor !== typeId)) return undefined;
    if (typeId && sectionId && !sections.some((section) => section._id === sectionId)) {
      setSectionId("");
      return undefined;
    }
    if (typeId && !sectionId) {
      setCatalogPagination({ page: 1, limit: 24, total: 0, pages: 0 });
      setCatalogLoading(false);
      setCatalogError("");
      return undefined;
    }
    let active = true;
    const requestId = ++catalogRequestId.current;
    const pageQuery = catalogPageQuery(1);
    const path = sectionId
      ? `/store/${encodeURIComponent(slug)}/sections/${encodeURIComponent(sectionId)}/products?${pageQuery}`
      : `/store/${encodeURIComponent(slug)}/products?${pageQuery}`;
    setCatalogLoading(true);
    setCatalogError("");
    setCatalogPagination((current) => ({ ...current, page: 1 }));
    api(path)
      .then((result) => {
        if (!active || requestId !== catalogRequestId.current) return;
        setStore((current) => current ? { ...current, products: result.items } : current);
        setCatalogPagination(result.pagination);
      })
      .catch((reason) => {
        if (active && requestId === catalogRequestId.current) setCatalogError(reason.message);
      })
      .finally(() => {
        if (active && requestId === catalogRequestId.current) setCatalogLoading(false);
      });
    return () => { active = false; };
  }, [slug, store?.tenant?._id, typeId, sectionId, sectionsReadyFor, debouncedSearch, sortBy, categoryFilter,
    sizeFilter, colorFilter, availabilityFilter, priceMin, priceMax, catalogRefresh]);

  useEffect(() => {
    if (slug && wishlistReady) window.localStorage.setItem(wishlistKey(slug), JSON.stringify(wishlist));
  }, [wishlist, wishlistReady, slug]);

  useEffect(() => {
    if (!slug || !cartReady) return;
    if (cart.length) window.sessionStorage.setItem(cartKey(slug), JSON.stringify(cart));
    else window.sessionStorage.removeItem(cartKey(slug));
  }, [cart, cartReady, slug]);

  useEffect(() => {
    if (!slug || !store) return;
    const url = new URL(window.location.href);
    if (typeId) url.searchParams.set("type", typeId);
    else url.searchParams.delete("type");
    if (sectionId) url.searchParams.set("section", sectionId);
    else url.searchParams.delete("section");
    window.history.replaceState(window.history.state, "", url);
  }, [slug, store, typeId, sectionId]);

  useEffect(() => {
    const handlePopState = () => {
      const query = new URLSearchParams(window.location.search);
      setTypeId(query.get("type") || "");
      setSectionId(query.get("section") || "");
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (!store) return;
    const sectionProducts = typeId && !sectionId
      ? []
      : sectionId
        ? store.products.filter((item) => String(item.sectionId?._id || item.sectionId || "") === sectionId)
        : store.products;
    if (!sectionProducts.some((item) => item._id === productId)) {
      const first = sectionProducts[0];
      setProductId(first?._id || "");
      setVariantId(first?.variants.find((option) => option.stock > 0)?._id || first?.variants[0]?._id || "");
      setQuantity(1);
    }
  }, [store, typeId, sectionId, productId]);

  useEffect(() => {
    if (!chatToken) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const result = await api("/customer/order-chat", { headers: { Authorization: `Bearer ${chatToken}` } });
        if (active) { setChat(result); setChatError(""); }
      } catch (reason) {
        if (active) setChatError(reason.message);
      }
    };
    const timer = window.setInterval(refresh, 3000);
    return () => { active = false; window.clearInterval(timer); };
  }, [chatToken]);

  const productsInSection = useMemo(() => {
    if (!store) return [];
    if (typeId && !sectionId) return [];
    if (!sectionId) return store.products;
    return store.products.filter((item) => String(item.sectionId?._id || item.sectionId || "") === sectionId);
  }, [store, typeId, sectionId]);
  const productPrice = (item) => {
    const prices = item.variants.map((option) => option.price ?? item.price);
    const regular = prices.length ? Math.min(...prices) : item.price;
    return item.promotionalPrice == null ? regular : Math.min(regular, item.promotionalPrice);
  };
  const productStock = (item) => item.variants.reduce((total, option) => total + option.stock, 0);
  const productAttributeValues = (item, key) => [...new Set(item.variants.flatMap((option) =>
    attributesForVariant(option)
      .filter((attribute) => attribute.name.toLowerCase() === key)
      .map((attribute) => attribute.value)
  ).filter(Boolean))];
  const allPrices = store?.products.flatMap((item) => [
    ...item.variants.map((option) => option.price ?? item.price),
    ...(item.promotionalPrice == null ? [] : [item.promotionalPrice])
  ]) || [];
  const priceBounds = {
    min: allPrices.length ? Math.floor(Math.min(...allPrices)) : 0,
    max: allPrices.length ? Math.ceil(Math.max(...allPrices)) : 0
  };
  const filterPriceMin = priceMin ?? priceBounds.min;
  const filterPriceMax = priceMax ?? priceBounds.max;
  const categories = [...new Set((store?.products || []).map((item) =>
    categoryForProduct(item)
  ))];
  const sizes = [...new Set((store?.products || []).flatMap((item) =>
    [...productAttributeValues(item, "size"), ...productAttributeValues(item, "number")]
  ))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const colors = [...new Set((store?.products || []).flatMap((item) => productAttributeValues(item, "color")))]
    .sort((a, b) => a.localeCompare(b));
  const filteredProducts = useMemo(() => {
    const filtered = productsInSection.filter((item) => {
      const category = categoryForProduct(item);
      const matchesSearch = `${item.name} ${category} ${item.description} ${item.variants.map(variantSummary).join(" ")}`
        .toLowerCase().includes(catalogSearch.trim().toLowerCase());
      const matchesPrice = productPrice(item) >= filterPriceMin && productPrice(item) <= filterPriceMax;
      const matchesAvailability = availabilityFilter === "all"
        || (availabilityFilter === "in-stock" ? productStock(item) > 0 : productStock(item) === 0);
      const matchesSize = !sizeFilter
        || productAttributeValues(item, "size").includes(sizeFilter)
        || productAttributeValues(item, "number").includes(sizeFilter);
      const matchesColor = !colorFilter || productAttributeValues(item, "color").includes(colorFilter);
      return matchesSearch
        && (!categoryFilter || category === categoryFilter)
        && matchesPrice
        && matchesAvailability
        && matchesSize
        && matchesColor
        && (!wishlistOnly || wishlist.includes(item._id));
    });
    if (sortBy === "price-asc") filtered.sort((a, b) => productPrice(a) - productPrice(b));
    if (sortBy === "price-desc") filtered.sort((a, b) => productPrice(b) - productPrice(a));
    if (sortBy === "newest") filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return filtered;
  }, [productsInSection, store, catalogSearch, categoryFilter, filterPriceMin, filterPriceMax,
    availabilityFilter, sizeFilter, colorFilter, wishlistOnly, wishlist, sortBy]);
  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const pageProducts = filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  function catalogPageQuery(page) {
    const query = new URLSearchParams({
      page: String(page),
      limit: "24",
      search: debouncedSearch,
      sort: sortBy
    });
    if (categoryFilter) query.set("category", categoryFilter);
    if (sizeFilter) query.set("size", sizeFilter);
    if (colorFilter) query.set("color", colorFilter);
    if (availabilityFilter !== "all") query.set("availability", availabilityFilter);
    if (priceMin !== null) query.set("priceMin", String(priceMin));
    if (priceMax !== null) query.set("priceMax", String(priceMax));
    return query;
  }
  function categoryForProduct(item) {
    const sectionId = item.sectionId?._id || item.sectionId;
    return sections.find((section) => section._id === sectionId)?.name
      || item.category
      || store?.tenant.category
      || "Other";
  }
  const product = useMemo(() =>
    productsInSection.find((item) => item._id === productId) || productsInSection[0],
  [productsInSection, productId]);
  const variants = product?.variants || [];
  const variant = variants.find((item) => item._id === variantId) || variants.find((item) => item.stock > 0) || variants[0];
  const attributeOptions = [...new Map(variants.flatMap((item) => attributesForVariant(item))
    .map((attribute) => [attribute.name.toLowerCase(), attribute.name])).entries()]
    .map(([key, name]) => ({
      key,
      name,
      values: [...new Set(variants.flatMap((item) => attributesForVariant(item)
        .filter((attribute) => attribute.name.toLowerCase() === key)
        .map((attribute) => attribute.value)))]
    }));
  function attributeValue(item, key) {
    return attributesForVariant(item).find((attribute) => attribute.name.toLowerCase() === key)?.value || "";
  }
  const matchingOptions = variants.filter((item) =>
    attributeOptions.every(({ key }) => attributeValue(item, key) === attributeValue(variant || {}, key))
  );
  const imageList = product ? [...new Set([variant?.imageUrl, product.imageUrl, ...(product.images || [])].filter(Boolean))] : [];
  const regularPrice = variant?.price ?? product?.price ?? 0;
  const displayPrice = product?.promotionalPrice == null
    ? regularPrice
    : Math.min(regularPrice, product.promotionalPrice);
  const cartTotal = cart.reduce((total, line) => {
    const item = cartProducts.find((entry) => entry._id === line.productId);
    const option = item?.variants.find((entry) => entry._id === line.variantId);
    if (!item || !option) return total;
    const regular = option.price ?? item.price;
    const price = item.promotionalPrice == null ? regular : Math.min(regular, item.promotionalPrice);
    return total + price * line.quantity;
  }, 0);
  const cartCount = cart.reduce((total, line) => total + line.quantity, 0);
  useEffect(() => {
    setCurrentPage(1);
  }, [typeId, sectionId, catalogSearch, categoryFilter, sizeFilter, colorFilter, availabilityFilter,
    priceMin, priceMax, wishlistOnly, sortBy]);

  useEffect(() => {
    if (currentPage > pageCount) setCurrentPage(pageCount);
  }, [currentPage, pageCount]);

  function clearFilters() {
    setCategoryFilter("");
    setSizeFilter("");
    setColorFilter("");
    setAvailabilityFilter("all");
    setPriceMin(null);
    setPriceMax(null);
    setCatalogSearch("");
    chooseType("");
    setWishlistOnly(false);
  }

  function toggleWishlist(itemId) {
    setWishlist((current) => current.includes(itemId)
      ? current.filter((id) => id !== itemId)
      : [...current, itemId]);
  }

  function quickAddToCart(item) {
    const availableVariant = item.variants.find((option) => option.stock > 0);
    if (!availableVariant) return;
    const existing = cart.find((line) => line.productId === item._id && line.variantId === availableVariant._id);
    if ((existing?.quantity || 0) + 1 > availableVariant.stock) {
      setOrderError("Cart quantity exceeds the available stock for this option.");
      return;
    }
    setProductId(item._id);
    setVariantId(availableVariant._id);
    setQuantity(1);
    setCartProducts((current) => [...current.filter((entry) => entry._id !== item._id), item]);
    setCart((current) => existing
      ? current.map((line) => line === existing ? { ...line, quantity: line.quantity + 1 } : line)
      : [...current, { productId: item._id, variantId: availableVariant._id, quantity: 1 }]);
    setOrderError("");
    document.getElementById("order-configurator")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function chooseType(id) {
    setTypeId(id);
    setSectionId("");
    setCurrentPage(1);
    setCategoryFilter("");
    setSizeFilter("");
    setColorFilter("");
    setAvailabilityFilter("all");
    setPriceMin(null);
    setPriceMax(null);
    setWishlistOnly(false);
    if (!id) setFiltersOpen(false);
    setProductId("");
    setVariantId("");
    setQuantity(1);
  }

  function chooseSection(id) {
    setSectionId(id);
    setFiltersOpen(false);
    setCurrentPage(1);
    setCategoryFilter("");
    setSizeFilter("");
    setColorFilter("");
    setAvailabilityFilter("all");
    setPriceMin(null);
    setPriceMax(null);
    setWishlistOnly(false);
    setProductId("");
    setVariantId("");
    setQuantity(1);
  }

  async function loadMoreProducts() {
    if (!store || catalogLoading || catalogPagination.page >= catalogPagination.pages) return;
    const requestId = ++catalogRequestId.current;
    const nextPage = catalogPagination.page + 1;
    const pageQuery = catalogPageQuery(nextPage);
    const path = sectionId
      ? `/store/${encodeURIComponent(slug)}/sections/${encodeURIComponent(sectionId)}/products?${pageQuery}`
      : `/store/${encodeURIComponent(slug)}/products?${pageQuery}`;
    setCatalogLoading(true);
    setCatalogError("");
    try {
      const result = await api(path);
      if (requestId !== catalogRequestId.current) return;
      setStore((current) => current ? {
        ...current,
        products: [...current.products, ...result.items.filter((item) => !current.products.some((existing) => existing._id === item._id))]
      } : current);
      setCatalogPagination(result.pagination);
    } catch (reason) {
      if (requestId === catalogRequestId.current) setCatalogError(reason.message);
    } finally {
      if (requestId === catalogRequestId.current) setCatalogLoading(false);
    }
  }

  function chooseProduct(id) {
    const selected = store?.products.find((item) => item._id === id);
    setProductId(id);
    setVariantId(selected?.variants.find((item) => item.stock > 0)?._id || selected?.variants[0]?._id || "");
    setQuantity(1);
  }

  function renderProductCards(items) {
    return items.map((item) => {
      const prices = item.variants.map((option) => option.price ?? item.price);
      const basePrice = prices.length ? Math.min(...prices) : item.price;
      const currentPrice = productPrice(item);
      const itemStock = item.variants.reduce((total, option) => total + option.stock, 0);
      const colorValues = [...new Set(item.variants.map((option) => attributeValue(option, "color")).filter(Boolean))].slice(0, 5);
      const sizeValues = [...new Set(item.variants.map((option) => attributeValue(option, "size") || attributeValue(option, "number")).filter(Boolean))].slice(0, 7);
      const discounted = currentPrice < basePrice;
      const category = categoryForProduct(item);
      return <article className={`store-product ${product?._id === item._id ? "selected" : ""}`} key={item._id}>
        <div className="store-product-image">
          <button type="button" className="store-product-image-button" onClick={() => chooseProduct(item._id)} aria-label={`View ${item.name}`}>
            {item.imageUrl || item.images?.[0] ? <img src={item.imageUrl || item.images[0]} alt={item.name} /> : <ShoppingBag size={26} />}
          </button>
          {discounted && <span className="store-product-tag">Sale</span>}
          <button type="button" className={`store-wishlist-button ${wishlist.includes(item._id) ? "active" : ""}`} onClick={() => toggleWishlist(item._id)} aria-label={`${wishlist.includes(item._id) ? "Remove" : "Add"} ${item.name} ${wishlist.includes(item._id) ? "from" : "to"} wishlist`} aria-pressed={wishlist.includes(item._id)}><Heart size={17} fill={wishlist.includes(item._id) ? "currentColor" : "none"} /></button>
          {itemStock === 0 && <span className="store-product-stock sold-out">Sold out</span>}
        </div>
        <div className="store-product-copy">
          <small className="store-product-category">{category}</small>
          <b>{item.name}</b>
          <div className="store-product-price-row"><span>{money(currentPrice)}</span>{discounted && <del>{money(basePrice)}</del>}</div>
          {colorValues.length > 0 && <div className="store-product-swatches" aria-label={`Available colors: ${colorValues.join(", ")}`}>{colorValues.map((value) => <i className={`color-dot color-${value.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} title={value} key={value} />)}</div>}
          {sizeValues.length > 0 && <div className="store-product-sizes" aria-label={`Available sizes: ${sizeValues.join(", ")}`}>{sizeValues.map((value) => <small key={value}>{value}</small>)}</div>}
          <button type="button" className="store-product-details" onClick={() => { chooseProduct(item._id); document.getElementById("order-configurator")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Product details <ArrowRight size={13} /></button>
          <button type="button" className="store-quick-add" onClick={() => quickAddToCart(item)} disabled={itemStock === 0}><ShoppingBag size={14} /> {itemStock === 0 ? "Sold out" : "Buy now"}</button>
        </div>
      </article>;
    });
  }

  function chooseAttribute(key, value) {
    const matchesValue = variants.filter((item) => attributeValue(item, key) === value);
    const matchesCurrent = matchesValue.filter((item) =>
      attributeOptions.every((attribute) => attribute.key === key
        || !attributeValue(variant || {}, attribute.key)
        || attributeValue(item, attribute.key) === attributeValue(variant || {}, attribute.key))
    );
    const updated = matchesCurrent.find((item) => item.stock > 0)
      || matchesValue.find((item) => item.stock > 0)
      || matchesCurrent[0]
      || matchesValue[0];
    setVariantId(updated?._id || "");
    setQuantity(1);
  }

  function addToCart() {
    if (!variant || variant.stock < 1) return;
    const requestedQuantity = Number(quantity);
    const line = cart.find((item) => item.productId === product._id && item.variantId === variant._id);
    if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity + (line?.quantity || 0) > variant.stock) {
      setOrderError("Cart quantity exceeds the available stock for this option.");
      return;
    }
    setCart((current) => line
      ? current.map((item) => item === line ? { ...item, quantity: item.quantity + requestedQuantity } : item)
      : [...current, { productId: product._id, variantId: variant._id, quantity: requestedQuantity }]);
    setCartProducts((current) => [...current.filter((item) => item._id !== product._id), product]);
    setOrderError("");
  }

  function updateCartQuantity(line, value) {
    const nextQuantity = Number(value);
    const item = cartProducts.find((entry) => entry._id === line.productId);
    const option = item?.variants.find((entry) => entry._id === line.variantId);
    if (!option || !Number.isInteger(nextQuantity) || nextQuantity < 1 || nextQuantity > option.stock) return;
    setCart((current) => current.map((entry) => entry === line ? { ...entry, quantity: nextQuantity } : entry));
  }

  function removeCartItem(line) {
    setCart((current) => current.filter((entry) => entry !== line));
  }

  function continueToCustomerLogin() {
    if (cart.length) window.sessionStorage.setItem(cartKey(slug), JSON.stringify(cart));
    const returnTo = `/store/${encodeURIComponent(slug)}?checkout=1`;
    window.location.assign(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  }

  async function signOutCustomer() {
    setAuthBusy(true);
    setAuthError("");
    try {
      await api("/customer/auth/logout", { method: "POST" });
      setCustomerAccount(null);
      window.location.assign(`/login?returnTo=${encodeURIComponent(`/store/${slug}`)}`);
    } catch (reason) {
      setAuthError(reason.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function submitOrder(event) {
    event.preventDefault();
    if (!cart.length) {
      setOrderError("Add at least one product option to your cart before placing the order.");
      return;
    }
    if (!customerAccount) {
      setOrderError("Sign in or create a customer account before placing your order.");
      return;
    }
    setBusy(true);
    setOrderError("");
    try {
      if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
      const response = await api(`/store/${encodeURIComponent(slug)}/orders`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey.current },
        body: JSON.stringify({
          items: cart.map(({ productId: itemProductId, variantId: itemVariantId, quantity: itemQuantity }) => ({ productId: itemProductId, variantId: itemVariantId, quantity: itemQuantity })),
          customer,
          purchaseFields: purchaseAnswers,
          paymentMethod,
          ...(paymentMethod === "pay_on_delivery" ? {} : {
            paymentDetails: { ...paymentDetails, paidAmount: Number(paymentDetails.paidAmount) }
          })
        })
      });
      setOrder(response.order);
      setCart([]);
      setPurchaseAnswers({});
      idempotencyKey.current = "";
      setAccessForm({ orderNumber: response.order.orderNumber, name: customer.name, phone: customer.phone });
      if (response.accessToken) {
        window.localStorage.setItem(accessKey(slug), JSON.stringify({ accessToken: response.accessToken, orderNumber: response.order.orderNumber }));
        setChatToken(response.accessToken);
        try {
          await loadOrderChat(response.accessToken);
        } catch (reason) {
          setChatError(reason.message);
        }
      }
    } catch (reason) {
      if (reason.status === 401) {
        setCustomerAccount(null);
        setAuthError(reason.message);
      }
      setOrderError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  async function verifyOrder(event) {
    event.preventDefault();
    setChatBusy(true);
    setChatError("");
    try {
      const result = await api(`/store/${encodeURIComponent(slug)}/orders/${encodeURIComponent(accessForm.orderNumber)}/chat/access`, {
        method: "POST",
        body: JSON.stringify({ name: accessForm.name, phone: accessForm.phone })
      });
      window.localStorage.setItem(accessKey(slug), JSON.stringify({ accessToken: result.accessToken, orderNumber: result.order.orderNumber }));
      setChatToken(result.accessToken);
      setOrder(result.order);
      await loadOrderChat(result.accessToken);
    } catch (reason) {
      setChatError(reason.message);
    } finally {
      setChatBusy(false);
    }
  }

  async function sendChatMessage(event) {
    event.preventDefault();
    if (!chatToken || !chatBody.trim()) return;
    setChatBusy(true);
    setChatError("");
    try {
      const result = await api("/customer/order-chat/messages", {
        method: "POST",
        headers: { Authorization: `Bearer ${chatToken}` },
        body: JSON.stringify({ body: chatBody })
      });
      setChatBody("");
      setChat((current) => current ? { ...current, conversation: result.conversation } : current);
    } catch (reason) {
      setChatError(reason.message);
    } finally {
      setChatBusy(false);
    }
  }

  if (error) return <main className="storefront-page vendora-shop"><div className="state-box"><b>Store unavailable</b><p>{error}</p></div></main>;
  if (!store) return <main className="storefront-page vendora-shop">
    <div className="storefront-grid store-initial-skeleton" aria-label="Loading storefront">
      <aside className="store-filter-sidebar"><div className="store-filter-heading"><h2>Shop by category</h2></div><div className="store-nav-skeleton"><i /><i /><i /><i /></div></aside>
      <div className="store-product-grid store-product-skeletons"><i /><i /><i /><i /></div>
    </div>
  </main>;

  const storeLogo = store.tenant.loginPage?.logo;
  return <main className="storefront-page vendora-shop">
    <header className="storefront-header">
      <a href={`/store/${slug}`} className="store-brand" aria-label={`${store.tenant.name} home`}>
        {storeLogo ? <img className="store-logo-image" src={storeLogo} alt="" /> : <span className="brand-mark">{store.tenant.name.trim().charAt(0).toUpperCase() || "S"}</span>}
        <b>{store.tenant.name}</b>
      </a>
      <nav className="store-main-nav" aria-label="Main navigation">
        <a href="#top">Home</a><a className="active" href="#shop">Shop</a><a href="#categories">Categories</a><a href="#about">About</a>
      </nav>
      <label className="store-header-search"><Search size={16} /><input type="search" aria-label="Search products" placeholder="Search products..." value={catalogSearch} onChange={(event) => setCatalogSearch(event.target.value)} /></label>
      <div className="storefront-header-actions">
        <a className="store-account-link" href={customerAccount ? "/customer/orders" : `/login?returnTo=${encodeURIComponent(`/store/${slug}`)}`} aria-label={customerAccount ? "My orders" : "Sign in"}><UserRound size={19} /></a>
        <button type="button" className={`store-header-icon ${wishlistOnly ? "active" : ""}`} onClick={() => setWishlistOnly((current) => !current)} aria-label={wishlistOnly ? "Show all products" : "Show wishlist"} aria-pressed={wishlistOnly}><Heart size={19} fill={wishlistOnly ? "currentColor" : "none"} /></button>
        <button className="button primary compact store-cart-nav" type="button" onClick={() => document.getElementById("order-configurator")?.scrollIntoView({ behavior: "smooth", block: "start" })}><ShoppingBag size={16} /><span>Cart</span><b>{cartCount}</b></button>
        {customerAccount && <button type="button" className="store-signout" onClick={signOutCustomer} disabled={authBusy}>Sign out</button>}
      </div>
    </header>
    <div id="top" className="store-breadcrumb"><a href="#top">Home</a><span>/</span><b>Shop</b></div>
    <section className="store-intro">
      <p className="eyebrow"><span /> THE {store.tenant.name.toUpperCase()} COLLECTION</p>
      <h1>Discover Our Collection</h1>
      <p>Explore quality products selected just for you.</p>
    </section>
    {order && <section className="order-confirmation"><CheckCircle2 size={30} /><h2>Order received</h2><p>Your order <b>{order.orderNumber}</b> was saved for this store.</p><div className="confirmation-details"><span>Amount</span><b>{money(order.total)}</b><span>Payment</span><b className="warning-text">Pending verification</b></div><p className="footnote">No payment provider is connected. Your order is not marked paid. Use Order Support below to discuss this order with the business.</p><a className="button subtle" href="/customer/orders">View my orders</a></section>}
    <div className="storefront-grid" id="shop">
      <aside id="categories" className={`store-filter-sidebar ${filtersOpen ? "open" : ""}`} aria-label="Shop categories and product filters">
        <div className="store-filter-heading"><h2>Shop by category</h2><button type="button" onClick={clearFilters}>Clear all</button><button type="button" className="store-filter-close" onClick={() => setFiltersOpen(false)} aria-label="Close categories and filters"><X size={17} /></button></div>
        <nav className="store-category-tree" aria-label="Product types">
          <button type="button" className={`store-category-all ${!typeId ? "selected" : ""}`} onClick={() => chooseType("")} aria-current={!typeId ? "page" : undefined}>
            <Tag size={16} /><span>All products</span><small>{store.productCount || 0}</small>
          </button>
          {store.productTypes.map((productType) => <div className={`store-category-item ${typeId === productType._id ? "selected" : ""}`} key={productType._id}>
            <button type="button" className="store-type-select" onClick={() => chooseType(productType._id)} aria-current={typeId === productType._id ? "page" : undefined}>
              {productType.imageUrl ? <img src={productType.imageUrl} alt="" /> : <Boxes size={16} />}
              <span>{productType.name}</span><small>{productType.productCount || 0}</small>
            </button>
            {productType.sectionCount > 0 && <button type="button" className="store-type-expand" onClick={() => chooseType(typeId === productType._id ? "" : productType._id)} aria-label={`${typeId === productType._id ? "Collapse" : "Expand"} ${productType.name} sections`} aria-expanded={typeId === productType._id}>
              {typeId === productType._id ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </button>}
            {typeId === productType._id && <div className="store-section-links">
              {sectionsLoading && <div className="store-nav-skeleton" aria-label="Loading sections"><i /><i /><i /></div>}
              {sectionsError && <p className="store-nav-error" role="alert">{sectionsError} <button type="button" onClick={() => setCatalogRefresh((current) => current + 1)}>Retry</button></p>}
              {!sectionsLoading && !sectionsError && sections.map((section) => <button type="button" className={sectionId === section._id ? "selected" : ""} onClick={() => chooseSection(section._id)} key={section._id}>
                <span>{section.name}</span><small>{section.productCount || 0}</small>
              </button>)}
              {!sectionsLoading && !sectionsError && !sections.length && <p className="store-nav-empty">No published sections yet.</p>}
            </div>}
          </div>)}
        </nav>
        <label className="store-filter-search"><Search size={15} /><input type="search" aria-label="Filter products" placeholder="Search products" value={catalogSearch} onChange={(event) => setCatalogSearch(event.target.value)} /></label>
        <section className="store-filter-group"><h3>Category</h3>{categories.map((category) => <label className="store-filter-option" key={category}><input type="checkbox" checked={categoryFilter === category} onChange={() => setCategoryFilter(categoryFilter === category ? "" : category)} /><span>{category}</span></label>)}</section>
        <section className="store-filter-group store-price-filter">
          <h3>Price range</h3>
          <label>Minimum <input aria-label="Minimum price" type="range" min={priceBounds.min} max={Math.max(priceBounds.max, priceBounds.min + 1)} value={filterPriceMin} onChange={(event) => setPriceMin(Math.min(Number(event.target.value), filterPriceMax))} /></label>
          <label>Maximum <input aria-label="Maximum price" type="range" min={priceBounds.min} max={Math.max(priceBounds.max, priceBounds.min + 1)} value={filterPriceMax} onChange={(event) => setPriceMax(Math.max(Number(event.target.value), filterPriceMin))} /></label>
          <div className="store-price-values"><span>{money(filterPriceMin)}</span><span>{money(filterPriceMax)}</span></div>
        </section>
        {sizes.length > 0 && <section className="store-filter-group"><h3>Size</h3><div className="store-filter-chips">{sizes.map((size) => <button type="button" className={sizeFilter === size ? "selected" : ""} onClick={() => setSizeFilter(sizeFilter === size ? "" : size)} aria-pressed={sizeFilter === size} key={size}>{size}</button>)}</div></section>}
        {colors.length > 0 && <section className="store-filter-group"><h3>Color</h3><div className="store-filter-color-list">{colors.map((color) => <label className="store-filter-option" key={color}><input type="checkbox" checked={colorFilter === color} onChange={() => setColorFilter(colorFilter === color ? "" : color)} /><span className={`color-dot color-${color.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} /><span>{color}</span></label>)}</div></section>}
        <section className="store-filter-group"><h3>Availability</h3>{[["all", "All products"], ["in-stock", "In stock"], ["out-of-stock", "Out of stock"]].map(([value, label]) => <label className="store-filter-option" key={value}><input type="radio" name="product-availability" checked={availabilityFilter === value} onChange={() => setAvailabilityFilter(value)} /><span>{label}</span></label>)}</section>
        <button type="button" className="store-filter-apply" onClick={() => setFiltersOpen(false)}>{typeId && !sectionId ? `View ${sections.length} sections` : `Show ${filteredProducts.length} products`}</button>
      </aside>
      <section className="store-collection">
        <div className="store-section-head">
          <div><p className="eyebrow">{sectionId ? "SECTION COLLECTION" : typeId ? "BROWSE SECTIONS" : "CURATED FOR YOU"}</p><h2>{sectionId ? sections.find((item) => item._id === sectionId)?.name : typeId ? store.productTypes.find((item) => item._id === typeId)?.name : "All products"}</h2>
            {sectionId && sections.find((item) => item._id === sectionId)?.description && <p className="store-section-description">{sections.find((item) => item._id === sectionId)?.description}</p>}
            {typeId && !sectionId && store.productTypes.find((item) => item._id === typeId)?.description && <p className="store-section-description">{store.productTypes.find((item) => item._id === typeId)?.description}</p>}
          </div>
          <span>{sectionId ? `${catalogPagination.total} products in this section` : typeId ? `${sections.length} sections` : `${catalogPagination.total} products`}</span>
        </div>
        <button type="button" className="store-mobile-filter-toggle" onClick={() => setFiltersOpen(true)} aria-expanded={filtersOpen} aria-controls="categories"><Boxes size={15} /> Categories</button>
        {typeId && !sectionId ? sectionsLoading
          ? <div className="store-section-card-grid" aria-label="Loading sections"><i /><i /><i /></div>
          : sectionsError
            ? <div className="store-empty-products" role="alert"><b>Couldn’t load sections</b><p>{sectionsError}</p><button type="button" onClick={() => setCatalogRefresh((current) => current + 1)}>Retry</button></div>
            : sections.length
              ? <div className="store-section-card-grid">{sections.map((section) => <button type="button" className="store-section-card" onClick={() => chooseSection(section._id)} key={section._id}>
                {section.imageUrl ? <img src={section.imageUrl} alt="" /> : <span className="store-section-card-icon"><Tag size={22} /></span>}
                <span className="store-section-card-copy"><b>{section.name}</b><small>{section.productCount || 0} {section.productCount === 1 ? "product" : "products"}</small>{section.description && <span>{section.description}</span>}</span>
                <ChevronRight size={17} />
              </button>)}</div>
              : <div className="store-empty-products"><Boxes size={24} /><b>No sections available</b><p>This product type has no published sections yet.</p></div>
          : <>
        <div className="store-catalog-toolbar">
          <span className="store-result-count">{filteredProducts.length} products</span>
          <label className="store-sort-control">Sort by <select aria-label="Sort products" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="featured">Featured</option><option value="newest">Newest</option><option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option></select></label>
          <div className="store-view-toggle" role="group" aria-label="Product layout">
            <button type="button" className={viewMode === "grid" ? "selected" : ""} onClick={() => setViewMode("grid")} aria-label="Grid view" aria-pressed={viewMode === "grid"}><Grid2X2 size={16} /></button>
            <button type="button" className={viewMode === "list" ? "selected" : ""} onClick={() => setViewMode("list")} aria-label="List view" aria-pressed={viewMode === "list"}><List size={17} /></button>
          </div>
        </div>
        {catalogError && <p className="store-nav-error store-catalog-error" role="alert">{catalogError} <button type="button" onClick={() => setCatalogRefresh((current) => current + 1)}>Retry</button></p>}
        {catalogLoading && !productsInSection.length
          ? <div className="store-product-grid store-product-skeletons" aria-label="Loading products"><i /><i /><i /><i /></div>
          : pageProducts.length
          ? <div className={`store-product-grid ${viewMode === "list" ? "list-view" : ""}`}>{renderProductCards(pageProducts)}</div>
          : <div className="store-empty-products"><ShoppingBag size={24} /><b>{sectionId && catalogPagination.total === 0 ? "No products available in this section yet." : store.products.length || catalogPagination.total ? "No products match these filters" : "Your collection is on its way"}</b><p>{sectionId && catalogPagination.total === 0 ? "Published products assigned to this section will appear here." : store.products.length || catalogPagination.total ? "Try adjusting or clearing your filters to see more products." : "Published products from this store will appear here."}</p>{(store.products.length || catalogPagination.total) > 0 && <button type="button" onClick={clearFilters}>Clear filters</button>}</div>}
        {pageCount > 1 && <nav className="store-pagination" aria-label="Product pages">
          <button type="button" onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} disabled={currentPage === 1}><ArrowLeft size={14} /> Previous</button>
          {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => <button type="button" className={currentPage === page ? "selected" : ""} aria-current={currentPage === page ? "page" : undefined} onClick={() => setCurrentPage(page)} key={page}>{page}</button>)}
          <button type="button" onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))} disabled={currentPage === pageCount}>Next <ArrowRight size={14} /></button>
        </nav>}
        {catalogPagination.page < catalogPagination.pages && <button type="button" className="store-load-more" onClick={loadMoreProducts} disabled={catalogLoading}>{catalogLoading ? "Loading…" : "Load more products"}</button>}
        </>}
      </section>
    </div>
      <section className="checkout-card" id="order-configurator"><div className="store-checkout-card-accent" /><p className="eyebrow"><LockKeyhole size={11} /> SECURE ORDER</p><div className="store-checkout-title"><h2>Complete your order</h2><span>{cartCount} {cartCount === 1 ? "Item" : "Items"}</span></div>{product ? <><div className="checkout-product">{imageList[0] ? <img src={imageList[0]} alt="" /> : <span className="checkout-product-placeholder"><ShoppingBag size={19} /></span>}<span className="checkout-product-copy"><b>{product.name}</b><small>{product.description || `Selected from ${store.tenant.name}`}</small><small className="checkout-product-ready"><i /> {variant?.stock > 0 ? "Ready to order" : "Currently unavailable"}</small></span><strong>{money(displayPrice)}<small> / unit</small></strong></div>
        <form onSubmit={submitOrder}>
          {attributeOptions.map(({ key, name, values }) => {
            const isColor = key === "color";
            return <fieldset className="variant-pill-field" key={key}>
              <legend>{name}</legend>
              <div className={`variant-pill-options ${isColor ? "color-pills" : ""}`}>
                {values.map((value) => {
                  const available = variants.some((item) => attributeValue(item, key) === value && item.stock > 0);
                  const selected = attributeValue(variant || {}, key) === value;
                  return <button
                    type="button"
                    className={`variant-pill ${selected ? "selected" : ""}`}
                    data-attribute={key}
                    disabled={!available}
                    aria-pressed={selected}
                    aria-label={`${name} ${value}${available ? "" : ", out of stock"}`}
                    onClick={() => chooseAttribute(key, value)}
                    key={value}
                  >
                    {isColor && <i className={`color-dot color-${value.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} />}
                    {value}
                  </button>;
                })}
              </div>
            </fieldset>;
          })}
          {!attributeOptions.length && <label>Product option<select required value={variant?._id || ""} onChange={(event) => setVariantId(event.target.value)}><option value="">Choose available option</option>{variants.map((item) => <option value={item._id} disabled={item.stock < 1} key={item._id}>{item.sku || "Standard"} · {item.stock} in stock</option>)}</select></label>}
          {matchingOptions.length > 1 && <label>SKU / variant<select value={variantId} onChange={(event) => setVariantId(event.target.value)}>{matchingOptions.map((item) => <option value={item._id} disabled={item.stock < 1} key={item._id}>{item.sku || "Option"} · {item.stock} in stock</option>)}</select></label>}
          <p className="variant-availability"><i /> {variant ? `${variant.stock} available · ${variantSummary(variant) || "Standard option"}` : "Choose an available option."}</p>
          <label htmlFor="store-order-quantity">Quantity</label><div className="store-quantity-stepper"><button type="button" aria-label="Decrease quantity" disabled={Number(quantity) <= 1} onClick={() => setQuantity((current) => Math.max(1, Number(current) - 1))}>−</button><input id="store-order-quantity" type="number" min="1" max={Math.min(50, variant?.stock || 1)} value={quantity} onChange={(event) => setQuantity(event.target.value)} required /><button type="button" aria-label="Increase quantity" disabled={Number(quantity) >= Math.min(50, variant?.stock || 1)} onClick={() => setQuantity((current) => Math.min(Math.min(50, variant?.stock || 1), Number(current) + 1))}>+</button></div>
          <p className="checkout-selected-subtotal"><span>Selected subtotal</span><b>{money(displayPrice * (Number(quantity) || 0))}</b></p>
          <button className="button subtle full-width store-add-to-cart" type="button" disabled={!variant || variant.stock < 1} onClick={addToCart}><ShoppingBag size={14} /> Add selected option to cart</button>
          {cart.length > 0 && <div className="store-cart"><div className="store-cart-heading"><b>Your cart</b><span>{cart.reduce((sum, item) => sum + item.quantity, 0)} items</span></div>{cart.map((line) => { const cartProduct = cartProducts.find((item) => item._id === line.productId); const cartVariant = cartProduct?.variants.find((item) => item._id === line.variantId); const optionPrice = cartProduct?.promotionalPrice == null ? (cartVariant?.price ?? cartProduct?.price ?? 0) : Math.min(cartVariant?.price ?? cartProduct?.price ?? 0, cartProduct.promotionalPrice); return <div className="store-cart-line" key={`${line.productId}:${line.variantId}`}><span><b>{cartProduct?.name || "Unavailable product"}</b><small>{variantSummary(cartVariant || {}) || "Standard"} · {money(optionPrice)} each</small></span><input aria-label={`Quantity of ${cartProduct?.name || "unavailable product"}`} type="number" min="1" max={cartVariant?.stock || 1} value={line.quantity} onChange={(event) => updateCartQuantity(line, event.target.value)} disabled={!cartVariant} /><button type="button" className="icon-button danger-action" aria-label={`Remove ${cartProduct?.name || "unavailable product"}`} onClick={() => removeCartItem(line)}><X size={14} /></button></div>; })}</div>}
          <div className="checkout-divider" /><div className="store-checkout-totals"><p className="checkout-total"><span>Cart subtotal</span><b>{money(cartTotal)}</b></p><p className="checkout-total"><span>Estimated delivery</span><b>At checkout</b></p></div>
          {customerAccount ? <>
            <div className="customer-account-checkout"><span>Signed in as <b>{customerAccount.email}</b></span><a href="/customer/orders">My orders</a><button type="button" className="text-link" onClick={signOutCustomer} disabled={authBusy}>Sign out</button></div>
            <p className="payment-method-note">Online payment processing is not configured. Orders remain pending until the business verifies payment.</p>
            <h3>Delivery details</h3>
            <label>Payment method<select className="store-payment-method" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="pay_on_delivery">Pay on delivery / arrange with merchant</option><option value="mobile_money">Mobile money (manual verification)</option><option value="bank_transfer">Bank transfer (manual verification)</option></select></label>
            {paymentMethod !== "pay_on_delivery" && <fieldset className="store-payment-details">
              <legend>Payment details</legend>
              <label>Name of sender<input required minLength="2" maxLength="120" autoComplete="name" value={paymentDetails.senderName} onChange={(event) => setPaymentDetails({ ...paymentDetails, senderName: event.target.value })} /></label>
              <label>Number payment was sent from<input required type="tel" minLength="5" maxLength="40" autoComplete="tel" value={paymentDetails.senderPhone} onChange={(event) => setPaymentDetails({ ...paymentDetails, senderPhone: event.target.value })} /></label>
              <label>Transaction / reference number<input required minLength="1" maxLength="120" value={paymentDetails.transactionReference} onChange={(event) => setPaymentDetails({ ...paymentDetails, transactionReference: event.target.value })} /></label>
              <label>Amount sent<input required type="number" min="0.01" max="1000000000" step="0.01" value={paymentDetails.paidAmount} onChange={(event) => setPaymentDetails({ ...paymentDetails, paidAmount: event.target.value })} /></label>
              <label>Date paid<input required type="date" max={new Date().toISOString().slice(0, 10)} value={paymentDetails.paidAt} onChange={(event) => setPaymentDetails({ ...paymentDetails, paidAt: event.target.value })} /></label>
            </fieldset>}
            <label>Full name<input required minLength="2" value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} /></label>
            <label>Phone number<input required value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} /></label>
            <label>Email<input type="email" readOnly value={customerAccount.email} /></label>
            <label>Delivery location <span className="optional-text">Optional</span><input value={customer.location} onChange={(event) => setCustomer({ ...customer, location: event.target.value })} /></label>
            <label>Delivery address<input required minLength="5" value={customer.address} onChange={(event) => setCustomer({ ...customer, address: event.target.value })} /></label>
            <label>Delivery instructions <span className="optional-text">Optional</span><textarea rows="2" value={customer.instructions} onChange={(event) => setCustomer({ ...customer, instructions: event.target.value })} /></label>
            {purchaseFormFields.length > 0 && <fieldset className="store-purchase-custom-fields">
              <legend>Additional purchase details</legend>
              {purchaseFormFields.map((field) => <label key={field.key}>
                <span>{field.label}{field.required && <span className="purchase-required-mark"> *</span>}</span>
                {field.type === "select"
                  ? <select required={field.required} value={purchaseAnswers[field.key] || ""} onChange={(event) => setPurchaseAnswers((current) => ({ ...current, [field.key]: event.target.value }))}><option value="">{field.placeholder || "Choose an option"}</option>{field.options.map((option) => <option value={option} key={option}>{option}</option>)}</select>
                  : field.type === "textarea"
                    ? <textarea required={field.required} rows="3" maxLength="2000" placeholder={field.placeholder} value={purchaseAnswers[field.key] || ""} onChange={(event) => setPurchaseAnswers((current) => ({ ...current, [field.key]: event.target.value }))} />
                    : <input required={field.required} type={field.type === "phone" ? "tel" : field.type} maxLength={field.type === "number" ? undefined : 2000} placeholder={field.placeholder} value={purchaseAnswers[field.key] || ""} onChange={(event) => setPurchaseAnswers((current) => ({ ...current, [field.key]: event.target.value }))} />}
              </label>)}
            </fieldset>}
          </> : cart.length > 0 ? <section className={`customer-auth-panel ${store.tenant.loginPage?.formStyle === "minimal" ? "custom-login-minimal" : ""}`} style={{ "--login-primary": store.tenant.loginPage?.primaryColor || "#2563EB", "--login-secondary": store.tenant.loginPage?.secondaryColor || "#1F2937" }}>
            {store.tenant.loginPage?.logo && <img className="store-login-logo" src={store.tenant.loginPage.logo} alt={`${store.tenant.loginPage.companyName || store.tenant.name} logo`} />}
            <h3>{store.tenant.loginPage?.heading || `Sign in to ${store.tenant.name}`}</h3>
            <p>{store.tenant.loginPage?.welcomeMessage || "Sign in or create an account to place your order and track it later."}</p>
            {authError && <p className="inline-error" role="alert">{authError}</p>}
            <p className="payment-method-note">Your cart will be saved while you sign in. Email/password and Google sign-in are available on your company's customer login page.</p>
            <button type="button" className="button primary full-width customer-auth-primary" style={{ background: store.tenant.loginPage?.primaryColor || undefined, borderColor: store.tenant.loginPage?.primaryColor || undefined, color: "#fff" }} onClick={continueToCustomerLogin}>Sign in to continue</button>
            <a className="text-link" href={`/login?returnTo=${encodeURIComponent(`/store/${slug}?checkout=1`)}`}>Open customer login page</a>
          </section> : <p className="payment-method-note">Add an item to your cart to continue to checkout.</p>}
          {orderError && <p className="inline-error">{orderError}</p>}
          {customerAccount && <button className="button primary full-width" type="submit" disabled={busy || cart.length === 0}>{busy ? "Placing order…" : <>Place order · {money(cartTotal)} <ArrowRight size={15} /></>}</button>}
        </form></> : <div className="empty-state">Choose an available product to continue.</div>}
      </section>
    <section className="store-support-hub" id="support-hub">
      <header className="store-support-hub-heading"><div><p className="eyebrow">HERE WHEN YOU NEED US</p><h2>Support, made simple</h2></div><div className="store-support-tabs" role="tablist" aria-label="Support options"><button type="button" role="tab" aria-selected={supportTab === "order"} className={supportTab === "order" ? "active" : ""} onClick={() => setSupportTab("order")}>Order Support</button><button type="button" role="tab" aria-selected={supportTab === "platform"} className={supportTab === "platform" ? "active" : ""} onClick={() => setSupportTab("platform")}>Contact Super Admin</button></div></header>
      {supportTab === "platform" ? <StoreSupportChat slug={slug} /> : <section className="store-customer-support">
      <div className="store-support-heading"><div><h2><MessageCircle size={18} /> Order Support</h2><p>Continue your conversation with the store team.</p></div></div>
      {chat ? <div className="store-support-chat">
        <div className="store-support-order"><b>Order {chat.order.orderNumber} · {chat.conversation.orderIds?.length || 1} orders in this conversation</b><span>{chat.order.fulfillmentStatus.replaceAll("_", " ")} · {chat.conversation.status.replaceAll("_", " ")}</span></div>
        <div className="store-support-messages">{chat.conversation.messages.map((message) => <article className={`store-support-message ${message.sender === "customer" ? "from-customer" : "from-business"}`} key={message._id}><p>{message.body}</p><small>{message.senderName || (message.sender === "customer" ? chat.conversation.customerName : message.sender === "platform_admin" ? "Platform support" : store.tenant.name)}{message.orderId?.orderNumber ? ` · Order ${message.orderId.orderNumber}` : ""} · {chatDate(message.createdAt)}{message.sender === "customer" && (message.readByMerchantAt || message.readByAdminAt) ? " · Read" : ""}</small></article>)}</div>
        <form className="store-support-composer" onSubmit={sendChatMessage}><input aria-label="Support message" maxLength="2000" value={chatBody} onChange={(event) => setChatBody(event.target.value)} placeholder="Write a message about your order…" /><button className="button primary" disabled={chatBusy || !chatBody.trim()}><Send size={14} /> Send</button></form>
        {chatError && <p className="inline-error" role="alert">{chatError}</p>}
      </div> : <form className="store-order-verify" onSubmit={verifyOrder}>
        <p>Already placed an order? Enter the order number and the name and phone number used at checkout to securely open its support conversation.</p>
        <div><label>Order number<input required value={accessForm.orderNumber} onChange={(event) => setAccessForm({ ...accessForm, orderNumber: event.target.value })} /></label><label>Full name<input required minLength="2" value={accessForm.name} onChange={(event) => setAccessForm({ ...accessForm, name: event.target.value })} /></label><label>Phone number<input required value={accessForm.phone} onChange={(event) => setAccessForm({ ...accessForm, phone: event.target.value })} /></label><button className="button subtle" disabled={chatBusy}>{chatBusy ? "Verifying…" : "Open order support"}</button></div>
      </form>}
      {chatError && <p className="inline-error" role="alert">{chatError}</p>}
    </section>}</section>
    <footer className="storefront-footer">
      <div className="store-footer-main">
        <section id="about" className="store-footer-about"><a href={`/store/${slug}`} className="store-footer-brand">{store.tenant.name}</a><p>{store.tenant.description || `Discover the ${store.tenant.name} collection, thoughtfully selected for everyday living.`}</p><small>© {new Date().getFullYear()} {store.tenant.name}. All rights reserved.</small></section>
        <section><h2>Customer care</h2><a href="#support-hub">Contact support</a><a href="/customer/orders">Track your order</a><a href="#support-hub">FAQs</a></section>
        <section><h2>Shipping & returns</h2><a href="#support-hub">Delivery information</a><a href="#support-hub">Returns & exchanges</a><p>Our team can help with delivery and return questions.</p></section>
        <section><h2>Share this store</h2><a href={storeUrl ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(storeUrl)}` : undefined} target="_blank" rel="noreferrer">Facebook</a><a href={storeUrl ? `https://wa.me/?text=${encodeURIComponent(`${store.tenant.name}: ${storeUrl}`)}` : undefined} target="_blank" rel="noreferrer">WhatsApp</a><a href={storeUrl ? `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(storeUrl)}` : undefined} target="_blank" rel="noreferrer">LinkedIn</a></section>
        <section className="store-footer-newsletter"><h2>Stay in the know</h2><p>Discover new arrivals and highlights from {store.tenant.name}.</p><a className="store-newsletter-link" href="#shop">Explore the latest collection <ArrowRight size={14} /></a></section>
      </div>
      <div className="store-footer-bottom"><span>Secure ordering · Customer support available</span><span>Powered by Vendora</span></div>
    </footer>
  </main>;
}
