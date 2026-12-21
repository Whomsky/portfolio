# Whomsky · Workshop conversations

This Worker is separate from the public Astro site. It accepts signed Discord interactions for Whomsky’s Workshop only. It doesn't connect to the Gateway, request message content, log incoming bodies or export transcripts. Normal replies happen entirely inside Discord.

## Updating the welcome panel

In Pages CMS, edit **Portfolio** for the public name, introduction, availability and English Selected work entries. Their order controls the first ten rows in Discord. Match group numbers under Experience to share platform labels. Keep names and titles within 100 characters and the total panel text within 4,000. The site build checks these limits.

Use **Whombot** for the contact prompt, button labels, logo visibility and English and German form questions and hints. All these fields are public. Keep credentials out of the editor.

Every five minutes the Worker reads the published /workshop.json feed. It edits the existing panel when content changes. Allow extra time for the Pages build and cache. If the panel was deleted, only the owner can recreate it with **/setup**. The Worker needs migration 0002 and the cron trigger in the production config.

## Before opening the server

The server, welcome channel and owner IDs are already in [wrangler.json](wrangler.json). The owner ID is also the profile linked on the site. Check that you use that account to administer the server.

1. In the [Discord Developer Portal](https://discord.com/developers/applications), create an application named **Whombot** with a bot user of the same name. Use Guild Install, with scopes `bot` and `applications.commands`. Install it on Whomsky’s Workshop. Keep privileged intents off. Don't grant Administrator.
2. Keep the existing welcome channel a standard text channel. Review the old server roles, bots and category overrides. Hide old channels from new members. Any administrator or role with Manage Threads can see private threads in channels it can access. Remove unnecessary access before taking inquiries.
3. Set effective permissions in the welcome channel as follows. Also check that server membership screening allows new visitors to finish joining.

| Permission | Visitors | Bot |
| --- | --- | --- |
| View Channel, Read Message History | Allow | Allow |
| Send Messages in Threads | Allow | Allow |
| Send Messages | Deny | Allow |
| Create Private Threads, Manage Threads | Deny | Allow |
| Create Public Threads | Deny | Not needed |
| Embed Links | Optional | Allow |

Allow the owner to view the welcome channel, manage threads and use application commands. Owner commands default to administrators and the Worker checks the exact user ID too. If needed, grant command access to that account in the server's integration settings.

## Connect Cloudflare

From this directory in PowerShell, with Node 24 installed:

```powershell
npm.cmd ci
Copy-Item -LiteralPath .dev.vars.example -Destination .dev.vars
notepad.exe .dev.vars
```

On first setup, fill in `APP_ID` and `PUBLIC_KEY` from General Information and `BOT_TOKEN` from Bot. Keep these values only in the ignored local file and Worker secrets. Never paste the token into chat or a commit. Set no unrelated environment variables in this file. If it already exists, edit it without copying over it.

```powershell
npx.cmd wrangler login
npx.cmd wrangler d1 create whomsky-workshop --jurisdiction eu --update-config=false
```

Copy [wrangler.json](wrangler.json) to the ignored file `wrangler.production.json` in this directory. Replace the all-zero `database_id` in that copy with the returned UUID. Keep the binding named `DB`. The EU setting applies to D1, not the entire Discord and Worker request path. Keep both files in sync if you change the server or owner.

```powershell
npx.cmd wrangler d1 migrations apply whomsky-workshop --remote --config wrangler.production.json
npm.cmd run deploy
npm.cmd run register
```

Deployment runs checks, then uploads the Worker and its three secrets from `.dev.vars`. Registration upserts six guild commands. In Discord's Developer Portal, set **Interactions Endpoint URL** to the printed HTTPS Worker URL followed by `/interactions`. Save to let Discord verify its signed ping. Leave the separate Event Webhooks URL empty.

Once the site and its privacy notice are live, run **/setup** in the configured welcome channel. Running it again refreshes the same message. The website invite and profile are editable in Pages CMS. Changing the server or owner also requires changing the Worker settings and redeploying.

## How to use it

- The visitor clicks **Start a conversation** and answers one question. The shared welcome message is in English. The form and visitor acknowledgments follow the Discord client's English or German locale.
- The Worker requests a private thread with member invitations disabled. It adds the visitor and owner, then posts the question in an embed and mentions the owner. It never posts a failed submission in the welcome channel. The owner gets the initial mention subject to Discord notification settings. Set the thread's notifications to All Messages if needed.
- Visitors get one open thread and a 60-second guard between starts. When a thread is idle, Discord can archive it automatically. Start → Continue reopens such a thread. Closing explicitly locks and archives it. The original visitor can use the close button in the first message.
- In an active thread use **/close**. Use **/add** only with consent, since another member can see the entire conversation. **/remove** removes that guest but cannot override administrator or moderator privileges.
- In the welcome channel use **/reopen** with the thread ID. Enable Developer Mode and copy the channel ID from the archived thread. A newer open conversation must be closed first. **/delete** requires the ID of an already locked and archived thread, then a second confirmation. This permanently deletes the Discord thread and removes its D1 entry. No automatic deletion is scheduled.
- Use the bot controls for closing, reopening and deletion to keep the index in sync. A manually deleted thread can be reconciled by running /reopen with its old ID. If an initial post fails after membership was granted, check the thread before sending the message again.

## Privacy and testing

The Worker handles the initial text transiently and sends it to Discord. D1 holds the panel message ID, cached public panel and form settings, and conversation metadata (visitor ID, thread or pending interaction ID, creation time, status). It keeps the index while threads are archived so they can be reopened. Review stale records and delete threads when no longer needed. Archiving does not erase the conversation. Avoid enabling request-body logging or storing transcripts. Provider backup retention is separate from the live index.

Run `npm.cmd test` for simulated Discord requests in a local Workers runtime with a temporary D1 database. No accounts or tokens are needed. Run `npm.cmd run check` for TypeScript.

Before promoting the invite, test with two regular member accounts. Check that the second account cannot see the first thread even with a direct link, that a visitor cannot invite someone by mentioning them, and that a locked thread cannot be reopened by a visitor. Verify owner notification, repeat clicks, archiving, reopening and deletion with test data. If Discord refuses private threads, check the channel type and role overrides. There is no public fallback.

See [Discord threads](https://docs.discord.com/developers/topics/threads), [Discord permissions](https://docs.discord.com/developers/topics/permissions) and [Cloudflare D1](https://developers.cloudflare.com/d1/).
