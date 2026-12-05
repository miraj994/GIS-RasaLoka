import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { Palette } from '@/constants/theme';
import type { Coordinates } from '@/lib/gis';

export type MapMarkerVariant =
  | 'restaurant-open'
  | 'restaurant-closed'
  | 'restaurant-selected'
  | 'courier'
  | 'customer';

export interface MapMarkerItem {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  subtitle?: string;
  variant: MapMarkerVariant;
}

interface LeafletMapProps {
  center: Coordinates;
  zoom?: number;
  userLocation?: Coordinates | null;
  radiusKm?: number | null;
  markers?: MapMarkerItem[];
  routeCoordinates?: Coordinates[];
  interactivePicker?: boolean;
  fitToBounds?: boolean;
  skipPan?: boolean;
  onSelectMarker?: (id: string) => void;
  onPickLocation?: (coords: Coordinates) => void;
  style?: object;
}

const LEAFLET_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #EFE8DC;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .leaflet-tile-pane {
      filter: sepia(12%) saturate(88%) brightness(101%);
    }
    .leaflet-control-attribution {
      font-size: 9px !important;
      background: rgba(250, 247, 242, 0.78) !important;
      color: #5E6862 !important;
    }
    .pin-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 9px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(27, 67, 50, 0.22);
      border: 1.5px solid #FFFFFF;
      transform: translate(-50%, -100%);
    }
    .pin-open { background: #1B4332; color: #FFFFFF; }
    .pin-closed { background: #5E6862; color: #FFFFFF; }
    .pin-selected { background: #C86D51; color: #FFFFFF; transform: translate(-50%, -108%) scale(1.06); z-index: 999 !important; }
    .pin-courier { background: #FFFFFF; color: #1B4332; border: 2px solid #2D6A4F; }
    .pin-customer { background: #C86D51; color: #FFFFFF; }
    .user-dot {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #1B4332;
      border: 3px solid #FFFFFF;
      box-shadow: 0 0 0 6px rgba(45, 106, 79, 0.24);
      transform: translate(-50%, -50%);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    var map = L.map('map', { zoomControl: false }).setView([-6.917464, 107.619123], 15);
    var primaryLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: '&copy; Esri &amp; OpenStreetMap'
    }).addTo(map);

    var fallbackAdded = false;
    primaryLayer.on('tileerror', function() {
      if (fallbackAdded) return;
      fallbackAdded = true;
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);
    });

    var markersLayer = L.layerGroup().addTo(map);
    var overlayLayer = L.layerGroup().addTo(map);
    var pickerMarker = null;
    var isPicker = false;
    var didInitialFit = false;

    function esc(str) {
      return String(str || '').replace(/[&<>"']/g, function(c) {
        return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c];
      });
    }

    function sendMsg(obj) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(obj));
      }
    }

    map.on('click', function(e) {
      if (!isPicker) return;
      var lat = Number(e.latlng.lat.toFixed(6));
      var lng = Number(e.latlng.lng.toFixed(6));
      if (pickerMarker) {
        pickerMarker.setLatLng([lat, lng]);
      } else {
        var icon = L.divIcon({ className: '', html: '<div class="pin-pill pin-selected">📍 Titik Dipilih</div>', iconSize: [0, 0] });
        pickerMarker = L.marker([lat, lng], { icon: icon }).addTo(map);
      }
      sendMsg({ type: 'pick', latitude: lat, longitude: lng });
    });

    window.updateMapState = function(payload) {
      isPicker = !!payload.interactivePicker;
      markersLayer.clearLayers();
      overlayLayer.clearLayers();

      if (payload.userLocation) {
        var uIcon = L.divIcon({ className: '', html: '<div class="user-dot"></div>', iconSize: [0, 0] });
        L.marker([payload.userLocation.latitude, payload.userLocation.longitude], { icon: uIcon, interactive: false }).addTo(overlayLayer);

        if (payload.radiusKm && payload.radiusKm > 0) {
          L.circle([payload.userLocation.latitude, payload.userLocation.longitude], {
            radius: payload.radiusKm * 1000,
            color: '#2D6A4F',
            weight: 1.5,
            dashArray: '6 5',
            fillColor: '#2D6A4F',
            fillOpacity: 0.11
          }).addTo(overlayLayer);
        }
      }

      if (payload.routeCoordinates && payload.routeCoordinates.length >= 2) {
        var latlngs = payload.routeCoordinates.map(function(c) { return [c.latitude, c.longitude]; });
        L.polyline(latlngs, { color: '#2D6A4F', weight: 4.5, opacity: 0.92 }).addTo(overlayLayer);
      }

      var boundsPoints = [];
      if (payload.userLocation) boundsPoints.push([payload.userLocation.latitude, payload.userLocation.longitude]);

      (payload.markers || []).forEach(function(m) {
        boundsPoints.push([m.latitude, m.longitude]);
        var cls = 'pin-open';
        var prefix = '🍽 ';
        if (m.variant === 'restaurant-closed') { cls = 'pin-closed'; prefix = '⏸ '; }
        if (m.variant === 'restaurant-selected') { cls = 'pin-selected'; prefix = '📍 '; }
        if (m.variant === 'courier') { cls = 'pin-courier'; prefix = '🛵 '; }
        if (m.variant === 'customer') { cls = 'pin-customer'; prefix = '🏠 '; }

        var label = esc(m.title) + (m.subtitle ? ' • ' + esc(m.subtitle) : '');
        var icon = L.divIcon({
          className: '',
          html: '<div class="pin-pill ' + cls + '">' + prefix + label + '</div>',
          iconSize: [0, 0]
        });
        var mk = L.marker([m.latitude, m.longitude], { icon: icon }).addTo(markersLayer);
        mk.on('click', function() {
          sendMsg({ type: 'select', id: m.id });
        });
      });

      if (isPicker && payload.center) {
        if (pickerMarker) {
          pickerMarker.setLatLng([payload.center.latitude, payload.center.longitude]);
        } else {
          var pIcon = L.divIcon({ className: '', html: '<div class="pin-pill pin-selected">📍 Geser / Ketuk Peta</div>', iconSize: [0, 0] });
          pickerMarker = L.marker([payload.center.latitude, payload.center.longitude], { icon: pIcon }).addTo(map);
        }
      }

      if (payload.fitToBounds && boundsPoints.length >= 2 && !didInitialFit) {
        didInitialFit = true;
        map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 16 });
      } else if (payload.center && !payload.skipPan) {
        map.setView([payload.center.latitude, payload.center.longitude], payload.zoom || map.getZoom(), { animate: true });
      }
    };

    sendMsg({ type: 'ready' });
  </script>
</body>
</html>`;

export function LeafletMap({
  center,
  zoom = 15,
  userLocation = null,
  radiusKm = null,
  markers = [],
  routeCoordinates = [],
  interactivePicker = false,
  fitToBounds = false,
  skipPan = false,
  onSelectMarker,
  onPickLocation,
  style,
}: LeafletMapProps) {
  const webViewRef = useRef<WebView<Record<string, unknown>>>(null);
  const [mapReady, setMapReady] = useState(false);

  const payloadJson = useMemo(
    () =>
      JSON.stringify({
        center,
        zoom,
        userLocation,
        radiusKm,
        markers,
        routeCoordinates,
        interactivePicker,
        fitToBounds,
        skipPan,
      }),
    [center, zoom, userLocation, radiusKm, markers, routeCoordinates, interactivePicker, fitToBounds, skipPan]
  );

  useEffect(() => {
    if (!mapReady || !webViewRef.current) return;
    webViewRef.current.injectJavaScript(`window.updateMapState(${payloadJson}); true;`);
  }, [mapReady, payloadJson]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'ready') {
        setMapReady(true);
      } else if (msg.type === 'select' && onSelectMarker) {
        onSelectMarker(String(msg.id));
      } else if (msg.type === 'pick' && onPickLocation) {
        onPickLocation({ latitude: Number(msg.latitude), longitude: Number(msg.longitude) });
      }
    } catch {
      // Abaikan pesan WebView yang tidak valid
    }
  };

  return (
    <View style={[styles.container, style]}>
      <WebView<Record<string, unknown>>
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: LEAFLET_HTML, baseUrl: 'https://rasaloka.app/' }}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bgBeige,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: Palette.bgBeige,
  },
});
