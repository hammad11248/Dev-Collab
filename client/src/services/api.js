import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

/**
 * Shared Axios instance configured for cookie-based API calls.
 */
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const serverPayload = error.response?.data;
    const normalizedError = new Error(
      serverPayload?.message ||
        (error.code === 'ECONNABORTED'
          ? 'The request timed out. Please try again.'
          : 'Unable to reach the server. Check that the API is running and try again.')
    );
    normalizedError.status = error.response?.status || 0;
    normalizedError.errors = serverPayload?.errors || null;
    return Promise.reject(normalizedError);
  }
);

/**
 * Calls GET /api/health to verify backend connectivity.
 */
export async function fetchHealthStatus() {
  return api.get('/health');
}

export default api;
