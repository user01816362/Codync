# Codync setup

Based on [leepokai/Codync](https://github.com/leepokai/Codync), this version works without an account by default, with optional account and hosted-computer features.

## What changed

| Area | Change |
|---|---|
| Host pairing | Direct pairing (LAN, Tailscale or Cloudflare Tunnel) and a configured private relay support phones without an account. The computer asks before allowing a new phone; the hosted Codync relay still requires account proof. |
| Host telemetry | Off, always. The settings switch and `codync-host analytics on` cannot turn it back on. |
| Codync account UI | Optional on iPhone, Android and desktop. Continue without an account is the primary onboarding action; sign in later from the account menu. |
| iPhone analytics | Usage analytics and crash reporting have been removed from the iPhone app. |
| Host cloud | The built-in account relay is off until explicitly enabled. Explicit custom/private relay addresses continue working independently. |
| Remote access | Wi-Fi, Tailscale and a named Cloudflare Tunnel are available without a Codync account. Cloudflare exposes only the phone channel and a minimal health check. |
| App configs | Public upstream account configuration is bundled. Phone SDKs initialize only after an explicit sign-in choice; first launch and accountless onboarding do not initialize them. |
| iPhone / Android | Signed-out QR pairing works without an account certificate. Wi-Fi, Tailscale, Cloudflare Tunnel and configured private relays remain available. |
| CI | [Build workflow](.github/workflows/build.yml) builds an unsigned Apple Silicon macOS app on every push to `main`; the standalone `.github/workflows/ios-ipa.yml` builds an unsigned iPhone IPA. |

## Optional accounts and hosted computers

Sign-in enables the upstream account address book, approved device access and hosted Cloud
computer controls. Creating a hosted computer remains an explicit action. The provider bills
your account, and the Codync account service holds encrypted provider and vault keys; see
[privacy](web/content/docs/privacy.mdx). No service is deployed by installing this app.

Continue without an account keeps direct pairing and remote direct routes. An account choice
belongs to this app; it does not delete a hosted computer or revoke other devices. A computer's
relay remains controlled separately in its connection settings. Existing private-relay
configuration is preserved. Telemetry remains off on the host, desktop and Android; iPhone
analytics/crash reporting remain removed. The support invitation stays disabled.

## Chat and agent features added in this version

- Bounded structured reports: expandable sections, comparisons, timelines, bar charts,
  text-answer forms and source links, with a text fallback for the terminal and older clients.
- Explicit streamed replies and direct ACP image snapshots in supported own-chat turns.
- Offline code highlighting, Mermaid and math previews; readable Markdown/file previews.
- Collaboration visibility controls, bounded mention handoffs and delivery/read-status tools.
- Desktop selected-text quotes with author and source-message context in the reply bar.

See the [coverage audit](docs/features/rich-agent-responses.md) for limits and platform gaps.
Phone message, collaboration and saved-file selections retain reply metadata; image generation depends on the provider,
and seen acknowledgements do not prove comprehension. Real-device and accessibility checks
remain outstanding. **Hidden collaboration activity changes presentation, not bot execution.**

## Download and run the macOS app

1. Open **Releases** and download `codync-macos.zip` (or `codync-macos.dmg`) from the newest
   release. Releases use normal version tags such as `v2.41.1`. Later builds at the same version remain available in GitHub Actions artifacts.
2. Unzip it, then move `Codync.app` to `/Applications`.
3. The app is ad-hoc signed, not notarized. Clear the download quarantine once:

   ```sh
   xattr -dr com.apple.quarantine /Applications/Codync.app
   open /Applications/Codync.app
   ```

   If macOS still refuses the first launch, right-click the app → **Open**.

Requires an Apple Silicon Mac (arm64 only).

A successful Build publishes a normal `v<version>` release when that version has no
existing release or conflicting tag. Existing releases and tags are preserved: later builds
of the same version are available in Actions artifacts. The following iOS workflow attaches
the IPA only when the release points to the exact same commit. A successful iOS package
check in Build validates compilation; the separate iOS IPA workflow creates the installable
package, which still requires re-signing.

## Download the unsigned iPhone IPA

The standalone **iOS IPA (unsigned)** workflow runs after the macOS build succeeds and
attaches `codync-ios-unsigned.ipa` and its `.sha256` only to a release for that exact commit.
Otherwise download them from the workflow artifacts. It can also
be dispatched by hand from the Actions tab. It is built with `CODE_SIGNING_ALLOWED=NO`: no Apple
account, provisioning profile, Xcode Cloud or App Store Connect is used.

iOS will not install it as-is. Re-sign it with your own Apple ID or team (Sideloadly, AltStore,
Xcode), then install it. A free Apple ID may not cover the app group, push and Live Activity
entitlements this app uses; a paid developer team's profile does. Without re-signing it only
works on a jailbroken device or with TrollStore.

## What still needs a server

- Push notifications while the app is closed (APNs/FCM need a server).
- The address book ("find my computers"), short pairing codes and cloud assistants.
- Relay/TURN remote screen across networks: use LAN or Tailscale instead.
- Signed iPhone and Android builds: the CI IPA is unsigned; sign it yourself with your own identity.

## Upstream sync

Merge upstream `main` into this repository; do not use GitHub's **Discard commits** option.
Keep our commits and resolve overlapping changes explicitly. New upstream versions
are adopted during that merge. CI remains Apple-only, and iPhone analytics stay removed.

The 2.55.0 sync adds workflow automation, independent group reply threads, per-thread
model and folder choices, and access rules for connected apps and assistants. Local pairing
and private remote routes still work without signing in. Schema 15 reconciles the earlier
cleared-chat migrations with upstream workflow tables by checking their actual layout,
so an existing schema-10 installation receives the new tables without dropping chat data.

The 2.56.0 sync adds agent recovery across host restarts, mid-thread agent and login-profile
changes, thread context rings, unified notification dots, and controls for work waiting near
a usage limit. It also fixes queued routine webhooks and registry connector tokens.

Version 2.41.1 reconciles two independent schema-8 migrations: upstream's signed-out-device
field and our cleared-chat tracking. Schema 9 checks for both additions, preserves
existing paired devices and chat clear marks, and handles databases from either repository.

## Updates

The ad-hoc macOS app checks releases from `user01816362/Codync`, when a newer app version is published. Settings → Updates and the menu bar offer a direct DMG
download when one is available. Automatic checks can be turned off.

These builds cannot use Electron's signed macOS installer. Replace the app in Applications
after downloading; automatic installation requires a consistent signing identity and a signed
update feed. The automatic-install setting is hidden for these packages. The iPhone IPA still
requires re-signing and installation with your sideloading tool.

Install a new build manually once to get this checker: existing installed apps cannot
acquire the fix through their broken updater. CI embeds its build ID before ad-hoc signing,
and publishes normal `v<version>` release tags without changing the app's version. Existing
tags and releases are preserved; later same-version builds stay in Actions artifacts.
Electron packaging also points at this repository, so a future signed feed cannot select upstream.

References: [Electron autoUpdater](https://www.electronjs.org/docs/latest/api/auto-updater),
[electron-builder auto updates](https://www.electron.build/v26/docs/features/auto-update/).
