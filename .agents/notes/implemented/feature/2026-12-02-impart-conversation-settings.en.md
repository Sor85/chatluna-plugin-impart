# Agent Note: Per-conversation game rules; remove default-closed groups and dashboard stats

Status: implemented

## Problem

The user asked for a 按会话设置 (per-conversation settings) switch, off by default, matching chatluna-plugin-meme-generator, so game rules can be overridden per group under conversation settings; and to remove the "new groups open by default" option and the whole dashboard stats widget.

## Decision

- Every field except `enableConversationSettings` (cooldown, ranking, value rules, success-rate bands) is conversation-level `RouteSettings`; the plugin has no process-level fields left.
- With the switch off the plugin settings show these fields for every group and no routing namespace is registered; with it on the `impart` namespace is registered under Conversation settings → Plugins, using the plugin settings as defaults. `ImpartSettings.of(session)` is read once per command and `Game` no longer holds configuration.
- The cooldown length follows the current group; the last action time stays per player across groups.
- New groups are always open; group switches only go through the start/end party commands.
- The `impart.stats` state, dashboard widget, locale files and their tests are removed; the client keeps only the success-rate table. Saved `defaultEnabled` and `dashboard` keys stay in the config but are no longer read, so startup is unaffected.

## Alternatives considered

- Only the ranking group per conversation: the user explicitly asked for all other options.
- Remove only the dashboard switch and keep the widget always on: the user chose full removal.

## Consequences

Groups can use different value rules and success rates, and the shared length and depth follow whichever group a command runs in; with different cooldown lengths a player can act sooner in the group with the shorter one. The WebUI dashboard no longer shows impart stats.
