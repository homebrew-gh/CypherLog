import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Droplets,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Home,
  Pencil,
  Plus,
  Trash2,
  Wifi,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PropertyEditDialog } from '@/components/PropertyEditDialog';
import { useProperty, useProperties } from '@/hooks/useProperty';
import { getPropertyWifiNetworks } from '@/lib/propertyWifi';
import { toast } from '@/hooks/useToast';

export function MobilePropertyAnchor() {
  const property = useProperty();
  const { isLoading } = useProperties();
  const [expanded, setExpanded] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTab, setEditTab] = useState<'details' | 'essentials'>('details');
  const [shownWifiIds, setShownWifiIds] = useState<Set<string>>(() => new Set());
  const [copiedWifiId, setCopiedWifiId] = useState<string | null>(null);

  const openEdit = (tab: 'details' | 'essentials' = 'details') => {
    setEditTab(tab);
    setEditOpen(true);
  };

  const toggleWifiPassword = (id: string) => {
    setShownWifiIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyWifi = async (id: string, password: string) => {
    try {
      await navigator.clipboard.writeText(password);
      setCopiedWifiId(id);
      toast({ title: 'Copied', description: 'Wi-Fi password copied to clipboard.' });
      setTimeout(() => setCopiedWifiId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy to clipboard.',
        variant: 'destructive',
      });
    }
  };

  if (isLoading) {
    return (
      <div className="border-b border-border bg-card/75 px-4 py-3 space-y-1.5">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-3 w-64" />
      </div>
    );
  }

  if (!property) {
    return (
      <>
        <div className="border-b border-border bg-card/75 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Home className="h-4 w-4 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">Set up your property profile</p>
              <p className="text-xs text-muted-foreground truncate">Shutoffs, Wi-Fi networks &amp; sitter info</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button variant="ghost" size="sm" asChild className="h-8 px-2 text-xs">
              <Link to="/quick-reference">
                <FileText className="h-3.5 w-3.5 mr-1" />
                Sitter
              </Link>
            </Button>
            <Button size="sm" onClick={() => openEdit('details')} className="h-8 px-2.5 text-xs">
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add
            </Button>
          </div>
        </div>
        <PropertyEditDialog open={editOpen} onOpenChange={setEditOpen} defaultTab={editTab} />
      </>
    );
  }

  const wifiNetworks = getPropertyWifiNetworks(property);
  const compactSpecs = [
    property.address,
    property.yearBuilt != null ? `Built ${property.yearBuilt}` : undefined,
    property.squareFootage ? property.squareFootage : undefined,
    property.bedrooms != null || property.bathrooms != null
      ? [
          property.bedrooms != null ? `${property.bedrooms} bd` : undefined,
          property.bathrooms != null ? `${property.bathrooms} ba` : undefined,
        ]
          .filter(Boolean)
          .join(' · ')
      : undefined,
    wifiNetworks.length === 1
      ? `Wi-Fi: ${wifiNetworks[0].ssid}`
      : wifiNetworks.length > 1
        ? `${wifiNetworks.length} Wi-Fi`
        : undefined,
  ].filter((v): v is string => Boolean(v));

  const structureFields: { label: string; value: string }[] = [];
  if (property.yearBuilt != null) structureFields.push({ label: 'Year built', value: String(property.yearBuilt) });
  if (property.squareFootage) structureFields.push({ label: 'Square footage', value: property.squareFootage });
  if (property.lotSize) structureFields.push({ label: 'Lot size', value: property.lotSize });
  if (property.bedrooms != null || property.bathrooms != null) {
    structureFields.push({
      label: 'Layout',
      value: [
        property.bedrooms != null ? `${property.bedrooms} bed` : undefined,
        property.bathrooms != null ? `${property.bathrooms} bath` : undefined,
      ]
        .filter(Boolean)
        .join(', '),
    });
  }
  if (property.roofType || property.roofAge) {
    structureFields.push({
      label: 'Roof',
      value: `${property.roofType || 'Unknown type'}${property.roofAge ? ` (${property.roofAge})` : ''}`,
    });
  }
  if (property.hvacType) structureFields.push({ label: 'HVAC', value: property.hvacType });
  if (property.heatingCooling) structureFields.push({ label: 'Heating / cooling', value: property.heatingCooling });
  if (property.waterSource) structureFields.push({ label: 'Water source', value: property.waterSource });
  if (property.sewerType) structureFields.push({ label: 'Sewer type', value: property.sewerType });

  const hasShutoffs = Boolean(
    property.waterShutoff || property.gasShutoff || property.breakerPanel || property.trashSchedule,
  );

  return (
    <>
      <section className="border-b border-border bg-card/75">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-muted/40 transition-colors"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Home className="h-4 w-4 text-primary shrink-0" />
              <span className="text-sm font-bold text-foreground truncate">{property.name}</span>
            </div>
            {compactSpecs.length > 0 ? (
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {compactSpecs.join(' · ')}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mt-0.5">
                Tap to add shutoffs, Wi-Fi &amp; home details
              </p>
            )}
          </div>
          <span className="inline-flex items-center gap-0.5 text-xs font-medium text-primary shrink-0">
            {expanded ? (
              <>
                Hide
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Details
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </span>
        </button>

        {expanded && (
          <div className="border-t border-border/70 bg-background/50 px-4 py-3.5 space-y-4 text-xs">
            {/* Quick actions */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <Button variant="outline" size="sm" asChild className="h-7 px-2.5 text-xs">
                <Link to="/quick-reference">
                  <FileText className="h-3 w-3 mr-1" />
                  Sitter Sheet
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openEdit('details')}
                className="h-7 px-2.5 text-xs"
              >
                <Pencil className="h-3 w-3 mr-1" />
                Edit Details
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEdit('essentials')}
                className="h-7 px-2.5 text-xs text-primary"
              >
                Edit Essentials
              </Button>
            </div>

            {/* Shutoffs & Essentials */}
            {hasShutoffs && (
              <div className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Shutoffs &amp; Essentials
                </h3>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                  {property.waterShutoff && (
                    <div className="flex items-start gap-1.5 min-w-0">
                      <Droplets className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <dt className="text-[11px] text-muted-foreground">Water</dt>
                        <dd className="text-foreground font-medium break-words">{property.waterShutoff}</dd>
                      </div>
                    </div>
                  )}
                  {property.gasShutoff && (
                    <div className="flex items-start gap-1.5 min-w-0">
                      <Flame className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <dt className="text-[11px] text-muted-foreground">Gas</dt>
                        <dd className="text-foreground font-medium break-words">{property.gasShutoff}</dd>
                      </div>
                    </div>
                  )}
                  {property.breakerPanel && (
                    <div className="flex items-start gap-1.5 min-w-0">
                      <Zap className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <dt className="text-[11px] text-muted-foreground">Breaker</dt>
                        <dd className="text-foreground font-medium break-words">{property.breakerPanel}</dd>
                      </div>
                    </div>
                  )}
                  {property.trashSchedule && (
                    <div className="flex items-start gap-1.5 min-w-0">
                      <Trash2 className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <dt className="text-[11px] text-muted-foreground">Trash</dt>
                        <dd className="text-foreground font-medium break-words">{property.trashSchedule}</dd>
                      </div>
                    </div>
                  )}
                </dl>
              </div>
            )}

            {/* Wi-Fi Networks */}
            {wifiNetworks.length > 0 && (
              <div className="pt-3 border-t border-border/60 space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Wi-Fi Networks ({wifiNetworks.length})
                </h3>
                <div className="divide-y divide-border/60">
                  {wifiNetworks.map((net) => {
                    const isShown = shownWifiIds.has(net.id);
                    const isCopied = copiedWifiId === net.id;
                    return (
                      <div key={net.id} className="py-2 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Wifi className="h-3.5 w-3.5 text-primary shrink-0" />
                            {net.label && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-medium">
                                {net.label}
                              </Badge>
                            )}
                            <span className="font-medium text-foreground truncate">{net.ssid}</span>
                          </div>
                          {net.password && (
                            <span className="inline-flex items-center gap-1.5 font-mono bg-muted/70 px-2 py-0.5 rounded shrink-0 text-[11px]">
                              <span>{isShown ? net.password : '••••••••'}</span>
                              <button
                                type="button"
                                onClick={() => toggleWifiPassword(net.id)}
                                aria-label={isShown ? 'Hide Wi-Fi password' : 'Show Wi-Fi password'}
                                className="p-0.5 text-muted-foreground hover:text-foreground"
                              >
                                {isShown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyWifi(net.id, net.password!)}
                                aria-label="Copy Wi-Fi password"
                                className="p-0.5 text-muted-foreground hover:text-foreground"
                              >
                                {isCopied ? (
                                  <Check className="h-3.5 w-3.5 text-green-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </span>
                          )}
                        </div>
                        {net.notes && (
                          <p className="text-[11px] text-muted-foreground pl-5">{net.notes}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Structure & Systems */}
            {(structureFields.length > 0 || property.notes) && (
              <div className="pt-3 border-t border-border/60 space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Structure &amp; Systems
                </h3>
                {structureFields.length > 0 && (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                    {structureFields.map((field) => (
                      <div key={field.label}>
                        <dt className="text-[11px] text-muted-foreground">{field.label}</dt>
                        <dd className="text-foreground font-medium capitalize">{field.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {property.notes && (
                  <p className="text-foreground whitespace-pre-wrap pt-1">{property.notes}</p>
                )}
              </div>
            )}

            {(property.entryNotes || property.emergencyContacts) && (
              <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2 text-muted-foreground">
                <span className="truncate">
                  {[
                    property.emergencyContacts && 'Emergency contacts saved',
                    property.entryNotes && 'Entry notes saved',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <Link to="/quick-reference" className="text-primary font-medium hover:underline shrink-0">
                  Sitter Sheet →
                </Link>
              </div>
            )}
          </div>
        )}
      </section>

      <PropertyEditDialog open={editOpen} onOpenChange={setEditOpen} defaultTab={editTab} />
    </>
  );
}
