import { Link } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import { ArrowLeft, FileText, Shield, AlertTriangle, Scale, ExternalLink } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Logo } from '@/components/Logo';
import { AppFooter } from '@/components/AppFooter';

export function Terms() {
  useSeoMeta({
    title: 'Terms of Use - Cypher Log',
    description: 'Terms of use for Cypher Log, self-hosted household records.',
  });

  const lastUpdated = 'December 22, 2026';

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
              <span className="font-bold text-xl text-theme-heading">Cypher Log</span>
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
            <FileText className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Terms of Use
          </h1>
          <p className="text-muted-foreground">
            Last updated: {lastUpdated}
          </p>
        </div>

        {/* Acceptance / Important notice */}
        <Card className="bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 mb-6">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-lg text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              By Using Cypher Log You Agree to These Terms
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-amber-900 dark:text-amber-100">
            <p>
              By accessing or using Cypher Log, you agree to be bound by these Terms of Use. If you do not agree, do not use the application. We recommend also reading our{' '}
              <Link to="/privacy" className="underline hover:opacity-80">
                Privacy Policy
              </Link>.
            </p>
          </CardContent>
        </Card>

        {/* Sections */}
        <div className="space-y-6">
          {/* Description of service */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <FileText className="h-5 w-5 text-primary shrink-0" />
                What Cypher Log Is
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground leading-relaxed">
              <p>
                Cypher Log is self-hosted software for household logistics and record-keeping (assets, maintenance, warranties, service providers, pets, and projects). You run the CypherLog server yourself, usually as a StartOS package, and access it through the web app it serves or the Android app. Sign-in uses a username and password or an optional Nostr signer. The developers do not operate servers that store your data.
              </p>
              <p>
                The application is provided for personal and household organization. It is not a substitute for professional legal, financial, mechanical, veterinary, or medical advice.
              </p>
            </CardContent>
          </Card>

          {/* Acceptable use */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Shield className="h-5 w-5 text-primary shrink-0" />
                Acceptable Use
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground leading-relaxed">
              <p>
                You agree to use Cypher Log only for lawful purposes and in a way that does not infringe the rights of others or disrupt any server or connected service. You are responsible for the data you store in Cypher Log, the roles and permissions granted to household members, and compliance with applicable laws.
              </p>
            </CardContent>
          </Card>

          {/* Your responsibilities */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Shield className="h-5 w-5 text-primary shrink-0" />
                Your Responsibilities
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground leading-relaxed">
              <p>
                <strong className="text-foreground">Accounts, keys, and tokens.</strong> You are responsible for securing your passwords, optional Nostr signing keys, and any API or MCP tokens you create. Losing credentials or keys may result in loss of access unless reset by your server administrator.
              </p>
              <p>
                <strong className="text-foreground">AI drafts and automation.</strong> When you grant an AI assistant or script access via an MCP or API token, you are responsible for reviewing proposed drafts before approving them and for revoking tokens you no longer need.
              </p>
              <p>
                <strong className="text-foreground">Data you enter.</strong> You are solely responsible for the accuracy, legality, and sensitivity of the information you store. Avoid storing high-risk secrets such as government IDs, payment credentials, or seed phrases. See our Privacy Policy for details.
              </p>
              <p>
                <strong className="text-foreground">Your server and backups.</strong> Keeping your CypherLog server available, updated, secured, and backed up is your responsibility, as is any external alert channel you configure.
              </p>
            </CardContent>
          </Card>

          {/* Disclaimer / no warranty */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Scale className="h-5 w-5 text-primary shrink-0" />
                Disclaimer of Warranties
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground leading-relaxed">
              <p>
                Cypher Log is provided &quot;as is&quot; and &quot;as available&quot; without warranties of any kind, express or implied. We do not warrant that the application or its reminders will be uninterrupted, error-free, or secure, or that data will not be lost, delayed, or altered by server, device, hardware, or network failures.
              </p>
              <p>
                You use the application entirely at your own risk.
              </p>
            </CardContent>
          </Card>

          {/* Limitation of liability */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <Scale className="h-5 w-5 text-primary shrink-0" />
                Limitation of Liability
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground leading-relaxed">
              <p>
                To the fullest extent permitted by law, the developers and contributors of Cypher Log shall not be liable for any direct, indirect, incidental, special, consequential, or punitive damages arising from your use of or inability to use the application, including but not limited to loss of data, loss of credentials or keys, server failures, security breaches, missed reminders, or reliance on any content.
              </p>
              <p>
                In no event shall our aggregate liability exceed the amount you paid to use Cypher Log in the twelve months preceding the claim (and if you paid nothing, that amount is zero).
              </p>
            </CardContent>
          </Card>

          {/* Changes to terms */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <FileText className="h-5 w-5 text-primary shrink-0" />
                Changes to These Terms
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground leading-relaxed">
              <p>
                We may update these Terms from time to time. The &quot;Last updated&quot; date at the top of this page will be revised when we do. Continued use of Cypher Log after changes constitutes acceptance of the updated Terms.
              </p>
            </CardContent>
          </Card>

          {/* Questions */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                <FileText className="h-5 w-5 text-primary shrink-0" />
                Questions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <p>
                For questions about these Terms or Cypher Log, visit the open-source repository on GitHub:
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

export default Terms;
