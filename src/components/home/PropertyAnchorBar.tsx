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

export function PropertyAnchorBar() {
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
      <div className="border-b border-border bg-card/75 backdrop-blur-sm px-6 py-4 flex items-center justify-between gap-6">
        <div className="space-y-2 flex-1 max-w-md">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3.5 w-72" />
        </div>
        <div className="flex items-center gap-4">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>
    );
  }

  if (!property) {
    return (
      <>
        <div className="border-b border-border bg-card/75 backdrop-blur-sm px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Home className="h-5 w-5 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Set up your property profile</p>
              <p className="text-xs text-muted-foreground truncate">
                Add home specs, shutoffs, multiple Wi-Fi networks, and sitter info for quick access.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" asChild>
              <Link to="/quick-reference">
                <FileText className="h-3.5 w-3.5 mr-1.5" />
                Sitter Sheet
              </Link>
            </Button>
            <Button size="sm" onClick={() => openEdit('details')}>
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              Add Property
            </Button>
          </div>
        </div>
        <PropertyEditDialog open={editOpen} onOpenChange={setEditOpen} defaultTab={editTab} />
      </>
    );
  }

  const wifiNetworks = getPropertyWifiNetworks(property);
  const primaryWifi = wifiNetworks[0];
  const extraWifiCount = wifiNetworks.length > 1 ? wifiNetworks.length - 1 : 0;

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
    property.trashSchedule ? `Trash: ${property.trashSchedule}` : undefined,
  ].filter((v): v is string => Boolean(v));

  const hasQuickEssentials = Boolean(
    property.waterShutoff || property.gasShutoff || property.breakerPanel || primaryWifi,
  );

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

  const hasExpandedDetails = Boolean(
    structureFields.length > 0 ||
      property.notes ||
      extraWifiCount > 0 ||
      property.waterShutoff ||
      property.gasShutoff ||
      property.breakerPanel ||
      property.trashSchedule ||
      property.entryNotes ||
      property.emergencyContacts ||
      wifiNetworks.length > 0,
  );

  return (
    <>
      <section className="border-b border-border bg-card/75 backdrop-blur-sm shrink-0">
        {/* Collapsed anchor strip */}
        <div className="px-6 py-3.5 flex items-center justify-between gap-6 flex-wrap">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Home className="h-4 w-4 text-primary shrink-0" />
              <h2 className="text-lg font-bold text-foreground truncate leading-tight">
                {property.name}
              </h2>
              {hasExpandedDetails && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-expanded={expanded}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline px-1.5 py-0.5 rounded"
                >
                  {expanded ? (
                    <>
                      Hide details
                      <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      Details
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>
            {compactSpecs.length > 0 ? (
              <p className="text-xs text-muted-foreground mt-0.5 flex items-center flex-wrap gap-x-2 gap-y-0.5">
                {compactSpecs.map((spec, idx) => (
                  <span key={idx} className="inline-flex items-center gap-2">
                    {idx > 0 && <span className="text-border">·</span>}
                    <span className="truncate max-w-[320px]" title={spec}>
                      {spec}
                    </span>
                  </span>
                ))}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mt-0.5">
                Add address, year built, square footage, and systems details.
              </p>
            )}
          </div>

          <div className="flex items-center gap-4 flex-wrap shrink-0">
            {hasQuickEssentials ? (
              <div className="flex items-center divide-x divide-border/80 text-xs">
                {property.waterShutoff && (
                  <div className="px-3 first:pl-0 last:pr-0 max-w-[175px]" title={property.waterShutoff}>
                    <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <Droplets className="h-3 w-3 text-primary shrink-0" />
                      Water
                    </div>
                    <p className="text-foreground truncate mt-0.5">{property.waterShutoff}</p>
                  </div>
                )}
                {property.gasShutoff && (
                  <div className="px-3 first:pl-0 last:pr-0 max-w-[175px]" title={property.gasShutoff}>
                    <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <Flame className="h-3 w-3 text-primary shrink-0" />
                      Gas
                    </div>
                    <p className="text-foreground truncate mt-0.5">{property.gasShutoff}</p>
                  </div>
                )}
                {property.breakerPanel && (
                  <div className="px-3 first:pl-0 last:pr-0 max-w-[175px]" title={property.breakerPanel}>
                    <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <Zap className="h-3 w-3 text-primary shrink-0" />
                      Breaker
                    </div>
                    <p className="text-foreground truncate mt-0.5">{property.breakerPanel}</p>
                  </div>
                )}
                {primaryWifi && (() => {
                  const isShown = shownWifiIds.has(primaryWifi.id);
                  const isCopied = copiedWifiId === primaryWifi.id;
                  return (
                    <div className="px-3 first:pl-0 last:pr-0 max-w-[240px]">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <Wifi className="h-3 w-3 text-primary shrink-0" />
                        <span>{primaryWifi.label ? `Wi-Fi (${primaryWifi.label})` : 'Wi-Fi'}</span>
                        {extraWifiCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpanded(true)}
                            className="text-primary hover:underline font-medium normal-case tracking-normal ml-0.5"
                          >
                            +{extraWifiCount} more
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                        <span className="text-foreground truncate" title={primaryWifi.ssid}>
                          {primaryWifi.ssid}
                        </span>
                        {primaryWifi.password && (
                          <span className="inline-flex items-center gap-1 font-mono bg-muted/70 px-1.5 py-0 rounded shrink-0 text-[11px]">
                            <span className={isShown ? 'text-foreground' : 'text-muted-foreground'}>
                              {isShown ? primaryWifi.password : '••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleWifiPassword(primaryWifi.id)}
                              aria-label={isShown ? 'Hide Wi-Fi password' : 'Show Wi-Fi password'}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              {isShown ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyWifi(primaryWifi.id, primaryWifi.password!)}
                              aria-label="Copy Wi-Fi password"
                              className="text-muted-foreground hover:text-foreground"
                            >
                              {isCopied ? (
                                <Check className="h-3 w-3 text-green-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openEdit('essentials')}
                className="text-xs font-medium text-primary hover:underline"
              >
                + Add shutoffs &amp; Wi-Fi
              </button>
            )}

            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" asChild className="h-8 text-xs">
                <Link to="/quick-reference">
                  <FileText className="h-3.5 w-3.5 mr-1.5" />
                  Sitter Sheet
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEdit('details')}
                className="h-8 text-xs"
              >
                <Pencil className="h-3.5 w-3.5 mr-1.5" />
                Edit
              </Button>
            </div>
          </div>
        </div>

        {/* Expandable inline drawer */}
        {expanded && (
          <div className="border-t border-border/70 bg-background/45 px-6 py-4 grid grid-cols-1 xl:grid-cols-3 gap-6 text-xs">
            {/* Column 1: Structure & Systems */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Structure &amp; Systems
                </h3>
                <button
                  type="button"
                  onClick={() => openEdit('details')}
                  className="text-xs text-primary hover:underline"
                >
                  Edit details
                </button>
              </div>
              {structureFields.length > 0 ? (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                  {structureFields.map((field) => (
                    <div key={field.label}>
                      <dt className="text-[11px] text-muted-foreground">{field.label}</dt>
                      <dd className="text-foreground font-medium mt-0.5 capitalize">{field.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-muted-foreground">No structure or system details saved yet.</p>
              )}
              {property.notes && (
                <div className="pt-2 border-t border-border/60">
                  <p className="text-[11px] text-muted-foreground mb-0.5">Notes</p>
                  <p className="text-foreground whitespace-pre-wrap">{property.notes}</p>
                </div>
              )}
            </div>

            {/* Column 2: Wi-Fi Networks */}
            <div className="space-y-3 xl:border-l xl:border-border/60 xl:pl-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Wi-Fi Networks ({wifiNetworks.length})
                </h3>
                <button
                  type="button"
                  onClick={() => openEdit('essentials')}
                  className="text-xs text-primary hover:underline"
                >
                  Manage networks
                </button>
              </div>
              {wifiNetworks.length > 0 ? (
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
                            <span className="inline-flex items-center gap-1 font-mono bg-muted/70 px-1.5 py-0.5 rounded text-[11px] shrink-0">
                              <span>{isShown ? net.password : '••••••••'}</span>
                              <button
                                type="button"
                                onClick={() => toggleWifiPassword(net.id)}
                                aria-label={isShown ? 'Hide Wi-Fi password' : 'Show Wi-Fi password'}
                                className="text-muted-foreground hover:text-foreground"
                              >
                                {isShown ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyWifi(net.id, net.password!)}
                                aria-label="Copy Wi-Fi password"
                                className="text-muted-foreground hover:text-foreground"
                              >
                                {isCopied ? (
                                  <Check className="h-3 w-3 text-green-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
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
              ) : (
                <p className="text-muted-foreground">No Wi-Fi networks added yet.</p>
              )}
            </div>

            {/* Column 3: Shutoffs & Sitter Info */}
            <div className="space-y-3 xl:border-l xl:border-border/60 xl:pl-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Shutoffs &amp; Sitter Info
                </h3>
                <button
                  type="button"
                  onClick={() => openEdit('essentials')}
                  className="text-xs text-primary hover:underline"
                >
                  Edit essentials
                </button>
              </div>
              <div className="space-y-2">
                {property.waterShutoff && (
                  <div className="flex items-start gap-2">
                    <Droplets className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <span className="text-muted-foreground">Water: </span>
                      <span className="text-foreground">{property.waterShutoff}</span>
                    </div>
                  </div>
                )}
                {property.gasShutoff && (
                  <div className="flex items-start gap-2">
                    <Flame className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <span className="text-muted-foreground">Gas: </span>
                      <span className="text-foreground">{property.gasShutoff}</span>
                    </div>
                  </div>
                )}
                {property.breakerPanel && (
                  <div className="flex items-start gap-2">
                    <Zap className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <span className="text-muted-foreground">Breaker: </span>
                      <span className="text-foreground">{property.breakerPanel}</span>
                    </div>
                  </div>
                )}
                {property.trashSchedule && (
                  <div className="flex items-start gap-2">
                    <Trash2 className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <span className="text-muted-foreground">Trash: </span>
                      <span className="text-foreground">{property.trashSchedule}</span>
                    </div>
                  </div>
                )}
                {property.entryNotes && (
                  <div className="pt-2 border-t border-border/60">
                    <p className="text-[11px] text-muted-foreground mb-0.5">Entry &amp; house instructions</p>
                    <p className="text-foreground whitespace-pre-wrap">{property.entryNotes}</p>
                  </div>
                )}
                {property.emergencyContacts && (
                  <div className="pt-2 border-t border-border/60">
                    <p className="text-[11px] text-muted-foreground mb-0.5">Emergency &amp; neighbor contacts</p>
                    <p className="text-foreground whitespace-pre-wrap">{property.emergencyContacts}</p>
                  </div>
                )}
                {!property.waterShutoff &&
                  !property.gasShutoff &&
                  !property.breakerPanel &&
                  !property.trashSchedule &&
                  !property.entryNotes &&
                  !property.emergencyContacts && (
                    <p className="text-muted-foreground">No shutoff or sitter details saved yet.</p>
                  )}
              </div>
              <div className="pt-1">
                <Link to="/quick-reference" className="text-xs font-medium text-primary hover:underline">
                  Open Sitter Sheet →
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>

      <PropertyEditDialog open={editOpen} onOpenChange={setEditOpen} defaultTab={editTab} />
    </>
  );
}
