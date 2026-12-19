"use client";

import { useEffect, useRef, useState } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import type { PropertyWithAgency } from "./types";
import { formatPrice, photo } from "@/lib/property-constants";

type Listing = PropertyWithAgency;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export default function GlobeView({
  listings,
  selected,
  onSelect,
}: {
  listings: Listing[];
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const globe = useRef<GlobeMethods | undefined>(undefined);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const ready = size.w > 0;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const g = globe.current;
    if (!g) return;
    const controls = g.controls();
    controls.autoRotate = listings.length === 0;
    controls.autoRotateSpeed = 0.7;
    controls.enableZoom = true;
    if (listings.length) {
      const l = listings[0];
      g.pointOfView({ lat: l.lat, lng: l.lng, altitude: 1.6 }, 1800);
    } else {
      g.pointOfView({ lat: 15, lng: -20, altitude: 2.4 }, 1200);
    }
  }, [listings, ready]);

  useEffect(() => {
    const g = globe.current;
    if (!g || selected === null || !listings[selected]) return;
    const l = listings[selected];
    g.controls().autoRotate = false;
    g.pointOfView({ lat: l.lat, lng: l.lng, altitude: 0.9 }, 1200);
  }, [selected, listings, ready]);

  const points = listings.map((l, i) => ({ ...l, i }));
  const rings = selected !== null && listings[selected] ? [listings[selected]] : [];

  return (
    <div ref={wrap} className="globe-wrap">
      {size.w > 0 && (
      <div className="globe-canvas">
      <Globe
        ref={globe}
        width={size.w}
        height={size.h}
        backgroundImageUrl="/night-sky.png"
        globeImageUrl="/earth-night.jpg"
        bumpImageUrl="/earth-topology.png"
        atmosphereColor="#38bdf8"
        atmosphereAltitude={0.18}
        pointsData={points}
        pointLat="lat"
        pointLng="lng"
        pointAltitude={(p) => ((p as { i: number }).i === selected ? 0.18 : 0.08)}
        pointRadius={0.45}
        pointColor={(p) => ((p as { i: number }).i === selected ? "#facc15" : "#22d3ee")}
        pointLabel={(p) => {
          const l = p as Listing;
          const img = l.images[0] ? `<img src="${esc(photo(l))}" alt="" />` : "";
          return `<div class="globe-tip">${img}<b>${esc(l.title)}</b><br/>${esc(l.city)}, ${esc(l.country)}<br/>${esc(formatPrice(l.price, l.currency))}</div>`;
        }}
        onPointClick={(p) => onSelect((p as { i: number }).i)}
        ringsData={rings}
        ringLat="lat"
        ringLng="lng"
        ringColor={() => "#facc15"}
        ringMaxRadius={4}
        ringPropagationSpeed={2}
        ringRepeatPeriod={900}
      />
      </div>
      )}
    </div>
  );
}
