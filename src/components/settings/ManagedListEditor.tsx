import { useState } from 'react';
import { AlertTriangle, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/useToast';

export interface ManagedListEditorProps {
  singularLabel: string;
  pluralLabel: string;
  usagePluralLabel: string;
  placeholder: string;
  customItems: string[];
  visibleDefaults: string[];
  hiddenDefaults: string[];
  allItems: string[];
  getInUseCount: (name: string) => number;
  onAdd: (name: string) => void;
  onRemove: (name: string) => void;
  onRestore: (name: string) => void;
}

function sortAlpha(items: string[]): string[] {
  return [...items].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

export function ManagedListEditor({
  singularLabel,
  pluralLabel,
  usagePluralLabel,
  placeholder,
  customItems,
  visibleDefaults,
  hiddenDefaults,
  allItems,
  getInUseCount,
  onAdd,
  onRemove,
  onRestore,
}: ManagedListEditorProps) {
  const [newItem, setNewItem] = useState('');
  const [inUseWarning, setInUseWarning] = useState<{ name: string; count: number } | null>(null);

  const singularLower = singularLabel.toLowerCase();
  const pluralLower = pluralLabel.toLowerCase();

  const handleAdd = () => {
    const trimmed = newItem.trim();
    if (!trimmed) {
      toast({
        title: `${singularLabel} name required`,
        description: `Please enter a ${singularLower} name.`,
        variant: 'destructive',
      });
      return;
    }

    if (allItems.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      toast({
        title: `${singularLabel} already exists`,
        description: `This ${singularLower} is already in your list.`,
        variant: 'destructive',
      });
      return;
    }

    const matchingHidden = hiddenDefaults.find(
      (item) => item.toLowerCase() === trimmed.toLowerCase(),
    );
    if (matchingHidden) {
      onRestore(matchingHidden);
      setNewItem('');
      toast({
        title: `${singularLabel} restored`,
        description: `"${matchingHidden}" has been restored to your ${pluralLower}.`,
      });
      return;
    }

    onAdd(trimmed);
    setNewItem('');
    toast({
      title: `${singularLabel} added`,
      description: `"${trimmed}" has been added to your ${pluralLower}.`,
    });
  };

  const handleRemove = (name: string) => {
    const count = getInUseCount(name);
    if (count > 0) {
      setInUseWarning({ name, count });
      return;
    }
    onRemove(name);
    toast({
      title: `${singularLabel} removed`,
      description: `"${name}" has been removed from your ${pluralLower}.`,
    });
  };

  const handleRestore = (name: string) => {
    onRestore(name);
    toast({
      title: `${singularLabel} restored`,
      description: `"${name}" has been restored to your ${pluralLower}.`,
    });
  };

  const sortedCustom = sortAlpha(customItems);
  const sortedDefaults = sortAlpha(visibleDefaults);
  const sortedHidden = sortAlpha(hiddenDefaults);

  return (
    <div className="space-y-5">
      {/* Add custom item */}
      <div className="space-y-2">
        <label className="text-sm font-medium">Add Custom {singularLabel}</label>
        <div className="flex gap-2">
          <Input
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder={placeholder}
            className="flex-1"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
          />
          <Button onClick={handleAdd} size="icon" aria-label={`Add ${singularLower}`}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Custom items */}
      {sortedCustom.length > 0 && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Custom {pluralLabel}</label>
          <div className="space-y-1">
            {sortedCustom.map((item) => (
              <div
                key={item}
                className="flex items-center justify-between p-2 rounded-lg bg-primary/5 border border-primary/20"
              >
                <span className="text-sm">{item}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => handleRemove(item)}
                  aria-label={`Remove ${item}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Default items */}
      {sortedDefaults.length > 0 && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Default {pluralLabel}</label>
          <div className="space-y-1">
            {sortedDefaults.map((item) => (
              <div
                key={item}
                className="flex items-center justify-between p-2 rounded-lg bg-muted/50"
              >
                <span className="text-sm">{item}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  onClick={() => handleRemove(item)}
                  aria-label={`Remove ${item}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hidden/deleted defaults */}
      {sortedHidden.length > 0 && (
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted-foreground">
            Deleted {pluralLabel}
          </label>
          <p className="text-xs text-muted-foreground">
            These default {pluralLower} have been removed. Click to restore them.
          </p>
          <div className="space-y-1">
            {sortedHidden.map((item) => (
              <div
                key={item}
                className="flex items-center justify-between p-2 rounded-lg bg-muted/30 border border-dashed border-muted"
              >
                <span className="text-sm text-muted-foreground line-through">{item}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10"
                  onClick={() => handleRestore(item)}
                  aria-label={`Restore ${item}`}
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* In-use warning dialog */}
      <AlertDialog open={!!inUseWarning} onOpenChange={(open) => !open && setInUseWarning(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Cannot Delete {singularLabel}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  &ldquo;{inUseWarning?.name}&rdquo; is currently used by {inUseWarning?.count}{' '}
                  {usagePluralLabel}.
                </p>
                <p>
                  Please delete or reassign those records before removing this {singularLower}.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setInUseWarning(null)}>Understood</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
