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

## The sign-in address

CypherLog accepts sign-ins at one address, so a sign-in made at one address can't be used at
another. By default that's a public domain if you've added one, otherwise this server's
`https://….local` address. If you open CypherLog somewhere else (for example over StartTunnel),
run **Choose Sign-in Address** and pick that address. The service restarts.

[Trust this server's root certificate](https://docs.start9.com/user-manual/trust-ca.html) on
each computer and phone, so the `https://` address opens without warnings.

## Android app

At first run the app asks for the server's address. Enter the sign-in address above, exactly
(it starts with `https://`). Edits made while the phone is away from home are sent when it
reconnects; if someone changed the same record meanwhile, the app shows both versions and you
pick.

## Locked out

Stop the service and run **Reset an Account**. It signs that account out everywhere and gives a
one-time link to set a new password. Start the service and open the link within 24 hours.

## Backups

StartOS backups carry everything: the database, attachments and settings. After a restore,
every device reloads its data from the server.

## Coming from 0.1.x

0.1.x kept records on your Nostr relay. Those records stay on the relay and are not moved; enter
them again in the app. Haven and Nostr RS Relay are no longer needed by CypherLog.
