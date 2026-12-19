# Bounan Player

Experimental Telegram Mini App in the Bounan.Bot monorepo. The first milestone validates Telegram Post Widget playback
and tgcloud RPC with public posts that the tester has permission to use. This is not the production library yet.

## Development

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm exec vitest run --project player --coverage.enabled=false
pnpm lint
```

No additional runtime or package dependencies. The tgcloud runtime uses JavaScript ES modules and the platform-provided
`sdk`; the browser uses the official Telegram Mini Apps SDK. Do not add Node/AWS SDK dependencies to tgcloud modules.

## Test deployment

**Use a separate test bot.** Telegram Serverless manages the bot's webhook. Do not enable it for the existing production
bot, run webhook sync, or perform an automatic deployment until a migration plan has been verified.

1. Create a test bot, enable Serverless in BotFather and obtain a CLI access token.
2. From `packages/player`, run the following commands (CLI pinned to the documented release).
3. Set the generated HTTPS address as the test bot's Mini App URL in BotFather.
4. Open the Mini App and paste a public post containing an authorized test video.

```sh
pnpm dlx @tgcloud/cli@0.3.0 login
pnpm dlx @tgcloud/cli@0.3.0 status
pnpm dlx @tgcloud/cli@0.3.0 run endpoints/resolvePost '{"link":"https://t.me/test_group/123"}' --ctx '{"initData":{"user":{"id":1}}}'
pnpm dlx @tgcloud/cli@0.3.0 push
```

The CLI's local state and credentials must not be committed. No AWS secrets or URLs are sent to the frontend.
There are no update handlers, database migrations or production deployment workflows in this preview.

### Acceptance checklist

- [ ] A typical full-length video plays, seeks and enters fullscreen in Android, iOS and Desktop Mini Apps.
- [ ] A video from a public forum topic embeds using the message ID (topic URL remains the fallback).
- [ ] Invalid or private references are rejected; unavailable widgets have a usable original-post link.
- [ ] Actual Telegram SDK RPC succeeds; requests without valid init data are rejected by the platform.
- [ ] The production Bot webhook remains unchanged.

## Next milestone: application API

Keep the AWS Bot and the Mini App in this repository with independent runtime/deployment boundaries.
Reuse existing Bot application clients and DynamoDB tables. Do not create a duplicate catalog or Telegram SQLite database.

```text
Mini App -> tgcloud endpoints -> authenticated Bot application API -> existing Bot/AniMan/Loan APIs
         -> Telegram Post Widget (public, authorized media)
```

Proposed operations: search titles, read registered dubs, list published episodes, resolve a published episode.
Use a read-only AniMan lookup: the current get-anime handler can register missing episodes, increase priority and emit SNS.
Never call it on passive browsing or polling. A future explicit download request is a separate write operation.

The production API must validate the authenticated server-to-server request, use the verified Telegram user ID from
the endpoint context, enforce Bot user status (including suspended users), and return only safe display fields
and published message references. Do not return source channel IDs, signed provider links or credentials.
Do not accept arbitrary upstream URLs from the browser. Confirm tgcloud secret provisioning and HTTP authentication
before exposing any AWS endpoint. Fetch current publishing details because Publisher reorderEpisodes can change IDs.
Public embeds are not an access control mechanism. Private posts require a different authorized playback path.

This milestone deliberately does not modify the existing AWS stack, webhook, Bot keyboards, or AniMan.
The preview tests public posts only and is not a replacement for the production Bot's authorization checks.

## References

- https://core.telegram.org/bots/serverless/
- https://core.telegram.org/widgets/post
