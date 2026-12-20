import { Link } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import { 
  Home, 
  ArrowLeft, 
  CheckCircle2, 
  Shield,
  HelpCircle,
  ExternalLink,
  KeyRound,
  AlertTriangle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ThemeToggle } from '@/components/ThemeToggle';

const FAQ_ITEMS = [
  {
    question: 'Where is my data kept?',
    answer: 'On your own CypherLog server, usually the CypherLog package on your StartOS box. Your records and attachments (receipts, manuals, photos) live in one database and one folder there, and nowhere else. The web app and the Android app read and write through that server.',
  },
  {
    question: 'What can I track with Cypher Log?',
    answer: 'Your property, rooms and home features; appliances and possessions (My Stuff); vehicles (cars, boats, planes, farm equipment); maintenance schedules and what was done; companies and service providers with their work logs and invoices; warranties; pets and their vet visits; and home improvement projects with a progress diary, tasks, materials and expenses, and research notes.',
  },
  {
    question: 'How do I sign in?',
    answer: 'With your Nostr key, through a signer: a browser extension (NIP-07), a bunker (NIP-46), or Amber on Android (NIP-55). The signer signs a one-time challenge, and the server checks it against the npub on your account. Your private key never leaves the signer and is never sent to the server. Household members without Nostr can use a username and password instead.',
  },
  {
    question: 'How do I get an account?',
    answer: 'The person who runs the server makes the first account (on StartOS, with the "Create First Account" action). Everyone else is invited from the app. A key or password the server does not know gets "ask your admin for an invitation", never a new account.',
  },
  {
    question: 'Can several people share one household?',
    answer: 'Yes. A household has members with roles: owners, contributors who can add and edit records, and readers. One person can belong to more than one household and switch between them from the account menu.',
  },
  {
    question: 'Can I use Cypher Log on several devices?',
    answer: 'Yes. Sign in on each one with the same account. Changes reach your other devices within about 20 seconds while the app is open.',
  },
  {
    question: 'What happens when my phone is offline?',
    answer: 'The Android app keeps showing your last copy of your records and lets you keep editing. Your changes wait on the phone and are sent when it reconnects. If someone changed the same record meanwhile, the app shows both versions side by side and you choose which to keep; nothing is lost until you choose.',
  },
  {
    question: 'How do I back up my data?',
    answer: 'On StartOS, the system\'s own backups include CypherLog: the database, the attachments and its settings. The server also keeps a nightly copy of its database. After a restore, every device reloads its data from the server.',
  },
  {
    question: 'What address do I use?',
    answer: 'Any address StartOS gives CypherLog: https://….local on your home network, the StartTunnel address away from home, or Tor. You sign in once at each address you use. On the phone, the StartTunnel address works at home and away. Trust your server\'s root certificate on each computer and phone so the address opens without warnings.',
  },
  {
    question: 'I\'m locked out. What now?',
    answer: 'Ask whoever runs the server. On StartOS they stop CypherLog and run "Reset an Account", which signs the account out everywhere and gives a one-time link to set a new password.',
  },
  {
    question: 'What happened to my data from the old relay-based version?',
    answer: 'Before version 0.2, Cypher Log stored records as Nostr events on relays. Those events are still on your relays and are not moved to the server; enter your records again in the app.',
  },
  {
    question: 'How do I track vet visits for my pets?',
    answer: 'Add a pet in the Pets & Animals tab, then open the pet and choose "Log Vet Visit" to record the diagnosis, treatment, vaccinations, prescriptions, weight and follow-ups.',
  },
  {
    question: 'How do I track home improvement projects?',
    answer: 'Use the Projects tab to create projects with budgets and timelines. Each project has a progress diary with photos, a task list, materials and expenses (estimated and actual prices feed the budget), and research notes with documents and quotes. Link companies and contractors to keep everything together.',
  },
  {
    question: 'Can I archive items instead of deleting them?',
    answer: 'Yes. Most items (appliances, vehicles, pets, warranties, maintenance and projects) can be archived. Archived items are hidden from the main view and can be restored later.',
  },
];

const SECURITY_INFO = {
  title: 'Why Signing Apps Are More Secure Than Using Your nsec',
  description: 'Your nsec (private key) is the master key to your Nostr identity. How you handle it matters.',
  comparison: [
    {
      method: 'Signing App / Browser Extension',
      security: 'Recommended',
      icon: Shield,
      color: 'green',
      points: [
        'Your private key never leaves the signing app',
        'Each signature request requires your approval',
        'Malicious websites cannot steal your key',
        'Key is stored securely in the extension/app',
        'Works across multiple Nostr apps safely',
      ],
    },
    {
      method: 'Pasting nsec Directly',
      security: 'Less Secure',
      icon: AlertTriangle,
      color: 'amber',
      points: [
        'Website has full access to your private key',
        'Key could be logged or stolen by malicious code',
        'No approval needed for signing - automatic',
        'Key exists in browser memory (vulnerable)',
        'If site is compromised, your key is exposed',
      ],
    },
  ],
  recommendations: [
    'Use a browser extension like nos2x or Alby, or a bunker',
    'On Android, use Amber as your signing app',
    'On iOS, use a compatible Nostr signer app',
    'Never share your nsec with anyone',
    'Keep a secure backup of your nsec offline',
    'If you must use nsec login, only do so on trusted devices',
  ],
};

export function FAQ() {
  useSeoMeta({
    title: 'FAQ - Cypher Log',
    description: 'Frequently asked questions about Cypher Log, your self-hosted household records.',
  });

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
      <main className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Page Title */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-sky-200 dark:bg-sky-800 mb-4">
            <HelpCircle className="h-8 w-8 text-sky-600 dark:text-sky-300" />
          </div>
          <h1 className="text-3xl font-bold text-slate-800 dark:text-slate-100 mb-2">
            Frequently Asked Questions
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            How Cypher Log works, where your data lives and how to sign in
          </p>
        </div>

        {/* FAQ Section */}
        <section className="mb-12">
          <div className="flex items-center gap-2 mb-6">
            <HelpCircle className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              Common Questions
            </h2>
          </div>

          <div className="space-y-4">
            {FAQ_ITEMS.map((item, index) => (
              <Card key={index} className="bg-white dark:bg-slate-800 border-sky-200 dark:border-slate-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base text-slate-800 dark:text-slate-100">
                    {item.question}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {item.answer}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <Separator className="my-8" />

        {/* Security Section */}
        <section className="mb-12">
          <div className="flex items-center gap-2 mb-6">
            <KeyRound className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              {SECURITY_INFO.title}
            </h2>
          </div>
          <p className="text-slate-600 dark:text-slate-400 mb-6">
            {SECURITY_INFO.description}
          </p>

          <div className="grid md:grid-cols-2 gap-4 mb-6">
            {SECURITY_INFO.comparison.map((method) => {
              const Icon = method.icon;
              const isSecure = method.color === 'green';
              return (
                <Card 
                  key={method.method} 
                  className={`bg-white dark:bg-slate-800 ${
                    isSecure 
                      ? 'border-green-300 dark:border-green-800' 
                      : 'border-amber-300 dark:border-amber-800'
                  }`}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        isSecure 
                          ? 'bg-green-100 dark:bg-green-900' 
                          : 'bg-amber-100 dark:bg-amber-900'
                      }`}>
                        <Icon className={`h-5 w-5 ${
                          isSecure 
                            ? 'text-green-600 dark:text-green-400' 
                            : 'text-amber-600 dark:text-amber-400'
                        }`} />
                      </div>
                      <div>
                        <CardTitle className="text-base">{method.method}</CardTitle>
                        <Badge 
                          variant="outline" 
                          className={`text-xs ${
                            isSecure 
                              ? 'border-green-300 text-green-700 dark:border-green-700 dark:text-green-400' 
                              : 'border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {method.security}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {method.points.map((point, index) => (
                        <li key={index} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
                          <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${
                            isSecure ? 'bg-green-500' : 'bg-amber-500'
                          }`} />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card className="bg-sky-50 dark:bg-slate-800 border-sky-200 dark:border-slate-700">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Shield className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                Security Recommendations
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="grid sm:grid-cols-2 gap-2">
                {SECURITY_INFO.recommendations.map((rec, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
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
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-4">
            Learn More About Nostr Sign-in
          </h2>
          <div className="flex flex-wrap justify-center gap-3">
            <a 
              href="https://nostr.com" 
              target="_blank" 
              rel="noopener noreferrer"
            >
              <Button variant="outline" className="border-sky-300 hover:bg-sky-50 dark:border-sky-700 dark:hover:bg-sky-900">
                <ExternalLink className="h-4 w-4 mr-2" />
                nostr.com
              </Button>
            </a>
            <a 
              href="https://github.com/nostr-protocol/nips" 
              target="_blank" 
              rel="noopener noreferrer"
            >
              <Button variant="outline" className="border-sky-300 hover:bg-sky-50 dark:border-sky-700 dark:hover:bg-sky-900">
                <ExternalLink className="h-4 w-4 mr-2" />
                NIPs Repository
              </Button>
            </a>
          </div>

          <div className="mt-8 space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400 flex items-center justify-center gap-3 flex-wrap">
              <Link to="/privacy" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
                Privacy Policy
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
        </section>
      </main>
    </div>
  );
}

export default FAQ;
