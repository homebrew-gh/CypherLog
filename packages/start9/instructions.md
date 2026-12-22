# CypherLog

Your household records (property, rooms, appliances, vehicles, maintenance, warranties, service
providers, pets and projects) kept on your own StartOS server.

## First run

1. Before starting the service, run the **Create First Account** action. Choose a username and
   either your **npub** (to sign in with your Nostr key) or **A password** (the action shows it
   once). It also creates your first household.
2. Start the service and open the **Web UI**.
3. Sign in. With a Nostr key, use a browser extension, a bunker (NIP-46), or Amber on Android.
4. Invite the rest of your household from the app's account menu.

## Addresses

CypherLog works at every address StartOS gives its Web UI: the `https://….local` address at
home, the StartTunnel address away from home, Tor. A sign-in is kept per address, so you sign in
once at each address you use. **Choose Link Address** only picks which address goes into
invitation and password-reset links.

[Trust this server's root certificate](https://docs.start9.com/user-manual/trust-ca.html) on
each computer and phone, so the `https://` address opens without warnings.

## Android app

At first run the app asks for the server's address. Enter the one that reaches your server from
wherever the phone is: the StartTunnel address works at home and away; the `.local` address only
on your home Wi-Fi. Edits made while the phone is away from home are sent when it
reconnects; if someone changed the same record meanwhile, the app shows both versions and you
pick.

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
