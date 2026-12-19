# CypherLog

Household records — appliances, vehicles, maintenance, warranties, subscriptions, pets, and projects — synced over Nostr with the same key you already use.

## What this package does

- Serves the CypherLog website on your StartOS server, next to FiatLife, ERV, and NoMoXcel.
- When **Haven** or **Nostr RS Relay** is installed, adds that relay’s secure LAN address (`wss://…local`) so this browser talks to the same relay as your other apps.
- Leaves your Nostr key in the browser (extension, bunker, or an in-app login). The server only serves the site.

## What this package does not do

- It does not run a relay. Install **Haven** (preferred — it also stores files) or **Nostr RS Relay**.
- It does not store your nsec. FiatLife and ERV keep an encrypted key on the server; CypherLog does not.
- It does not mark the local relay as private. Events stay encrypted. Private mode stores plaintext and is still a manual setting.

## Setup

1. Install **Haven** or **Nostr RS Relay** and add your pubkey to its allowlist.
2. Open the **Web UI** from this service.
3. [Trust this server’s root CA](https://docs.start9.com/user-manual/trust-ca.html) in your browser so `wss://….local` can connect.
4. Sign in with the same Nostr key you use on your other devices.

The internal address `ws://….startos` is only for containers on the server. The browser uses the LAN `wss://` address from `/startos.json`.
