import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { DEFAULT_ROOMS } from '@/lib/types';
import { usePlaces } from './server/usePlaces';

/** The primary property's rooms by name (records on the server; see usePlaces). */
export function useCustomRooms() {
  const { preferences, hideDefaultRoom, restoreDefaultRoom } = useUserPreferences();
  const hiddenDefaultRooms = preferences.hiddenDefaultRooms || [];
  const p = usePlaces('room', DEFAULT_ROOMS, hiddenDefaultRooms, hideDefaultRoom, restoreDefaultRoom);

  return {
    customRooms: p.custom,
    hiddenDefaultRooms: hiddenDefaultRooms.filter((h) => !p.names.some((n) => n.toLowerCase() === h.toLowerCase())),
    visibleDefaultRooms: p.visibleDefaults,
    allRooms: p.all,
    addCustomRoom: p.add,
    removeCustomRoom: p.remove,
    removeRoom: p.remove,
    hideDefaultRoom: p.remove,
    restoreDefaultRoom,
    isDefaultRoom: p.isDefault,
    /** Room record id for a name, creating the room if needed. */
    ensureRoom: p.ensure,
    /** A room's name from its record id. */
    roomName: p.nameOf,
  };
}
