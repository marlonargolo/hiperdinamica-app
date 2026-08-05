import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { COLORS } from '../utils/theme';

const MAPS_KEY = 'AIzaSyDPzccMHQgM03zWlof_gE9K0hnTWTAwl0o';

const mapsHtml = `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>
* { margin:0; padding:0; box-sizing:border-box; }
html,body { width:100%; height:100%; overflow:hidden; }
#map { width:100%; height:100vh; }
#panel {
  position:fixed; bottom:0; left:0; right:0;
  background:white; padding:16px 16px 36px;
  border-radius:24px 24px 0 0;
  box-shadow:0 -8px 32px rgba(0,0,0,0.2);
  z-index:1000;
}
#panel-title { font-size:14px; font-weight:700; color:#1A7A2E; margin-bottom:4px; font-family:sans-serif; }
#addr { font-size:13px; color:#555; margin-bottom:14px; font-family:sans-serif; min-height:18px; line-height:1.4; }
#btn {
  background:linear-gradient(135deg,#1A7A2E,#2ECC71);
  color:white; border:none; border-radius:16px;
  padding:16px; font-size:15px; font-weight:700;
  width:100%; cursor:pointer; font-family:sans-serif;
  opacity:0.4; transition:opacity 0.2s;
}
#btn.active { opacity:1; }
#search {
  position:fixed; top:12px; left:12px; right:12px; z-index:1000;
}
#searchBox {
  width:100%; padding:14px 18px; border-radius:16px; border:none;
  box-shadow:0 4px 20px rgba(0,0,0,0.25);
  font-size:15px; font-family:sans-serif; outline:none;
}
#mapType {
  position:fixed; top:64px; right:12px; z-index:1000;
  display:flex; flex-direction:column; gap:6px;
}
.mapTypeBtn {
  background:white; border:none; border-radius:10px;
  padding:8px 12px; font-size:11px; font-weight:700;
  cursor:pointer; box-shadow:0 2px 8px rgba(0,0,0,0.2);
  font-family:sans-serif; color:#333;
}
.mapTypeBtn.active { background:#1A7A2E; color:white; }
</style>
</head>
<body>
<div id="search">
  <input id="searchBox" type="text" placeholder="🔍 Buscar endereço, bairro ou cidade..."/>
</div>
<div id="mapType">
  <button class="mapTypeBtn active" onclick="setMapType('hybrid')" id="btn-hybrid">🛰️ Satélite</button>
  <button class="mapTypeBtn" onclick="setMapType('roadmap')" id="btn-roadmap">🗺️ Mapa</button>
</div>
<div id="map"></div>
<div id="panel">
  <div id="panel-title">📍 Toque no mapa para marcar o local</div>
  <div id="addr">Nenhum local selecionado</div>
  <button id="btn" onclick="confirmar()">Confirmar Local</button>
</div>
<script>
var map, marker, selected = null, geocoder;

function initMap() {
  geocoder = new google.maps.Geocoder();
  map = new google.maps.Map(document.getElementById('map'), {
    center: { lat: -12.9714, lng: -38.5014 },
    zoom: 14,
    mapTypeId: 'hybrid',
    disableDefaultUI: true,
    zoomControl: true,
    zoomControlOptions: { position: google.maps.ControlPosition.RIGHT_CENTER },
    tilt: 0
  });

  var input = document.getElementById('searchBox');
  var ac = new google.maps.places.Autocomplete(input, {
    componentRestrictions: { country: 'br' },
    fields: ['geometry','formatted_address','place_id']
  });
  ac.addListener('place_changed', function() {
    var place = ac.getPlace();
    if (!place.geometry) return;
    map.setCenter(place.geometry.location);
    map.setZoom(19);
    placeMarker(place.geometry.location, place.formatted_address, place.place_id || '');
  });

  map.addListener('click', function(e) {
    placeMarker(e.latLng, 'Carregando endereço...', '');
    geocoder.geocode({ location: e.latLng }, function(results, status) {
      if (status === 'OK' && results[0]) {
        placeMarker(e.latLng, results[0].formatted_address, results[0].place_id || '');
      } else {
        placeMarker(e.latLng, e.latLng.lat().toFixed(6) + ', ' + e.latLng.lng().toFixed(6), '');
      }
    });
  });
}

function setMapType(type) {
  map.setMapTypeId(type);
  document.querySelectorAll('.mapTypeBtn').forEach(b => b.classList.remove('active'));
  document.getElementById('btn-' + type).classList.add('active');
}

function placeMarker(pos, addr, pid) {
  if (marker) marker.setMap(null);
  marker = new google.maps.Marker({
    position: pos, map: map,
    animation: google.maps.Animation.DROP,
    icon: {
      path: google.maps.SymbolPath.CIRCLE,
      scale: 12, fillColor: '#1A7A2E', fillOpacity: 1,
      strokeColor: '#fff', strokeWeight: 3
    }
  });
  var shortAddr = addr.length > 80 ? addr.substring(0,80) + '...' : addr;
  document.getElementById('addr').textContent = shortAddr;
  document.getElementById('btn').classList.add('active');
  selected = { lat: pos.lat ? pos.lat() : pos.lat, lng: pos.lng ? pos.lng() : pos.lng, addr: addr, pid: pid };
}

function confirmar() {
  if (!selected) return;
  window.ReactNativeWebView.postMessage(JSON.stringify(selected));
}
</script>
<script async defer
  src="https://maps.googleapis.com/maps/api/js?key=${MAPS_KEY}&libraries=places&callback=initMap&language=pt-BR">
</script>
</body>
</html>
`;

interface Props {
  onConfirm: (data: { lat: number; lng: number; addr: string; pid: string }) => void;
  onClose: () => void;
}

export default function MapPickerScreen({ onConfirm, onClose }: Props) {
  const [loading, setLoading] = useState(true);

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      onConfirm(data);
    } catch {}
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
          <Text style={styles.closeTxt}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.title}>📍 Selecionar Local no Mapa</Text>
        <View style={{ width: 40 }} />
      </View>
      {loading && (
        <View style={styles.loader}>
          <ActivityIndicator color={COLORS.primary} size="large" />
          <Text style={styles.loaderTxt}>Carregando mapa de satélite...</Text>
        </View>
      )}
      <WebView
        source={{ html: mapsHtml }}
        onMessage={handleMessage}
        onLoad={() => setLoading(false)}
        javaScriptEnabled
        domStorageEnabled
        geolocationEnabled
        style={{ flex: 1, opacity: loading ? 0 : 1 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: '#0D1117', paddingTop: 52, paddingBottom: 14,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  closeBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,.15)', alignItems: 'center', justifyContent: 'center',
  },
  closeTxt: { color: '#fff', fontWeight: '700', fontSize: 16 },
  title: { color: '#fff', fontWeight: '700', fontSize: 15 },
  loader: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: '#0D1117', alignItems: 'center', justifyContent: 'center', zIndex: 10,
  },
  loaderTxt: { color: 'rgba(255,255,255,.6)', marginTop: 12, fontSize: 14 },
});
