"use client";

import { useCallback, useEffect, useState } from "react";
import { Archive, ArrowDown, ArrowUp, ImagePlus, Plus, Search, X } from "lucide-react";
import { api } from "../../../lib/api";
import { prepareImage } from "../../../lib/prepare-image";
import { LoadingState, PageHeader, Panel, StatusPill } from "../../../components/AppShell";

const emptyType = { name: "", description: "", imageUrl: "", displayOrder: "0", active: true, isPublished: true };
const formatDate = (value) => new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));

export default function ProductTypesPage() {
  const [types, setTypes] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState(emptyType);
  const [editingId, setEditingId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [typeReviewed, setTypeReviewed] = useState(false);
  const [sectionForm, setSectionForm] = useState(null);
  const [sectionEditingId, setSectionEditingId] = useState("");
  const [sectionError, setSectionError] = useState("");
  const [sectionReviewed, setSectionReviewed] = useState(false);
  const [preview, setPreview] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      const [typeResult, sectionResult] = await Promise.all([
        api("/tenant/product-types"),
        api("/tenant/sections")
      ]);
      setTypes(typeResult.items);
      setSections(sectionResult.items);
      setError("");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function openForm(productType = null) {
    setEditingId(productType?._id || "");
    setForm(productType ? {
      name: productType.name,
      description: productType.description || "",
      imageUrl: productType.imageUrl || "",
      displayOrder: String(productType.displayOrder || 0),
      active: productType.active,
      isPublished: productType.isPublished !== false
    } : emptyType);
    setFormError("");
    setTypeReviewed(false);
    setShowForm(true);
  }

  function updateTypeForm(changes) {
    setForm((current) => ({ ...current, ...changes }));
    setTypeReviewed(false);
  }

  async function saveType(event) {
    event.preventDefault();
    if (!typeReviewed) {
      setFormError("Preview the storefront design and confirm it before saving.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const url = editingId ? `/tenant/product-types/${editingId}` : "/tenant/product-types";
      await api(url, {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify({ ...form, displayOrder: Number(form.displayOrder) })
      });
      setShowForm(false);
      await load();
    } catch (reason) {
      setFormError(reason.message);
    } finally {
      setSaving(false);
    }
  }

  async function uploadTypeImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFormError("");
    try {
      const imageUrl = await prepareImage(file, 1200);
      updateTypeForm({ imageUrl });
    } catch (reason) {
      setFormError(reason.message);
    } finally {
      event.target.value = "";
    }
  }

  function openSectionForm(productType, section = null) {
    setSectionEditingId(section?._id || "");
    setSectionForm(section ? {
      typeId: productType._id,
      typeName: productType.name,
      name: section.name,
      description: section.description || "",
      imageUrl: section.imageUrl || "",
      displayOrder: String(section.displayOrder || 0),
      active: section.active,
      isPublished: section.isPublished !== false
    } : {
      typeId: productType._id,
      typeName: productType.name,
      name: "",
      description: "",
      imageUrl: "",
      displayOrder: "0",
      active: true,
      isPublished: true
    });
    setSectionError("");
    setSectionReviewed(false);
  }

  function updateSectionForm(changes) {
    setSectionForm((current) => ({ ...current, ...changes }));
    setSectionReviewed(false);
  }

  async function saveSection(event) {
    event.preventDefault();
    if (!sectionReviewed) {
      setSectionError("Preview the storefront design and confirm it before saving.");
      return;
    }
    setSaving(true);
    setSectionError("");
    try {
      const url = sectionEditingId ? `/tenant/sections/${sectionEditingId}` : "/tenant/sections";
      await api(url, {
        method: sectionEditingId ? "PATCH" : "POST",
        body: JSON.stringify({
          typeId: sectionForm.typeId,
          name: sectionForm.name,
          description: sectionForm.description,
          imageUrl: sectionForm.imageUrl,
          displayOrder: Number(sectionForm.displayOrder),
          active: sectionForm.active,
          isPublished: sectionForm.isPublished
        })
      });
      setSectionForm(null);
      await load();
    } catch (reason) {
      setSectionError(reason.message);
    } finally {
      setSaving(false);
    }
  }

  async function uploadSectionImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setSectionError("");
    try {
      updateSectionForm({ imageUrl: await prepareImage(file, 1200) });
    } catch (reason) {
      setSectionError(reason.message);
    } finally {
      event.target.value = "";
    }
  }

  async function removeSection(section) {
    if (!window.confirm(`Delete "${section.name}"? Move its products to another section before deleting it.`)) return;
    try {
      await api(`/tenant/sections/${section._id}`, { method: "DELETE" });
      await load();
    } catch (reason) {
      setError(reason.message);
    }
  }

  async function reorderType(productType, direction) {
    const index = visibleTypes.findIndex((item) => item._id === productType._id);
    const target = visibleTypes[index + direction];
    if (!target) return;
    const low = Math.min(productType.displayOrder, target.displayOrder);
    const high = Math.max(productType.displayOrder, target.displayOrder);
    const productTypeOrder = low === high ? (direction < 0 ? low : high + 1) : direction < 0 ? low : high;
    const targetOrder = low === high ? (direction < 0 ? high + 1 : low) : direction < 0 ? high : low;
    try {
      await Promise.all([
        api(`/tenant/product-types/${productType._id}`, { method: "PATCH", body: JSON.stringify({ displayOrder: productTypeOrder }) }),
        api(`/tenant/product-types/${target._id}`, { method: "PATCH", body: JSON.stringify({ displayOrder: targetOrder }) })
      ]);
      await load();
    } catch (reason) {
      setError(reason.message);
    }
  }

  async function removeType(productType) {
    if (!window.confirm(`Delete "${productType.name}"? Types with sections must have those sections removed first.`)) return;
    try {
      await api(`/tenant/product-types/${productType._id}`, { method: "DELETE" });
      await load();
    } catch (reason) {
      setError(reason.message);
    }
  }

  const visibleTypes = types.filter((productType) =>
    `${productType.name} ${productType.description}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  return <div className="page-content tenant-product-types-page">
    <PageHeader eyebrow="CATALOG ORGANIZATION" title="Product Types" description="Create the top-level categories that organize your storefront products and sections." actions={<><a className="button subtle" href="/dashboard/sections">Manage sections</a><button className="button primary" onClick={() => openForm()}><Plus size={15} /> New product type</button></>} />
    {error && <p className="inline-error" role="alert">{error}</p>}
    {showForm && <Panel title={editingId ? "Edit product type" : "Create product type"} className="form-panel">
      <form className="product-form" onSubmit={saveType}>
        <div className="form-grid">
          <label>Type name<input required minLength="2" maxLength="80" value={form.name} onChange={(event) => updateTypeForm({ name: event.target.value })} /></label>
          <label>Display order<input type="number" min="0" max="10000" value={form.displayOrder} onChange={(event) => updateTypeForm({ displayOrder: event.target.value })} /></label>
          <label className="wide-field">Description <span className="optional-text">Optional</span><textarea rows="2" maxLength="500" value={form.description} onChange={(event) => updateTypeForm({ description: event.target.value })} /></label>
          <label className="wide-field">Type image URL <span className="optional-text">Optional</span><input type="url" maxLength="1000" value={form.imageUrl.startsWith("data:") ? "" : form.imageUrl} onChange={(event) => updateTypeForm({ imageUrl: event.target.value })} /></label>
          <label className="wide-field"><span className="catalog-image-upload-label"><ImagePlus size={14} /> Or upload an image</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadTypeImage} /></label>
          {form.imageUrl && <div className="wide-field catalog-image-preview"><img src={form.imageUrl} alt="Product type preview" /><button type="button" className="text-link" onClick={() => updateTypeForm({ imageUrl: "" })}>Remove image</button></div>}
          <label className="section-active-toggle"><input type="checkbox" checked={form.active} onChange={(event) => updateTypeForm({ active: event.target.checked })} /> Active on public storefront</label>
          <label className="section-active-toggle"><input type="checkbox" checked={form.isPublished} onChange={(event) => updateTypeForm({ isPublished: event.target.checked })} /> Published in public storefront</label>
        </div>
        {formError && <p className="inline-error" role="alert">{formError}</p>}
        <div className="form-actions"><button type="button" className="button subtle" onClick={() => { setFormError(""); setPreview("type"); }}>Preview storefront</button><button type="button" className="button subtle" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="button primary" disabled={saving || !typeReviewed}>{saving ? "Saving…" : editingId ? "Save changes" : "Create product type"}</button></div>
      </form>
    </Panel>}
    {sectionForm && <Panel title={`${sectionEditingId ? "Edit" : "Add"} section · ${sectionForm.typeName}`} className="form-panel">
      <form className="product-form" onSubmit={saveSection}>
        <div className="form-grid">
          <label>Product type<input value={sectionForm.typeName} readOnly /></label>
          <label>Section name<input required minLength="2" maxLength="80" value={sectionForm.name} onChange={(event) => updateSectionForm({ name: event.target.value })} /></label>
          <label>Display order<input type="number" min="0" max="10000" value={sectionForm.displayOrder} onChange={(event) => updateSectionForm({ displayOrder: event.target.value })} /></label>
          <label className="wide-field">Description <span className="optional-text">Optional</span><textarea rows="2" maxLength="500" value={sectionForm.description} onChange={(event) => updateSectionForm({ description: event.target.value })} /></label>
          <label className="wide-field">Section image URL <span className="optional-text">Optional</span><input type="url" maxLength="1000" value={sectionForm.imageUrl.startsWith("data:") ? "" : sectionForm.imageUrl} onChange={(event) => updateSectionForm({ imageUrl: event.target.value })} /></label>
          <label className="wide-field"><span className="catalog-image-upload-label"><ImagePlus size={14} /> Or upload an image</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadSectionImage} /></label>
          {sectionForm.imageUrl && <div className="wide-field catalog-image-preview"><img src={sectionForm.imageUrl} alt="Section preview" /><button type="button" className="text-link" onClick={() => updateSectionForm({ imageUrl: "" })}>Remove image</button></div>}
          <label className="section-active-toggle"><input type="checkbox" checked={sectionForm.active} onChange={(event) => updateSectionForm({ active: event.target.checked })} /> Active on public storefront</label>
          <label className="section-active-toggle"><input type="checkbox" checked={sectionForm.isPublished} onChange={(event) => updateSectionForm({ isPublished: event.target.checked })} /> Published in public storefront</label>
        </div>
        {sectionError && <p className="inline-error" role="alert">{sectionError}</p>}
        <div className="form-actions"><button type="button" className="button subtle" onClick={() => { setSectionError(""); setPreview("section"); }}>Preview storefront</button><button type="button" className="button subtle" onClick={() => setSectionForm(null)}>Cancel</button><button type="submit" className="button primary" disabled={saving || !sectionReviewed}>{saving ? "Saving…" : sectionEditingId ? "Save section" : "Add section"}</button></div>
      </form>
    </Panel>}
    {preview && <div className="catalog-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreview(""); }}>
      <section className="catalog-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="catalog-preview-title">
        <header><div><p className="eyebrow">STOREFRONT PREVIEW</p><h2 id="catalog-preview-title">{preview === "type" ? "Product type" : "Product section"}</h2></div><button className="icon-button" aria-label="Close preview" onClick={() => setPreview("")}><X size={17} /></button></header>
        {preview === "type" ? <article className="catalog-type-preview">
          {form.imageUrl && <img src={form.imageUrl} alt="" />}
          <div><h3>{form.name || "Type name"}</h3><p>{form.description || "Type description"}</p></div>
          <div className="catalog-type-preview-sections">{sections.filter((section) => String(section.typeId?._id || section.typeId || "") === editingId).map((section) => <span className="catalog-preview-section" key={section._id}>{section.imageUrl && <img src={section.imageUrl} alt="" />}<b>{section.name}</b>{section.description && <small>{section.description}</small>}</span>)}{!sections.some((section) => String(section.typeId?._id || section.typeId || "") === editingId) && <small>Sections can be added directly inside this type after saving.</small>}</div>
        </article> : <article className="catalog-section-preview">
          {sectionForm.imageUrl && <img src={sectionForm.imageUrl} alt="" />}
          <div><small>{sectionForm.typeName || "Product type"}</small><h3>{sectionForm.name || "Section name"}</h3><p>{sectionForm.description || "Section description"}</p></div>
        </article>}
        <p className="footnote">Review how this will appear in the public storefront. Confirm the preview before saving.</p>
        <div className="form-actions"><button type="button" className="button subtle" onClick={() => setPreview("")}>Back to edit</button><button type="button" className="button primary" onClick={() => { preview === "type" ? setTypeReviewed(true) : setSectionReviewed(true); setFormError(""); setSectionError(""); setPreview(""); }}>Confirm preview</button></div>
      </section>
    </div>}
    <Panel title={`Your product types · ${types.length}`} action={<label className="table-search"><Search size={15} /><input placeholder="Search product types" value={search} onChange={(event) => setSearch(event.target.value)} /></label>}>
      {loading ? <LoadingState /> : visibleTypes.length ? <div className="section-grid">
        {visibleTypes.map((productType, index) => {
          const typeSections = sections.filter((section) => String(section.typeId?._id || section.typeId || "") === productType._id);
          return <article className="section-card" key={productType._id}>
            <header className="section-card-heading">
              {productType.imageUrl ? <img src={productType.imageUrl} alt="" /> : <span className="section-placeholder"><Archive size={18} /></span>}
              <div><h2>{productType.name}</h2><p>{productType.description || "No type description."}</p></div>
              <StatusPill tone={productType.active && productType.isPublished !== false ? "active" : "inactive"}>{productType.active && productType.isPublished !== false ? "Visible" : "Hidden"}</StatusPill>
            </header>
            <div className="section-card-products">
              <b>{typeSections.length} sections</b>
              {typeSections.length ? typeSections.map((section) => <div className="type-nested-section" key={section._id}><span>{section.name}<small>{section.active && section.isPublished !== false ? "Visible" : "Hidden"}</small></span><div><button type="button" className="text-link" onClick={() => openSectionForm(productType, section)}>Edit</button><button type="button" className="text-link danger-action" onClick={() => removeSection(section)}>Delete</button></div></div>) : <p>No sections in this type yet.</p>}
              <small>Created {formatDate(productType.createdAt)}</small>
            </div>
            <footer className="section-card-actions">
              <button type="button" className="button primary compact" onClick={() => openSectionForm(productType)}><Plus size={13} /> Add section</button>
              <button className="button subtle compact" onClick={() => openForm(productType)}>Edit type</button>
              <button className="icon-button danger-action" title="Move type up" aria-label="Move type up" disabled={index === 0} onClick={() => reorderType(productType, -1)}><ArrowUp size={14} /></button>
              <button className="icon-button danger-action" title="Move type down" aria-label="Move type down" disabled={index === visibleTypes.length - 1} onClick={() => reorderType(productType, 1)}><ArrowDown size={14} /></button>
              <button className="button subtle compact" onClick={() => openForm({ ...productType, active: !productType.active })}>{productType.active ? "Deactivate" : "Activate"}</button>
              <button className="button subtle compact" onClick={() => openForm({ ...productType, isPublished: productType.isPublished === false })}>{productType.isPublished === false ? "Publish" : "Unpublish"}</button>
              <button className="icon-button danger-action" title="Delete product type" aria-label="Delete product type" onClick={() => removeType(productType)}><X size={14} /></button>
            </footer>
          </article>;
        })}
      </div> : <div className="empty-state">{types.length ? "No product types match your search." : "Create your first product type to begin organizing your catalog."}</div>}
    </Panel>
  </div>;
}
