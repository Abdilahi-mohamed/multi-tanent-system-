"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight, Boxes, ClipboardCopy, CreditCard, ExternalLink, Link2, Palette,
  Share2, ShoppingBag, SlidersHorizontal, Store, Tags
} from "lucide-react";
import { PageHeader, Panel, StatusPill } from "../../../components/AppShell";
import { api } from "../../../lib/api";

export default function StoreSettingsPage() {
  const [tenant, setTenant] = useState(null);
  const [error, setError] = useState("");
  const [shareMessage, setShareMessage] = useState("");

  useEffect(() => {
    api("/auth/me")
      .then((result) => {
        setTenant(result.tenant);
        setError("");
      })
      .catch((reason) => setError(reason.message));
  }, []);

  const storeUrl = tenant?.slug
    ? `${typeof window === "undefined" ? "" : window.location.origin}/store/${encodeURIComponent(tenant.slug)}`
    : "";
  const shareText = `Visit ${tenant?.name || "our store"}: ${storeUrl}`;
  const encodedUrl = encodeURIComponent(storeUrl);
  const workflowSteps = [
    { title: "Product management", description: "Create and maintain the products in your catalog.", icon: ShoppingBag },
    { title: "Product types", description: "Group products into types such as Clothing or Electronics.", icon: Tags },
    { title: "Sections", description: "Organize each type into sections such as Men, Women, or Phones.", icon: Boxes },
    { title: "Purchase Form Builder", description: "Add custom checkout fields, preview your form, and publish it for customers.", icon: SlidersHorizontal },
    { title: "Public storefront", description: "Customers browse your published products and section details.", icon: Store },
    { title: "Cart → Checkout → Payment", description: "Customers continue through the existing order and payment flow.", icon: CreditCard }
  ];

  async function copyStoreUrl() {
    try {
      await navigator.clipboard.writeText(storeUrl);
      setShareMessage("Storefront link copied.");
    } catch {
      setShareMessage("Could not copy the link. Copy it from the URL shown above.");
    }
  }

  async function shareStorefront() {
    try {
      if (typeof navigator.share !== "function") {
        await copyStoreUrl();
        return;
      }
      await navigator.share({ title: tenant?.name || "Storefront", text: shareText, url: storeUrl });
      setShareMessage("Storefront shared.");
    } catch (reason) {
      if (reason.name !== "AbortError") setShareMessage("Could not open the sharing menu. Copy the link or choose a platform below.");
    }
  }

  return <div className="page-content tenant-storefront-management-page">
    <PageHeader eyebrow="STOREFRONT" title="Storefront Management" description="Manage the public shop customers see, organize its catalog, and share your store link." />
    {error && <p className="inline-error" role="alert">{error}</p>}
    <Panel title="How your storefront works" className="storefront-workflow-panel">
      <div className="storefront-workflow-body">
        <p className="storefront-workflow-intro">A clear path from product setup to customer checkout. Your current catalog and checkout continue working as they do today.</p>
        <ol className="storefront-workflow-steps" aria-label="Company storefront workflow">
          {workflowSteps.map(({ title, description, icon: Icon, planned }, index) => <li className={`storefront-workflow-step ${planned ? "planned" : ""}`} key={title}>
            <div className="storefront-workflow-step-top"><span>{String(index + 1).padStart(2, "0")}</span><Icon size={17} />{planned && <small>Coming soon</small>}</div>
            <h3>{title}</h3>
            <p>{description}</p>
          </li>)}
        </ol>
        <p className="storefront-workflow-note" role="note"><SlidersHorizontal size={15} /> Custom purchase form answers are validated at checkout and saved with each order.</p>
      </div>
    </Panel>
    <div className="settings-grid storefront-management-grid">
      <Panel title="Catalog & storefront">
        <div className="setting-row"><Store /><div><b>Manage your public shop</b><p>Published products and active sections appear in your branded storefront. Organize product types, sections, and inventory from here.</p></div></div>
        <div className="storefront-card-actions">
          <a className="button subtle compact" href="/dashboard/products"><ShoppingBag size={13} /> Manage products</a>
          <a className="button subtle compact" href="/dashboard/product-types"><Tags size={13} /> Product types</a>
          <a className="button subtle compact" href="/dashboard/sections"><Store size={13} /> Manage sections</a>
          <a className="button subtle compact" href="/dashboard/purchase-form"><SlidersHorizontal size={13} /> Purchase form</a>
        </div>
      </Panel>

      <Panel title="Customer login page" action={<StatusPill>Default theme</StatusPill>}>
        <div className="setting-row"><Palette /><div><b>Customize your customer sign-in</b><p>Set your company logo, page colors, welcome message, form layout, and Google button style.</p></div></div>
        <div className="storefront-card-actions"><a className="button primary compact" href="/dashboard/login-page">Customize Login Page <ArrowUpRight size={13} /></a></div>
      </Panel>

      <Panel title="Share storefront">
        <div className="setting-row"><Share2 /><div><b>Share your public store</b><p>Copy your link or share it on WhatsApp, Facebook, or another supported app.</p></div></div>
        {storeUrl && <a className="store-link-display" href={storeUrl} target="_blank" rel="noreferrer">{storeUrl}</a>}
        <div className="storefront-card-actions">
          <button className="button subtle compact" type="button" onClick={copyStoreUrl} disabled={!storeUrl}><ClipboardCopy size={13} /> Copy link</button>
          <a className="button subtle compact" href={storeUrl ? `https://wa.me/?text=${encodeURIComponent(shareText)}` : undefined} target="_blank" rel="noreferrer" aria-disabled={!storeUrl}><Share2 size={13} /> WhatsApp</a>
          <a className="button subtle compact" href={storeUrl ? `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}` : undefined} target="_blank" rel="noreferrer" aria-disabled={!storeUrl}><span className="facebook-share-icon" aria-hidden="true">f</span> Facebook</a>
          <button className="button subtle compact" type="button" onClick={shareStorefront} disabled={!storeUrl}><Link2 size={13} /> More</button>
        </div>
        {shareMessage && <p className="footnote" role="status">{shareMessage}</p>}
      </Panel>

      <Panel title="Public storefront link" action={<StatusPill tone={storeUrl ? "active" : "pending"}>{storeUrl ? "Live link" : "Unavailable"}</StatusPill>}>
        <div className="setting-row"><ExternalLink /><div><b>Preview your live storefront</b><p>Open the tenant-specific storefront customers see, using your current public link.</p></div></div>
        {storeUrl && <a className="store-link-display" href={storeUrl} target="_blank" rel="noreferrer">{storeUrl}</a>}
        <div className="storefront-card-actions">
          <a className="button primary compact" href={storeUrl || undefined} target="_blank" rel="noreferrer" aria-disabled={!storeUrl}><ExternalLink size={13} /> Open public storefront</a>
        </div>
      </Panel>
    </div>
  </div>;
}
