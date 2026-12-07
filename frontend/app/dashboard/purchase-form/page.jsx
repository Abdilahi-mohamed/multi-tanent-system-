"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Eye, Plus, Trash2, X } from "lucide-react";
import { api } from "../../../lib/api";
import { LoadingState, PageHeader, Panel, StatusPill } from "../../../components/AppShell";

const fieldTypes = [
  ["text", "Text"],
  ["phone", "Phone number"],
  ["email", "Email"],
  ["number", "Number"],
  ["select", "Dropdown / Select"],
  ["textarea", "Textarea"],
  ["date", "Date"]
];

function createField(index) {
  return {
    key: `field_${Date.now().toString(36)}_${index}`,
    label: "",
    placeholder: "",
    type: "text",
    required: false,
    options: []
  };
}

export default function PurchaseFormPage() {
  const [fields, setFields] = useState([]);
  const [isPublished, setIsPublished] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewConfirmed, setPreviewConfirmed] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await api("/tenant/purchase-form");
      setFields(result.draftFields);
      setIsPublished(result.isPublished);
      setError("");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function updateFields(nextFields) {
    setFields(nextFields);
    setPreviewConfirmed(false);
    setNotice("");
  }

  function updateField(index, changes) {
    updateFields(fields.map((field, fieldIndex) => fieldIndex === index
      ? { ...field, ...changes }
      : field));
  }

  async function saveDraft() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await api("/tenant/purchase-form", {
        method: "PUT",
        body: JSON.stringify({ fields })
      });
      setFields(result.draftFields);
      setIsPublished(result.isPublished);
      setNotice("Draft saved. Publish it when you are ready to use it at checkout.");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  }

  async function publishForm() {
    if (!previewConfirmed) {
      setError("Preview the form and confirm it before publishing.");
      return;
    }
    if (!window.confirm("Publish this purchase form for customers in your storefront?")) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api("/tenant/purchase-form", { method: "PUT", body: JSON.stringify({ fields }) });
      await api("/tenant/purchase-form/publish", { method: "POST", body: JSON.stringify({}) });
      setIsPublished(true);
      setNotice("Purchase form published. New customer checkouts will use these fields.");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  }

  async function unpublishForm() {
    if (!window.confirm("Unpublish the custom purchase form? Customers will use the standard checkout fields.")) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api("/tenant/purchase-form/unpublish", { method: "POST", body: JSON.stringify({}) });
      setIsPublished(false);
      setNotice("Custom purchase form unpublished.");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  }

  return <div className="page-content tenant-purchase-form-page">
    <PageHeader
      eyebrow="STOREFRONT CHECKOUT"
      title="Purchase Form Builder"
      description="Collect the information your business needs when customers place an order."
      actions={<StatusPill tone={isPublished ? "active" : "pending"}>{isPublished ? "Published" : "Draft"}</StatusPill>}
    />
    {error && <p className="inline-error" role="alert">{error}</p>}
    {notice && <p className="inline-success" role="status">{notice}</p>}
    <Panel title="Customer fields" action={<span className="purchase-form-count">{fields.length} / 30 fields</span>}>
      {loading ? <LoadingState /> : <>
        <p className="purchase-form-intro">Standard name, phone, and delivery fields remain available at checkout. Add business-specific questions below; submitted answers are saved with each order. Save draft keeps changes private. Preview and publish the form for these fields to appear in this company’s checkout.</p>
        <div className="purchase-form-fields">
          {fields.map((field, index) => <article className="purchase-field-card" key={field.key}>
            <header><b>Field {index + 1}</b><div className="purchase-field-actions">
              <button type="button" className="icon-button" title="Move field up" aria-label="Move field up" disabled={index === 0} onClick={() => updateFields(fields.map((item, itemIndex) => itemIndex === index ? fields[index - 1] : itemIndex === index - 1 ? fields[index] : item))}><ArrowUp size={14} /></button>
              <button type="button" className="icon-button" title="Move field down" aria-label="Move field down" disabled={index === fields.length - 1} onClick={() => updateFields(fields.map((item, itemIndex) => itemIndex === index ? fields[index + 1] : itemIndex === index + 1 ? fields[index] : item))}><ArrowDown size={14} /></button>
              <button type="button" className="icon-button danger-action" title="Delete field" aria-label="Delete field" onClick={() => updateFields(fields.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={14} /></button>
            </div></header>
            <div className="form-grid">
              <label>Field label<input required maxLength="80" value={field.label} placeholder="e.g. Delivery instructions" onChange={(event) => updateField(index, { label: event.target.value })} /></label>
              <label>Field type<select value={field.type} onChange={(event) => updateField(index, { type: event.target.value, options: event.target.value === "select" && !field.options.length ? ["Option 1"] : event.target.value === "select" ? field.options : [] })}>{fieldTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label className="wide-field">Placeholder<input maxLength="120" value={field.placeholder} onChange={(event) => updateField(index, { placeholder: event.target.value })} /></label>
              {field.type === "select" && <label className="wide-field">Options <span className="optional-text">One option per line</span><textarea rows="3" maxLength="2000" value={field.options.join("\n")} onChange={(event) => updateField(index, { options: event.target.value.split(/\r?\n/).map((option) => option.trim()).filter(Boolean) })} /></label>}
              <label className="section-active-toggle"><input type="checkbox" checked={field.required} onChange={(event) => updateField(index, { required: event.target.checked })} /> Required</label>
            </div>
          </article>)}
          {!fields.length && <div className="empty-state">No custom fields yet. Add fields that customers should complete when ordering.</div>}
        </div>
        <div className="purchase-form-add-row"><button type="button" className="button subtle" disabled={fields.length >= 30} onClick={() => updateFields([...fields, createField(fields.length)])}><Plus size={14} /> Add input field</button></div>
        <div className="purchase-form-footer">
          <div><button type="button" className="button subtle" onClick={() => { setPreviewConfirmed(false); setError(""); setPreviewOpen(true); }}><Eye size={14} /> Preview form</button></div>
          <div><button type="button" className="button subtle" disabled={saving} onClick={saveDraft}>{saving ? "Saving…" : "Save draft"}</button>{isPublished && <button type="button" className="button subtle" disabled={saving} onClick={unpublishForm}>Unpublish</button>}<button type="button" className="button primary" disabled={saving || !previewConfirmed} onClick={publishForm}>{saving ? "Publishing…" : "Publish form"}</button></div>
        </div>
      </>}
    </Panel>
    {previewOpen && <div className="catalog-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewOpen(false); }}>
      <section className="catalog-preview-dialog purchase-form-preview" role="dialog" aria-modal="true" aria-labelledby="purchase-preview-title">
        <header><div><p className="eyebrow">CUSTOMER CHECKOUT</p><h2 id="purchase-preview-title">Purchase form preview</h2></div><button type="button" className="icon-button" aria-label="Close preview" onClick={() => setPreviewOpen(false)}><X size={17} /></button></header>
        <div className="purchase-form-preview-fields">
          <label><span>Full name <span>*</span></span><input disabled placeholder="Customer name" /></label>
          <label><span>Phone number <span>*</span></span><input disabled placeholder="Phone number" /></label>
          <label><span>Delivery address <span>*</span></span><input disabled placeholder="Delivery address" /></label>
          {fields.map((field) => <label key={field.key}><span>{field.label || "Untitled field"}{field.required && <span> *</span>}</span>
            {field.type === "textarea" ? <textarea disabled placeholder={field.placeholder} rows="2" /> : field.type === "select" ? <select disabled defaultValue=""><option value="">{field.placeholder || "Choose an option"}</option>{field.options.map((option) => <option key={option}>{option}</option>)}</select> : <input disabled type={field.type === "phone" ? "tel" : field.type} placeholder={field.placeholder} />}
          </label>)}
        </div>
        <p className="footnote">Confirm this preview before publishing. Required fields are validated again by the server at checkout.</p>
        <div className="form-actions"><button type="button" className="button subtle" onClick={() => setPreviewOpen(false)}>Back to edit</button><button type="button" className="button primary" onClick={() => { setPreviewConfirmed(true); setError(""); setPreviewOpen(false); }}>Confirm preview</button></div>
      </section>
    </div>}
  </div>;
}
