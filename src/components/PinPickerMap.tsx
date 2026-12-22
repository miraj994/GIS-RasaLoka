import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { UNLA_COORDS } from '../constants/assets';

interface PinPickerMapProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
  className?: string;
}

const ESRI_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
const OSM_FALLBACK_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

function createDraggablePinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rasaloka-pin-wrapper',
    html: `<div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;cursor:grab;">
      <div class="rasaloka-pulse-ring" style="position:absolute;inset:0;border-radius:9999px;background:rgba(200,109,81,0.3);"></div>
      <div style="width:24px;height:24px;border-radius:9999px;background:#C86D51;border:3px solid #FFFFFF;box-shadow:0 4px 12px rgba(200,109,81,0.45);position:relative;z-index:2;"></div>
    </div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

function createUnlaRefIcon(): L.DivIcon {
  return L.divIcon({
    className: 'rasaloka-pin-wrapper',
    html: `<div style="width:22px;height:22px;border-radius:6px;background:#1B4332;border:2px solid #FFFFFF;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(27,67,50,0.3);">
      <div style="width:6px;height:6px;border-radius:9999px;background:#FFFFFF;"></div>
    </div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

export const PinPickerMap: React.FC<PinPickerMapProps> = ({
  latitude,
  longitude,
  onChange,
  className = 'w-full h-[340px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom: 15,
      zoomControl: true,
    });
    map.zoomControl.setPosition('bottomright');

    let fallbackAdded = false;
    const primaryLayer = L.tileLayer(ESRI_TILE_URL, {
      maxZoom: 19,
      attribution: '© Esri • Pin Picker PostGIS',
    });
    primaryLayer.on('tileerror', () => {
      if (!fallbackAdded) {
        fallbackAdded = true;
        L.tileLayer(OSM_FALLBACK_URL, { maxZoom: 19 }).addTo(map);
      }
    });
    primaryLayer.addTo(map);

    // Reference UNLA Campus & 1 km circle
    L.circle([UNLA_COORDS.latitude, UNLA_COORDS.longitude], {
      radius: 1000,
      color: '#2D6A4F',
      weight: 1.4,
      dashArray: '5 4',
      fillColor: '#2D6A4F',
      fillOpacity: 0.06,
      interactive: false,
    }).addTo(map);

    L.marker([UNLA_COORDS.latitude, UNLA_COORDS.longitude], {
      icon: createUnlaRefIcon(),
      interactive: true,
    })
      .bindTooltip('Kampus UNLA Bandung', { direction: 'top', offset: [0, -10] })
      .addTo(map);

    // Draggable pin
    const marker = L.marker([latitude, longitude], {
      icon: createDraggablePinIcon(),
      draggable: true,
      zIndexOffset: 500,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangeRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      marker.setLatLng([nextLat, nextLng]);
      onChangeRef.current(nextLat, nextLng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const t1 = window.setTimeout(() => map.invalidateSize(), 120);
    const t2 = window.setTimeout(() => map.invalidateSize(), 360);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external latitude/longitude updates (e.g., "Pusatkan ke Kampus UNLA" or manual input)
  useEffect(() => {
    const marker = markerRef.current;
    const map = mapRef.current;
    if (!marker || !map) return;

    const current = marker.getLatLng();
    if (
      Math.abs(current.lat - latitude) > 0.000001 ||
      Math.abs(current.lng - longitude) > 0.000001
    ) {
      marker.setLatLng([latitude, longitude]);
      map.panTo([latitude, longitude], { animate: true });
    }
  }, [latitude, longitude]);

  const handleRecenterUnla = () => {
    onChange(UNLA_COORDS.latitude, UNLA_COORDS.longitude);
    mapRef.current?.flyTo([UNLA_COORDS.latitude, UNLA_COORDS.longitude], 15, { duration: 0.5 });
  };

  return (
    <div className={`rasaloka-leaflet relative rounded-lg border border-outline overflow-hidden ${className}`}>
      <div ref={containerRef} className="w-full h-full z-0" />
      <button
        type="button"
        onClick={handleRecenterUnla}
        className="absolute top-3 left-3 z-[400] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface/95 border border-outline text-on-surface hover:bg-surface-beige font-label text-label-sm shadow-sm transition-colors duration-state-change"
      >
        <span className="material-symbols-outlined text-[15px] text-primary" aria-hidden="true">
          my_location
        </span>
        <span>Pusatkan ke Kampus UNLA</span>
      </button>
      <div className="absolute bottom-3 left-3 z-[400] bg-surface/90 border border-outline rounded-md px-2.5 py-1 text-[11px] font-label text-surface-muted pointer-events-none">
        Klik peta atau geser pin oranye
      </div>
    </div>
  );
};
