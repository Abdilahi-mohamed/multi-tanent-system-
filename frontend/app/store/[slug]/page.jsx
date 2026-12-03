"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Boxes, CheckCircle2, ChevronDown, ChevronRight, LockKeyhole,
  Search, ShoppingBag, Tag, UserRound, X
} from "lucide-react";
import { api, money } from "../../../lib/api";
import "./storefront.css";

const cartKey = (slug) => `vendora-store-cart-${slug}`;
const purchaseDraftKey = (slug) => `vendora-store-purchase-draft-${slug}`;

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
  const [currentPage, setCurrentPage] = useState(1);
  const [quantity, setQuantity] = useState(1);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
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
  const idempotencyKey = useRef("");
  const storeLoaded = useRef(false);
  const catalogRequestId = useRef(0);

  useEffect(() => { Promise.resolve(params).then((value) => setSlug(value.slug)); }, [params]);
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
      const savedDraft = window.sessionStorage.getItem(purchaseDraftKey(slug));
      if (savedDraft) window.sessionStorage.setItem(purchaseDraftKey(result.canonicalSlug), savedDraft);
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
    setCart([]);
    setCartProducts([]);
    setCartReady(false);
    setOrder(null);
    setPurchaseOpen(false);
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
      const query = new URLSearchParams(window.location.search);
      if (query.get("checkout") === "1") {
        const savedDraft = window.sessionStorage.getItem(purchaseDraftKey(slug));
        if (savedDraft) {
          try {
            const draft = JSON.parse(savedDraft);
            if (draft.customer) setCustomer((current) => ({ ...current, ...draft.customer, email: account?.email || draft.customer.email || "" }));
            if (draft.purchaseAnswers && typeof draft.purchaseAnswers === "object") setPurchaseAnswers(draft.purchaseAnswers);
            if (draft.paymentMethod) setPaymentMethod(draft.paymentMethod);
            if (draft.paymentDetails) setPaymentDetails(draft.paymentDetails);
          } catch {
            window.sessionStorage.removeItem(purchaseDraftKey(slug));
          }
        }
      }
      const savedCart = window.sessionStorage.getItem(cartKey(slug));
      if (savedCart) {
        try {
          const parsedCart = JSON.parse(savedCart);
          const validCart = Array.isArray(parsedCart) ? parsedCart : [];
          setCart(validCart);
          if (query.get("checkout") === "1" && validCart.length) {
            setProductId(validCart[0].productId);
            setVariantId(validCart[0].variantId);
            setQuantity(validCart[0].quantity);
          }
          const productIds = [...new Set(validCart.map((line) => line.productId).filter(Boolean))];
          if (productIds.length) {
            const query = new URLSearchParams({ ids: productIds.join(","), limit: "48" });
            api(`/store/${encodeURIComponent(slug)}/products?${query}`)
              .then((result) => {
                if (!active) return;
                setCartProducts(result.items);
                if (new URLSearchParams(window.location.search).get("checkout") === "1") {
                  if (result.items.some((item) => item._id === validCart[0]?.productId)) {
                    setPurchaseOpen(true);
                  } else {
                    setCart([]);
                    setCatalogError("The saved product is no longer available. Please select another product.");
                  }
                }
              })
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
    };
    initializeStorefront();
    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
      if (loadStore) window.removeEventListener("focus", loadStore);
      if (onVisibilityChange) document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [slug, refreshStorefront]);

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
  }, [slug, store?.tenant?._id, typeId, sectionId, sectionsReadyFor, debouncedSearch, catalogRefresh]);

  useEffect(() => {
    if (!slug || !cartReady) return;
    if (cart.length) window.sessionStorage.setItem(cartKey(slug), JSON.stringify(cart));
    else window.sessionStorage.removeItem(cartKey(slug));
  }, [cart, cartReady, slug]);

  useEffect(() => {
    if (!purchaseOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !busy) closePurchase();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [purchaseOpen, busy]);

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
    if (purchaseOpen) return;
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
  }, [store, typeId, sectionId, productId, purchaseOpen]);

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
  const filteredProducts = useMemo(() => {
    const search = catalogSearch.trim().toLowerCase();
    return productsInSection.filter((item) => !search
      || `${item.name} ${categoryForProduct(item)} ${item.description} ${item.variants.map(variantSummary).join(" ")}`
        .toLowerCase().includes(search));
  }, [productsInSection, catalogSearch, sections, store]);
  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const pageProducts = filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  function catalogPageQuery(page) {
    const query = new URLSearchParams({
      page: String(page),
      limit: "24",
      search: debouncedSearch
    });
    return query;
  }
  function categoryForProduct(item) {
    const sectionId = item.sectionId?._id || item.sectionId;
    return sections.find((section) => section._id === sectionId)?.name
      || item.category
      || store?.tenant.category
      || "Other";
  }
  const product = useMemo(() => {
    const selected = productsInSection.find((item) => item._id === productId)
      || cartProducts.find((item) => item._id === productId);
    return purchaseOpen ? selected : selected || productsInSection[0];
  }, [productsInSection, productId, purchaseOpen, cartProducts]);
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
  useEffect(() => {
    setCurrentPage(1);
  }, [typeId, sectionId, catalogSearch]);

  useEffect(() => {
    if (currentPage > pageCount) setCurrentPage(pageCount);
  }, [currentPage, pageCount]);

  function openPurchase(item) {
    const availableVariant = item.variants.find((option) => option.stock > 0);
    setProductId(item._id);
    setVariantId(availableVariant?._id || item.variants[0]?._id || "");
    setQuantity(1);
    setCartProducts((current) => [...current.filter((entry) => entry._id !== item._id), item]);
    setCart([{ productId: item._id, variantId: availableVariant?._id || item.variants[0]?._id, quantity: 1 }]);
    setPurchaseAnswers({});
    setOrderError("");
    setAuthError("");
    setPurchaseOpen(true);
  }

  function chooseType(id) {
    setTypeId(id);
    setSectionId("");
    setCurrentPage(1);
    setProductId("");
    setVariantId("");
    setQuantity(1);
  }

  function chooseSection(id) {
    setSectionId(id);
    setCurrentPage(1);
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
      return <article className="store-product" key={item._id}>
        <div className="store-product-image">
          <button type="button" className="store-product-image-button" onClick={() => openPurchase(item)} aria-label={`Purchase ${item.name}`} disabled={itemStock === 0}>
            {item.imageUrl || item.images?.[0] ? <img src={item.imageUrl || item.images[0]} alt={item.name} /> : <ShoppingBag size={26} />}
          </button>
          {discounted && <span className="store-product-tag">Sale</span>}
          {itemStock === 0 && <span className="store-product-stock sold-out">Sold out</span>}
        </div>
        <div className="store-product-copy">
          <small className="store-product-category">{category}</small>
          <b>{item.name}</b>
          <div className="store-product-price-row"><span>{money(currentPrice)}</span>{discounted && <del>{money(basePrice)}</del>}</div>
          {colorValues.length > 0 && <div className="store-product-swatches" aria-label={`Available colors: ${colorValues.join(", ")}`}>{colorValues.map((value) => <i className={`color-dot color-${value.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} title={value} key={value} />)}</div>}
          {sizeValues.length > 0 && <div className="store-product-sizes" aria-label={`Available sizes: ${sizeValues.join(", ")}`}>{sizeValues.map((value) => <small key={value}>{value}</small>)}</div>}
          <button type="button" className="store-quick-add" onClick={() => openPurchase(item)} disabled={itemStock === 0}><ShoppingBag size={14} /> {itemStock === 0 ? "Sold out" : "Purchase"}</button>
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

  function continueToCustomerLogin() {
    if (product && variant) {
      const line = [{ productId: product._id, variantId: variant._id, quantity: Number(quantity) || 1 }];
      setCart(line);
      window.sessionStorage.setItem(cartKey(slug), JSON.stringify(line));
    }
    window.sessionStorage.setItem(purchaseDraftKey(slug), JSON.stringify({
      customer,
      purchaseAnswers,
      paymentMethod,
      paymentDetails
    }));
    const returnTo = `/store/${encodeURIComponent(slug)}?checkout=1`;
    window.location.assign(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  }

  function closePurchase() {
    setPurchaseOpen(false);
    setCart([]);
    setOrderError("");
    window.sessionStorage.removeItem(purchaseDraftKey(slug));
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
    const requestedQuantity = Number(quantity);
    if (!product || !variant || variant.stock < 1
      || !Number.isInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > variant.stock) {
      setOrderError("Choose an available product option and quantity before placing the order.");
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
          items: [{ productId: product._id, variantId: variant._id, quantity: requestedQuantity }],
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
      setPurchaseOpen(false);
      window.sessionStorage.removeItem(purchaseDraftKey(slug));
      idempotencyKey.current = "";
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

  if (error) return <main className="storefront-page vendora-shop"><div className="state-box"><b>Store unavailable</b><p>{error}</p></div></main>;
  if (!store) return <main className="storefront-page vendora-shop">
    <div className="storefront-grid store-initial-skeleton" aria-label="Loading storefront">
      <aside className="store-filter-sidebar"><div className="store-filter-heading"><h2>Shop by type</h2></div><div className="store-nav-skeleton"><i /><i /><i /><i /></div></aside>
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
        <a href="#top">Home</a><a className="active" href="#shop">Shop</a><a href="#categories">Categories</a>
      </nav>
      <label className="store-header-search"><Search size={16} /><input type="search" aria-label="Search products" placeholder="Search products..." value={catalogSearch} onChange={(event) => setCatalogSearch(event.target.value)} /></label>
      <div className="storefront-header-actions">
        <a className="store-account-link" href={customerAccount ? "/customer/orders" : `/login?returnTo=${encodeURIComponent(`/store/${slug}`)}`} aria-label={customerAccount ? "My orders" : "Sign in"}><UserRound size={19} /></a>
        {customerAccount && <button type="button" className="store-signout" onClick={signOutCustomer} disabled={authBusy}>Sign out</button>}
      </div>
    </header>
    <div id="top" className="store-breadcrumb"><a href="#top">Home</a><span>/</span><b>Shop</b></div>
    <section className="store-intro">
      <p className="eyebrow"><span /> THE {store.tenant.name.toUpperCase()} COLLECTION</p>
      <h1>Discover Our Collection</h1>
      <p>Explore quality products selected just for you.</p>
    </section>
    {order && <section className="order-confirmation"><CheckCircle2 size={30} /><h2>Order received</h2><p>Your order <b>{order.orderNumber}</b> was saved for this store.</p><div className="confirmation-details"><span>Amount</span><b>{money(order.total)}</b><span>Payment</span><b className="warning-text">Pending verification</b></div><p className="footnote">No payment provider is connected. Your order is pending payment verification.</p><a className="button subtle" href="/customer/orders">View my orders</a></section>}
    <div className="storefront-grid" id="shop">
      <aside id="categories" className="store-filter-sidebar" aria-label="Product types and sections">
        <div className="store-filter-heading"><h2>Shop by type</h2></div>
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
      </aside>
      <section className="store-collection">
        <div className="store-section-head">
          <div><p className="eyebrow">{sectionId ? "SECTION COLLECTION" : typeId ? "BROWSE SECTIONS" : "CURATED FOR YOU"}</p><h2>{sectionId ? sections.find((item) => item._id === sectionId)?.name : typeId ? store.productTypes.find((item) => item._id === typeId)?.name : "All products"}</h2>
            {sectionId && sections.find((item) => item._id === sectionId)?.description && <p className="store-section-description">{sections.find((item) => item._id === sectionId)?.description}</p>}
            {typeId && !sectionId && store.productTypes.find((item) => item._id === typeId)?.description && <p className="store-section-description">{store.productTypes.find((item) => item._id === typeId)?.description}</p>}
          </div>
        </div>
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
        {catalogError && <p className="store-nav-error store-catalog-error" role="alert">{catalogError} <button type="button" onClick={() => setCatalogRefresh((current) => current + 1)}>Retry</button></p>}
        {catalogLoading && !productsInSection.length
          ? <div className="store-product-grid store-product-skeletons" aria-label="Loading products"><i /><i /><i /><i /></div>
          : pageProducts.length
          ? <div className="store-product-grid">{renderProductCards(pageProducts)}</div>
          : <div className="store-empty-products"><ShoppingBag size={24} /><b>{sectionId && catalogPagination.total === 0 ? "No products available in this section yet." : store.products.length || catalogPagination.total ? "No products found" : "Your collection is on its way"}</b><p>{sectionId && catalogPagination.total === 0 ? "Published products assigned to this section will appear here." : store.products.length || catalogPagination.total ? "Try a different search to see more products." : "Published products from this store will appear here."}</p>{catalogSearch && <button type="button" onClick={() => setCatalogSearch("")}>Clear search</button>}</div>}
        {pageCount > 1 && <nav className="store-pagination" aria-label="Product pages">
          <button type="button" onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} disabled={currentPage === 1}><ArrowLeft size={14} /> Previous</button>
          {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => <button type="button" className={currentPage === page ? "selected" : ""} aria-current={currentPage === page ? "page" : undefined} onClick={() => setCurrentPage(page)} key={page}>{page}</button>)}
          <button type="button" onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))} disabled={currentPage === pageCount}>Next <ArrowRight size={14} /></button>
        </nav>}
        {catalogPagination.page < catalogPagination.pages && <button type="button" className="store-load-more" onClick={loadMoreProducts} disabled={catalogLoading}>{catalogLoading ? "Loading…" : "Load more products"}</button>}
        </>}
      </section>
    </div>
      {purchaseOpen && product && <div className="store-purchase-overlay" onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) closePurchase();
      }}>
        <section className="store-purchase-modal" role="dialog" aria-modal="true" aria-labelledby="store-purchase-title">
          <header className="store-purchase-modal-header">
            <div><p className="eyebrow"><LockKeyhole size={11} /> SECURE ORDER</p><h2 id="store-purchase-title">Complete your order</h2></div>
            <button type="button" className="store-purchase-close" onClick={closePurchase} aria-label="Close purchase form" disabled={busy}><X size={19} /></button>
          </header>
          <div className="checkout-product">
            {imageList[0] ? <img src={imageList[0]} alt="" /> : <span className="checkout-product-placeholder"><ShoppingBag size={19} /></span>}
            <span className="checkout-product-copy"><b>{product.name}</b><small>{product.description || `Selected from ${store.tenant.name}`}</small><small className="checkout-product-ready"><i /> {variant?.stock > 0 ? "Ready to order" : "Currently unavailable"}</small></span>
            <strong>{money(displayPrice)}<small> / unit</small></strong>
          </div>
          <form onSubmit={submitOrder}>
            {attributeOptions.map(({ key, name, values }) => {
              const isColor = key === "color";
              return <fieldset className="variant-pill-field" key={key}>
                <legend>{name}</legend>
                <div className={`variant-pill-options ${isColor ? "color-pills" : ""}`}>
                  {values.map((value) => {
                    const available = variants.some((item) => attributeValue(item, key) === value && item.stock > 0);
                    const selected = attributeValue(variant || {}, key) === value;
                    return <button type="button" className={`variant-pill ${selected ? "selected" : ""}`} disabled={!available} aria-pressed={selected}
                      aria-label={`${name} ${value}${available ? "" : ", out of stock"}`} onClick={() => chooseAttribute(key, value)} key={value}>
                      {isColor && <i className={`color-dot color-${value.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} />}{value}
                    </button>;
                  })}
                </div>
              </fieldset>;
            })}
            {!attributeOptions.length && <label>Product option<select required value={variant?._id || ""} onChange={(event) => setVariantId(event.target.value)}><option value="">Choose available option</option>{variants.map((item) => <option value={item._id} disabled={item.stock < 1} key={item._id}>{item.sku || "Standard"} · {item.stock} in stock</option>)}</select></label>}
            {matchingOptions.length > 1 && <label>SKU / variant<select value={variantId} onChange={(event) => setVariantId(event.target.value)}>{matchingOptions.map((item) => <option value={item._id} disabled={item.stock < 1} key={item._id}>{item.sku || "Option"} · {item.stock} in stock</option>)}</select></label>}
            <p className="variant-availability"><i /> {variant ? `${variant.stock} available · ${variantSummary(variant) || "Standard option"}` : "Choose an available option."}</p>
            <label htmlFor="store-order-quantity">Quantity</label>
            <div className="store-quantity-stepper"><button type="button" aria-label="Decrease quantity" disabled={Number(quantity) <= 1} onClick={() => setQuantity((current) => Math.max(1, Number(current) - 1))}>−</button><input id="store-order-quantity" type="number" min="1" max={Math.min(50, variant?.stock || 1)} value={quantity} onChange={(event) => setQuantity(event.target.value)} required /><button type="button" aria-label="Increase quantity" disabled={Number(quantity) >= Math.min(50, variant?.stock || 1)} onClick={() => setQuantity((current) => Math.min(Math.min(50, variant?.stock || 1), Number(current) + 1))}>+</button></div>
            <p className="checkout-selected-subtotal"><span>Selected subtotal</span><b>{money(displayPrice * (Number(quantity) || 0))}</b></p>
            {purchaseFormFields.length > 0 && <fieldset className="store-purchase-custom-fields">
              <legend>Purchase details</legend>
              {purchaseFormFields.map((field) => <label key={field.key}>
                <span>{field.label}{field.required && <span className="purchase-required-mark"> *</span>}</span>
                {field.type === "select"
                  ? <select required={field.required} value={purchaseAnswers[field.key] || ""} onChange={(event) => setPurchaseAnswers((current) => ({ ...current, [field.key]: event.target.value }))}><option value="">{field.placeholder || "Choose an option"}</option>{field.options.map((option) => <option value={option} key={option}>{option}</option>)}</select>
                  : field.type === "textarea"
                    ? <textarea required={field.required} rows="3" maxLength="2000" placeholder={field.placeholder} value={purchaseAnswers[field.key] || ""} onChange={(event) => setPurchaseAnswers((current) => ({ ...current, [field.key]: event.target.value }))} />
                    : <input required={field.required} type={field.type === "phone" ? "tel" : field.type} maxLength={field.type === "number" ? undefined : 2000} placeholder={field.placeholder} value={purchaseAnswers[field.key] || ""} onChange={(event) => setPurchaseAnswers((current) => ({ ...current, [field.key]: event.target.value }))} />}
              </label>)}
            </fieldset>}
            {customerAccount ? <>
              <div className="customer-account-checkout"><span>Signed in as <b>{customerAccount.email}</b></span><a href="/customer/orders">My orders</a></div>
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
            </> : <section className={`customer-auth-panel ${store.tenant.loginPage?.formStyle === "minimal" ? "custom-login-minimal" : ""}`} style={{ "--login-primary": store.tenant.loginPage?.primaryColor || "#2563EB", "--login-secondary": store.tenant.loginPage?.secondaryColor || "#1F2937" }}>
              {store.tenant.loginPage?.logo && <img className="store-login-logo" src={store.tenant.loginPage.logo} alt={`${store.tenant.loginPage.companyName || store.tenant.name} logo`} />}
              <h3>{store.tenant.loginPage?.heading || `Sign in to ${store.tenant.name}`}</h3>
              <p>{store.tenant.loginPage?.welcomeMessage || "Sign in or create an account to place your order and track it later."}</p>
              {authError && <p className="inline-error" role="alert">{authError}</p>}
              <p className="payment-method-note">Your purchase details will be saved while you sign in.</p>
              <button type="button" className="button primary full-width customer-auth-primary" style={{ background: store.tenant.loginPage?.primaryColor || undefined, borderColor: store.tenant.loginPage?.primaryColor || undefined, color: "#fff" }} onClick={continueToCustomerLogin}>Sign in to continue</button>
            </section>}
            {orderError && <p className="inline-error" role="alert">{orderError}</p>}
            {customerAccount && <button className="button primary full-width store-submit-order" type="submit" disabled={busy || !variant || variant.stock < 1}>{busy ? "Placing order…" : <>Place order · {money(displayPrice * (Number(quantity) || 0))} <ArrowRight size={15} /></>}</button>}
          </form>
        </section>
      </div>}
  </main>;
}
