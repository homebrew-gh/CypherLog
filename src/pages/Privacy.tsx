import { Link } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import { ArrowLeft, Shield, Server, Key, Eye, Database, Globe, AlertTriangle, ExternalLink } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Logo } from '@/components/Logo';
import { AppFooter } from '@/components/AppFooter';

export function Privacy() {
  useSeoMeta({
    title: 'Privacy Policy - CypherLog',
    description: 'Privacy policy for CypherLog, self-hosted household records.',
  });

  const lastUpdated = 'December 30, 2026';

  return (
    <div className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg">
      {/* Header */}
      <header
        className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border"
        style={{ paddingTop: 'var(--safe-area-top)' }}
      >
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/">
              <Button variant="ghost" size="icon" className="rounded-full" aria-label="Back to Home">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <Link to="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
              <Logo className="h-8 w-8" />
              <span className="font-bold text-xl text-theme-heading">CypherLog</span>
            </Link>
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 container mx-auto px-4 py-8 max-w-3xl">
        {/* Page Title */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/15 mb-4">
            <Shield className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Privacy Policy
          </h1>
          <p className="text-muted-foreground">
            Last updated: {lastUpdated}
          </p>
        </div>

        {/* Self-hosted Data Responsibility Notice */}
        <Card className="bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 mb-6">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-lg text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              About Storing Sensitive Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-amber-900 dark:text-amber-100">
            <p className="font-semibold">
              CypherLog is designed for household logistics stored on your own self-hosted server.
              It is not a password manager or encrypted vault for high-risk secrets.
            </p>
            <p>
              Home addresses, vehicle details, service contacts, warranties, and maintenance receipts stay on your server.
              Avoid storing secrets that belong in a dedicated password manager or secure vault, such as:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Social Security Numbers or government-issued ID numbers</li>
              <li>Bank account numbers, credit card numbers, or financial credentials</li>
              <li>Passwords, PINs, seed phrases, or security alarm codes</li>
              <li>Highly sensitive medical records meant for a healthcare portal</li>
            </ul>
            <p>
              <strong>Keep your server and backups protected.</strong> Any self-hosted server can be misconfigured,
              lost, or accessed if credentials or backup drives are left unprotected.
              The developers of CypherLog accept <strong>no liability</strong> for data loss or unauthorized access on
              servers you operate.
            </p>
          </CardContent>
        </Card>

        {/* Introduction */}
        <Card className="bg-card border-border mb-6">
          <CardContent className="pt-6 space-y-3 text-sm text-muted-foreground leading-relaxed">
            <p>
              CypherLog is household record-keeping software that you run yourself, usually as a package on your own StartOS box or other hardware you control. This page explains where your data goes and who can see it.
            </p>
            <p>
              <strong className="text-foreground">Key Point:</strong> The developers of CypherLog run no cloud servers, analytics, or telemetry and never receive your data. Everything you enter stays on the server you or your household operate.
            </p>
          </CardContent>
        </Card>

        {/* Sections */}
        <div className="space-y-6">
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Globe className="h-5 w-5 text-primary shrink-0" />
                How CypherLog Works
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <p>
                The CypherLog server keeps your household’s records in one database and your attachments in one folder. The web app it serves and the Android app both read and write directly through that server over HTTPS.
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>The server runs on hardware you control</li>
                <li>There is no CypherLog cloud service, central account system, or telemetry</li>
                <li>The apps communicate only with your server, plus optional services you explicitly enable or trigger</li>
              </ul>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Database className="h-5 w-5 text-primary shrink-0" />
                Data You Create
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground leading-relaxed">
              <p>
                Everything you enter: property details and home essentials (shutoffs, emergency contacts, sitter sheet notes), rooms and features, appliances and possessions, vehicles, maintenance schedules and completion logs, utility bills and meter readings, companies and invoices, warranties, pets and vet visits, projects, and attached files. The server also stores what it needs to operate: accounts, households and member roles, sign-in sessions and remembered devices, notification channels, API/MCP tokens, pending drafts, and a change log so your devices stay in step.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Server className="h-5 w-5 text-primary shrink-0" />
                Data Storage
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <p>
                Your data is stored on your server’s disk, readable by whoever administers that server. On StartOS it is included in system backups. On Android, the app keeps its offline record copy, unsent edits, session token, and (if you enable Daily Reminders) a local upcoming-items cache inside an encrypted-at-rest local vault protected by the device key or an optional PIN/biometric app lock. Signing out clears those local copies. Changing the server address keeps offline records and unsent edits on the device, and signing in as a different account asks before dropping unsent edits.
              </p>
              <p>
                Traffic between the apps and your server is encrypted in transit over HTTPS. Data on the server’s disk is not encrypted by CypherLog itself; protect your server hardware, accounts, and backups accordingly.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Key className="h-5 w-5 text-primary shrink-0" />
                Signing In
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <p>
                You can sign in with a username and password (stored only as a salted Argon2id hash) or optionally with a Nostr signer (browser extension, remote bunker, or Amber on Android), where the server stores only your public key.
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>Your Nostr private key is never sent to or stored by the server</li>
                <li>Sessions work across the addresses configured on your server, with step-up verification for sensitive account changes</li>
                <li>Remembered devices and API/MCP tokens can be inspected and revoked from your account settings at any time</li>
              </ul>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Eye className="h-5 w-5 text-primary shrink-0" />
                Third Parties
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <p>
                CypherLog itself sends your records to no third party. External connections happen only for features you explicitly configure or trigger:
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>Your Nostr signer (if you choose Nostr sign-in) sees only the sign-in or step-up challenge it signs</li>
                <li>Android camera QR scanning decodes server addresses locally on the device using ZXing and sends nothing to any third party</li>
                <li>Notification channels you add (Email, Shoutrrr, Webhook, or Nostr DM) receive only generic reminder text — no private record content leaves your server</li>
                <li>AI assistants or scripts receive only the access granted by the MCP or API token you create</li>
                <li>Currency exchange rates in Settings are fetched directly from public rate APIs only when you click to refresh them</li>
                <li>FiatLife, if you connect it, is asked by your server for the payments you linked to a company or project, and can look up their names; receipts you add stay in CypherLog</li>
                <li>External links you save on records open only when you click them</li>
              </ul>
              <p>
                Whoever administers your server, and anyone with access to its backups, can read your household’s data.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Database className="h-5 w-5 text-primary shrink-0" />
                Data Deletion
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground leading-relaxed">
              <p>
                Deleting a record removes it from the server and, on the next sync, from your other devices. Deleted records may remain in backups taken before deletion. Uninstalling CypherLog from your server removes its data from that server.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Shield className="h-5 w-5 text-primary shrink-0" />
                Your Rights and Control
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground leading-relaxed">
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>You choose where the server runs and who has an account on it</li>
                <li>Household owners decide who can read or edit each household</li>
                <li>You can export or remove your data by working with your server directly</li>
              </ul>
            </CardContent>
          </Card>

          {/* Limitation of Liability */}
          <Card className="bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-amber-800 dark:text-amber-200">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                Limitation of Liability
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-amber-900 dark:text-amber-100">
              <p>
                CypherLog is provided &quot;AS IS&quot; without warranty of any kind, express or implied. The developers and contributors of CypherLog:
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>Make no guarantees about the security, reliability, or availability of the application</li>
                <li>Are not responsible for any data loss, data breaches, or unauthorized access to your data</li>
                <li>Are not liable for any damages arising from your use of the application</li>
                <li>Have no control over the server you run, its backups, notification providers, or your sign-in tools</li>
                <li>Cannot recover lost data, passwords, or private keys</li>
              </ul>
              <p className="font-semibold">
                You are solely responsible for:
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>Running, securing, and backing up your CypherLog server</li>
                <li>Safeguarding your passwords, API/MCP tokens, and any Nostr private key</li>
                <li>Choosing what data to enter into the application</li>
                <li>Complying with applicable laws and regulations</li>
                <li>Securing your devices and browser</li>
              </ul>
              <p>
                If you do not agree with these terms, do not use CypherLog.
              </p>
            </CardContent>
          </Card>

          {/* Changes */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-lg text-foreground">Changes to This Policy</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground leading-relaxed">
              <p>
                We may update this privacy policy from time to time. Changes will be reflected on this page with an updated revision date. Continued use of CypherLog after changes constitutes acceptance of the updated policy.
              </p>
            </CardContent>
          </Card>

          {/* Contact */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-lg text-foreground">Contact</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <p>
                CypherLog is an open-source project. If you have questions about this privacy policy or how CypherLog handles data, review the source code or open an issue on GitHub:
              </p>
              <a
                href="https://github.com/homebrew-gh/CypherLog"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
              >
                github.com/homebrew-gh/CypherLog
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </CardContent>
          </Card>
        </div>
      </main>

      <AppFooter />
    </div>
  );
}

export default Privacy;
