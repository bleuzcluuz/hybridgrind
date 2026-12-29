---
prev: false
next: false
title: "FAQ"
---

# Open Grind FAQ

## Most asked questions

::: details Can I get banned for using Open Grind?

**As of December 2026 there are no confirmed reports of anyone being banned for using Open Grind itself**, with tens of thousands of people using it daily. Open Grind mimics the official app down to its network fingerprint and never sends your real device ID to Grindr.

Bans reported so far usually had other causes, like breaking Grindr's rules. Still, third-party clients are against Grindr's Terms of Service, and Grindr's new SafetyKit detection could change this, so nobody can promise it stays that way.

:::

::: details Is Open Grind available on iPhone?

Yes, on iPhone with iOS 16.4 or later. Install it from AltStore PAL (EU, Brazil and Japan only) or TestFlight (unavailable), or sideload the IPA, see [Download → iOS](/guides/download#ios). There is no iPad build. To get notifications, see [Notifications → iOS](/guides/notifications#ios).

:::

::: details Why isn't the grid sorted by distance?

Update to v0.1.0-rc.3 or newer, which sorts the grid by distance. Older versions show profiles in the order Grindr sends them, with popular and boosted profiles before nearer ones.

Profiles that hide their distance stay close to where Grindr placed them.

Filtering the grid by distance is currently not possible. Follow [#150](https://git.opengrind.org/open-grind/open-grind/issues/150) for updates.

:::

::: details Why can't I message, tap or favorite some profiles ("too far away for a free Grindr account")?

Since December 2026 Grindr's servers limit free accounts to the profiles near the top of the grid. Others show without photos, and messaging, tapping or favoriting them fails. The limit depends on the position in the grid, not on kilometers, and not every account has it.

Update to v0.1.0-rc.2.1 or newer, which unlocks many of these profiles for you, except people who hide their age. If one still fails, favorite the person first and try again, or move your location or change filters so they appear higher in the grid.

See [Distant profiles](/guides/bypasses#distant-profiles)

:::

::: details Can I use two accounts at the same time?

Not in one app yet, an account switcher is planned. On Android you can install a second copy of Open Grind in Private Space (Android 15 or later) or Secure Folder (Samsung) and sign in to the other account there.

You can also use Open Grind and the official Grindr app side by side, they don't conflict.

:::

::: details Why does sending expiring photos or unsending messages fail?

Grindr limits both for free accounts on its servers. When you hit the limit, Open Grind offers a built-in bypass that briefly sets your location to Honduras. It may take a few tries.

See [Grindr API bypasses](/guides/bypasses)

:::

## Open Grind status

::: details How to download Open Grind APK?

**Follow instructions at [https://opengrind.org/download](/guides/download)**, or install it from [Google Play](https://play.google.com/store/apps/details?id=org.opengrind) or [F-Droid](https://f-droid.org/packages/org.opengrind/). Do not download apk files outside of the official pages. If you're an advanced technical user, consider [building Open Grind](https://git.opengrind.org/open-grind/open-grind/src/branch/main/BUILDING.md#build-open-grind) yourself on your computer.

:::

::: details Which system versions does Open Grind support?

- **Android:** 9 or later
- **iPhone:** iOS 16.4 or later
- **macOS:** 13 or later with the latest updates installed (Safari 16.4 or newer)
- **Windows:** x86_64 and arm64
- **Linux:** x86_64 and arm64, any distribution with WebKitGTK 4.1 (2.42 or newer)

If Open Grind says "Your system WebView is too old", install your system's updates.

:::

::: details Won't publishing on Google Play get Open Grind shut down?

Hiding the project wouldn't protect it. Open Grind is open source and anyone can mirror the code, so no store can shut it down. If it ever disappears from Google Play, you can still get it from the [download page](/guides/download), which also has newer versions, since Google often delays or rejects updates.

:::

::: details When will an "X" feature be available? When does the next update come out?

Visit [issues tracker](https://git.opengrind.org/open-grind/open-grind/issues) to search for a specific feature and track its status.

Visit [milestones](https://git.opengrind.org/open-grind/open-grind/milestones) to track progress of the next update.

Join [#announcements:opengrind.org](https://matrix.to/#/#announcements:opengrind.org) to get announcements about new releases.

Join [#dev:opengrind.org](https://matrix.to/#/#dev:opengrind.org) to follow the project development progress.

:::

::: details Can I pay to gain access to the testing phase early? Or to speed up development?

No, **Open Grind is 100% free, transparent and will always be**. No crypto, no NFTs, no merch, no paid versions, no community badges, no paid support, nothing at all. It's literally impossible to give money to Open Grind project. Anyone who claims otherwise is a scammer.

If you do intend to voluntarily donate money as a thank-you **to particular contributors**, refer to [FUNDING.md](https://git.opengrind.org/open-grind/open-grind/src/branch/main/FUNDING.md) file to find a list of donation links for each individual contributor.

Donations are optional, won't grant any privileges, and **there is no single governance entity that accepts donations on Open Grind's behalf.**

:::

::: details How many users does Open Grind have?

We genuinely have no idea, and it's a good thing: there are exactly zero trackers, analytics, data collection in the app. There is no "ping", no "install counter", nothing that reports back that you exist; Grindr can't infer that either because Open Grind strives to be stealthy and mask itself in the official app disguise.

The only indirect counters are:

1. Download count on Releases page
    - It **does not track IP address**, it's a simple integer counter that is increased each time someone sends the HTTP request to download the file. Nothing about the request is logged or stored.
2. Number of joined accounts in the official discussion venues
    - Such as number of participants in the official Matrix chat room (no limit on how many accounts a person can have or which homeservers they join from)
    - Number of registered users on git.opengrind.org (**IP addresses are not stored**)
    - Keep in mind these platforms do not collect or store any personally identifiable data about users

Open Grind has opt-in auto-updater that sends an anonymous request to git.opengrind.org. These requests are not logged or analyzed. Installs through the auto-updater (including add-on installs) are counted towards the download count on Releases pages.

Open Grind installed from F-Droid, Google Play or .deb never updates itself, and updates are managed by your package manager or app store. Open Grind on iOS doesn't update itself either.

**As of December 29th, 2026, the estimated number of users is ~200 000 based on the downloads counter.**

:::

## Open Grind features

::: details Is Open Grind similar to GrindrPlus?

**Open Grind is not affiliated with GrindrPlus.** GrindrPlus project is dead after the developers shut down all resources in May 2026. There is no support for GrindrPlus installation issues in this chat.

GrindrPlus was a modified version of Grindr application. Open Grind is a completely separate third-party client that's written from scratch. Any features from Grindr's official app have to be developed from scratch in the app, but that also means no patches are necessary to remove bloat from the official version.

Open Grind is completely free, open source and transparent: no ads, no purchases, no trackers, licensed under MIT software license. **Open Grind is not a fork.** However, many projects started from Open Grind's foundation and some are considered forks _of_ Open Grind.

:::

::: details What about other apps such as Free Grind, Regrind and GrindrX?

These are forks of Open Grind building upon its foundation. Neither are affiliated/verified/endorsed by Open Grind developers. All third-party clients put your personal sensitive information at risk. Avoid using Grindr clients that weren't audited independently, as they might contain spyware.

Open Grind is 100% transparent and has [reproducible builds](https://git.opengrind.org/open-grind/open-grind/src/branch/main/REPRODUCIBILITY.md), so each published release can be proved to have been built from a given publicly available code snapshot.

:::

::: details Is Open Grind a new platform? Is Open Grind similar to Grindr Web? What's MVP?

Grindr Web is a client application, it's what allows you to access Grindr, i.e. its interface. Open Grind is a client application too. MVP is just a version type, i.e. v0.1.0, defining bare minimum functionality for daily Grindr use.

It's not possible to run Open Grind in a web browser. The [Grindr Web Unlock](https://git.opengrind.org/open-grind/grindr-web-unlock) browser extension by Open Grind developers is retired: it stopped working in September 2026, and Grindr closes Grindr Web on January 20, 2027.

:::

::: details Does Open Grind have notifications?

Yes, instant ones on Android and iPhone. On Windows, macOS and Linux they only arrive while Open Grind is running. Turn them on in App Settings → Notifications.

See [Notifications](/guides/notifications)

:::

::: details Can I use Incognito mode or appear offline?

Incognito is a paid feature that Grindr enforces on its servers, and no bypass is known. You can turn off "Stay online while the app is open" in App Settings → Privacy, but you'll still appear online for about 10 minutes after each time you load the grid.

:::

::: details Is location spoofing possible? Can you fake your geolocation?

Yes, it's built-in. You must explicitly choose a location before you can use Open Grind. On mobile platforms you can also auto-update your location in real time using your device's GPS.

See [Location spoofing](/guides/features/location-spoofing-teleport)

:::

::: details Is it possible to bypass age verification?

**Open Grind does not implement age verification flow and does not have any means of bypassing it. There will be no attempt at integrating any logic related to age verification in the app.** If your account was locked due to age verification laws, you're advised to download the official app once and complete verification there.

If you're unable to comply with the age verification laws because you're underage, you're strongly advised against attempting to bypass it or manifesting in any public communities or forums affiliated with Open Grind.

:::

::: details Does Open Grind bypass bans?

There are no features that aim specifically at bypassing account bans in Open Grind. However, some Open Grind features indirectly assist in this, such as random device id and zero trackers to link multiple accounts to single person.

:::

::: details How to create an account?

Currently not possible. Follow [#21](https://git.opengrind.org/open-grind/open-grind/issues/21) for updates. Use the official app to create an account and then sign in to Open Grind.

:::

::: details How to sign in with Google?

See https://opengrind.org/guides/sign-in-with-google

:::

::: details How to sign in with Facebook?

See https://opengrind.org/guides/sign-in-with-facebook

:::

::: details How to sign in with a phone number?

Currently not possible. Track https://git.opengrind.org/open-grind/open-grind/issues/29 to follow updates.

:::

::: details Are there any AI features in Open Grind?

No, and likely will never be.

:::

## Open Grind development

::: details How can I help development?

- **Developers, testers, reverse engineering devs:** Get involved and [contribute code](https://git.opengrind.org/open-grind/open-grind/src/branch/main/CONTRIBUTING.md).
- **Translators:** Suggest translations and vote on them at [i18n.opengrind.org](https://i18n.opengrind.org). Sign in with your git.opengrind.org account.
- **Everyone else:** Spread the word. Share the link to Open Grind. Tell your friends about it.

:::

::: details What are the community rules for discussion chat rooms?

See [CODE_OF_CONDUCT.md](https://git.opengrind.org/open-grind/open-grind/src/branch/main/CODE_OF_CONDUCT.md)

:::

::: details Is it possible to customize colors of the UI?

Currently not possible. Follow [#230](https://git.opengrind.org/open-grind/open-grind/issues/230) for updates.

:::

## Common issues & other questions

::: details Why does signing in ask for a captcha or the reCAPTCHA helper?

Most likely the email or password is wrong: Grindr answers a wrong password and a missing captcha with the same error. Type both by hand in the official Grindr app and in Open Grind to check.

If they only work in the official app, use the [reCAPTCHA helper](/guides/recaptcha-helper) on an Android phone with Google Play services. Windows, Linux, macOS and iOS can't pass the captcha.

:::

::: details Why does Open Grind say that Grindr is blocking my requests?

Cloudflare, which protects Grindr's API, blocks requests mostly based on your IP address. Update Open Grind, switch networks (Wi-Fi or mobile data, VPN on or off) and tap "Rotate device parameters" in the alert. If the official app fails on the same network too, it's your IP address.

Report your case in [#81](https://git.opengrind.org/open-grind/open-grind/issues/81).

:::

::: details What does "The client version is deprecated" mean?

Grindr stopped accepting the app version that your Open Grind reports. Update Open Grind to the latest version from the [download page](/guides/download).

:::

::: details Is GrindrPlus Discord server gone?

Yes, it's been confirmed that it's been deleted. In its last weeks, the server was mostly off topic anyway. Any intel regarding Grindr API is welcome in Open Grind's [#dev:opengrind.org](https://matrix.to/#/#dev:opengrind.org).

:::

::: details How to verify a certain build is safe and trusted?

Releases are signed with [minisign](https://jedisct1.github.io/minisign/) and ship a detached `.minisig`. The release signing key, and the governance PGP key that certifies it, can be found in [KEYS.md](https://git.opengrind.org/open-grind/open-grind/src/branch/main/KEYS.md).

You can also [reproduce the build](https://git.opengrind.org/open-grind/open-grind/src/branch/main/REPRODUCIBILITY.md) to verify it came from this source.

:::
