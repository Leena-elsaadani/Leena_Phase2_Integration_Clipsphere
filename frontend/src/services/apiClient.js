import axios from 'axios';

// Allow runtime override for the API base URL so devs can point the frontend
// at a different backend without restarting Vite. Set `window.__API_URL__`
// in the browser console and reload the page.
const runtimeApiUrl = (typeof window !== 'undefined' && window.__API_URL__) || null;
const baseURL = runtimeApiUrl || '';

const apiClient = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const userId = (typeof window !== 'undefined' && window.__AUTH_USER_ID__) || axios.defaults.headers.common['x-user-id'] || '';
  if (userId) {
    config.headers = config.headers || {};
    config.headers['x-user-id'] = userId;
  }
  return config;
});

// Response interceptor for error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Handle errors globally if needed
    return Promise.reject(error);
  }
);

export default apiClient;