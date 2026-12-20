import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { DEFAULT_HOME_FEATURES } from '@/lib/types';
import { usePlaces } from './server/usePlaces';

/** The primary property's home features by name (records on the server; see usePlaces). */
export function useCustomHomeFeatures() {
  const { preferences, hideDefaultHomeFeature, restoreDefaultHomeFeature } = useUserPreferences();
  const hiddenDefaultHomeFeatures = preferences.hiddenDefaultHomeFeatures || [];
  const p = usePlaces('feature', DEFAULT_HOME_FEATURES, hiddenDefaultHomeFeatures, hideDefaultHomeFeature, restoreDefaultHomeFeature);

  return {
    customHomeFeatures: p.custom,
    hiddenDefaultHomeFeatures: hiddenDefaultHomeFeatures.filter((h) => !p.names.some((n) => n.toLowerCase() === h.toLowerCase())),
    visibleDefaultHomeFeatures: p.visibleDefaults,
    allHomeFeatures: p.all,
    addCustomHomeFeature: p.add,
    removeCustomHomeFeature: p.remove,
    removeHomeFeature: p.remove,
    hideDefaultHomeFeature: p.remove,
    restoreDefaultHomeFeature,
    isDefaultHomeFeature: p.isDefault,
    /** Feature record id for a name, creating the feature if needed. */
    ensureFeature: p.ensure,
    /** A feature's name from its record id. */
    featureName: p.nameOf,
  };
}
