/**
 * Property Profile card for the Home tab dashboard.
 * Single-property mode: one property (id "default"). See docs/MULTI_PROPERTY_PLAN.md for future multi-property.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PropertyEditDialog } from '@/components/PropertyEditDialog';
import { useProperty, useProperties } from '@/hooks/useProperty';
import { getPropertyWifiNetworks } from '@/lib/propertyWifi';
import { toast } from '@/hooks/useToast';

export function PropertyProfileCard() {
  const property = useProperty();
  const { isLoading } = useProperties();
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
      <Card className="bg-theme-gradient-card border-border">
        <CardHeader className="pb-2">
          <Skeleton className="h-5 w-32" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
    );
  }

  const wifiNetworks = getPropertyWifiNetworks(property);

  const hasAnyDetails =
    property &&
    (property.yearBuilt != null ||
      property.squareFootage ||
      property.roofType ||
      property.roofAge ||
      property.hvacType ||
      property.heatingCooling ||
      property.lotSize ||
      property.bedrooms != null ||
      property.bathrooms != null ||
      property.waterSource ||
      property.sewerType ||
      property.notes);

  const hasAnyEssentials =
    property &&
    Boolean(
      property.waterShutoff ||
        property.gasShutoff ||
        property.breakerPanel ||
        wifiNetworks.length > 0 ||
        property.trashSchedule ||
        property.entryNotes ||
        property.emergencyContacts,
    );

  const hasVisibleEssentialRows =
    property &&
    Boolean(
      property.waterShutoff ||
        property.gasShutoff ||
        property.breakerPanel ||
        wifiNetworks.length > 0 ||
        property.trashSchedule,
    );

  return (
    <>
      <Card className="bg-theme-gradient-card border-border">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Home className="h-5 w-5 text-primary" />
              Property Profile
            </CardTitle>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" asChild>
                <Link to="/quick-reference">
                  <FileText className="h-4 w-4 mr-1" />
                  Sitter Sheet
                </Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={() => openEdit('details')}>
                {property ? (
                  <>
                    <Pencil className="h-4 w-4 mr-1" />
                    Edit
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-1" />
                    Add property
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {!property ? (
            <p className="text-muted-foreground text-sm">
              Add your home’s key details—year built, square footage, shutoffs, and sitter info—for insurance, contractors, and emergencies.
            </p>
          ) : (
            <div className="space-y-3 text-sm">
              <div>
                <p className="font-medium text-foreground">{property.name}</p>
                {property.address && (
                  <p className="text-xs text-muted-foreground mt-0.5">{property.address}</p>
                )}
              </div>

              {hasAnyDetails ? (
                <ul className="text-muted-foreground space-y-0.5">
                  {property.yearBuilt != null && <li>Year built: {property.yearBuilt}</li>}
                  {property.squareFootage && <li>Square footage: {property.squareFootage}</li>}
                  {property.lotSize && <li>Lot size: {property.lotSize}</li>}
                  {(property.bedrooms != null || property.bathrooms != null) && (
                    <li>
                      {[
                        property.bedrooms != null && `${property.bedrooms} bed`,
                        property.bathrooms != null && `${property.bathrooms} bath`,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </li>
                  )}
                  {(property.roofType || property.roofAge) && (
                    <li>
                      Roof: {property.roofType || 'Unknown type'}
                      {property.roofAge ? ` (${property.roofAge})` : ''}
                    </li>
                  )}
                  {property.hvacType && <li>HVAC: {property.hvacType}</li>}
                  {property.heatingCooling && <li>Heating / cooling: {property.heatingCooling}</li>}
                  {(property.waterSource || property.sewerType) && (
                    <li>
                      Water: {property.waterSource ?? '—'} · Sewer: {property.sewerType ?? '—'}
                    </li>
                  )}
                  {property.notes && <li className="pt-1 whitespace-pre-wrap">{property.notes}</li>}
                </ul>
              ) : (
                <p className="text-muted-foreground">
                  No details yet. Edit to add year built, square footage, and more.
                </p>
              )}

              {hasAnyEssentials ? (
                <div className="pt-3 border-t border-border/60 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Home Essentials
                    </span>
                    <button
                      type="button"
                      onClick={() => openEdit('essentials')}
                      className="text-xs text-primary hover:underline"
                    >
                      Edit
                    </button>
                  </div>

                  {hasVisibleEssentialRows && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                      {property.waterShutoff && (
                        <div className="flex items-start gap-1.5">
                          <Droplets className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                          <span>
                            <span className="font-medium text-foreground">Water:</span> {property.waterShutoff}
                          </span>
                        </div>
                      )}
                      {property.gasShutoff && (
                        <div className="flex items-start gap-1.5">
                          <Flame className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                          <span>
                            <span className="font-medium text-foreground">Gas:</span> {property.gasShutoff}
                          </span>
                        </div>
                      )}
                      {property.breakerPanel && (
                        <div className="flex items-start gap-1.5">
                          <Zap className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                          <span>
                            <span className="font-medium text-foreground">Breaker:</span> {property.breakerPanel}
                          </span>
                        </div>
                      )}
                      {property.trashSchedule && (
                        <div className="flex items-start gap-1.5">
                          <Trash2 className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                          <span>
                            <span className="font-medium text-foreground">Trash:</span> {property.trashSchedule}
                          </span>
                        </div>
                      )}
                      {wifiNetworks.length > 0 && (
                        <div className="sm:col-span-2 space-y-1.5">
                          {wifiNetworks.map((net) => {
                            const isShown = shownWifiIds.has(net.id);
                            const isCopied = copiedWifiId === net.id;
                            return (
                              <div key={net.id} className="flex items-start gap-1.5">
                                <Wifi className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                                <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                                  <span className="inline-flex items-center flex-wrap gap-1.5">
                                    <span className="font-medium text-foreground">Wi-Fi:</span>
                                    {net.label && (
                                      <span className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
                                        {net.label}
                                      </span>
                                    )}
                                    <span>{net.ssid}</span>
                                  </span>
                                  {net.password && (
                                    <span className="inline-flex items-center gap-1 font-mono bg-muted/60 px-1.5 py-0.5 rounded">
                                      <span>{isShown ? net.password : '••••••••'}</span>
                                      <button
                                        type="button"
                                        onClick={() => toggleWifiPassword(net.id)}
                                        className="text-muted-foreground hover:text-foreground"
                                        aria-label={isShown ? 'Hide Wi-Fi password' : 'Show Wi-Fi password'}
                                      >
                                        {isShown ? (
                                          <EyeOff className="h-3 w-3" />
                                        ) : (
                                          <Eye className="h-3 w-3" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyWifi(net.id, net.password!)}
                                        className="text-muted-foreground hover:text-foreground"
                                        aria-label="Copy Wi-Fi password"
                                      >
                                        {isCopied ? (
                                          <Check className="h-3 w-3 text-green-600" />
                                        ) : (
                                          <Copy className="h-3 w-3" />
                                        )}
                                      </button>
                                    </span>
                                  )}
                                  {net.notes && (
                                    <span className="text-[11px] text-muted-foreground">({net.notes})</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {(property.entryNotes || property.emergencyContacts) && (
                    <p className="text-xs text-muted-foreground">
                      {[
                        property.emergencyContacts && 'Emergency contacts saved',
                        property.entryNotes && 'Entry instructions saved',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      {' — '}
                      <Link to="/quick-reference" className="text-primary hover:underline">
                        View sitter sheet
                      </Link>
                    </p>
                  )}
                </div>
              ) : (
                <div className="pt-2 border-t border-border/60">
                  <button
                    type="button"
                    onClick={() => openEdit('essentials')}
                    className="text-xs text-primary hover:underline"
                  >
                    Add shutoffs, breaker &amp; sitter info
                  </button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <PropertyEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        defaultTab={editTab}
      />
    </>
  );
}
