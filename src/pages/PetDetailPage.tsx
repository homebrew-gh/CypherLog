import { useState, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import {
  Archive,
  ArchiveRestore,
  PawPrint,
  Calendar,
  Stethoscope,
  Phone,
  Pill,
  AlertTriangle,
  Tag,
  StickyNote,
  Palette,
  Scale,
  User,
  Heart,
  Edit,
  Plus,
  FileText,
  Syringe,
  DollarSign,
  Clock,
  Trash2,
  Dog,
  Cat,
  Bird,
  Fish,
  Rabbit,
  Tractor,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { MediaImage, MediaDocumentLink } from '@/components/MediaDisplay';
import { ArchiveConfirmDialog } from '@/components/ArchiveConfirmDialog';
import { VetVisitDialog } from '@/components/VetVisitDialog';
import { PetDialog } from '@/components/PetDialog';
import { PetCareSection } from '@/components/pets/PetCareSection';
import {
  CopyValueButton,
  DetailLoadingSkeleton,
  DetailNotFound,
  DetailPageGate,
  DetailPageShell,
} from '@/components/detail/DetailPageShell';
import { usePetActions, usePetById, usePets } from '@/hooks/usePets';
import { useCompanyById } from '@/hooks/useCompanies';
import { useVetVisitsByPetId, useVetVisitActions } from '@/hooks/useVetVisits';
import { useMaintenanceByPet } from '@/hooks/useMaintenance';
import { useCurrency } from '@/hooks/useCurrency';
import { useWeight } from '@/hooks/useWeight';
import { toast } from '@/hooks/useToast';
import { VET_VISIT_TYPES, type VetVisit } from '@/lib/types';

// Get icon based on pet type
function getPetIcon(type: string) {
  switch (type) {
    case 'Dog':
      return Dog;
    case 'Cat':
      return Cat;
    case 'Bird':
      return Bird;
    case 'Fish':
      return Fish;
    case 'Small Mammal':
      return Rabbit;
    case 'Horse':
    case 'Livestock':
      return Tractor;
    default:
      return PawPrint;
  }
}

// Get sex label
function getSexLabel(sex: string | undefined): string {
  if (!sex) return '';
  switch (sex) {
    case 'male': return 'Male';
    case 'female': return 'Female';
    case 'unknown': return 'Unknown';
    default: return sex;
  }
}

// Get visit type label
function getVisitTypeLabel(type: string): string {
  const visitType = VET_VISIT_TYPES.find(t => t.value === type);
  return visitType?.label || type;
}

// Parse MM/DD/YYYY to Date
function parseDate(dateStr: string): Date | null {
  const parts = dateStr.split('/');
  if (parts.length !== 3) return null;
  return new Date(parseInt(parts[2]), parseInt(parts[0]) - 1, parseInt(parts[1]));
}

// Format relative time
function formatRelativeDate(dateStr: string): string {
  const date = parseDate(dateStr);
  if (!date) return dateStr;
  
  const now = new Date();
  const diffTime = date.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays === -1) return 'Yesterday';
  if (diffDays > 0 && diffDays <= 7) return `In ${diffDays} days`;
  if (diffDays < 0 && diffDays >= -7) return `${Math.abs(diffDays)} days ago`;
  
  return dateStr;
}

function PetDetailContent() {
  const { petId } = useParams<{ petId: string }>();
  const navigate = useNavigate();
  const { isLoading: isPetsLoading } = usePets();
  const { archivePet, deletePet } = usePetActions();

  const pet = usePetById(petId);
  const linkedVet = useCompanyById(pet?.vetCompanyId ?? '');
  const vetVisits = useVetVisitsByPetId(petId);
  const careSchedules = useMaintenanceByPet(petId);
  const { deleteVetVisit } = useVetVisitActions();
  const { formatForDisplay } = useCurrency();
  const { formatForDisplay: formatWeightForDisplay } = useWeight();

  // Dialog states
  const [vetVisitDialogOpen, setVetVisitDialogOpen] = useState(false);
  const [editingVetVisit, setEditingVetVisit] = useState<VetVisit | undefined>();
  const [petDialogOpen, setPetDialogOpen] = useState(false);
  const [deletingVetVisit, setDeletingVetVisit] = useState<VetVisit | undefined>();
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [deletePetDialogOpen, setDeletePetDialogOpen] = useState(false);
  const [isDeletingPet, setIsDeletingPet] = useState(false);
  const [isRestoringPet, setIsRestoringPet] = useState(false);

  // SEO
  useSeoMeta({
    title: pet ? `${pet.name} - Pet Details | Cypher Log` : 'Pet Details | Cypher Log',
    description: pet ? `View details and vet visit history for ${pet.name}` : 'View pet details',
  });

  // Separate upcoming follow-ups (include follow-ups scheduled for today)
  const { upcomingFollowUps, pastVisits } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming: VetVisit[] = [];

    for (const visit of vetVisits) {
      if (visit.followUpDate) {
        const followUpDate = parseDate(visit.followUpDate);
        if (followUpDate && followUpDate >= today) {
          upcoming.push(visit);
        }
      }
    }

    // Sort upcoming by follow-up date (soonest first)
    upcoming.sort((a, b) => {
      const dateA = parseDate(a.followUpDate!)!;
      const dateB = parseDate(b.followUpDate!)!;
      return dateA.getTime() - dateB.getTime();
    });

    return { upcomingFollowUps: upcoming, pastVisits: vetVisits };
  }, [vetVisits]);

  const handleEditVetVisit = (visit: VetVisit) => {
    setEditingVetVisit(visit);
    setVetVisitDialogOpen(true);
  };

  const handleAddVetVisit = () => {
    setEditingVetVisit(undefined);
    setVetVisitDialogOpen(true);
  };

  const handleDeleteVetVisit = async () => {
    if (!deletingVetVisit) return;

    try {
      await deleteVetVisit(deletingVetVisit.id);
      toast({
        title: 'Vet visit deleted',
        description: 'The vet visit has been removed.',
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete vet visit. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setDeletingVetVisit(undefined);
    }
  };

  const handleRestorePet = async () => {
    if (!pet) return;
    setIsRestoringPet(true);
    try {
      await archivePet(pet.id, false);
      toast({
        title: 'Pet restored',
        description: `"${pet.name}" has been restored from archive.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to restore pet. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsRestoringPet(false);
    }
  };

  const handleDeletePet = async () => {
    if (!pet) return;
    setIsDeletingPet(true);
    try {
      await deletePet(pet.id);
      toast({
        title: 'Pet removed',
        description: `"${pet.name}" has been removed.`,
      });
      navigate('/?tab=pets');
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete pet. Please try again.',
        variant: 'destructive',
      });
      setIsDeletingPet(false);
      setDeletePetDialogOpen(false);
    }
  };

  if (isPetsLoading) {
    return <DetailLoadingSkeleton />;
  }

  if (!petId || !pet) {
    return (
      <DetailNotFound
        entityName="Pet"
        backTo="/?tab=pets"
        backLabel="Back to Pets"
      />
    );
  }

  const PetIcon = getPetIcon(pet.petType);

  return (
    <DetailPageShell
      backTo="/?tab=pets"
      backLabel="Back to Pets"
      icon={
        pet.photoUrl ? (
          <MediaImage
            src={pet.photoUrl}
            alt={pet.name}
            className="h-12 w-12 rounded-full object-cover border-2 border-primary/20"
            enableViewer
            viewerTitle={`${pet.name} - Photo`}
            fallback={
              <div className="p-2.5 rounded-full bg-primary/10">
                <PetIcon className="h-6 w-6 text-primary" />
              </div>
            }
          />
        ) : (
          <div className="p-2.5 rounded-full bg-primary/10">
            <PetIcon className="h-6 w-6 text-primary" />
          </div>
        )
      }
      title={pet.name}
      badges={
        <>
          {pet.isNeutered && (
            <Heart className="h-4 w-4 text-green-600 fill-green-600 shrink-0" aria-label="Spayed/Neutered" />
          )}
          <Badge variant="outline">{pet.petType}</Badge>
          {pet.isArchived && <Badge variant="secondary">Archived</Badge>}
        </>
      }
      subtitle={
        pet.species || pet.breed
          ? [pet.species, pet.breed].filter(Boolean).join(' - ')
          : undefined
      }
      actions={
        <>
          <Button size="sm" onClick={handleAddVetVisit}>
            <Plus className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Log Vet Visit</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setPetDialogOpen(true)}>
            <Edit className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Edit</span>
          </Button>
          {pet.isArchived ? (
            <Button variant="outline" size="sm" onClick={handleRestorePet} disabled={isRestoringPet}>
              <ArchiveRestore className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">{isRestoringPet ? 'Restoring...' : 'Restore'}</span>
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setArchiveDialogOpen(true)}>
              <Archive className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Archive</span>
            </Button>
          )}
          <Button variant="destructive" size="sm" onClick={() => setDeletePetDialogOpen(true)}>
            <Trash2 className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Delete</span>
          </Button>
        </>
      }
    >
      <div>
        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Pet Details */}
          <div className="min-w-0 space-y-6">
            {/* Pet Info Card */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <PawPrint className="h-5 w-5 text-primary" />
                  Pet Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Physical Characteristics */}
                {(pet.color || pet.weight || pet.sex) && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {pet.color && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                          <Palette className="h-3 w-3" />
                          Color
                        </p>
                        <p className="text-sm">{pet.color}</p>
                      </div>
                    )}
                    {pet.weight && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                          <Scale className="h-3 w-3" />
                          Weight
                        </p>
                        <p className="text-sm">{formatWeightForDisplay(pet.weight)}</p>
                      </div>
                    )}
                    {pet.sex && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                          <User className="h-3 w-3" />
                          Sex
                        </p>
                        <p className="text-sm">{getSexLabel(pet.sex)}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Dates */}
                {(pet.birthDate || pet.adoptionDate) && (
                  <>
                    <Separator />
                    <div className="grid grid-cols-2 gap-3">
                      {pet.birthDate && (
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            Birth Date
                          </p>
                          <p className="text-sm">{pet.birthDate}</p>
                        </div>
                      )}
                      {pet.adoptionDate && (
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                            <Heart className="h-3 w-3" />
                            Adoption Date
                          </p>
                          <p className="text-sm">{pet.adoptionDate}</p>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* IDs */}
                {(pet.microchipId || pet.licenseNumber) && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      {pet.microchipId && (
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <Tag className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-muted-foreground">Microchip ID</p>
                              <p className="text-sm font-mono break-all">{pet.microchipId}</p>
                            </div>
                          </div>
                          <CopyValueButton value={pet.microchipId} label="Microchip ID" />
                        </div>
                      )}
                      {pet.licenseNumber && (
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <Tag className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-muted-foreground">License #</p>
                              <p className="text-sm font-mono break-all">{pet.licenseNumber}</p>
                            </div>
                          </div>
                          <CopyValueButton value={pet.licenseNumber} label="License number" />
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Documents */}
                {pet.documentsUrls && pet.documentsUrls.length > 0 && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        Documents
                      </p>
                      <div className="space-y-1">
                        {pet.documentsUrls.map((url, index) => (
                          <MediaDocumentLink
                            key={index}
                            href={url}
                            name={`Document ${index + 1}`}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* Notes */}
                {pet.notes && (
                  <>
                    <Separator />
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                        <StickyNote className="h-3 w-3" />
                        Notes
                      </p>
                      <p className="text-sm whitespace-pre-wrap">{pet.notes}</p>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Medical Info Card */}
            {(pet.vetClinic || pet.vetPhone || pet.vetCompanyId || pet.allergies || pet.medications || pet.medicalConditions) && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2">
                    <Stethoscope className="h-5 w-5 text-primary" />
                    Medical Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Vet Info: linked company or manual */}
                  {(pet.vetCompanyId && linkedVet) || pet.vetClinic || pet.vetPhone ? (
                    <div className="space-y-2">
                      {pet.vetCompanyId && linkedVet ? (
                        <>
                          <div className="flex items-start gap-2">
                            <Stethoscope className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                            <div>
                              <p className="text-xs font-medium text-muted-foreground">Vet Clinic</p>
                              <Link
                                to={`/asset/company/${encodeURIComponent(linkedVet.id)}`}
                                className="text-sm text-primary hover:underline"
                              >
                                {linkedVet.name}
                              </Link>
                            </div>
                          </div>
                          {linkedVet.phone && (
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                <Phone className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                                <div>
                                  <p className="text-xs font-medium text-muted-foreground">Phone</p>
                                  <a href={`tel:${linkedVet.phone}`} className="text-sm text-primary hover:underline">
                                    {linkedVet.phone}
                                  </a>
                                </div>
                              </div>
                              <CopyValueButton value={linkedVet.phone} label="Vet phone" />
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          {pet.vetClinic && (
                            <div className="flex items-start gap-2">
                              <Stethoscope className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                              <div>
                                <p className="text-xs font-medium text-muted-foreground">Vet Clinic</p>
                                <p className="text-sm">{pet.vetClinic}</p>
                              </div>
                            </div>
                          )}
                          {pet.vetPhone && (
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                <Phone className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                                <div>
                                  <p className="text-xs font-medium text-muted-foreground">Phone</p>
                                  <a href={`tel:${pet.vetPhone}`} className="text-sm text-primary hover:underline">
                                    {pet.vetPhone}
                                  </a>
                                </div>
                              </div>
                              <CopyValueButton value={pet.vetPhone} label="Vet phone" />
                            </div>
                          )}
                        </>
                      )}
                      {pet.lastVetVisit && (
                        <div className="flex items-start gap-2">
                          <Calendar className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">Last Visit</p>
                            <p className="text-sm">{pet.lastVetVisit}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}

                  {/* Medical Conditions */}
                  {(pet.allergies || pet.medications || pet.medicalConditions) && (
                    <>
                      {(pet.vetClinic || pet.vetPhone || (pet.vetCompanyId && linkedVet)) && <Separator />}
                      <div className="space-y-3">
                        {pet.allergies && (
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                            <div>
                              <p className="text-xs font-medium text-muted-foreground">Allergies</p>
                              <p className="text-sm whitespace-pre-wrap">{pet.allergies}</p>
                            </div>
                          </div>
                        )}
                        {pet.medications && (
                          <div className="flex items-start gap-2">
                            <Pill className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                            <div>
                              <p className="text-xs font-medium text-muted-foreground">Medications</p>
                              <p className="text-sm whitespace-pre-wrap">{pet.medications}</p>
                            </div>
                          </div>
                        )}
                        {pet.medicalConditions && (
                          <div className="flex items-start gap-2">
                            <Stethoscope className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                            <div>
                              <p className="text-xs font-medium text-muted-foreground">Medical Conditions</p>
                              <p className="text-sm whitespace-pre-wrap">{pet.medicalConditions}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Quick Stats */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Vet Visit Stats</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Total Visits</span>
                    <span className="font-semibold">{vetVisits.length}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Upcoming Follow-ups</span>
                    <span className="font-semibold text-amber-600">{upcomingFollowUps.length}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Tracked Vaccines &amp; Care</span>
                    <span className="font-semibold">{careSchedules.length}</span>
                  </div>
                  {pet.lastVetVisit && (
                    <>
                      <Separator />
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Last Visit</span>
                        <span className="font-semibold">{pet.lastVetVisit}</span>
                      </div>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column - Care Trackers & Vet Visits */}
          <div className="lg:col-span-2 min-w-0 space-y-6">
            <PetCareSection pet={pet} variant="card" />

            {/* Upcoming Follow-ups */}
            {upcomingFollowUps.length > 0 && (
              <Card className="border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                    <Clock className="h-5 w-5" />
                    Upcoming Follow-ups
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {upcomingFollowUps.map((visit) => (
                      <div
                        key={visit.id}
                        className="p-3 rounded-lg bg-amber-100/50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <Badge variant="outline" className="border-amber-300 text-amber-700">
                                {formatRelativeDate(visit.followUpDate!)}
                              </Badge>
                              <span className="text-sm text-muted-foreground">
                                {visit.followUpDate}
                              </span>
                            </div>
                            <p className="text-sm font-medium">
                              Follow-up for: {getVisitTypeLabel(visit.visitType)}
                            </p>
                            {visit.followUpNotes && (
                              <p className="text-sm text-muted-foreground mt-1">
                                {visit.followUpNotes}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Vet Visit History */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <Stethoscope className="h-5 w-5 text-primary" />
                  Vet Visit History
                </CardTitle>
                <CardDescription>
                  All recorded vet visits for {pet.name}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {vetVisits.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Stethoscope className="h-10 w-10 mx-auto mb-3 opacity-30" />
                    <p>No vet visits recorded yet.</p>
                    <Button variant="link" onClick={handleAddVetVisit} className="mt-2">
                      Log your first vet visit
                    </Button>
                  </div>
                ) : (
                    <div className="space-y-4">
                      {pastVisits.map((visit) => (
                        <div
                          key={visit.id}
                          className="p-4 rounded-lg border bg-card hover:bg-muted/30 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-4 mb-3">
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary">
                                {getVisitTypeLabel(visit.visitType)}
                              </Badge>
                              <span className="text-sm text-muted-foreground">
                                {visit.visitDate}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => handleEditVetVisit(visit)}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                onClick={() => setDeletingVetVisit(visit)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>

                          <h4 className="font-medium mb-2">{visit.reason}</h4>

                          {/* Visit details */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm mb-3">
                            {visit.vetClinic && (
                              <div className="flex items-center gap-1 text-muted-foreground">
                                <Stethoscope className="h-3.5 w-3.5" />
                                <span className="truncate">{visit.vetClinic}</span>
                              </div>
                            )}
                            {visit.veterinarian && (
                              <div className="flex items-center gap-1 text-muted-foreground">
                                <User className="h-3.5 w-3.5" />
                                <span className="truncate">{visit.veterinarian}</span>
                              </div>
                            )}
                            {visit.weight && (
                              <div className="flex items-center gap-1 text-muted-foreground">
                                <Scale className="h-3.5 w-3.5" />
                                <span>{formatWeightForDisplay(visit.weight)}</span>
                              </div>
                            )}
                            {visit.cost && (
                              <div className="flex items-center gap-1 text-muted-foreground">
                                <DollarSign className="h-3.5 w-3.5" />
                                <span>{formatForDisplay(visit.cost)}</span>
                              </div>
                            )}
                          </div>

                          {/* Diagnosis/Treatment */}
                          {(visit.diagnosis || visit.treatment) && (
                            <div className="space-y-2 mb-3">
                              {visit.diagnosis && (
                                <div className="text-sm">
                                  <span className="font-medium text-muted-foreground">Diagnosis: </span>
                                  <span>{visit.diagnosis}</span>
                                </div>
                              )}
                              {visit.treatment && (
                                <div className="text-sm">
                                  <span className="font-medium text-muted-foreground">Treatment: </span>
                                  <span>{visit.treatment}</span>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Prescriptions */}
                          {visit.prescriptions && (
                            <div className="flex items-start gap-2 mb-3 text-sm">
                              <Pill className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                              <div>
                                <span className="font-medium text-muted-foreground">Rx: </span>
                                <span>{visit.prescriptions}</span>
                              </div>
                            </div>
                          )}

                          {/* Vaccinations */}
                          {visit.vaccinations && visit.vaccinations.length > 0 && (
                            <div className="flex items-center gap-2 mb-3">
                              <Syringe className="h-4 w-4 text-muted-foreground" />
                              <div className="flex flex-wrap gap-1">
                                {visit.vaccinations.map((vax, index) => (
                                  <Badge key={index} variant="outline" className="text-xs">
                                    {vax}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Notes */}
                          {visit.notes && (
                            <p className="text-sm text-muted-foreground mt-2 p-2 bg-muted/50 rounded">
                              {visit.notes}
                            </p>
                          )}

                          {/* Documents */}
                          {visit.documentsUrls && visit.documentsUrls.length > 0 && (
                            <div className="flex items-center gap-2 mt-3 pt-3 border-t">
                              <FileText className="h-4 w-4 text-muted-foreground" />
                              <div className="flex flex-wrap gap-2">
                                {visit.documentsUrls.map((url, index) => (
                                  <MediaDocumentLink
                                    key={index}
                                    href={url}
                                    name={`Doc ${index + 1}`}
                                    icon={null}
                                    className="text-sm text-primary hover:underline"
                                  />
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Dialogs */}
      <VetVisitDialog
        isOpen={vetVisitDialogOpen}
        onClose={() => {
          setVetVisitDialogOpen(false);
          setEditingVetVisit(undefined);
        }}
        petId={petId}
        vetVisit={editingVetVisit}
      />

      <PetDialog
        isOpen={petDialogOpen}
        onClose={() => setPetDialogOpen(false)}
        pet={pet}
      />

      <ArchiveConfirmDialog
        isOpen={archiveDialogOpen}
        onClose={() => setArchiveDialogOpen(false)}
        assetType="pet"
        asset={pet}
        onConfirm={async () => {
          await archivePet(pet.id, true);
          navigate('/?tab=pets');
        }}
      />

      {/* Delete Vet Visit Confirmation Dialog */}
      <AlertDialog open={!!deletingVetVisit} onOpenChange={() => setDeletingVetVisit(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Vet Visit?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this vet visit record. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteVetVisit}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Pet Confirmation Dialog */}
      <AlertDialog open={deletePetDialogOpen} onOpenChange={setDeletePetDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Pet?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove "{pet.name}" and all associated vet visits and records. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingPet}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeletePet}
              disabled={isDeletingPet}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingPet ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DetailPageShell>
  );
}

export function PetDetailPage() {
  return (
    <DetailPageGate>
      <PetDetailContent />
    </DetailPageGate>
  );
}

export default PetDetailPage;
