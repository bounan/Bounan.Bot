# Bounan Player

Telegram-hosted Mini App in the Bounan.Bot monorepo. The AWS Bot remains the application facade and
AniMan remains the owner of publishing details. Only public posts that the user has permission to view
are supported; the player does not download or proxy video.

## Architecture

```text
Mini App -> Telegram Serverless RPC -> Bot API /player -> existing Users and Library tables
                                                      -> Shikimori (existing search client)
                                                      -> AniMan PlayerRead Lambda -> existing Videos table
Mini App -> Telegram Post Widget (public video, no video traffic through AWS)
Optional webhook relay: Telegram Cloud handlers -> /player/relay -> FIFO queue -> worker -> AWS webhook Lambda
```

No new database, static catalog, S3, or CDN. Telegram KV stores only one bridge configuration record,
and cache stores short-lived per-user rate counters. AWS stores the bridge token as a String in the existing
deploy configuration and includes it in the runtime configuration when the player is enabled.
The API returns only public post references and display metadata. It refuses unknown or suspended users;
users must have started the Bot. The verified tgcloud user ID overrides any user ID supplied by the browser.
Public posts themselves are not private or protected by this authorization.

## Local checks

```sh
pnpm install --frozen-lockfile
pnpm run textgen
pnpm exec vitest run --project player --coverage.enabled=false
pnpm exec vitest run --project app packages/app/src/handlers/on-player --coverage.enabled=false
pnpm run typecheck
pnpm run lint
pnpm run knip
```

No new dependencies. Telegram Cloud uses platform-provided SDK modules. The AWS player API uses standard
Node.js Lambda for the timing-safe secret comparison; other handlers retain the existing LLRT runtime.

## Production deployment (manual opt-in)

The project owner can test directly against production. The following steps deliberately do not execute automatically
from a branch push. Record the current webhook URL before enabling Serverless; it may replace the AWS webhook.

1. Review and deploy AniMan branch `feature/player-read-api` in the same AWS account and region as the Bot
   (production workflow uses `eu-north-1`). Its stack exports `bounan:PlayerReadFunctionName`.
   The new function has read-only DynamoDB permissions and does not invoke downloads or publish SNS events.
2. Generate a random 32-byte token (64 lowercase hex characters) with `openssl rand -hex 32`.
   Store it as an SSM String named `/bounan/bot/deploy-config/playerBridgeToken`, following the existing
   deploy configuration. Keep it out of git, frontend assets, logs, and CDK outputs. Anyone with access to
   the SSM configuration or Telegram bridge KV can read the token.
3. Set the `ENABLE_PLAYER` variable to `true` in the GitHub `production` environment before deploying.
   The release workflow passes this value to CDK on every production release. Keep it enabled while the
   player or relay is in use. Deploy the Bot with the same context (after dependency install and textgen):

```sh
pnpm --filter infra cdk:diff -c enablePlayer=true
pnpm --filter infra cdk:deploy -c enablePlayer=true --require-approval broadening
```

Review the diff before approving. Record the `PlayerApiUrl` output (ends with `/player`).
The new routes are authenticated with the bridge secret. The existing root webhook route is unchanged.
Disabling `ENABLE_PLAYER` removes the routes and queue. Drain the queue and restore the original webhook
before disabling it.

4. In BotFather, enable Serverless for the production bot and obtain the separate CLI access token.
   Save the current AWS webhook URL first (Bot API getWebhookInfo). Do not share either token in chat or git.
   From `packages/player`:

```sh
pnpm dlx @tgcloud/cli@0.3.0 login
pnpm dlx @tgcloud/cli@0.3.0 fetch
pnpm dlx @tgcloud/cli@0.3.0 status
pnpm dlx @tgcloud/cli@0.3.0 webhook
```

5. Provision the bridge via the local task without deploying that task. It writes one KV record and returns no secret.
   Use a local shell without tracing or command logging. Substitute the actual values securely; command arguments may
   briefly be visible to local processes. Do not copy secret-bearing commands into CI logs or issue comments.

```sh
# Set PLAYER_API_URL and PLAYER_BRIDGE_SECRET in your local shell from the deploy configuration.
pnpm dlx @tgcloud/cli@0.3.0 run tasks/configureBridge "$(node -e 'process.stdout.write(JSON.stringify({url:process.env.PLAYER_API_URL,secret:process.env.PLAYER_BRIDGE_SECRET}))')"
unset PLAYER_BRIDGE_SECRET
```

6. Deploy only the intended modules and static files. Targeted pushes do not delete existing cloud modules:

```sh
pnpm dlx @tgcloud/cli@0.3.0 push lib/ endpoints/ public/
pnpm dlx @tgcloud/cli@0.3.0 webhook
```

Set the resulting tgcloud HTTPS address as the Mini App URL in BotFather. Verify whether the original AWS
webhook still works. If it does, leave it in place. If Telegram Serverless takes over the webhook, deploy the
relay modules first, then explicitly synchronize the webhook:

```sh
pnpm dlx @tgcloud/cli@0.3.0 push handlers/
pnpm dlx @tgcloud/cli@0.3.0 webhook sync
pnpm dlx @tgcloud/cli@0.3.0 webhook
```

The relay authorizes requests at API Gateway and queues updates independently of catalog requests.
The worker forwards queued updates to the existing AWS webhook Lambda. FIFO deduplication uses the Telegram
update ID within the SQS five-minute deduplication window. Monitor the dead-letter queue for failed deliveries.
Delivery can repeat after the deduplication window or an uncertain worker invocation outcome.
This retains the Bot's existing message, callback-query and inline-query handling. Do not use
`--drop-pending` or `--force`. The AWS webhook currently returns HTTP 202 even if its internal processing
fails; the relay cannot infer successful processing from the response, and exactly-once delivery is not guaranteed.

## Production smoke test and rollback

- Existing bot /start, search, inline queries, callback buttons and video notifications work.
- Mini App can search a title, choose a registered dub, list published episodes, and open an episode.
- Try a representative full-length video and a forum topic on Android, iOS and Desktop.
- The original-post fallback works if playback is not available.
- Suspended and unknown users are denied; no source-channel IDs, bridge secret or AWS URLs are in browser responses.
- Selecting an episode after a Publisher reorder re-resolves its current message ID.

If the bot stops handling updates, restore the saved AWS webhook via the Bot API `setWebhook` using the existing
bot token, without dropping pending updates. Disable Serverless webhook management in BotFather if necessary.
Confirm `getWebhookInfo` points to AWS and check /start before doing anything else. The exact coexistence/rollback
behavior of the production BotFather account must be verified by the owner; do not assume tgcloud will preserve
an externally managed webhook. No data migration is needed. If desired, remove the Mini App URL in BotFather.
The existing webhook's direct public route predates this feature and should be hardened separately.

## References

- https://core.telegram.org/bots/serverless/
- https://core.telegram.org/widgets/post
