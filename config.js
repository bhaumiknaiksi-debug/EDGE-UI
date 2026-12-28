/* EDGE runtime backend configuration — single source of truth for Web, PWA & Capacitor */
(function (root) {
  'use strict';
  var DEFAULT_BACKEND = 'https://edge-backend-r1ng.onrender.com';

  function normalizeOrigin(raw) {
    if (typeof raw !== 'string') return null;
    var trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed) return null;
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      return parsed.origin;
    } catch (_) {
      return null;
    }
  }

  function resolveBackendUrl() {
    if (root.EDGE_BACKEND_URL) {
      var explicit = normalizeOrigin(root.EDGE_BACKEND_URL);
      if (explicit) return explicit;
    }
    var doc = root.document;
    var meta = doc && doc.querySelector ? doc.querySelector('meta[name="edge-backend-url"]') : null;
    var fromMeta = meta ? normalizeOrigin(meta.getAttribute('content')) : null;
    return fromMeta || DEFAULT_BACKEND;
  }

  var backendUrl = resolveBackendUrl();
  var config = {
    defaultBackendUrl: DEFAULT_BACKEND,
    backendUrl: backendUrl,
    apiBase: backendUrl + '/api/v1',
    apiUrl: function (path) {
      var clean = String(path || '').replace(/^\/+/, '');
      return backendUrl + '/api/v1/' + clean;
    },
    endpointUrl: function (path) {
      var clean = String(path || '').replace(/^\/+/, '');
      return backendUrl + '/' + clean;
    }
  };

  root.EDGE_CONFIG = config;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = config;
  }
})(typeof window !== 'undefined' ? window : globalThis);
