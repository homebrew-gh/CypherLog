import { Link } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Home,
  KeyRound,
  Lock,
  Shield,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ThemeToggle } from '@/components/ThemeToggle';

const FAQ_ITEMS = [
  {
    question: 'Where is my data kept?',
    answer:
      'On your own CypherLog server, usually the CypherLog package on your StartOS box. Your records and attachments (receipts, manuals, photos) live in one database and one folder there, and nowhere else. The web app and the Android app read and write through that server.',
  },
  {
    question: 'What can I track with Cypher Log?',
    answer:
      'Your property, rooms and home features; appliances and possessions (My Stuff); vehicles (cars, boats, planes, farm equipment); maintenance schedules and what was done; companies and service providers with their work logs and invoices; warranties; pets and their vet visits; and home improvement projects with a progress diary, tasks, materials and expenses, and research notes.',
  },
  {
    question: 'Can I connect an AI assistant (MCP) to Cypher Log?',
    answer:
      'Yes. Your CypherLog server includes an MCP endpoint at /mcp. Open Household & Server → Tokens & AI to create an MCP token and copy a ready-to-use JSON configuration for clients like Claude or Cursor. MCP assistants can search and read your household records and propose new records or edits as Drafts in your approval inbox — nothing changes until you approve it. For scripts that need direct writes, create a Personal API token instead.',
  },
  {
    question: 'How do notifications and alerts work?',
    answer:
      'Open Household & Server → Alerts to add notification channels — Nostr DM, email, Shoutrrr (Telegram, Discord, Pushover, Slack), or webhook — verify them with a 6-digit code, send test alerts, and choose which reminders trigger them.',
  },
  {
    question: 'How do I share home & pet info with a house sitter?',
    answer:
      'From the Property Profile card on the Home tab (or the hamburger menu), open the Sitter Sheet at /quick-reference. You can store shutoff locations, breaker panel notes, Wi-Fi details, trash schedule, emergency contacts, and pet care info, customize what to include (such as hiding or showing the Wi-Fi password), and print/save as PDF or copy plain text.',
  },
  {
    question: 'How do I sign in?',
    answer:
      'With your Nostr key through a signer: a browser extension (NIP-07), a bunker (NIP-46), or Amber on Android (NIP-55). The signer signs a one-time challenge, and the server checks it against a linked npub on your account. Your private key never leaves the signer and is never sent to or pasted into Cypher Log. Household members without Nostr can use a username and password instead.',
  },
  {
    question: 'How do I get an account?',
    answer:
      'The person who runs the server makes the first account (on StartOS, with the "Create First Account" action). Everyone else is invited from Household & Server → Members. A key or password the server does not know gets "ask your admin for an invitation", never a new account.',
  },
  {
    question: 'Can several people share one household?',
    answer:
      'Yes. A household has members with roles: owners, contributors who can add and edit records, and readers. One person can belong to more than one household and switch between them from the account menu.',
  },
  {
    question: 'Can I use Cypher Log on several devices?',
    answer:
      'Yes. Sign in on each one with the same account. Changes reach your other devices automatically while the app is open, and you can manage remembered browsers under Household & Server → Account.',
  },
  {
    question: 'What happens when my phone is offline?',
    answer:
      'The Android app keeps showing your last copy of your records and lets you keep editing. Your changes wait on the phone and are sent when it reconnects. If someone changed the same record meanwhile, the app shows both versions side by side and you choose which to keep; nothing is lost until you choose.',
  },
  {
    question: 'How do I back up my data?',
    answer:
      "On StartOS, the system's own backups include CypherLog: the database, the attachments and its settings. The server also keeps a nightly copy of its database. After a restore, every device reloads its data from the server.",
  },
  {
    question: 'What address do I use?',
    answer:
      "Any address StartOS gives CypherLog: https://….local on your home network, the StartTunnel address away from home, or Tor. You sign in once at each address you use. On the phone, the StartTunnel address works at home and away. Trust your server's root certificate on each computer and phone so the address opens without warnings.",
  },
  {
    question: "I'm locked out. What now?",
    answer:
      'Ask whoever runs the server. On StartOS they stop CypherLog and run "Reset an Account", which signs the account out everywhere and gives a one-time link to set a new password. If you verified a recovery email and enabled email resets under Household & Server → Account, you can also request a reset link.',
  },
  {
    question: 'How do I track vet visits for my pets?',
    answer:
      'Add a pet in the Pets & Animals tab, then open the pet and choose "Log Vet Visit" to record the diagnosis, treatment, vaccinations, prescriptions, weight and follow-ups.',
  },
  {
    question: 'How do I track home improvement projects?',
    answer:
      'Use the Projects tab to create projects with budgets and timelines. Each project has a progress diary with photos, a task list, materials and expenses (estimated and actual prices feed the budget), and research notes with documents and quotes. Link companies and contractors to keep everything together.',
  },
  {
    question: 'Can I archive items instead of deleting them?',
    answer:
      'Yes. Most items (appliances, vehicles, pets, warranties, maintenance and projects) can be archived. Archived items are hidden from the main view and can be included in global search (Cmd+K) or restored later.',
  },
  {
    question: 'What happened to my data from the old relay-based version?',
    answer:
      'Before version 0.2, Cypher Log stored records as Nostr events on relays. Those events remain on your relays and are not migrated into the server; enter your records again in the app.',
  },
];

const AUTH_SECURITY = {
  title: 'Sign-In Methods & Security',
  description:
    'Cypher Log never asks you to paste a raw Nostr private key (nsec). Choose the sign-in method that fits each member of your household.',
  methods: [
    {
      name: 'Nostr Signer (NIP-07 / NIP-46 / Amber)',
      badge: 'Recommended',
      icon: Shield,
      tone: 'primary' as const,
      points: [
        'Your private key never leaves your extension, bunker, or Amber app',
        'Sign-in works via a one-time challenge signature (NIP-98)',
        'You approve sensitive actions with a fresh step-up signature',
        'Link or remove multiple keys under Household & Server → Account',
      ],
    },
    {
      name: 'Username & Password',
      badge: 'Great for family',
      icon: Lock,
      tone: 'muted' as const,
      points: [
        'Simple sign-in for household members who do not use Nostr',
        'Passwords are hashed with Argon2id on your self-hosted server',
        'Optional verified recovery email for password reset links',
        'Required alongside or in place of Nostr when approving step-up actions',
      ],
    },
  ],
  recommendations: [
    'Use a NIP-07 extension (e.g. nos2x or Alby), a NIP-46 bunker, or Amber on Android',
    'Never paste your nsec into any website or browser form',
    'Sensitive changes (member roles, passwords, keys, recovery email) require step-up verification',
    'Prefer MCP tokens (read + draft) over direct-write API tokens for AI assistants',
    'Set expirations on API/MCP tokens and revoke unused tokens or devices promptly',
    'Keep your StartOS server backups and offline Nostr key backup safe',
  ],
};

export function FAQ() {
  useSeoMeta({
    title: 'FAQ - Cypher Log',
    description:
      'Frequently asked questions about Cypher Log, your self-hosted household records, AI/MCP tokens, and security.',
  });

  return (
    <div className="min-h-screen bg-theme-gradient tool-pattern-bg">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/">
              <Button variant="ghost" size="icon" className="rounded-full" aria-label="Back to Home">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div className="flex items-center gap-2">
              <Home className="h-6 w-6 text-primary" />
              <span className="font-bold text-xl text-theme-heading">Cypher Log</span>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Page Title */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/15 mb-4">
            <HelpCircle className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Frequently Asked Questions
          </h1>
          <p className="text-muted-foreground">
            How Cypher Log works, where your data lives, AI/MCP access, and how to stay secure
          </p>
        </div>

        {/* FAQ Section */}
        <section className="mb-12">
          <div className="flex items-center gap-2 mb-6">
            <HelpCircle className="h-5 w-5 text-primary" />
            <h2 className="text-2xl font-bold text-foreground">Common Questions</h2>
          </div>

          <div className="space-y-4">
            {FAQ_ITEMS.map((item) => (
              <Card key={item.question} className="bg-card border-border">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base text-foreground">{item.question}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{item.answer}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <Separator className="my-8" />

        {/* Security Section */}
        <section className="mb-12">
          <div className="flex items-center gap-2 mb-6">
            <KeyRound className="h-5 w-5 text-primary" />
            <h2 className="text-2xl font-bold text-foreground">{AUTH_SECURITY.title}</h2>
          </div>
          <p className="text-muted-foreground mb-6">{AUTH_SECURITY.description}</p>

          <div className="grid md:grid-cols-2 gap-4 mb-6">
            {AUTH_SECURITY.methods.map((method) => {
              const Icon = method.icon;
              const isPrimary = method.tone === 'primary';
              return (
                <Card
                  key={method.name}
                  className={isPrimary ? 'bg-card border-primary/40' : 'bg-card border-border'}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={
                          isPrimary ? 'p-2 rounded-lg bg-primary/15' : 'p-2 rounded-lg bg-muted'
                        }
                      >
                        <Icon
                          className={
                            isPrimary ? 'h-5 w-5 text-primary' : 'h-5 w-5 text-muted-foreground'
                          }
                        />
                      </div>
                      <div>
                        <CardTitle className="text-base">{method.name}</CardTitle>
                        <Badge variant={isPrimary ? 'default' : 'secondary'} className="text-xs mt-1">
                          {method.badge}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {method.points.map((point) => (
                        <li
                          key={point}
                          className="flex items-start gap-2 text-sm text-muted-foreground"
                        >
                          <span
                            className={
                              isPrimary
                                ? 'w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 bg-primary'
                                : 'w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 bg-muted-foreground'
                            }
                          />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" />
                Security Recommendations
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="grid sm:grid-cols-2 gap-2">
                {AUTH_SECURITY.recommendations.map((rec) => (
                  <li key={rec} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    {rec}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </section>

        <Separator className="my-8" />

        {/* Learn More Section */}
        <section className="text-center">
          <h2 className="text-xl font-bold text-foreground mb-4">
            Learn More About Nostr Sign-In
          </h2>
          <div className="flex flex-wrap justify-center gap-3">
            <a href="https://nostr.com" target="_blank" rel="noopener noreferrer">
              <Button variant="outline">
                <ExternalLink className="h-4 w-4 mr-2" />
                nostr.com
              </Button>
            </a>
            <a
              href="https://github.com/nostr-protocol/nips"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button variant="outline">
                <ExternalLink className="h-4 w-4 mr-2" />
                NIPs Repository
              </Button>
            </a>
          </div>

          <div className="mt-8 space-y-4">
            <p className="text-sm text-muted-foreground flex items-center justify-center gap-3 flex-wrap">
              <Link to="/privacy" className="hover:text-primary transition-colors">
                Privacy Policy
              </Link>
              <span className="text-border">•</span>
              <Link to="/terms" className="hover:text-primary transition-colors">
                Terms of Use
              </Link>
              <span className="text-border">•</span>
              <Link to="/license" className="hover:text-primary transition-colors">
                MIT License
              </Link>
              <span className="text-border">•</span>
              <Link to="/" className="hover:text-primary transition-colors">
                Back to Cypher Log
              </Link>
            </p>
            <p className="text-sm text-muted-foreground">
              <a
                href="https://shakespeare.diy"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-primary transition-colors"
              >
                Vibed with Shakespeare
              </a>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

export default FAQ;
