# CypherLog

Your household records (property, rooms, appliances, vehicles, maintenance, warranties, service
providers, pets and projects) kept on your own StartOS server.

## First run

See [Get started](https://scrappletown.com/get-started) for the full guide.

1. Before starting CypherLog, run **Create First Account** and choose a username (and a household
   name). StartOS makes a password and shows both once. Leave the Nostr public key empty unless
   you already use Nostr.
2. Save both in your password manager now, in an entry named **CypherLog**. The password is shown
   only once.
3. Start CypherLog, open the **Web UI** at an `https://` address, and sign in with the saved
   username and password.
4. Make a StartOS backup (**System**, then **Backups**, and choose **Create**).
5. Optional: invite someone in **Household & Server → Members**. People who already use Nostr can
   add their key under **Household & Server → Account** after signing in.

## Addresses

CypherLog works at every address StartOS gives its Web UI: the `https://….local` address at
home, the StartTunnel address away from home, Tor. A sign-in is kept per address, so you sign in
once at each address you use. **Choose Link Address** only picks which address goes into
invitation and password-reset links.

[Trust this server's root certificate](https://docs.start9.com/start-os/trust-ca.html) on
each computer and phone, so the `https://` address opens without warnings.

## Android app

First trust the server's certificate on the phone (and turn on WireGuard if you use StartTunnel
away from home). See [the phone guide](https://scrappletown.com/start9/) for those two steps.

1. Install the **CypherLog** app.
2. In StartOS, open **CypherLog** and choose **Interfaces**.
3. Find the `https://` address marked **Private** under your StartTunnel gateway. If you don't use
   StartTunnel, find the `.local` one.
4. Click **QR** next to it and scan the code in the app. (This **CypherLog address code** is
   different from the **WireGuard code** shown in StartTunnel, which is scanned in the WireGuard
   app.)
5. Sign in with the username and password you saved.

Edits made while the phone is offline are sent when it reconnects; if someone changed the same
record meanwhile, the app shows both versions and you pick.

## With FiatLife

With FiatLife on the same server, a business or project lists the payments linked to it there. Each person connects the two once: in both apps, open **Settings**, then **Connected apps**, make a key, and paste it into the other. If either app says it doesn't know where the other is, restart it. Add a receipt to any payment listed. It is kept in CypherLog only, and seen only by you and by people FiatLife shows that payment to.

## Locked out

Stop the service and run **Reset an Account**. It signs that account out everywhere and gives a
one-time link to set a new password. Start the service and open the link within 24 hours.

## Backups

StartOS backups carry everything: the database, attachments and settings. After a restore,
every device reloads its data from the server.

## Coming from 0.1.x

0.1.x kept records on your Nostr relay. Those records stay on the relay and are not moved; enter
them again in the app. Haven and Nostr RS Relay are no longer needed by CypherLog.
