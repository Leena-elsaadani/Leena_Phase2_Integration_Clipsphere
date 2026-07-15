import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth.jsx';
import { useSocket } from '../hooks/useSocket.jsx';
import RoomList from '../components/chat/RoomList';
import MessageList from '../components/chat/MessageList';
import MessageInput from '../components/chat/MessageInput';
import { useRooms } from '../hooks/useRooms.jsx';
import { useMessages } from '../hooks/useMessages.jsx';

const ChatPage = () => {
  const { user, logout, displayName, setProfileName } = useAuth();
  const { rooms, loading: roomsLoading, error: roomsError, createRoom, deleteRoom } = useRooms();
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [newRoomName, setNewRoomName] = useState('');
  const { messages, setMessages, loading: messagesLoading, error: messagesError, addMessage, editMessage, deleteMessage, fetchMore, hasMore } = useMessages(selectedRoom?.id);
  const [newMessage, setNewMessage] = useState('');
  const [editingMessage, setEditingMessage] = useState(null);
  const [profileDraft, setProfileDraft] = useState(displayName || '');
  const [profileStatus, setProfileStatus] = useState('');

  const handleSocketMessage = useCallback((message) => {
    if (message.data.roomId !== selectedRoom?.id) return;
    if (message.event === 'message.created') {
      setMessages(prev => {
        const incomingId = message.data?.id || message.data?._id || message.data?.messageId;
        if (!incomingId) return prev;
        const exists = prev.some(msg => (msg.id || msg._id || msg.messageId) === incomingId);
        if (exists) return prev;
        return [...prev, { ...message.data, id: incomingId }];
      });
    } else if (message.event === 'message.updated') {
      setMessages(prev => prev.map(msg => (msg.id || msg._id || msg.messageId) === (message.data?.id || message.data?._id || message.data?.messageId) ? { ...msg, ...message.data, id: message.data.id || msg.id } : msg));
    } else if (message.event === 'message.deleted') {
      setMessages(prev => prev.filter(msg => (msg.id || msg._id || msg.messageId) !== (message.data?.id || message.data?._id || message.data?.messageId)));
    }
  }, [selectedRoom?.id, setMessages]);

  useEffect(() => {
    setProfileDraft(displayName || '');
  }, [displayName]);

  useSocket(selectedRoom?.id, handleSocketMessage);

  const handleSaveProfile = (event) => {
    event.preventDefault();
    const trimmedName = profileDraft.trim();
    setProfileName(trimmedName);
    setProfileStatus(trimmedName ? 'Name saved' : 'Name cleared');
  };

  const currentDisplayName = displayName || user?.name || user?.preferred_username || user?.email || user?.username || user?.id || 'Guest';

  const handleSendMessage = async () => {
    if (!newMessage.trim()) return;
    try {
      await addMessage(newMessage);
      setNewMessage('');
    } catch (err) {
      const message = err?.response?.data?.error || err?.message || 'Failed to send message';
      alert(message);
    }
  };

  const handleCreateRoom = async (event) => {
    event.preventDefault();
    if (!newRoomName.trim()) return;

    try {
      const createdRoom = await createRoom(newRoomName);
      setSelectedRoom(createdRoom);
      setNewRoomName('');
    } catch (err) {
      const message = err?.response?.data?.error || err?.message || 'Failed to create room';
      alert(message);
    }
  };

  const handleDeleteRoom = async (roomId) => {
    if (!roomId) return;

    const confirmed = window.confirm('Delete this room and its messages?');
    if (!confirmed) return;

    try {
      await deleteRoom(roomId);
      if (selectedRoom?.id === roomId) {
        setSelectedRoom(null);
      }
    } catch (err) {
      const message = err?.response?.data?.error || err?.message || 'Failed to delete room';
      alert(message);
    }
  };

  const handleEditMessage = async (messageId, content) => {
    try {
      await editMessage(messageId, content);
      setEditingMessage(null);
    } catch (err) {
      alert('Failed to edit message');
    }
  };

  const handleDeleteMessage = async (messageId) => {
    try {
      await deleteMessage(messageId);
    } catch (err) {
      alert('Failed to delete message');
    }
  };

  return (
    <div className="chat-container">
      <div className="sidebar">
        <div className="sidebar-header">
          <h2>💬 Rooms</h2>
        </div>
        <div className="sidebar-actions">
          <button onClick={logout}>🚪 Logout</button>
        </div>
        <form onSubmit={handleSaveProfile} className="create-room-form">
          <label style={{ fontSize: '0.9rem', color: '#94a3b8' }}>Your name</label>
          <input
            value={profileDraft}
            onChange={(event) => setProfileDraft(event.target.value)}
            placeholder="Enter your name"
          />
          <button type="submit">💾 Save</button>
          {profileStatus && <div style={{ marginTop: '0.35rem', color: '#7dd3fc', fontSize: '0.85rem' }}>{profileStatus}</div>}
        </form>
        <form onSubmit={handleCreateRoom} className="create-room-form">
          <input
            value={newRoomName}
            onChange={(event) => setNewRoomName(event.target.value)}
            placeholder="New room name"
          />
          <button type="submit">➕ Create Room</button>
        </form>
        <div className="rooms-list">
          <RoomList rooms={rooms} onSelectRoom={setSelectedRoom} loading={roomsLoading} error={roomsError} onDeleteRoom={handleDeleteRoom} />
        </div>
      </div>
      <div className="chat-main">
        {selectedRoom ? (
          <>
            <div className="chat-header">
              <h2># {selectedRoom.name}</h2>
            </div>
            <div className="chat-content">
              <MessageList
                messages={messages}
                loading={messagesLoading}
                error={messagesError}
                hasMore={hasMore}
                onLoadMore={fetchMore}
                onEdit={setEditingMessage}
                onDelete={handleDeleteMessage}
                onSaveEdit={handleEditMessage}
                editingMessage={editingMessage}
                userId={user?.id}
                currentUserDisplayName={currentDisplayName}
              />
            </div>
            <div className="chat-input-area">
              <MessageInput value={newMessage} onChange={setNewMessage} onSend={handleSendMessage} />
            </div>
          </>
        ) : (
          <div className="empty-state">
            <div>👈 Select a room to start chatting</div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatPage;