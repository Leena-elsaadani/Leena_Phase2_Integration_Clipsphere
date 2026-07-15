const RoomList = ({ rooms, onSelectRoom, loading, error, onDeleteRoom }) => {
  if (loading) return <p>Loading rooms...</p>;
  if (error) return <p>Error: {error}</p>;

  return (
    <ul>
      {rooms.map(room => (
        <li key={room.id} className="room-item">
          <button type="button" className="room-select-btn" onClick={() => onSelectRoom(room)}>
            {room.name}
          </button>
          <button type="button" className="room-delete-btn" onClick={() => onDeleteRoom(room.id)}>
            Delete
          </button>
        </li>
      ))}
    </ul>
  );
};

export default RoomList;