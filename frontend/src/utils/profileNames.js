const STORAGE_KEY = 'chat-user-names';

const getStorage = () => {
  if (typeof window === 'undefined') return null;
  return window.localStorage;
};

export const readUserNames = (storage = getStorage()) => {
  if (!storage) return {};

  try {
    const raw = storage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export const writeUserNames = (userNames, storage = getStorage()) => {
  if (!storage) return userNames;
  storage.setItem(STORAGE_KEY, JSON.stringify(userNames));
  return userNames;
};

export const setUserDisplayName = (userId, displayName, storage = getStorage()) => {
  if (!userId) return readUserNames(storage);

  const normalizedName = (displayName || '').trim();
  const nextNames = { ...readUserNames(storage) };

  if (!normalizedName) {
    delete nextNames[userId];
  } else {
    nextNames[userId] = normalizedName;
  }

  return writeUserNames(nextNames, storage);
};

export const getUserDisplayName = (userId, fallback = 'Guest', storage = getStorage()) => {
  const userNames = readUserNames(storage);
  return userId && userNames[userId] ? userNames[userId] : fallback;
};

export const getDefaultDisplayName = (user) => {
  if (!user) return 'Guest';
  return user.name || user.preferred_username || user.email || user.username || user.id || 'Guest';
};
