import { useState, useEffect } from 'react';
import apiClient from '../services/apiClient';

export const useRooms = () => {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchRooms = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get('/rooms');
      setRooms(response.data.rooms);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const createRoom = async (name) => {
    const trimmedName = name?.trim();
    if (!trimmedName) throw new Error('Room name is required');

    const response = await apiClient.post('/rooms', { name: trimmedName });
    await fetchRooms();
    return response.data;
  };

  const deleteRoom = async (roomId) => {
    if (!roomId) throw new Error('Room id is required');

    await apiClient.delete(`/rooms/${roomId}`);
    await fetchRooms();
  };

  useEffect(() => {
    fetchRooms();
  }, []);

  return { rooms, loading, error, refetch: fetchRooms, createRoom, deleteRoom };
};