import { createContext, useContext, useState, useEffect } from 'react';
import jwtDecode from 'jwt-decode';
import axios from 'axios';
import { getDefaultDisplayName, getUserDisplayName, setUserDisplayName } from '../utils/profileNames';

const AuthContext = createContext();

const normalizeUser = (decodedUser) => {
  if (!decodedUser) return null;

  return {
    ...decodedUser,
    id: decodedUser.id || decodedUser.sub || decodedUser.userId || decodedUser.user_id || null,
  };
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [displayName, setDisplayName] = useState('');

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = urlParams.get('token');
    if (tokenFromUrl) {
      login(tokenFromUrl);
      // Remove token from URL
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const login = (newToken) => {
    setToken(newToken);
    axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
    try {
      const decoded = jwtDecode(newToken);
      const normalizedUser = normalizeUser(decoded);
      setUser(normalizedUser);
      const userId = normalizedUser?.id || '';
      const storedName = getUserDisplayName(userId) || getDefaultDisplayName(normalizedUser);
      setDisplayName(storedName);
      axios.defaults.headers.common['x-user-id'] = userId;
      if (typeof window !== 'undefined') {
        window.__AUTH_USER_ID__ = userId;
        window.__AUTH_DISPLAY_NAME__ = storedName;
      }
    } catch (error) {
      console.error('Invalid token', error);
      logout();
    }
  };

  const setProfileName = (newName) => {
    const nextName = newName?.trim() || '';
    const userId = user?.id || window.__AUTH_USER_ID__ || '';
    const effectiveName = nextName || getDefaultDisplayName(user);
    setDisplayName(effectiveName);
    setUserDisplayName(userId, nextName);
    if (typeof window !== 'undefined') {
      window.__AUTH_DISPLAY_NAME__ = effectiveName;
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setDisplayName('');
    delete axios.defaults.headers.common['Authorization'];
    delete axios.defaults.headers.common['x-user-id'];
    if (typeof window !== 'undefined') {
      delete window.__AUTH_USER_ID__;
    }
  };

  return (
    <AuthContext.Provider value={{ token, user, displayName, login, logout, setProfileName }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};