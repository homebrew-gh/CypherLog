import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFiatLifeActions, useFiatLifeConnection } from '@/hooks/server/useFiatLife';
import { toast } from '@/hooks/useToast';

const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Connecting FiatLife: a key each way, each made in one app and pasted into the other. */
export function ConnectedAppsPanel() {
  const { data, error } = useFiatLifeConnection();
  const { connect, disconnect, makeKey, removeKey } = useFiatLifeActions();
  const [key, setKey] = useState('');
  const failed = error ?? connect.error ?? disconnect.error ?? makeKey.error ?? removeKey.error;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Copied', description: 'Now paste it in FiatLife.' });
    } catch {
      toast({ title: 'Copy failed', description: 'Select the key and copy it by hand.', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-medium">FiatLife</h3>
        <p className="text-sm text-muted-foreground">
          With FiatLife connected, a business or project shows the payments linked to it there. Each person connects their own, and sees only what they can already see in FiatLife.
        </p>
      </div>
      {failed ? <p role="alert" className="text-sm text-destructive">{said(failed)}</p> : null}
      {data && !data.installed ? (
        <p className="text-sm">This server doesn&apos;t know where FiatLife is. Install FiatLife on the same StartOS server, then restart CypherLog.</p>
      ) : null}
      {data && (data.installed || data.theirKey || data.ourKeys.length > 0) ? (
        <>
          <section className="space-y-3">
            <h4 className="text-sm font-medium">1. Let FiatLife see your businesses and projects</h4>
            <p className="text-sm text-muted-foreground">This key lists their names, so you can pick one for a payment. It can&apos;t read anything else, and removing it stops that at once.</p>
            {data.ourKeys.length > 0 ? (
              <ul className="divide-y rounded-lg border text-sm">
                {data.ourKeys.map((k) => (
                  <li key={k.id} className="flex items-center justify-between gap-3 p-3">
                    <span className="min-w-0">
                      <span className="block truncate">{k.label}</span>
                      <span className="block text-xs text-muted-foreground">{k.last_used_utc ? `Last used ${new Date(k.last_used_utc).toLocaleDateString()}` : 'Not used yet'}</span>
                    </span>
                    <Button variant="outline" size="sm" aria-label={`Remove the key ${k.label}`} onClick={() => { makeKey.reset(); removeKey.mutate(k.id); }}>Remove</Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {makeKey.data ? (
              <div className="space-y-2 rounded-lg border border-primary/50 p-3 text-sm">
                <p>Copy the key now. It won&apos;t be shown again. In FiatLife, open Settings, then Connected apps, and paste it there.</p>
                <p className="select-all break-all font-mono text-xs">{makeKey.data}</p>
                <Button variant="outline" size="sm" onClick={() => void copy(makeKey.data)}><Copy className="mr-2 h-4 w-4" />Copy</Button>
              </div>
            ) : (
              <Button variant="outline" size="sm" disabled={makeKey.isPending} onClick={() => makeKey.mutate()}>{data.ourKeys.length > 0 ? 'Make another key' : 'Make a key for FiatLife'}</Button>
            )}
          </section>
          <section className="space-y-3">
            <h4 className="text-sm font-medium">2. Show linked payments here</h4>
            {data.theirKey ? (
              <div className="flex items-center justify-between gap-3 text-sm">
                <p>A key from FiatLife is saved. Linked payments show on their business or project.</p>
                <Button variant="outline" size="sm" aria-label="Remove FiatLife's key" onClick={() => disconnect.mutate(data.theirKey!)}>Remove</Button>
              </div>
            ) : data.installed ? (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  connect.mutate(key, { onSuccess: () => setKey('') });
                }}
              >
                <Label htmlFor="fiatlife-key">Key from FiatLife</Label>
                <Input id="fiatlife-key" type="password" className="font-mono" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
                <p className="text-xs text-muted-foreground">In FiatLife, open Settings, then Connected apps, and make a key for CypherLog.</p>
                <Button type="submit" size="sm" disabled={!key.trim() || connect.isPending}>Connect</Button>
              </form>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
