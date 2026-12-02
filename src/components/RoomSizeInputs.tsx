import type { Dispatch } from 'react'
import type { RoomSize } from '../acoustics/geometry'
import { roomSizeProblem } from '../model/room'
import type { PlanAction } from '../model/roomReducer'
import { NumberField } from './NumberField'

interface Props {
  room: RoomSize
  dispatch: Dispatch<PlanAction>
}

/** Width and length boxes for the stadium, each with a message for sizes we don't allow. */
export function RoomSizeInputs({ room, dispatch }: Props) {
  return (
    <div className="room-size">
      <NumberField
        label="Width (m)"
        value={room.widthM}
        step={1}
        check={(widthM) => roomSizeProblem(widthM, room.lengthM)}
        onCommit={(widthM) => dispatch({ type: 'resizeRoom', widthM, lengthM: room.lengthM })}
      />
      <NumberField
        label="Length (m)"
        value={room.lengthM}
        step={1}
        check={(lengthM) => roomSizeProblem(room.widthM, lengthM)}
        onCommit={(lengthM) => dispatch({ type: 'resizeRoom', widthM: room.widthM, lengthM })}
      />
    </div>
  )
}
