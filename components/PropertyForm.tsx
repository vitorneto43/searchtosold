"use client";

import { upload } from "@vercel/blob/client";
import { useState } from "react";
import { CURRENCIES, PROPERTY_TYPES, typeLabel } from "@/lib/property-constants";
import type { Property } from "./types";

type Form = {
  title: string; type: string; price: string; currency: string; bedrooms: string; area: string;
  address: string; city: string; country: string; description: string; images: string[];
};

const empty: Form = { title: "", type: "apartment", price: "", currency: "USD", bedrooms: "", area: "", address: "", city: "", country: "", description: "", images: [] };

function fromProperty(p: Property): Form {
  return {
    title: p.title, type: p.type, price: String(p.price), currency: p.currency,
    bedrooms: p.bedrooms === null ? "" : String(p.bedrooms), area: p.area === null ? "" : String(p.area),
    address: p.address, city: p.city, country: p.country, description: p.description, images: p.images,
  };
}

export default function PropertyForm({
  property,
  onSaved,
  onCancel,
}: {
  property: Property | null;
  onSaved: (p: Property) => void;
  onCancel: () => void;
}) {
  const [f, setF] = useState<Form>(property ? fromProperty(property) : empty);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((old) => ({ ...old, [k]: e.target.value }));

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    const list = Array.from(files).slice(0, 10 - f.images.length);
    setUploading((n) => n + list.length);
    for (const file of list) {
      try {
        if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name} is larger than 8 MB.`);
        const blob = await upload(`properties/${file.name}`, file, { access: "public", handleUploadUrl: "/api/upload" });
        setF((old) => ({ ...old, images: [...old.images, blob.url].slice(0, 10) }));
      } catch (err) {
        setError(err instanceof Error ? err.message : "A photo could not be uploaded.");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  function move(i: number, dir: -1 | 1) {
    setF((old) => {
      const images = [...old.images];
      const j = i + dir;
      if (j < 0 || j >= images.length) return old;
      [images[i], images[j]] = [images[j], images[i]];
      return { ...old, images };
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(property ? `/api/properties/${property.id}` : "/api/properties", {
        method: property ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(f),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save.");
      onSaved(data.property);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pform" onSubmit={save}>
      <h2>{property ? "Edit property" : "New property"}</h2>

      <label>Photos* <span className="muted small">(up to 10, the first one is the cover)</span></label>
      <div className="photos">
        {f.images.map((src, i) => (
          <div key={src} className="photo">
            <img src={src} alt="" />
            <div className="photo-tools">
              <button type="button" onClick={() => move(i, -1)} aria-label="Move left">‹</button>
              <button type="button" onClick={() => setF((o) => ({ ...o, images: o.images.filter((u) => u !== src) }))} aria-label="Remove">✕</button>
              <button type="button" onClick={() => move(i, 1)} aria-label="Move right">›</button>
            </div>
            {i === 0 && <span className="cover">Cover</span>}
          </div>
        ))}
        {f.images.length < 10 && (
          <label className="photo add">
            {uploading ? `Uploading ${uploading}…` : "+ Add photos"}
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
          </label>
        )}
      </div>

      <label>Title*</label>
      <input value={f.title} onChange={set("title")} placeholder="e.g. 2-bedroom apartment with sea view" required />

      <div className="row3">
        <div>
          <label>Type*</label>
          <select value={f.type} onChange={set("type")}>
            {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
          </select>
        </div>
        <div>
          <label>Price*</label>
          <input type="number" min={1} value={f.price} onChange={set("price")} required />
        </div>
        <div>
          <label>Currency*</label>
          <select value={f.currency} onChange={set("currency")}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="row3">
        <div>
          <label>Bedrooms</label>
          <input type="number" min={0} value={f.bedrooms} onChange={set("bedrooms")} />
        </div>
        <div>
          <label>Area (m²)</label>
          <input type="number" min={0} value={f.area} onChange={set("area")} />
        </div>
        <div />
      </div>

      <label>Address <span className="muted small">(street or neighbourhood)</span></label>
      <input value={f.address} onChange={set("address")} />
      <div className="row2">
        <div>
          <label>City*</label>
          <input value={f.city} onChange={set("city")} required />
        </div>
        <div>
          <label>Country*</label>
          <input value={f.country} onChange={set("country")} required />
        </div>
      </div>

      <label>Description</label>
      <textarea rows={5} value={f.description} onChange={set("description")} placeholder="Highlights, condition, rental potential…" />

      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button className="btn primary" disabled={busy || uploading > 0}>{busy ? "Saving…" : "Save property"}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
