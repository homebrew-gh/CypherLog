import { useEffect, useState } from 'react';
import { Eye, EyeOff, Plus, Trash2, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useProperty, usePropertyActions } from '@/hooks/useProperty';
import { getPropertyWifiNetworks, normalizeWifiNetworks } from '@/lib/propertyWifi';
import { toast } from '@/hooks/useToast';
import type { Property, PropertyWifiNetwork } from '@/lib/types';

const WATER_SOURCE_OPTIONS = [
  { value: 'municipal', label: 'Municipal' },
  { value: 'well', label: 'Well' },
  { value: 'other', label: 'Other' },
] as const;

const SEWER_OPTIONS = [
  { value: 'municipal', label: 'Municipal' },
  { value: 'septic', label: 'Septic' },
  { value: 'other', label: 'Other' },
] as const;

const DEFAULT_PROPERTY_ID = 'default';

type PropertyForm = Omit<Property, 'id' | 'pubkey' | 'createdAt' | 'wifiNetworks'> & {
  wifiNetworks: PropertyWifiNetwork[];
};

function emptyForm(): PropertyForm {
  return {
    name: '',
    address: '',
    yearBuilt: undefined,
    squareFootage: '',
    roofType: '',
    roofAge: '',
    hvacType: '',
    heatingCooling: '',
    lotSize: '',
    bedrooms: undefined,
    bathrooms: undefined,
    waterSource: undefined,
    sewerType: undefined,
    waterShutoff: '',
    gasShutoff: '',
    breakerPanel: '',
    wifiNetwork: '',
    wifiPassword: '',
    wifiNetworks: [],
    trashSchedule: '',
    entryNotes: '',
    emergencyContacts: '',
    notes: '',
  };
}

function formFromProperty(property: Property | null): PropertyForm {
  if (!property) return emptyForm();
  return {
    name: property.name,
    address: property.address ?? '',
    yearBuilt: property.yearBuilt,
    squareFootage: property.squareFootage ?? '',
    roofType: property.roofType ?? '',
    roofAge: property.roofAge ?? '',
    hvacType: property.hvacType ?? '',
    heatingCooling: property.heatingCooling ?? '',
    lotSize: property.lotSize ?? '',
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    waterSource: property.waterSource,
    sewerType: property.sewerType,
    waterShutoff: property.waterShutoff ?? '',
    gasShutoff: property.gasShutoff ?? '',
    breakerPanel: property.breakerPanel ?? '',
    wifiNetwork: property.wifiNetwork ?? '',
    wifiPassword: property.wifiPassword ?? '',
    wifiNetworks: getPropertyWifiNetworks(property).map((net) => ({
      id: net.id,
      label: net.label ?? '',
      ssid: net.ssid,
      password: net.password ?? '',
      notes: net.notes ?? '',
    })),
    trashSchedule: property.trashSchedule ?? '',
    entryNotes: property.entryNotes ?? '',
    emergencyContacts: property.emergencyContacts ?? '',
    notes: property.notes ?? '',
  };
}

export interface PropertyEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: 'details' | 'essentials';
}

export function PropertyEditDialog({
  open,
  onOpenChange,
  defaultTab = 'details',
}: PropertyEditDialogProps) {
  const property = useProperty();
  const { createOrUpdateProperty } = usePropertyActions();
  const [tab, setTab] = useState<'details' | 'essentials'>(defaultTab);
  const [saving, setSaving] = useState(false);
  const [shownWifiIds, setShownWifiIds] = useState<Set<string>>(() => new Set());
  const [form, setForm] = useState<PropertyForm>(emptyForm);

  useEffect(() => {
    if (open) {
      setForm(formFromProperty(property));
      setTab(defaultTab);
      setShownWifiIds(new Set());
    }
  }, [open, property, defaultTab]);

  const toggleWifiPassword = (id: string) => {
    setShownWifiIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addWifiNetwork = () => {
    const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `wifi-${Date.now()}`;
    setForm((p) => ({
      ...p,
      wifiNetworks: [
        ...p.wifiNetworks,
        { id, label: '', ssid: '', password: '', notes: '' },
      ],
    }));
  };

  const updateWifiNetwork = (id: string, patch: Partial<PropertyWifiNetwork>) => {
    setForm((p) => ({
      ...p,
      wifiNetworks: p.wifiNetworks.map((net) => (net.id === id ? { ...net, ...patch } : net)),
    }));
  };

  const removeWifiNetwork = (id: string) => {
    setForm((p) => ({
      ...p,
      wifiNetworks: p.wifiNetworks.filter((net) => net.id !== id),
    }));
    setShownWifiIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      setTab('details');
      toast({
        title: 'Name required',
        description: 'Please enter a property name.',
        variant: 'destructive',
      });
      return;
    }
    const cleanedWifi = normalizeWifiNetworks(form.wifiNetworks);
    setSaving(true);
    try {
      await createOrUpdateProperty(DEFAULT_PROPERTY_ID, {
        ...form,
        name: form.name.trim(),
        address: (form.address ?? '').trim() || undefined,
        yearBuilt: form.yearBuilt ?? undefined,
        squareFootage: (form.squareFootage ?? '').trim() || undefined,
        roofType: (form.roofType ?? '').trim() || undefined,
        roofAge: (form.roofAge ?? '').trim() || undefined,
        hvacType: (form.hvacType ?? '').trim() || undefined,
        heatingCooling: (form.heatingCooling ?? '').trim() || undefined,
        lotSize: (form.lotSize ?? '').trim() || undefined,
        bedrooms: form.bedrooms ?? undefined,
        bathrooms: form.bathrooms ?? undefined,
        waterSource: form.waterSource ?? undefined,
        sewerType: form.sewerType ?? undefined,
        waterShutoff: (form.waterShutoff ?? '').trim() || undefined,
        gasShutoff: (form.gasShutoff ?? '').trim() || undefined,
        breakerPanel: (form.breakerPanel ?? '').trim() || undefined,
        wifiNetworks: cleanedWifi,
        wifiNetwork: cleanedWifi[0]?.ssid,
        wifiPassword: cleanedWifi[0]?.password,
        trashSchedule: (form.trashSchedule ?? '').trim() || undefined,
        entryNotes: (form.entryNotes ?? '').trim() || undefined,
        emergencyContacts: (form.emergencyContacts ?? '').trim() || undefined,
        notes: (form.notes ?? '').trim() || undefined,
      });
      toast({ title: 'Property saved', description: 'Your property profile has been updated.' });
      onOpenChange(false);
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to save property.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{property ? 'Edit property' : 'Add property'}</DialogTitle>
          <DialogDescription>
            Key facts, utility shutoffs, and sitter info for your home.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as 'details' | 'essentials')}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="details">Property Details</TabsTrigger>
            <TabsTrigger value="essentials">Essentials &amp; Sitter Info</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label htmlFor="prop-name">Name *</Label>
              <Input
                id="prop-name"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Primary Home or 123 Main St"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-address">Address</Label>
              <Input
                id="prop-address"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                placeholder="e.g. 123 Main St, Anytown, USA 12345"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="prop-year">Year built</Label>
                <Input
                  id="prop-year"
                  type="number"
                  min={1800}
                  max={2100}
                  value={form.yearBuilt ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      yearBuilt: e.target.value ? parseInt(e.target.value, 10) : undefined,
                    }))
                  }
                  placeholder="1990"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="prop-sqft">Square footage</Label>
                <Input
                  id="prop-sqft"
                  value={form.squareFootage}
                  onChange={(e) => setForm((p) => ({ ...p, squareFootage: e.target.value }))}
                  placeholder="1,200"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="prop-beds">Bedrooms</Label>
                <Input
                  id="prop-beds"
                  type="number"
                  min={0}
                  value={form.bedrooms ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      bedrooms: e.target.value ? parseInt(e.target.value, 10) : undefined,
                    }))
                  }
                  placeholder="3"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="prop-baths">Bathrooms</Label>
                <Input
                  id="prop-baths"
                  type="number"
                  min={0}
                  step={0.5}
                  value={form.bathrooms ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      bathrooms: e.target.value ? parseFloat(e.target.value) : undefined,
                    }))
                  }
                  placeholder="2"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="prop-roof">Roof type</Label>
                <Input
                  id="prop-roof"
                  value={form.roofType}
                  onChange={(e) => setForm((p) => ({ ...p, roofType: e.target.value }))}
                  placeholder="e.g. Asphalt shingle"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="prop-roof-age">Roof age</Label>
                <Input
                  id="prop-roof-age"
                  value={form.roofAge}
                  onChange={(e) => setForm((p) => ({ ...p, roofAge: e.target.value }))}
                  placeholder="e.g. 5 years or 2020"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-hvac">HVAC type</Label>
              <Input
                id="prop-hvac"
                value={form.hvacType}
                onChange={(e) => setForm((p) => ({ ...p, hvacType: e.target.value }))}
                placeholder="e.g. Central air, heat pump"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-heat-cool">Heating / cooling</Label>
              <Input
                id="prop-heat-cool"
                value={form.heatingCooling}
                onChange={(e) => setForm((p) => ({ ...p, heatingCooling: e.target.value }))}
                placeholder="e.g. Gas furnace, central AC"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-lot">Lot size</Label>
              <Input
                id="prop-lot"
                value={form.lotSize}
                onChange={(e) => setForm((p) => ({ ...p, lotSize: e.target.value }))}
                placeholder="e.g. 0.25 acres"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Water source</Label>
                <Select
                  value={form.waterSource ?? ''}
                  onValueChange={(v) =>
                    setForm((p) => ({ ...p, waterSource: (v || undefined) as Property['waterSource'] }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {WATER_SOURCE_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Sewer</Label>
                <Select
                  value={form.sewerType ?? ''}
                  onValueChange={(v) =>
                    setForm((p) => ({ ...p, sewerType: (v || undefined) as Property['sewerType'] }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {SEWER_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-notes">Notes</Label>
              <Textarea
                id="prop-notes"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Other details..."
                rows={2}
              />
            </div>
          </TabsContent>

          <TabsContent value="essentials" className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label htmlFor="prop-water-shutoff">Water main shutoff location</Label>
              <Input
                id="prop-water-shutoff"
                value={form.waterShutoff}
                onChange={(e) => setForm((p) => ({ ...p, waterShutoff: e.target.value }))}
                placeholder="e.g. Basement north wall next to water heater"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-gas-shutoff">Gas shutoff location</Label>
              <Input
                id="prop-gas-shutoff"
                value={form.gasShutoff}
                onChange={(e) => setForm((p) => ({ ...p, gasShutoff: e.target.value }))}
                placeholder="e.g. Exterior meter on west side (wrench in garage)"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-breaker-panel">Breaker panel location</Label>
              <Input
                id="prop-breaker-panel"
                value={form.breakerPanel}
                onChange={(e) => setForm((p) => ({ ...p, breakerPanel: e.target.value }))}
                placeholder="e.g. Garage east wall behind shelving"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="flex items-center gap-1.5">
                  <Wifi className="h-4 w-4 text-primary" />
                  Wi-Fi networks
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addWifiNetwork}
                  className="h-8 gap-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add network
                </Button>
              </div>

              {form.wifiNetworks.length === 0 ? (
                <p className="text-xs text-muted-foreground rounded-lg border border-dashed border-border/80 px-3 py-3">
                  No Wi-Fi networks added yet. Add your primary, guest, or IoT networks.
                </p>
              ) : (
                <div className="space-y-3">
                  {form.wifiNetworks.map((net, idx) => {
                    const isShown = shownWifiIds.has(net.id);
                    return (
                      <div
                        key={net.id}
                        className="rounded-lg border border-border/70 p-3 space-y-2.5 bg-muted/20"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-muted-foreground">
                            {idx === 0 ? 'Primary network' : `Network #${idx + 1}`}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeWifiNetwork(net.id)}
                            aria-label="Remove Wi-Fi network"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1.5">
                            <Label htmlFor={`prop-wifi-label-${net.id}`} className="text-xs">
                              Label
                            </Label>
                            <Input
                              id={`prop-wifi-label-${net.id}`}
                              value={net.label ?? ''}
                              onChange={(e) => updateWifiNetwork(net.id, { label: e.target.value })}
                              placeholder="e.g. Main, Guest, IoT"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor={`prop-wifi-ssid-${net.id}`} className="text-xs">
                              Network name (SSID)
                            </Label>
                            <Input
                              id={`prop-wifi-ssid-${net.id}`}
                              value={net.ssid}
                              onChange={(e) => updateWifiNetwork(net.id, { ssid: e.target.value })}
                              placeholder="e.g. HomeWiFi"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1.5">
                            <Label htmlFor={`prop-wifi-password-${net.id}`} className="text-xs">
                              Password
                            </Label>
                            <div className="relative">
                              <Input
                                id={`prop-wifi-password-${net.id}`}
                                type={isShown ? 'text' : 'password'}
                                value={net.password ?? ''}
                                onChange={(e) => updateWifiNetwork(net.id, { password: e.target.value })}
                                placeholder="Optional"
                                className="pr-9"
                              />
                              <button
                                type="button"
                                onClick={() => toggleWifiPassword(net.id)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                aria-label={isShown ? 'Hide Wi-Fi password' : 'Show Wi-Fi password'}
                              >
                                {isShown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor={`prop-wifi-notes-${net.id}`} className="text-xs">
                              Note (optional)
                            </Label>
                            <Input
                              id={`prop-wifi-notes-${net.id}`}
                              value={net.notes ?? ''}
                              onChange={(e) => updateWifiNetwork(net.id, { notes: e.target.value })}
                              placeholder="e.g. 5 GHz only, guest VLAN"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-trash">Trash &amp; recycling schedule</Label>
              <Input
                id="prop-trash"
                value={form.trashSchedule}
                onChange={(e) => setForm((p) => ({ ...p, trashSchedule: e.target.value }))}
                placeholder="e.g. Tuesday mornings (bins out Monday night)"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-entry-notes">Entry &amp; house instructions</Label>
              <Textarea
                id="prop-entry-notes"
                value={form.entryNotes}
                onChange={(e) => setForm((p) => ({ ...p, entryNotes: e.target.value }))}
                placeholder="Spare key location, alarm instructions, mailbox, thermostat quirks..."
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="prop-emergency-contacts">Emergency &amp; neighbor contacts</Label>
              <Textarea
                id="prop-emergency-contacts"
                value={form.emergencyContacts}
                onChange={(e) => setForm((p) => ({ ...p, emergencyContacts: e.target.value }))}
                placeholder="Neighbor name & phone, emergency family contact, local non-emergency police..."
                rows={3}
              />
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
