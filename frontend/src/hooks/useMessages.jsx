import { useState, useEffect, useCallback } from 'react';
import apiClient from '../services/apiClient';

export const useMessages = (roomId) => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(true);

  const getMessageId = useCallback((message) => message?.id || message?._id || message?.messageId || null, []);

  const upsertMessage = useCallback((incoming) => {
    const incomingId = getMessageId(incoming);
    if (!incomingId) return;

    setMessages(prev => {
      const existingIndex = prev.findIndex(message => getMessageId(message) === incomingId);
      if (existingIndex >= 0) {
        return prev.map((message, index) => index === existingIndex ? { ...message, ...incoming, id: incomingId } : message);
      }
      return [...prev, { ...incoming, id: incomingId }];
    });
  }, [getMessageId]);

  const fetchMessages = useCallback(async (reset = false) => {
    if (!roomId || (!reset && !hasMore)) return;

    try {
      setLoading(true);
      const response = await apiClient.get(`/rooms/${roomId}/messages`, {
        params: { cursor: reset ? null : cursor, limit: 20 }
      });
      const newMessages = response.data.messages || [];
      const nextCursor = response.data.nextCursor;

      setMessages(prev => {
        const normalizedMessages = (reset ? newMessages : [...newMessages, ...prev]).map(message => ({ ...message, id: getMessageId(message) || message.id }));
        const uniqueMessages = [];
        const seenIds = new Set();

        normalizedMessages.forEach(message => {
          const id = getMessageId(message);
          if (!id || seenIds.has(id)) return;
          seenIds.add(id);
          uniqueMessages.push(message);
        });

        return uniqueMessages;
      });
      setCursor(nextCursor);
      setHasMore(!!nextCursor);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [roomId, cursor, hasMore, getMessageId]);

  const addMessage = async (content) => {
    try {
      const response = await apiClient.post(`/rooms/${roomId}/messages`, { content }, {
        headers: {
          'x-user-id': window.__AUTH_USER_ID__ || ''
        }
      });
      upsertMessage(response.data);
    } catch (err) {
      throw err;
    }
  };

  const editMessage = async (messageId, content) => {
    try {
      const response = await apiClient.put(`/rooms/${roomId}/messages/${messageId}`, { content }, {
        headers: {
          'x-user-id': window.__AUTH_USER_ID__ || ''
        }
      });
      upsertMessage({ ...response.data, id: messageId });
    } catch (err) {
      throw err;
    }
  };

  const deleteMessage = async (messageId) => {
    try {
      await apiClient.delete(`/rooms/${roomId}/messages/${messageId}`, {
        headers: {
          'x-user-id': window.__AUTH_USER_ID__ || ''
        }
      });
      setMessages(prev => prev.filter(msg => msg.id !== messageId));
    } catch (err) {
      throw err;
    }
  };

  useEffect(() => {
    if (roomId) {
      fetchMessages(true);
    }
  }, [roomId]);

  return {
    messages,
    setMessages,
    loading,
    error,
    hasMore,
    fetchMore: () => fetchMessages(false),
    addMessage,
    editMessage,
    deleteMessage
  };
};