import { useEffect, useLayoutEffect, useRef } from 'react';
import { getUserDisplayName } from '../../utils/profileNames';

const MessageList = ({ messages, loading, error, hasMore, onLoadMore, onEdit, onDelete, onSaveEdit, editingMessage, userId, currentUserDisplayName }) => {
  const messageListRef = useRef(null);

  useLayoutEffect(() => {
    const el = messageListRef.current;
    if (!el) return;

    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (isNearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, editingMessage?.id]);

  if (loading) return <div className="message-list-loading">Loading messages...</div>;
  if (error) return <div className="message-list-error">Error: {error}</div>;

  return (
    <div className="message-list" ref={messageListRef}>
      {hasMore && <button className="btn-load-more" onClick={onLoadMore}>Load More</button>}
      {messages.map(message => (
        <div key={message.id} className={`message-item ${message.userId === userId ? 'own-message' : 'other-message'}`}>
          {editingMessage?.id === message.id ? (
            <div className="message-edit-form">
              <textarea
                className="message-edit-input"
                value={editingMessage.content}
                onChange={(e) => onEdit({ ...editingMessage, content: e.target.value })}
              />
              <div className="message-edit-buttons">
                <button className="btn-save" onClick={() => onSaveEdit(message.id, editingMessage.content)}>Save</button>
                <button className="btn-cancel" onClick={() => onEdit(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="message-content">
              <div className="message-header">
                <span className="message-author">{message.userId === userId ? currentUserDisplayName : getUserDisplayName(message.userId, message.userId)}</span>
              </div>
              <div className="message-body">{message.content}</div>
              {message.userId === userId && (
                <div className="message-actions">
                  <button className="btn-edit" onClick={() => onEdit({ id: message.id, content: message.content })}>Edit</button>
                  <button className="btn-delete" onClick={() => onDelete(message.id)}>Delete</button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default MessageList;