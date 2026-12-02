import { useState, type Dispatch } from 'react'
import type { RoomSize } from '../acoustics/geometry'
import { roomSizeProblem } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { NumberField } from './NumberField'

interface Props {
  room: RoomSize
  dispatch: Dispatch<PlanAction>
}

/** Width and length boxes for the room, with a message for sizes we don't allow. */
export function RoomSizeInputs({ room, dispatch }: Props) {
  const [problem, setProblem] = useState<string | null>(null)

  function resize(widthM: number, lengthM: number) {
    const why = roomSizeProblem(widthM, lengthM)
    setProblem(why)
    if (why === null) dispatch({ type: 'resizeRoom', widthM, lengthM })
  }

  return (
    <div className="room-size">
      <NumberField label="Width (m)" value={room.widthM} step={1} onCommit={(w) => resize(w, room.lengthM)} />
      <NumberField label="Length (m)" value={room.lengthM} step={1} onCommit={(l) => resize(room.widthM, l)} />
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  )
}
