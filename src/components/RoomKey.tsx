/** The key under the stadium drawing: what each mark means. */
export function RoomKey() {
  return (
    <ul className="legend">
      <li>
        <span className="swatch main" aria-hidden="true" /> Main speaker (square)
      </li>
      <li>
        <span className="swatch delay" aria-hidden="true" /> Delay speaker (triangle)
      </li>
      <li>
        <span className="swatch listener" aria-hidden="true" /> Listener (circle)
      </li>
      <li>Drag to move. Things stop at the edge of the stadium.</li>
    </ul>
  )
}
