import { Link } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  KeyRound,
  Lock,
  Shield,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Logo } from '@/components/Logo';
import { AppFooter } from '@/components/AppFooter';

const FAQ_ITEMS = [
  {
    question: 'Where is my data kept?',
    answer:
      'On your own CypherLog server, usually the CypherLog package on your StartOS box. Your records and attachments (receipts, manuals, photos) live in one database and one folder there, and nowhere else. The web app and the Android app read and write directly through that server.',
  },
  {
    question: 'What can I track with CypherLog?',
    answer:
      'Your property and home essentials (shutoff locations, Wi-Fi details, emergency contacts), rooms and home features; appliances and possessions (My Stuff); vehicles (cars, boats, planes, farm equipment) with mileage and hours tracking; maintenance schedules and completion logs; utility bills and meter readings (electric, gas, water, propane, solar) with usage trends; companies and service providers with work logs and invoices; warranties; pets and vet visits; and home improvement projects with a progress diary, tasks, materials, expenses, and research notes.',
  },
  {
    question: 'How does the Needs Attention dashboard work?',
    answer:
      'The Home tab surfaces overdue and upcoming items across home and vehicle maintenance (including usage-based mileage or engine-hours reminders), expiring warranties, vehicle registrations, pet vet follow-ups, and project tasks or deadlines. You can log routine completions with one tap right from the queue.',
  },
  {
    question: 'How do notifications and reminders work?',
    answer:
      'CypherLog offers two independent options: on the Android app, open Menu → Daily Reminders (or Settings → Reminders) for an on-device daily digest at your chosen time with a configurable lookahead window. It tries a quick server check when reachable and falls back automatically to your offline cache so you do not need an always-on VPN. For server-side alerts across any device, open Household & Server → Alerts to configure Email, Shoutrrr (Telegram, Discord, Pushover, Slack, ntfy, Gotify), Webhook, or Nostr DM channels — those alerts use generic reminder text so private record details never leave your server.',
  },
  {
    question: 'Can I connect an AI assistant (MCP) to CypherLog?',
    answer:
      'Yes. Your CypherLog server includes an MCP endpoint at /mcp. Open Household & Server → Tokens & AI to create an MCP token and copy a ready-to-use JSON configuration for clients like Claude or Cursor. MCP assistants can search and read your household records and propose new records or edits as Drafts in your approval inbox — nothing changes until you approve it. For scripts that need direct writes, create a Personal API token instead.',
  },
  {
    question: 'How do I share home & pet info with a house sitter?',
    answer:
      'From the Property Profile card on the Home tab (or the hamburger menu), open the House & Pet Sitter Sheet at /quick-reference. You can store shutoff locations, breaker panel notes, Wi-Fi details, trash schedule, emergency contacts, and pet care info, choose what to include (such as hiding or showing the Wi-Fi password), and print/save as PDF or copy plain text.',
  },
  {
    question: 'How do I search across everything quickly?',
    answer:
      'Use the search button in the header or press Cmd+K (Ctrl+K on Windows/Linux) to search across appliances, rooms, vehicles, maintenance schedules, utility bills, warranties, companies, pets, vet visits, projects, and tasks. You can also toggle archived records and jump straight to Quick Actions to add new items.',
  },
  {
    question: 'How do I sign in?',
    answer:
      'Sign in with a username and password, or optionally with a Nostr signer (browser extension, remote bunker, or Amber on Android). When using a Nostr signer, you sign a one-time challenge — your private key never leaves the signer and is never sent to or pasted into CypherLog.',
  },
  {
    question: 'How do I get an account?',
    answer:
      'The person who runs the server creates the first admin account (on StartOS, with the "Create First Account" action). Everyone else is invited from Household & Server → Members. Unknown accounts are never created automatically.',
  },
  {
    question: 'Can several people share one household?',
    answer:
      'Yes. A household supports owners, contributors who can add and edit records, and readers. One account can belong to more than one household and switch between them from the account menu.',
  },
  {
    question: 'Can I use CypherLog on several devices?',
    answer:
      'Yes. Sign in on each device with the same account. Changes sync automatically while the app is open, and you can review or revoke remembered browsers and sessions under Household & Server → Account.',
  },
  {
    question: 'What happens when my phone is offline?',
    answer:
      'The Android app keeps an offline copy of your records and lets you keep editing without a connection. Your changes wait on the phone and sync when you reconnect. Cached records and unsent edits stay on the phone if you change the server address (for example, from a .local address to StartTunnel), and signing in as a different account asks before dropping unsent edits. If someone else changed the same record meanwhile, the app shows both versions side by side so you choose which to keep; nothing is lost until you choose.',
  },
  {
    question: 'How is my data protected on Android?',
    answer:
      'The Android app keeps its local cache, session token, and unsent offline edits inside an AES-256-GCM encrypted-at-rest vault. Under Settings → Security you can turn on an optional PIN or biometric app lock and configure lock timeout and screen privacy. Camera access is requested only when scanning your StartOS server address QR code, and decoding runs locally on the device with ZXing and no telemetry.',
  },
  {
    question: 'How do I back up my data?',
    answer:
      "On StartOS, the system's own backups include CypherLog: the database, attachments, and settings. The server also keeps a nightly copy of its database. After a restore, every device automatically resyncs from the server.",
  },
  {
    question: 'What address do I use?',
    answer:
      "Any reachable address configured on your server: your home network .local address, a VPN or StartTunnel address away from home, or a custom domain. Trust your server's root certificate on each computer and phone so the address opens cleanly over HTTPS without warnings.",
  },
  {
    question: "I'm locked out. What now?",
    answer:
      'Ask whoever runs the server. On StartOS they can stop CypherLog and run "Reset an Account", which signs the account out everywhere and provides a one-time link to set a new password. If you verified a recovery email and enabled email resets under Household & Server → Account, you can also request a reset link.',
  },
  {
    question: 'How do I track vet visits for my pets?',
    answer:
      'Add a pet in the Pets & Animals tab, then open the pet and choose "Log Vet Visit" to record the diagnosis, treatment, vaccinations, prescriptions, weight, and follow-up date.',
  },
  {
    question: 'How do I track home improvement projects?',
    answer:
      'Use the Projects tab to create projects with budgets and target dates. Each project includes a progress diary with photos, a task list, materials and expenses (estimated and actual prices roll up into the budget), and research notes with documents and quotes.',
  },
  {
    question: 'Can I see what I paid a company or for a project?',
    answer:
      "Yes, if you use FiatLife on the same server. Link a payment to a company or project in FiatLife, and it shows on that page here, with what is left of the project's budget. You can add a receipt to each payment; receipts are kept only in CypherLog. Each person connects the two apps once, in both, under Settings → Connected apps.",
  },
  {
    question: 'Can I archive items instead of deleting them?',
    answer:
      'Yes. Most records (appliances, vehicles, pets, warranties, maintenance, utility bills, and projects) can be archived. Archived items stay hidden from the main views and can be included in global search (Cmd+K) or restored later.',
  },
];

const AUTH_SECURITY = {
  title: 'Sign-In Methods & Security',
  description:
    'Choose the sign-in method that fits each member of your household. CypherLog never asks you to paste a private key into the app.',
  methods: [
    {
      name: 'Username & Password',
      badge: 'Simple & familiar',
      icon: Lock,
      points: [
        'Works on every browser and phone with no extra tools',
        'Passwords are stored as salted Argon2id hashes on your server',
        'Optional verified recovery email for password reset links',
        'Usable to verify sensitive step-up account changes',
      ],
    },
    {
      name: 'Nostr Signer (Optional)',
      badge: 'Hardware / app key',
      icon: Shield,
      points: [
        'Sign in using a browser extension, remote bunker, or Amber on Android',
        'Your private key never leaves your signer or touches the server',
        'Records belong to your account — losing a key never loses server records (your Nostr identity outside our apps can’t be recovered)',
        'Link or remove multiple keys under Household & Server → Account',
      ],
    },
  ],
  recommendations: [
    'Use a strong, unique password or keep your signer app and key backup safe',
    'Never paste a private key into any website or browser form',
    'Sensitive changes (roles, passwords, keys, recovery email) require step-up verification',
    'Prefer MCP tokens (read + draft) over direct-write API tokens for AI assistants',
    'Set expirations on API/MCP tokens and revoke unused tokens or devices promptly',
    'Keep your server backups up to date and protected',
  ],
};

export function FAQ() {
  useSeoMeta({
    title: 'FAQ - CypherLog',
    description:
      'Frequently asked questions about CypherLog, your self-hosted household records, reminders, AI/MCP tokens, and security.',
  });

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
      <main className="flex-1 container mx-auto px-4 py-8 max-w-4xl">
        {/* Page Title */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/15 mb-4">
            <HelpCircle className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Frequently Asked Questions
          </h1>
          <p className="text-muted-foreground">
            How CypherLog works, where your data lives, reminders, AI/MCP access, and security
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
                  <p className="text-sm text-muted-foreground leading-relaxed">{item.answer}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <Separator className="my-8" />

        {/* Security Section */}
        <section>
          <div className="flex items-center gap-2 mb-6">
            <KeyRound className="h-5 w-5 text-primary" />
            <h2 className="text-2xl font-bold text-foreground">{AUTH_SECURITY.title}</h2>
          </div>
          <p className="text-muted-foreground mb-6">{AUTH_SECURITY.description}</p>

          <div className="grid md:grid-cols-2 gap-4 mb-6">
            {AUTH_SECURITY.methods.map((method) => {
              const Icon = method.icon;
              return (
                <Card key={method.name} className="bg-card border-border">
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-primary/15">
                        <Icon className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-base">{method.name}</CardTitle>
                        <Badge variant="secondary" className="text-xs mt-1">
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
                          <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 bg-primary" />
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
      </main>

      <AppFooter />
    </div>
  );
}

export default FAQ;
