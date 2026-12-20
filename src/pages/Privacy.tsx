import { Link } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import { Home, ArrowLeft, Shield, Server, Key, Eye, Database, Globe, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ThemeToggle } from '@/components/ThemeToggle';

export function Privacy() {
  useSeoMeta({
    title: 'Privacy Policy - Cypher Log',
    description: 'Privacy policy for Cypher Log, self-hosted household records.',
  });

  const lastUpdated = 'December 20, 2026';

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 to-sky-100 dark:from-slate-900 dark:to-slate-800 tool-pattern-bg">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-sky-200 dark:border-slate-700">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/">
              <Button variant="ghost" size="icon" className="rounded-full">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div className="flex items-center gap-2">
              <Home className="h-6 w-6 text-sky-600 dark:text-sky-400" />
              <span className="font-bold text-xl text-sky-700 dark:text-sky-300">Cypher Log</span>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 max-w-3xl">
        {/* Page Title */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-sky-200 dark:bg-sky-800 mb-4">
            <Shield className="h-8 w-8 text-sky-600 dark:text-sky-300" />
          </div>
          <h1 className="text-3xl font-bold text-slate-800 dark:text-slate-100 mb-2">
            Privacy Policy
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            Last updated: {lastUpdated}
          </p>
        </div>

        {/* Critical Warning */}
        <Card className="bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800 mb-6">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-lg text-red-800 dark:text-red-200">
              <AlertTriangle className="h-5 w-5" />
              Important Disclaimer - Read Before Use
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-red-900 dark:text-red-100">
            <p className="font-semibold">
              Cypher Log is a home management tool intended for organizational purposes only. 
              YOU USE THIS APPLICATION ENTIRELY AT YOUR OWN RISK.
            </p>
            <p>
              <strong>Do NOT enter highly sensitive personal information</strong> into Cypher Log, including but not limited to:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Social Security Numbers or government-issued ID numbers</li>
              <li>Bank account numbers, credit card numbers, or financial credentials</li>
              <li>Passwords, PINs, or security codes</li>
              <li>Complete health records or detailed medical information</li>
              <li>Insurance policy numbers or claim details</li>
              <li>Precise GPS coordinates or exact home addresses</li>
              <li>Vehicle Identification Numbers (VINs) without understanding the risks</li>
              <li>Any other information that could enable identity theft or fraud</li>
            </ul>
            <p>
              <strong>No system is completely secure</strong>. Servers can be compromised, backups can be
              lost or copied, and keys can be stolen. 
              The developers of Cypher Log accept <strong>no liability</strong> for any data breaches, 
              unauthorized access, or misuse of information you choose to store.
            </p>
            <p className="font-semibold">
              By using Cypher Log, you acknowledge that you are solely responsible for the data you enter 
              and any consequences that may result from that decision.
            </p>
          </CardContent>
        </Card>

        {/* Introduction */}
        <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700 mb-6">
          <CardContent className="pt-6">
            <p className="text-slate-600 dark:text-slate-400 mb-4">
              Cypher Log is household record-keeping software that you run yourself, usually as a package on your own StartOS server. This page explains where your data goes and who can see it.
            </p>
            <p className="text-slate-600 dark:text-slate-400">
              <strong className="text-slate-800 dark:text-slate-200">Key Point:</strong> The developers of Cypher Log run no servers and never receive your data. Everything you enter stays on the server you or your household run.
            </p>
          </CardContent>
        </Card>

        {/* Sections */}
        <div className="space-y-6">
          <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Globe className="h-5 w-5 text-sky-600" />
                How Cypher Log Works
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <p>
                The CypherLog server keeps your household’s records in one database and your attachments in one folder. The web app it serves and the Android app both read and write through it, over HTTPS at the address the server is set up with.
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>The server runs on hardware you control</li>
                <li>There is no Cypher Log cloud service, account system or telemetry</li>
                <li>The apps talk only to your server, plus your Nostr signer when you sign in</li>
              </ul>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Database className="h-5 w-5 text-sky-600" />
                Data You Create
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <p>
                Whatever you enter: property and rooms, appliances and possessions, vehicles, maintenance, companies and their invoices, warranties, pets and vet visits, projects, and the files you attach to them. The server also keeps what it needs to run: accounts, households and their members, sign-in sessions and devices, and a log of changes so your devices stay in step.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Server className="h-5 w-5 text-sky-600" />
                Data Storage
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <p>
                Your data is stored on your server’s disk, readable by whoever administers that server. On StartOS it is included in the system’s backups. The Android app also keeps a copy of your records on the phone so you can look at them and edit them offline; signing out clears it.
              </p>
              <p>
                Data sent between the apps and your server is encrypted in transit (HTTPS). Data on the server’s disk is not encrypted by Cypher Log itself; protect the server and its backups accordingly.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Key className="h-5 w-5 text-sky-600" />
                Signing In
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <p>
                You sign in with your Nostr key through a signer (a browser extension, a bunker, or Amber on Android), or with a username and password. The server stores your public key (npub) and, for password accounts, only a salted hash of the password.
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>Your Nostr private key (nsec) is never sent to the server</li>
                <li>Sign-ins are tied to the one address your server is set up with</li>
                <li>Each signed-in device can be seen and removed from your account</li>
              </ul>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Eye className="h-5 w-5 text-sky-600" />
                Third Parties
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <p>
                Cypher Log sends your records to no third party. Your Nostr signer sees the sign-in challenge it signs. Some features open outside sites only when you choose them, such as a link you saved on a record. Whoever runs your server, and anyone with access to its backups, can read your household’s data.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Database className="h-5 w-5 text-sky-600" />
                Data Deletion
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <p>
                Deleting a record removes it from the server and, the next time they sync, from your other devices. A deleted record can still exist in backups taken before you deleted it. Removing CypherLog from your server removes its data from that server.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Shield className="h-5 w-5 text-sky-600" />
                Your Rights and Control
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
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
                <AlertTriangle className="h-5 w-5" />
                Limitation of Liability
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-amber-900 dark:text-amber-100">
              <p>
                Cypher Log is provided "AS IS" without warranty of any kind, express or implied. The developers and contributors of Cypher Log:
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>Make no guarantees about the security, reliability, or availability of the application</li>
                <li>Are not responsible for any data loss, data breaches, or unauthorized access to your data</li>
                <li>Are not liable for any damages arising from your use of the application</li>
                <li>Have no control over the server you run, its backups, or your Nostr signer</li>
                <li>Cannot recover lost data or private keys</li>
              </ul>
              <p className="font-semibold">
                You are solely responsible for:
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>Running, securing and backing up your CypherLog server</li>
                <li>Backing up your Nostr private key</li>
                <li>Choosing what data to enter into the application</li>
                <li>Understanding the risks of storing personal information</li>
                <li>Complying with applicable laws and regulations</li>
                <li>Securing your devices and browser</li>
              </ul>
              <p>
                If you do not agree with these terms, do not use Cypher Log.
              </p>
            </CardContent>
          </Card>

          {/* Changes */}
          <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle className="text-lg">Changes to This Policy</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <p>
                We may update this privacy policy from time to time. Changes will be reflected on this page with an updated revision date. Continued use of Cypher Log after changes constitutes acceptance of the updated policy.
              </p>
            </CardContent>
          </Card>

          {/* Contact */}
          <Card className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle className="text-lg">Contact</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <p>
                Cypher Log is an open-source project. If you have questions about this privacy policy or how Cypher Log handles data, you can:
              </p>
              <ul className="list-disc list-inside space-y-2 ml-2">
                <li>Review the source code on GitHub</li>
                <li>Open an issue on the project repository</li>
              </ul>
            </CardContent>
          </Card>
        </div>

        <Separator className="my-8" />

        {/* Footer Links */}
        <div className="text-center space-y-4">
          <p className="text-sm text-slate-500 dark:text-slate-400 flex items-center justify-center gap-3 flex-wrap">
            <Link to="/faq" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              FAQ
            </Link>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <Link to="/terms" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              Terms of Use
            </Link>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <Link to="/license" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              MIT License
            </Link>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <Link to="/" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              Back to Cypher Log
            </Link>
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            <a href="https://shakespeare.diy" target="_blank" rel="noopener noreferrer" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              Vibed with Shakespeare
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}

export default Privacy;
