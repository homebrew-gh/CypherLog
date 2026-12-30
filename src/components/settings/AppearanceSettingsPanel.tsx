import { Bitcoin, Check, Clock, DollarSign, Info, ListChecks, Palette, RefreshCw, Scale } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  COLOR_THEMES,
  useUserPreferences,
  type ColorTheme,
} from '@/contexts/UserPreferencesContext';
import { useCurrency } from '@/hooks/useCurrency';
import { useWeight } from '@/hooks/useWeight';
import { isNativeApp } from '@/lib/api/server';
import { getCurrency, getGroupedCurrencies } from '@/lib/currency';
import { cn } from '@/lib/utils';

const WEIGHT_OPTIONS: { value: 'kg' | 'lb'; label: string }[] = [
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'lb', label: 'Pounds (lb)' },
];

export function AppearanceSettingsPanel({ onClose }: { onClose?: () => void }) {
  const { preferences, setColorTheme, reopenGettingStarted, setActiveTab } = useUserPreferences();
  const native = isNativeApp();
  const {
    entryCurrency,
    displayCurrency,
    setEntryCurrency,
    setDisplayCurrency,
    hasRates,
    lastUpdated,
    isRefreshing,
    updateRates,
    convert,
    format,
  } = useCurrency();
  const {
    entryWeightUnit,
    displayWeightUnit,
    setEntryWeightUnit,
    setDisplayWeightUnit,
    getWeightUnitLabel,
  } = useWeight();

  const groupedCurrencies = getGroupedCurrencies();

  const getCurrencyDisplay = (code: string) => {
    const currency = getCurrency(code);
    if (!currency) return code;
    return `${currency.symbol} ${currency.name} (${currency.code})`;
  };

  const handleColorSelect = (colorTheme: ColorTheme) => {
    setColorTheme(colorTheme);
  };

  return (
    <div className="space-y-6">
      {/* Color Theme */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-primary" />
          <Label className="text-base font-medium">Color Theme</Label>
        </div>
        <p className="text-sm text-muted-foreground">
          Choose the accent color palette used throughout CypherLog.
        </p>
        <div className="grid grid-cols-3 gap-3 pt-1">
          {COLOR_THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => handleColorSelect(theme.id)}
              className={cn(
                'relative flex flex-col items-center gap-2 p-3 rounded-lg border-2 transition-all hover:scale-[1.03]',
                preferences.colorTheme === theme.id
                  ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                  : 'border-border hover:border-primary/50 bg-card',
              )}
            >
              <div
                className="w-9 h-9 rounded-full shadow-sm flex items-center justify-center"
                style={{ backgroundColor: theme.color }}
              >
                {preferences.colorTheme === theme.id && <Check className="h-5 w-5 text-white" />}
              </div>
              <span className="text-xs font-medium text-center">{theme.label}</span>
            </button>
          ))}
        </div>
      </div>

      <Separator />

      {/* Currency Settings */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-primary" />
          <Label className="text-base font-medium">Currency</Label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Data Entry Currency</Label>
            <Select value={entryCurrency} onValueChange={setEntryCurrency}>
              <SelectTrigger>
                <SelectValue placeholder="Select currency" />
              </SelectTrigger>
              <SelectContent>
                {groupedCurrencies.map((group) => (
                  <SelectGroup key={group.label}>
                    <SelectLabel className="flex items-center gap-2">
                      {group.label === 'Bitcoin' && <Bitcoin className="h-3.5 w-3.5" />}
                      {group.label}
                    </SelectLabel>
                    {group.currencies.map((currency) => (
                      <SelectItem key={currency.code} value={currency.code}>
                        <span className="flex items-center gap-2">
                          <span className="font-mono w-12">{currency.symbol}</span>
                          <span>{currency.name}</span>
                          <span className="text-muted-foreground">({currency.code})</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Display Currency</Label>
            <Select value={displayCurrency} onValueChange={setDisplayCurrency}>
              <SelectTrigger>
                <SelectValue placeholder="Select currency" />
              </SelectTrigger>
              <SelectContent>
                {groupedCurrencies.map((group) => (
                  <SelectGroup key={group.label}>
                    <SelectLabel className="flex items-center gap-2">
                      {group.label === 'Bitcoin' && <Bitcoin className="h-3.5 w-3.5" />}
                      {group.label}
                    </SelectLabel>
                    {group.currencies.map((currency) => (
                      <SelectItem key={currency.code} value={currency.code}>
                        <span className="flex items-center gap-2">
                          <span className="font-mono w-12">{currency.symbol}</span>
                          <span>{currency.name}</span>
                          <span className="text-muted-foreground">({currency.code})</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs text-muted-foreground">
            {hasRates && lastUpdated ? (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Updated {lastUpdated}
                {entryCurrency !== displayCurrency && (
                  <span>
                    {' · '}1 {entryCurrency} = {format(convert(1, entryCurrency, displayCurrency), displayCurrency)}
                  </span>
                )}
              </span>
            ) : (
              <span>No exchange rates loaded yet. Rates are fetched on-demand.</span>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void updateRates()}
            disabled={isRefreshing}
            className="gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
            {isRefreshing ? 'Updating...' : 'Update Rates'}
          </Button>
        </div>

        {entryCurrency !== displayCurrency && (
          <Alert className="border-primary/20 bg-primary/5">
            <Info className="h-4 w-4 text-primary" />
            <AlertDescription className="text-xs">
              Amounts entered in <strong>{getCurrencyDisplay(entryCurrency)}</strong> are converted to{' '}
              <strong>{getCurrencyDisplay(displayCurrency)}</strong>.
              {!hasRates && ' Click Update Rates to enable conversion.'}
            </AlertDescription>
          </Alert>
        )}
      </div>

      <Separator />

      {/* Weight Units */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-primary" />
          <Label className="text-base font-medium">Weight Units</Label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Data Entry Unit</Label>
            <Select
              value={entryWeightUnit}
              onValueChange={(v) => setEntryWeightUnit(v as 'kg' | 'lb')}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select unit" />
              </SelectTrigger>
              <SelectContent>
                {WEIGHT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Display Unit</Label>
            <Select
              value={displayWeightUnit}
              onValueChange={(v) => setDisplayWeightUnit(v as 'kg' | 'lb')}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select unit" />
              </SelectTrigger>
              <SelectContent>
                {WEIGHT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {entryWeightUnit !== displayWeightUnit && (
          <p className="text-xs text-muted-foreground">
            Weights entered in <strong>{getWeightUnitLabel(entryWeightUnit)}</strong> are converted
            and displayed in <strong>{getWeightUnitLabel(displayWeightUnit)}</strong>.
          </p>
        )}
      </div>

      {!native && (
        <>
          <Separator />
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-primary" />
              <Label className="text-base font-medium">Getting started</Label>
            </div>
            <p className="text-sm text-muted-foreground">
              Bring back the first-time setup checklist on your Home screen.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                reopenGettingStarted();
                setActiveTab('home');
                onClose?.();
              }}
            >
              Show Getting started card
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
