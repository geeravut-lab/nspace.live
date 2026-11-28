"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MlMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { THAILAND_CENTER } from "@/lib/geo/provinces";

// แผนที่ OpenStreetMap ด้วย MapLibre — โหลดเฉพาะหน้าที่ใช้ (dynamic import)
// หมายเหตุ: ใช้ไทล์ OSM มาตรฐานตามที่เจ้าของเลือก ปริมาณใช้งานสูงควรเปลี่ยนเป็นผู้ให้บริการไทล์ที่รองรับ (นโยบายไทล์ OSM)
const STYLE = {
  version: 8 as const,
  sources: {
    osm: { type: "raster" as const, tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19, attribution: "© OpenStreetMap contributors" },
  },
  layers: [{ id: "osm", type: "raster" as const, source: "osm" }],
};

export type MapPin = { id: string; lat: number; lng: number; label: string; href?: string };

function circlePolygon(lat: number, lng: number, radiusM: number, steps = 48) {
  const coords: [number, number][] = [];
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    coords.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [coords] } };
}

type BaseProps = { className?: string; center?: { lat: number; lng: number }; zoom?: number; label: string };

/** แผนที่ดูอย่างเดียว: หมุดหลายอัน (หน้าค้นหา) หรือวงกลมโดยประมาณ/หมุดเดียว (หน้าทรัพย์) */
export function MapView({ pins = [], circle, className, center, zoom, label }: BaseProps & { pins?: MapPin[]; circle?: { lat: number; lng: number; radiusM: number } | null }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ml = await import("maplibre-gl");
      if (cancelled || !el.current) return;
      const c = center ?? (circle ? { lat: circle.lat, lng: circle.lng } : pins[0] ?? THAILAND_CENTER);
      const m = new ml.Map({ container: el.current, style: STYLE, center: [c.lng, c.lat], zoom: zoom ?? (circle ? 14.5 : pins.length ? 9 : 5), attributionControl: { compact: true }, cooperativeGestures: true });
      m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      map.current = m;
      m.on("load", () => !cancelled && setReady(true));
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    (async () => {
      const ml = await import("maplibre-gl");
      markers.current.forEach((x) => x.remove());
      markers.current = [];
      for (const p of pins) {
        const node = document.createElement("a");
        node.href = p.href ?? "#";
        node.setAttribute("aria-label", p.label);
        node.dataset.testid = "map-pin";
        node.className = "block size-6 rounded-full border-2 border-white bg-primary shadow-lg ring-2 ring-gold";
        markers.current.push(new ml.Marker({ element: node }).setLngLat([p.lng, p.lat]).setPopup(new ml.Popup({ offset: 14, closeButton: false }).setText(p.label)).addTo(m));
      }
      if (pins.length > 1) {
        const b = new ml.LngLatBounds();
        pins.forEach((p) => b.extend([p.lng, p.lat]));
        m.fitBounds(b, { padding: 48, maxZoom: 14, duration: 0 });
      } else if (pins.length === 1) m.jumpTo({ center: [pins[0].lng, pins[0].lat], zoom: zoom ?? 14 });
      if (circle) {
        const data = circlePolygon(circle.lat, circle.lng, circle.radiusM);
        if (m.getSource("circle")) (m.getSource("circle") as unknown as { setData: (d: unknown) => void }).setData(data);
        else {
          m.addSource("circle", { type: "geojson", data });
          m.addLayer({ id: "circle-fill", type: "fill", source: "circle", paint: { "fill-color": "#0f5c4a", "fill-opacity": 0.18 } });
          m.addLayer({ id: "circle-line", type: "line", source: "circle", paint: { "line-color": "#0f5c4a", "line-width": 2 } });
        }
      }
    })();
  }, [pins, circle, ready, zoom]);

  return <div ref={el} role="region" aria-label={label} data-testid="map" data-ready={ready} className={className ?? "h-80 w-full overflow-hidden rounded-2xl"} />;
}

/** แผนที่เลือกตำแหน่ง: แตะแผนที่หรือลากหมุด */
export function MapPicker({ lat, lng, onChange, center, className, label }: BaseProps & { lat: number | null; lng: number | null; onChange: (lat: number, lng: number) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ml = await import("maplibre-gl");
      if (cancelled || !el.current) return;
      const c = lat != null && lng != null ? { lat, lng } : (center ?? THAILAND_CENTER);
      const m = new ml.Map({ container: el.current, style: STYLE, center: [c.lng, c.lat], zoom: lat != null ? 15 : center ? 9 : 5, attributionControl: { compact: true } });
      m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      const place = (la: number, ln: number) => {
        if (!marker.current) {
          const node = document.createElement("div");
          node.dataset.testid = "picker-pin";
          node.className = "size-7 rounded-full border-[3px] border-white bg-primary shadow-xl ring-2 ring-gold";
          marker.current = new ml.Marker({ element: node, draggable: true }).setLngLat([ln, la]).addTo(m);
          marker.current.on("dragend", () => {
            const p = marker.current!.getLngLat();
            cb.current(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
          });
        } else marker.current.setLngLat([ln, la]);
      };
      if (lat != null && lng != null) place(lat, lng);
      m.on("click", (e) => {
        place(e.lngLat.lat, e.lngLat.lng);
        cb.current(Number(e.lngLat.lat.toFixed(6)), Number(e.lngLat.lng.toFixed(6)));
      });
      map.current = m;
      m.on("load", () => !cancelled && setReady(true));
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ค่าจากภายนอก (เช่น ปุ่มใช้ตำแหน่งปัจจุบัน / เปลี่ยนจังหวัด) → ย้ายหมุดและแผนที่
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || lat == null || lng == null) return;
    (async () => {
      const ml = await import("maplibre-gl");
      if (!marker.current) {
        const node = document.createElement("div");
        node.dataset.testid = "picker-pin";
        node.className = "size-7 rounded-full border-[3px] border-white bg-primary shadow-xl ring-2 ring-gold";
        marker.current = new ml.Marker({ element: node, draggable: true }).setLngLat([lng, lat]).addTo(m);
        marker.current.on("dragend", () => {
          const p = marker.current!.getLngLat();
          cb.current(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
        });
      } else marker.current.setLngLat([lng, lat]);
      m.easeTo({ center: [lng, lat], zoom: Math.max(m.getZoom(), 14), duration: 400 });
    })();
  }, [lat, lng, ready]);

  useEffect(() => {
    if (!ready || !map.current || !center || lat != null) return;
    map.current.easeTo({ center: [center.lng, center.lat], zoom: 9.5, duration: 500 });
  }, [center, ready, lat]);

  return <div ref={el} role="application" aria-label={label} data-testid="map-picker" data-ready={ready} className={className ?? "h-72 w-full overflow-hidden rounded-2xl"} />;
}
