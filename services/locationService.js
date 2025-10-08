const axios = require('axios');
const geoip = require('geoip-lite');

class LocationService {
  async getLocation(message) {
    try {
      // Intentar obtener ubicación del mensaje (si el usuario la compartió)
      if (message.location) {
        const location = message.location;
        const address = await this.reverseGeocode(location.latitude, location.longitude);
        
        return {
          latitude: location.latitude,
          longitude: location.longitude,
          address: address
        };
      }

      // Fallback: geolocalización por IP (menos precisa)
      const ip = await this.getClientIP(message);
      const geo = geoip.lookup(ip);
      
      if (geo) {
        const address = await this.reverseGeocode(geo.ll[0], geo.ll[1]);
        return {
          latitude: geo.ll[0],
          longitude: geo.ll[1],
          address: address || `${geo.city}, ${geo.region}, ${geo.country}`
        };
      }

      // Último recurso: ubicación por defecto
      return {
        latitude: null,
        longitude: null,
        address: 'Ubicación no disponible'
      };
    } catch (error) {
      console.error('Error obteniendo ubicación:', error);
      return {
        latitude: null,
        longitude: null,
        address: 'Error obteniendo ubicación'
      };
    }
  }

  async getClientIP(message) {
    // En un entorno real, esto vendría del request HTTP
    // Para WhatsApp, usamos una IP por defecto o la del servidor
    // Esto es una simulación para el demo
    return process.env.NODE_ENV === 'production' ? '8.8.8.8' : '127.0.0.1';
  }

  async reverseGeocode(lat, lon) {
    if (!lat || !lon) return 'Ubicación no disponible';

    try {
      const response = await axios.get(`https://nominatim.openstreetmap.org/reverse`, {
        params: {
          lat: lat,
          lon: lon,
          format: 'json',
          'accept-language': 'es'
        },
        timeout: 5000
      });

      if (response.data && response.data.display_name) {
        return response.data.display_name;
      }
    } catch (error) {
      console.error('Error en reverse geocoding:', error);
    }

    return 'Dirección no disponible';
  }

  calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // Radio de la Tierra en metros
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    return R * c; // Distancia en metros
  }

  async checkGeofence(requiredLat, requiredLon, actualLat, actualLon, radius) {
    if (!requiredLat || !requiredLon || !actualLat || !actualLon) {
      return false;
    }

    const distance = this.calculateDistance(
      requiredLat, requiredLon, actualLat, actualLon
    );

    return distance <= radius;
  }

  // Método para obtener coordenadas desde una dirección
  async geocodeAddress(address) {
    if (!address) return null;

    try {
      const response = await axios.get(`https://nominatim.openstreetmap.org/search`, {
        params: {
          q: address,
          format: 'json',
          limit: 1,
          'accept-language': 'es'
        },
        timeout: 5000
      });

      if (response.data && response.data.length > 0) {
        return {
          latitude: parseFloat(response.data[0].lat),
          longitude: parseFloat(response.data[0].lon),
          address: response.data[0].display_name
        };
      }
    } catch (error) {
      console.error('Error en geocoding:', error);
    }

    return null;
  }
}

module.exports = new LocationService();