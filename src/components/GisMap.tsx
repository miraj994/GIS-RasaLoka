import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { UNLA_COORDS } from '../constants/assets';
import type { Coordinates } from '../lib/gis';
import { formatDistance } from '../lib/gis';
import type { Restaurant } from '../types/models';

export interface ActiveCourierPin {
  orderId: string;
  orderCode: string;
  courierName: string;
  restaurantName: string;
  latitude: number;
  longitude: number;
  destinationLat: number;
  destinationLng: number;
  routeCoords?: Coordinates[];
}

interface GisMapProps {
  restaurants: Restaurant[];
  selectedRestaurantId?: string | null;
  onSelectRestaurant?: (restaurant: Restaurant) => void;
  activeCouriers?: ActiveCourierPin[];
  radiusKm?: number;
  showAllRadiusRings?: boolean;
  focusTarget?: { latitude: number; longitude: number; zoom?: number; nonce: number } | null;
  interactive?: boolean;
  initialZoom?: number;
  className?: string;
}

const ESRI_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
const OSM_FALLBACK_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

function createUnlaIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rasaloka-pin-wrapper',
    html: `<div style="width:28px;height:28px;border-radius:8px;background:#1B4332;border:2.5px solid #FFFFFF;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(27,67,50,0.35);">
      <div style="width:8px;height:8px;border-radius:9999px;background:#FFFFFF;"></div>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function createRestaurantIcon(isOpen: boolean, isSelected: boolean): L.DivIcon {
  if (isSelected) {
    return L.divIcon({
      className: 'rasaloka-pin-wrapper',
      html: `<div style="position:relative;width:34px;height:34px;display:flex;align-items:center;justify-content:center;">
        <div class="rasaloka-pulse-ring" style="position:absolute;inset:0;border-radius:9999px;background:rgba(200,109,81,0.35);"></div>
        <div style="width:22px;height:22px;border-radius:9999px;background:#C86D51;border:3px solid #FFFFFF;box-shadow:0 4px 12px rgba(200,109,81,0.45);position:relative;z-index:2;"></div>
      </div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
  }

  const bg = isOpen ? '#1B4332' : '#5E6862';
  return L.divIcon({
    className: 'rasaloka-pin-wrapper',
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:${bg};border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(28,35,31,0.28);cursor:pointer;"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

function createCourierIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rasaloka-pin-wrapper',
    html: `<div style="position:relative;width:34px;height:34px;display:flex;align-items:center;justify-content:center;">
      <div class="rasaloka-pulse-ring" style="position:absolute;inset:0;border-radius:9999px;background:rgba(45,106,79,0.28);"></div>
      <div style="width:26px;height:26px;border-radius:9999px;background:#FFFFFF;border:3px solid #2D6A4F;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(27,67,50,0.3);position:relative;z-index:2;">
        <div style="width:9px;height:9px;border-radius:9999px;background:#C86D51;"></div>
      </div>
    </div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function createDestinationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rasaloka-pin-wrapper',
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2D6A4F;border:2.5px solid #FFFFFF;box-shadow:0 2px 6px rgba(27,67,50,0.35);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

export const GisMap: React.FC<GisMapProps> = ({
  restaurants,
  selectedRestaurantId = null,
  onSelectRestaurant,
  activeCouriers = [],
  radiusKm = 3,
  showAllRadiusRings = true,
  focusTarget = null,
  interactive = true,
  initialZoom = 14,
  className = 'w-full h-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectRestaurant);

  useEffect(() => {
    onSelectRef.current = onSelectRestaurant;
  }, [onSelectRestaurant]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [UNLA_COORDS.latitude, UNLA_COORDS.longitude],
      zoom: initialZoom,
      zoomControl: interactive,
      dragging: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      attributionControl: interactive,
    });

    if (interactive && map.zoomControl) {
      map.zoomControl.setPosition('bottomright');
    }

    let fallbackAdded = false;
    const primaryLayer = L.tileLayer(ESRI_TILE_URL, {
      maxZoom: 19,
      attribution: '© Esri & OpenStreetMap • RasaLoka GIS',
    });

    primaryLayer.on('tileerror', () => {
      if (!fallbackAdded) {
        fallbackAdded = true;
        L.tileLayer(OSM_FALLBACK_URL, {
          maxZoom: 19,
          attribution: '© OpenStreetMap contributors',
        }).addTo(map);
      }
    });

    primaryLayer.addTo(map);
    const layerGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    const timer = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [interactive, initialZoom]);

  // Update markers, rings, and routes whenever data changes
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Radius rings centered on UNLA
    const rings = showAllRadiusRings ? [1, 3, 5] : [radiusKm];
    rings.forEach((km) => {
      const isActiveRing = km === radiusKm;
      L.circle([UNLA_COORDS.latitude, UNLA_COORDS.longitude], {
        radius: km * 1000,
        color: '#2D6A4F',
        weight: isActiveRing ? 1.8 : 1.1,
        opacity: isActiveRing ? 0.85 : 0.35,
        dashArray: isActiveRing ? '6 5' : '4 6',
        fillColor: '#2D6A4F',
        fillOpacity: isActiveRing ? 0.06 : 0.02,
        interactive: false,
      }).addTo(group);
    });

    // UNLA Campus Anchor
    L.marker([UNLA_COORDS.latitude, UNLA_COORDS.longitude], {
      icon: createUnlaIcon(),
      zIndexOffset: 300,
    })
      .bindTooltip('<strong>Kampus UNLA Bandung</strong><br/>Jl. Karapitan No. 116', {
        direction: 'top',
        offset: [0, -14],
      })
      .addTo(group);

    // Restaurant pins
    restaurants.forEach((resto) => {
      const isSelected = resto.restaurant_id === selectedRestaurantId;
      const marker = L.marker([resto.latitude, resto.longitude], {
        icon: createRestaurantIcon(resto.is_open, isSelected),
        zIndexOffset: isSelected ? 500 : 200,
      });

      const distLabel =
        resto.jarak_km !== undefined ? ` • ${formatDistance(resto.jarak_km)} dari UNLA` : '';
      const statusLabel = resto.is_open ? 'Buka' : 'Tutup';
      marker.bindTooltip(
        `<div style="font-family:Inter,sans-serif;font-size:12px;">
          <strong>${resto.nama}</strong><br/>
          <span style="color:#5E6862;">${resto.kategori}${distLabel} (${statusLabel})</span>
        </div>`,
        { direction: 'top', offset: [0, -10] }
      );

      if (interactive) {
        marker.on('click', () => {
          onSelectRef.current?.(resto);
        });
      }

      marker.addTo(group);
    });

    // Active couriers & OSRM polylines
    activeCouriers.forEach((c) => {
      const points: [number, number][] =
        c.routeCoords && c.routeCoords.length >= 2
          ? c.routeCoords.map((p) => [p.latitude, p.longitude])
          : [
              [c.latitude, c.longitude],
              [c.destinationLat, c.destinationLng],
            ];

      L.polyline(points, {
        color: '#2D6A4F',
        weight: 4,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(group);

      L.marker([c.destinationLat, c.destinationLng], {
        icon: createDestinationIcon(),
        zIndexOffset: 250,
      })
        .bindTooltip(`Tujuan ${c.orderCode}`, { direction: 'top', offset: [0, -8] })
        .addTo(group);

      L.marker([c.latitude, c.longitude], {
        icon: createCourierIcon(),
        zIndexOffset: 650,
      })
        .bindTooltip(
          `<div style="font-family:Inter,sans-serif;font-size:12px;">
            <strong>Kurir: ${c.courierName}</strong><br/>
            <span>${c.orderCode} • ${c.restaurantName}</span>
          </div>`,
          { direction: 'top', offset: [0, -14] }
        )
        .addTo(group);
    });
  }, [restaurants, selectedRestaurantId, activeCouriers, radiusKm, showAllRadiusRings, interactive]);

  // Smooth camera focus when requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.flyTo([focusTarget.latitude, focusTarget.longitude], focusTarget.zoom ?? 15, {
      duration: 0.65,
    });
  }, [focusTarget]);

  return (
    <div className={`rasaloka-leaflet relative ${className}`}>
      <div ref={containerRef} className="w-full h-full z-0" />
    </div>
  );
};
