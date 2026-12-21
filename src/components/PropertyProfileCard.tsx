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
import { toast } from '@/hooks/useToast';

export function PropertyProfileCard() {
  const property = useProperty();
  const { isLoading } = useProperties();
  const [editOpen, setEditOpen] = useState(false);
  const [editTab, setEditTab] = useState<'details' | 'essentials'>('details');
  const [showWifiPassword, setShowWifiPassword] = useState(false);
  const [copiedWifi, setCopiedWifi] = useState(false);

  const openEdit = (tab: 'details' | 'essentials' = 'details') => {
    setEditTab(tab);
    setEditOpen(true);
  };

  const handleCopyWifi = async (password: string) => {
    try {
      await navigator.clipboard.writeText(password);
      setCopiedWifi(true);
      toast({ title: 'Copied', description: 'Wi-Fi password copied to clipboard.' });
      setTimeout(() => setCopiedWifi(false), 1800);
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
        property.wifiNetwork ||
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
        property.wifiNetwork ||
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
                      {property.wifiNetwork && (
                        <div className="flex items-start gap-1.5 sm:col-span-2">
                          <Wifi className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                          <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                            <span>
                              <span className="font-medium text-foreground">Wi-Fi:</span> {property.wifiNetwork}
                            </span>
                            {property.wifiPassword && (
                              <span className="inline-flex items-center gap-1 font-mono bg-muted/60 px-1.5 py-0.5 rounded">
                                <span>{showWifiPassword ? property.wifiPassword : '••••••••'}</span>
                                <button
                                  type="button"
                                  onClick={() => setShowWifiPassword((v) => !v)}
                                  className="text-muted-foreground hover:text-foreground"
                                  aria-label={showWifiPassword ? 'Hide Wi-Fi password' : 'Show Wi-Fi password'}
                                >
                                  {showWifiPassword ? (
                                    <EyeOff className="h-3 w-3" />
                                  ) : (
                                    <Eye className="h-3 w-3" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyWifi(property.wifiPassword!)}
                                  className="text-muted-foreground hover:text-foreground"
                                  aria-label="Copy Wi-Fi password"
                                >
                                  {copiedWifi ? (
                                    <Check className="h-3 w-3 text-green-600" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </span>
                            )}
                          </div>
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
