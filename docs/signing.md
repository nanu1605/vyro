# Code signing (2.0)

Windows' SmartScreen warns about an installer from an unknown publisher until enough people have
installed it. A signed installer from a known certificate does not get that warning (or loses it
quickly), and Windows names the publisher in the install prompt. Decision 11 picked a free
certificate for open-source projects: **SignPath Foundation** (or Certum Open Source).

The release workflow (`.github/workflows/release.yml`) is ready: once four settings are in the
repository, every release signs `clokrix.exe` and `clokrix-service.exe` before they go into the MSI,
then signs the MSI, then makes the updater's signature for the signed MSI (the updater checks
that signature before it installs anything). Without the settings, releases build unsigned, as
before.

## What only the owner can do

Both repositories were made private on 2026-11-20 (the owner's choice). This one has been public
again since 2026-11-26, for now: the owner will make it private later (2026-12-24). SignPath
Foundation signs public projects only, so the steps below apply only if it stays public. A private
repository signs with a paid certificate instead (decision 11).

SignPath Foundation signs only open-source projects whose builds it can trace to their source:

1. **Make the repository public.** It is already licensed MIT OR Apache-2.0 (`LICENSE-MIT`,
   `LICENSE-APACHE`), both OSI licences. Look through the history first: anything in it becomes
   public too. The releases repository (`RELEASES_REPO`) can then go: installed copies update
   from wherever `latest.json` says, so keep it until every installed copy has moved to a
   version that updates from this repository (or keep it for good; nothing requires removing it).
2. **Apply at <https://signpath.org/apply>** with the repository's address. They check the
   project (a real, maintained open-source project with a release history) and that the build
   runs on GitHub's own runners from a workflow in the repository. Approval takes a few weeks.
3. **In SignPath, once approved:**
   - the project's slug (use `clokrix`) and a signing policy (`release-signing`);
   - the GitHub integration: the trusted build system "GitHub.com", linked to this repository;
   - two artifact configurations (below), with the slugs `programs` and `installer`;
   - a CI user, and its API token.
4. **In this repository** (Settings → Secrets and variables → Actions):

   | Kind     | Name                          | Value                              |
   |----------|-------------------------------|------------------------------------|
   | variable | `SIGNPATH_ORGANIZATION_ID`    | the organization's id in SignPath  |
   | variable | `SIGNPATH_PROJECT_SLUG`       | `clokrix`                             |
   | variable | `SIGNPATH_SIGNING_POLICY_SLUG`| `release-signing`                  |
   | secret   | `SIGNPATH_API_TOKEN`          | the CI user's API token            |

The next release is then signed. Its run's summary names the certificate each file was signed
with, and the run fails rather than publish anything that did not come back signed.

## Artifact configurations

What the workflow uploads is a zip with the files at its top level.

`programs`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <pe-file path="clokrix.exe">
      <authenticode-sign />
    </pe-file>
    <pe-file path="clokrix-service.exe">
      <authenticode-sign />
    </pe-file>
  </zip-file>
</artifact-configuration>
```

`installer`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <msi-file path="Clokrix_*_x64_en-US.msi">
      <authenticode-sign />
    </msi-file>
  </zip-file>
</artifact-configuration>
```

The installer also carries `PawnIO_setup.exe` (signed by its author) and `PresentMon.exe` (signed
by Intel) as they come: they are not signed again.

## Checking a signed release

On Windows, right-click the MSI → Properties → Digital Signatures: the signer is SignPath
Foundation's certificate for Clokrix. Or in PowerShell:

```powershell
Get-AuthenticodeSignature .\Clokrix_2.0.0_x64_en-US.msi | Format-List Status, SignerCertificate
```

`Status` is `Valid`. The same for `C:\Program Files\Clokrix\clokrix.exe` once installed.

## Clokrix for Mac (3.1)

Clokrix for Mac is not notarised: that needs an Apple Developer account, which the owner chose
not to have ("I have a MacBook, but the developer account is not needed."). So macOS asks once,
on the first open, to allow it in System Settings → Privacy & Security (the website's Mac page
says how), whatever it is signed with.

What signing does change is whether macOS keeps its permissions across updates. Screen
Recording, which the accent following the window behind needs, and (3.2) controlling System Events
and Finder, for the login items, Light or Dark and the Trash, belong to the app's signature:

- **Signed ad hoc** (the default, `tauri.macos.conf.json`): each build has a signature of its
  own, so after each update macOS asks for Screen Recording again, and for System Events and
  Finder when you next use them.
- **Signed with the owner's own certificate**: every build has the same identity, so the
  permissions stay. A certificate made on the owner's MacBook does this; it costs nothing.

### Making the certificate (once, on the MacBook)

1. Open Keychain Access (Applications → Utilities). In its menu: Keychain Access → Certificate
   Assistant → Create a Certificate…
2. Name: `Clokrix`. Identity Type: Self-Signed Root. Certificate Type: Code Signing. Tick "Let
   me override defaults", Continue, and set Validity Period to 3650 days, so it lasts ten years;
   then Continue through the other pages as they are, and Create.
3. In Keychain Access, under login → My Certificates, right-click `Clokrix` (it has a key beside
   it) → Export "Clokrix"… File Format: Personal Information Exchange (.p12). Save it, and give
   it a password.
4. In Terminal, in the folder it was saved to: `base64 -i Clokrix.p12 | pbcopy` (this copies it).
5. On GitHub, the repository → Settings → Secrets and variables → Actions:
   - Secrets → New repository secret `MACOS_CERTIFICATE`: paste.
   - Secrets → New repository secret `MACOS_CERTIFICATE_PASSWORD`: the .p12's password.
   - Variables → New repository variable `MACOS_SIGNING_IDENTITY`: `Clokrix`.
6. Keep the .p12 and its password somewhere safe, and delete the copy from Downloads. Every
   release must be signed with this same certificate: a new one makes macOS treat Clokrix as a
   new app, and ask for Screen Recording once more.

The release (`release.yml`, the job "mac") then signs with it, and says so in its summary; with
none of the three set it signs ad hoc, and with only some of them it stops.

### Checking a Mac release

In Terminal: `codesign -dv --verbose=2 /Applications/Clokrix.app`. Signed with the certificate,
it lists `Authority=Clokrix`; ad hoc, `Signature=adhoc`.
